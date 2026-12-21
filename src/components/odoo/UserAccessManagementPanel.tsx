import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Lock,
  Plus,
  RotateCcw,
  Star,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { CompanyProfile, RegisteredCompanyUser } from '../../types/erp';
import type { SettingsSubMenu, UserCompanyAssignmentDraft } from './OdooSettingsView';
import { OdooSearchBar, OdooSearchEmptyState } from './OdooSearchBar';
import { SkeletonCards } from '../ui/Skeleton';

export interface RolePresetMeta {
  label: string;
  department: string;
  modules: string[];
  defaultApprovalLevel: number;
}

export interface ModuleColumnActionMap {
  view: string[];
  create: string[];
  edit: string[];
  delete: string[];
  approve: string[];
}

type GranularColumnKey = keyof ModuleColumnActionMap;

const GRANULAR_COLUMNS: Array<{ key: GranularColumnKey; label: string }> = [
  { key: 'view', label: 'Lihat' },
  { key: 'create', label: 'Tambah' },
  { key: 'edit', label: 'Edit' },
  { key: 'delete', label: 'Hapus' },
  { key: 'approve', label: 'Approve' },
];

const MATRIX_MODULES_ORDER: Array<{
  key: string;
  defaultLabel: string;
  manufacturingOnly?: boolean;
}> = [
  { key: 'sales', defaultLabel: 'Sales & Marketing' },
  { key: 'inventory', defaultLabel: 'Inventaris & Gudang' },
  { key: 'manufacturing', defaultLabel: 'Manufaktur & Produksi', manufacturingOnly: true },
  { key: 'invoicing', defaultLabel: 'Akuntansi' },
  { key: 'contacts', defaultLabel: 'Kontak' },
  { key: 'purchase', defaultLabel: 'Pembelian & Vendor' },
  { key: 'quality', defaultLabel: 'Quality Control (QC)', manufacturingOnly: true },
  { key: 'shopfloor', defaultLabel: 'Shop Floor', manufacturingOnly: true },
  { key: 'settings', defaultLabel: 'Pengaturan Sistem' },
];

/**
 * Lossless mapping from the 5 high-level granular matrix columns
 * (Lihat, Tambah, Edit, Hapus, Approve) to the real backend action keys
 * enforced by `requirePermission` / `MODULE_ACTION_CATALOG`.
 */
const MODULE_GRANULAR_MAP: Record<string, ModuleColumnActionMap> = {
  sales: {
    view: ['view'],
    create: ['create', 'create_di', 'create_do', 'create_draft_invoice'],
    edit: ['edit', 'lock_unlock'],
    delete: ['cancel'],
    approve: ['confirm', 'validate_do'],
  },
  inventory: {
    view: ['view'],
    create: ['receive', 'receive_fg'],
    edit: ['qc_quarantine_move', 'pick_component', 'adjust_stock'],
    delete: [],
    approve: ['validate_do'],
  },
  manufacturing: {
    view: ['view'],
    create: ['create_mo'],
    edit: ['produce', 'complete_output'],
    delete: ['cancel_mo'],
    approve: ['validate_mo'],
  },
  invoicing: {
    view: ['view'],
    create: ['create_draft'],
    edit: ['register_payment', 'manage_coa'],
    delete: [],
    approve: ['post_invoice', 'close_period'],
  },
  contacts: {
    view: ['view'],
    create: ['create'],
    edit: ['edit'],
    delete: [],
    approve: [],
  },
  purchase: {
    view: ['view'],
    create: ['create_pr', 'create_po'],
    edit: ['edit_po', 'consolidate_pr', 'receive', 'manage_return'],
    delete: ['cancel'],
    approve: ['approve_pr', 'confirm_po'],
  },
  quality: {
    view: ['view'],
    create: ['inspect_incoming', 'inspect_ipc'],
    edit: ['manage_alerts', 'manage_config'],
    delete: [],
    approve: ['decide'],
  },
  shopfloor: {
    view: ['view'],
    create: ['produce'],
    edit: ['produce'],
    delete: [],
    approve: [],
  },
  settings: {
    view: ['view'],
    create: ['manage_companies'],
    edit: ['edit'],
    delete: [],
    approve: ['manage_users'],
  },
};

const TRADING_EXCLUDED_MODULES = new Set(['manufacturing', 'quality', 'shopfloor']);

const STANDARD_DEPARTMENTS = [
  'Sales & Maklon',
  'Purchasing & Vendor',
  'Produksi & Shop Floor',
  'Produksi (Leader)',
  'Quality Control / QA',
  'Gudang Fisik SHI',
  'Keuangan & Pajak',
  'Operasional',
  'Administrator',
  'Menunggu Penempatan',
];

function getInitials(nameOrEmail: string): string {
  const clean = nameOrEmail.trim();
  if (!clean) return 'U';
  const parts = clean.split(/[\s@._-]+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function ToggleSwitch({
  checked,
  disabled,
  ariaLabel,
  onChange,
}: {
  checked: boolean;
  disabled?: boolean;
  ariaLabel: string;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
        disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
      } ${
        checked
          ? 'bg-emerald-600 border-emerald-500'
          : 'bg-slate-300 border-slate-300'
      }`}
    >
      <span
        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
          checked ? 'translate-x-4' : 'translate-x-0.5'
        }`}
      />
    </button>
  );
}

function MatrixCheckbox({
  checked,
  disabled,
  ariaLabel,
  onChange,
}: {
  checked: boolean;
  disabled?: boolean;
  ariaLabel: string;
  onChange: () => void;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={onChange}
      className={`inline-flex h-4 w-4 items-center justify-center rounded border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
        disabled ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer'
      } ${
        checked
          ? 'bg-emerald-600 border-emerald-500 text-white'
          : 'bg-white border-slate-300 text-transparent hover:border-emerald-400'
      }`}
    >
      <Check className="h-3 w-3 stroke-[3]" />
    </button>
  );
}

interface UserAccessManagementPanelProps {
  currentUserId: number;
  currentDisplayName: string;
  onChangeCurrentDisplayName: (val: string) => void;
  onSaveSelfProfile: () => Promise<void>;
  isSavingSelfProfile: boolean;
  registeredUsers: RegisteredCompanyUser[];
  allCompanies: CompanyProfile[];
  activeCompanyId: number | null;
  appLabels: Record<string, string>;
  accentColor: string;
  busyId: string | null;
  isLoading?: boolean;
  jobDeskPresets: Record<string, RolePresetMeta>;
  getDefaultActionsForRole: (role: string, isTrading: boolean) => Record<string, string[]>;
  userDrafts: Record<number, { role: string; department: string; allowedModules: string[] }>;
  setUserDrafts: React.Dispatch<
    React.SetStateAction<
      Record<number, { role: string; department: string; allowedModules: string[] }>
    >
  >;
  companyMatrixDrafts: Record<number, Record<number, UserCompanyAssignmentDraft>>;
  setCompanyMatrixDrafts: React.Dispatch<
    React.SetStateAction<Record<number, Record<number, UserCompanyAssignmentDraft>>>
  >;
  onUpdateUserAccess: (
    userId: number,
    payload: {
      approvalStatus: 'approved' | 'pending' | 'rejected';
      role: string;
      department: string;
      allowedModules: string[];
    }
  ) => Promise<void>;
  onUpdateUserCompanies?: (
    userId: number,
    assignments: UserCompanyAssignmentDraft[]
  ) => Promise<void>;
  onDeleteCompanyUser: (userId: number) => Promise<void>;
  onOpenNewMemberForm: () => void;
  onChangeSubMenu: (sub: SettingsSubMenu) => void;
}

export function UserAccessManagementPanel({
  currentUserId,
  currentDisplayName,
  onChangeCurrentDisplayName,
  onSaveSelfProfile,
  isSavingSelfProfile,
  registeredUsers,
  allCompanies,
  activeCompanyId,
  appLabels,
  accentColor,
  busyId,
  isLoading = false,
  jobDeskPresets,
  getDefaultActionsForRole,
  userDrafts,
  setUserDrafts,
  companyMatrixDrafts,
  setCompanyMatrixDrafts,
  onUpdateUserAccess,
  onUpdateUserCompanies,
  onDeleteCompanyUser,
  onOpenNewMemberForm,
  onChangeSubMenu,
}: UserAccessManagementPanelProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);
  const [selectedCompanyId, setSelectedCompanyId] = useState<number | null>(activeCompanyId);
  const [statusDraftByUser, setStatusDraftByUser] = useState<
    Record<number, 'approved' | 'pending' | 'rejected'>
  >({});
  const [customDeptEditing, setCustomDeptEditing] = useState(false);
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<number | null>(null);
  const [showCopyMenu, setShowCopyMenu] = useState(false);
  const [showAddCompanyMenu, setShowAddCompanyMenu] = useState(false);
  const [inlineNotice, setInlineNotice] = useState<string | null>(null);
  const [savingAllForUserId, setSavingAllForUserId] = useState<number | null>(null);

  const copyMenuRef = useRef<HTMLDivElement>(null);
  const addCoMenuRef = useRef<HTMLDivElement>(null);

  const sortedUsers = useMemo(() => {
    const rank = (u: RegisteredCompanyUser) =>
      u.approvalStatus === 'pending'
        ? 0
        : u.id === currentUserId
          ? 1
          : u.approvalStatus === 'approved'
            ? 2
            : 3;
    return [...registeredUsers].sort((a, b) => rank(a) - rank(b) || a.id - b.id);
  }, [registeredUsers, currentUserId]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return sortedUsers;
    return sortedUsers.filter((u) => {
      const name = (u.displayName || u.email.split('@')[0]).toLowerCase();
      const email = u.email.toLowerCase();
      const roleLabel = (jobDeskPresets[u.role]?.label || u.role || '').toLowerCase();
      const dept = (u.department || '').toLowerCase();
      return (
        name.includes(q) ||
        email.includes(q) ||
        roleLabel.includes(q) ||
        dept.includes(q)
      );
    });
  }, [sortedUsers, searchQuery, jobDeskPresets]);

  // Keep selected user synced
  useEffect(() => {
    if (sortedUsers.length === 0) {
      setSelectedUserId(null);
      return;
    }
    if (selectedUserId !== null && sortedUsers.some((u) => u.id === selectedUserId)) {
      return;
    }
    const pendingFirst = sortedUsers.find((u) => u.approvalStatus === 'pending');
    const nonSelfFirst = sortedUsers.find((u) => u.id !== currentUserId);
    setSelectedUserId((pendingFirst ?? nonSelfFirst ?? sortedUsers[0]).id);
  }, [sortedUsers, selectedUserId, currentUserId]);

  // Sync status draft when users reload
  useEffect(() => {
    const next: Record<number, 'approved' | 'pending' | 'rejected'> = {};
    for (const u of registeredUsers) {
      next[u.id] =
        u.approvalStatus === 'approved' || u.approvalStatus === 'rejected'
          ? u.approvalStatus
          : 'pending';
    }
    setStatusDraftByUser(next);
  }, [registeredUsers]);

  // Close popovers on outside click
  useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      if (copyMenuRef.current && !copyMenuRef.current.contains(e.target as Node)) {
        setShowCopyMenu(false);
      }
      if (addCoMenuRef.current && !addCoMenuRef.current.contains(e.target as Node)) {
        setShowAddCompanyMenu(false);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    return () => document.removeEventListener('mousedown', onMouseDown);
  }, []);

  const selectedUser =
    sortedUsers.find((u) => u.id === selectedUserId) ?? sortedUsers[0] ?? null;

  // Reset company selection nicely when switching selectedUser
  useEffect(() => {
    if (!selectedUser || allCompanies.length === 0) return;
    const perUser = companyMatrixDrafts[selectedUser.id] || {};
    const defaultCo = allCompanies.find((c) => perUser[c.id]?.isDefault);
    const activeCo = allCompanies.find((c) => perUser[c.id]?.isActive);
    const preferred =
      defaultCo?.id ??
      activeCo?.id ??
      (activeCompanyId && allCompanies.some((c) => c.id === activeCompanyId)
        ? activeCompanyId
        : allCompanies[0].id);
    setSelectedCompanyId((prev) =>
      prev && allCompanies.some((c) => c.id === prev) ? prev : preferred
    );
    setCustomDeptEditing(false);
    setConfirmDeleteUserId(null);
    setShowCopyMenu(false);
    setShowAddCompanyMenu(false);
    setInlineNotice(null);
  }, [selectedUser?.id, allCompanies.length]);

  const currentCompany =
    allCompanies.find((c) => c.id === selectedCompanyId) ?? allCompanies[0] ?? null;

  const isSelf = selectedUser ? selectedUser.id === currentUserId : false;

  const userDraft = selectedUser
    ? userDrafts[selectedUser.id] ?? {
        role: selectedUser.role || 'staff',
        department: selectedUser.department || 'Menunggu Penempatan',
        allowedModules: selectedUser.allowedModules || [],
      }
    : null;

  const stagedApprovalStatus: 'approved' | 'pending' | 'rejected' = selectedUser
    ? statusDraftByUser[selectedUser.id] ??
      (selectedUser.approvalStatus === 'approved' || selectedUser.approvalStatus === 'rejected'
        ? selectedUser.approvalStatus
        : 'pending')
    : 'pending';

  const currentAssign: UserCompanyAssignmentDraft | null =
    selectedUser && currentCompany
      ? companyMatrixDrafts[selectedUser.id]?.[currentCompany.id] ?? {
          companyId: currentCompany.id,
          isActive: false,
          role: userDraft?.role || 'staff',
          department: userDraft?.department || 'Operasional',
          approvalLevel: (userDraft?.role || 'staff') === 'admin' ? 9 : 1,
          allowedModules: [],
          allowedActions: {},
          canCrossCompanyFinance: false,
          isDefault: false,
        }
      : null;

  const isTradingCompany = currentCompany?.companyRole === 'trading';

  // Effective role & department displayed in top dropdowns reflect the selected company's assignment (synced with userDraft)
  const effectiveRole = currentAssign?.isActive
    ? currentAssign.role
    : userDraft?.role || 'staff';
  const effectiveDepartment = currentAssign?.isActive
    ? currentAssign.department
    : userDraft?.department || 'Operasional';

  const isEffectiveAdmin = effectiveRole === 'admin';

  const updateCurrentCompanyAssignment = (patch: Partial<UserCompanyAssignmentDraft>) => {
    if (!selectedUser || !currentCompany) return;
    setCompanyMatrixDrafts((prev) => {
      const userMap = { ...(prev[selectedUser.id] || {}) };
      if (patch.isDefault) {
        for (const k of Object.keys(userMap)) {
          const cid = Number(k);
          userMap[cid] = { ...userMap[cid], isDefault: false };
        }
      }
      const base = userMap[currentCompany.id] ?? currentAssign!;
      userMap[currentCompany.id] = { ...base, ...patch };
      return { ...prev, [selectedUser.id]: userMap };
    });
  };

  const handleRoleChange = (nextRole: string) => {
    if (!selectedUser) return;
    const preset = jobDeskPresets[nextRole];
    const nextDept = preset ? preset.department : effectiveDepartment;
    const nextGlobalMods = preset
      ? [...preset.modules]
      : userDraft?.allowedModules ?? [];

    setUserDrafts((prev) => ({
      ...prev,
      [selectedUser.id]: {
        role: nextRole,
        department: nextDept,
        allowedModules: nextGlobalMods,
      },
    }));

    if (currentCompany) {
      const filteredForCompany = isTradingCompany
        ? nextGlobalMods.filter((m) => !TRADING_EXCLUDED_MODULES.has(m))
        : nextGlobalMods;
      updateCurrentCompanyAssignment({
        isActive: true,
        role: nextRole,
        department: nextDept,
        approvalLevel: preset ? preset.defaultApprovalLevel : currentAssign?.approvalLevel ?? 1,
        allowedModules: filteredForCompany,
        allowedActions: getDefaultActionsForRole(nextRole, Boolean(isTradingCompany)),
      });
    }
    setInlineNotice(null);
  };

  const handleDepartmentChange = (nextDept: string) => {
    if (!selectedUser) return;
    setUserDrafts((prev) => ({
      ...prev,
      [selectedUser.id]: {
        ...(prev[selectedUser.id] ?? {
          role: selectedUser.role || 'staff',
          department: selectedUser.department || 'Operasional',
          allowedModules: selectedUser.allowedModules || [],
        }),
        department: nextDept,
      },
    }));
    if (currentCompany) {
      updateCurrentCompanyAssignment({ department: nextDept });
    }
  };

  const handleToggleModuleStatus = (moduleKey: string, enabled: boolean) => {
    if (!selectedUser || !currentAssign || isEffectiveAdmin) return;
    if (isTradingCompany && TRADING_EXCLUDED_MODULES.has(moduleKey)) return;

    const currentMods = currentAssign.allowedModules || [];
    const nextMods = enabled
      ? Array.from(new Set([...currentMods, moduleKey]))
      : currentMods.filter((m) => m !== moduleKey);

    const nextActions = { ...(currentAssign.allowedActions || {}) };
    if (enabled && (!nextActions[moduleKey] || nextActions[moduleKey].length === 0)) {
      const presetActs = getDefaultActionsForRole(
        currentAssign.role,
        Boolean(isTradingCompany)
      )[moduleKey];
      nextActions[moduleKey] = presetActs && presetActs.length > 0 ? [...presetActs] : ['view'];
    }

    updateCurrentCompanyAssignment({
      isActive: true,
      allowedModules: nextMods,
      allowedActions: nextActions,
    });

    // Also keep user-level allowedModules synchronized for default company
    if (currentAssign.isDefault || allCompanies.length <= 1 || currentCompany?.code === 'SHI') {
      setUserDrafts((prev) => ({
        ...prev,
        [selectedUser.id]: {
          role: prev[selectedUser.id]?.role ?? currentAssign.role,
          department: prev[selectedUser.id]?.department ?? currentAssign.department,
          allowedModules: nextMods,
        },
      }));
    }
  };

  const handleToggleGranularBucket = (moduleKey: string, colKey: GranularColumnKey) => {
    if (!selectedUser || !currentAssign || isEffectiveAdmin) return;
    if (isTradingCompany && TRADING_EXCLUDED_MODULES.has(moduleKey)) return;

    const bucketKeys = MODULE_GRANULAR_MAP[moduleKey]?.[colKey] || [];
    if (bucketKeys.length === 0) return;

    const modEnabled = currentAssign.allowedModules.includes(moduleKey);
    const currentModActs = currentAssign.allowedActions?.[moduleKey] || [];
    const isChecked = modEnabled && bucketKeys.some((k) => currentModActs.includes(k));

    let nextModActs: string[];
    if (isChecked) {
      nextModActs = currentModActs.filter((k) => !bucketKeys.includes(k));
    } else {
      nextModActs = Array.from(new Set([...currentModActs, ...bucketKeys, 'view']));
    }

    const nextMods =
      !modEnabled && !isChecked
        ? Array.from(new Set([...currentAssign.allowedModules, moduleKey]))
        : currentAssign.allowedModules;

    updateCurrentCompanyAssignment({
      isActive: true,
      allowedModules: nextMods,
      allowedActions: {
        ...(currentAssign.allowedActions || {}),
        [moduleKey]: nextModActs,
      },
    });
  };

  const handleCopyFromCompany = (sourceCompanyId: number) => {
    if (!selectedUser || !currentCompany) return;
    const sourceAssign = companyMatrixDrafts[selectedUser.id]?.[sourceCompanyId];
    const sourceCo = allCompanies.find((c) => c.id === sourceCompanyId);
    if (!sourceAssign || !sourceCo) return;

    const copiedModules = isTradingCompany
      ? sourceAssign.allowedModules.filter((m) => !TRADING_EXCLUDED_MODULES.has(m))
      : [...sourceAssign.allowedModules];

    const copiedActions: Record<string, string[]> = {};
    for (const [modKey, acts] of Object.entries(sourceAssign.allowedActions || {})) {
      if (isTradingCompany && TRADING_EXCLUDED_MODULES.has(modKey)) continue;
      copiedActions[modKey] = [...acts];
    }

    updateCurrentCompanyAssignment({
      isActive: true,
      role: sourceAssign.role,
      department: sourceAssign.department,
      approvalLevel: sourceAssign.approvalLevel,
      allowedModules: copiedModules,
      allowedActions: copiedActions,
      canCrossCompanyFinance: sourceAssign.canCrossCompanyFinance,
    });

    setShowCopyMenu(false);
    setInlineNotice(
      `Izin disalin dari ${sourceCo.code} (${sourceCo.shortName}). Klik "Simpan Perubahan Akses" untuk menerapkan.`
    );
  };

  const handleSaveAllChanges = async () => {
    if (!selectedUser || !userDraft) return;
    setSavingAllForUserId(selectedUser.id);
    setInlineNotice(null);
    try {
      if (isSelf) {
        if (currentDisplayName.trim() !== (selectedUser.displayName || '').trim()) {
          await onSaveSelfProfile();
        }
        if (onUpdateUserCompanies && allCompanies.length > 0) {
          const perUser = companyMatrixDrafts[selectedUser.id] || {};
          const assignments = allCompanies
            .map((c) => perUser[c.id])
            .filter((item): item is UserCompanyAssignmentDraft => Boolean(item));
          if (assignments.some((a) => a.isActive)) {
            await onUpdateUserCompanies(selectedUser.id, assignments);
          }
        }
        return;
      }

      const perUser = companyMatrixDrafts[selectedUser.id] || {};
      const assignments = allCompanies
        .map((c) => perUser[c.id])
        .filter((item): item is UserCompanyAssignmentDraft => Boolean(item));

      const defaultOrActiveAssign =
        assignments.find((a) => a.isDefault && a.isActive) ??
        assignments.find((a) => a.isActive) ??
        currentAssign;

      const resolvedRole = defaultOrActiveAssign?.role || userDraft.role || 'staff';
      const resolvedDept =
        defaultOrActiveAssign?.department || userDraft.department || 'Operasional';

      const unionModules = Array.from(
        new Set([
          ...userDraft.allowedModules,
          ...assignments.flatMap((a) => (a.isActive ? a.allowedModules : [])),
        ])
      );
      const effectiveGlobalModules =
        resolvedRole === 'admin'
          ? MATRIX_MODULES_ORDER.map((m) => m.key)
          : unionModules;

      const nextStatus: 'approved' | 'rejected' =
        stagedApprovalStatus === 'rejected' ? 'rejected' : 'approved';

      await onUpdateUserAccess(selectedUser.id, {
        approvalStatus: nextStatus,
        role: resolvedRole,
        department: resolvedDept,
        allowedModules: nextStatus === 'approved' ? effectiveGlobalModules : [],
      });

      if (
        nextStatus === 'approved' &&
        onUpdateUserCompanies &&
        assignments.length > 0 &&
        assignments.some((a) => a.isActive)
      ) {
        await onUpdateUserCompanies(selectedUser.id, assignments);
      }
      setInlineNotice('Perubahan akses berhasil disimpan.');
    } finally {
      setSavingAllForUserId(null);
    }
  };

  const handleLockAccess = async () => {
    if (!selectedUser || isSelf || !userDraft) return;
    setSavingAllForUserId(selectedUser.id);
    try {
      setStatusDraftByUser((prev) => ({ ...prev, [selectedUser.id]: 'rejected' }));
      await onUpdateUserAccess(selectedUser.id, {
        approvalStatus: 'rejected',
        role: effectiveRole,
        department: effectiveDepartment,
        allowedModules: [],
      });
      setInlineNotice('Akses akun dikunci.');
    } finally {
      setSavingAllForUserId(null);
    }
  };

  const isRowBusy =
    selectedUser !== null &&
    (savingAllForUserId === selectedUser.id ||
      busyId === `user-access-${selectedUser.id}` ||
      busyId === `user-companies-${selectedUser.id}` ||
      busyId === `del-user-${selectedUser.id}`);

  const activeCompanyCountForUser = selectedUser
    ? allCompanies.filter((c) => companyMatrixDrafts[selectedUser.id]?.[c.id]?.isActive)
    : [];
  const inactiveCompaniesForUser = selectedUser
    ? allCompanies.filter((c) => !companyMatrixDrafts[selectedUser.id]?.[c.id]?.isActive)
    : [];
  const otherCompanies = allCompanies.filter((c) => c.id !== currentCompany?.id);

  const canSaveSelectedUser = Boolean(
    selectedUser &&
      (isSelf ||
        stagedApprovalStatus === 'rejected' ||
        effectiveRole === 'admin' ||
        (userDraft?.allowedModules?.length ?? 0) > 0 ||
        activeCompanyCountForUser.some(
          (c) => (companyMatrixDrafts[selectedUser.id]?.[c.id]?.allowedModules?.length ?? 0) > 0
        ))
  );

  const deptOptions = useMemo(() => {
    const list = [...STANDARD_DEPARTMENTS];
    if (effectiveDepartment && !list.includes(effectiveDepartment)) {
      list.unshift(effectiveDepartment);
    }
    return list;
  }, [effectiveDepartment]);

  return (
    <div className="w-full min-w-0 grid grid-cols-1 xl:grid-cols-[310px_minmax(0,1fr)] gap-5 items-start">
      {/* KOLOM KIRI: DAFTAR AKUN TIM */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3.5 w-full min-w-0">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Daftar Akun Tim ({registeredUsers.length})
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Kelola pengguna &amp; hak akses tim
          </p>
        </div>

        <OdooSearchBar
          search={searchQuery}
          onSearchChange={setSearchQuery}
          placeholder="Cari akun tim, email, peran, atau departemen..."
          showFilters={false}
          showGroupBy={false}
          showFavorites={false}
          maxWidthClass="max-w-none"
          className="w-full"
        />

        <div className="space-y-2 max-h-[600px] overflow-y-auto pr-0.5">
          {isLoading ? (
            <SkeletonCards count={4} columnsClassName="grid-cols-1" />
          ) : (
            <>
          {filteredUsers.map((u) => {
            const isSelected = selectedUser?.id === u.id;
            const uName =
              u.id === currentUserId
                ? currentDisplayName || u.displayName || u.email.split('@')[0]
                : u.displayName || u.email.split('@')[0];
            const roleDisplay =
              u.id === currentUserId && u.role === 'admin'
                ? 'Administrator Utama'
                : jobDeskPresets[u.role]?.label || u.role || 'Staff';

            const userMatrix = companyMatrixDrafts[u.id] || {};
            const activeModsCount =
              u.role === 'admin'
                ? MATRIX_MODULES_ORDER.length
                : Math.max(
                    u.allowedModules?.length ?? 0,
                    ...Object.values(userMatrix)
                      .filter((a) => a.isActive)
                      .map((a) => a.allowedModules?.length ?? 0)
                  );

            const isPending = u.approvalStatus === 'pending';
            const isRejected = u.approvalStatus === 'rejected';

            return (
              <button
                key={u.id}
                type="button"
                onClick={() => setSelectedUserId(u.id)}
                className={`w-full text-left rounded-lg border p-3 transition-colors ${
                  isSelected
                    ? 'border-emerald-500 bg-emerald-50/45 shadow-xs'
                    : isPending
                      ? 'border-amber-300 bg-amber-50/25 hover:border-amber-400'
                      : 'border-slate-200 bg-slate-50/40 hover:border-slate-300'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-semibold text-[13px] text-slate-900 truncate">
                    {uName}
                  </span>
                  {isPending ? (
                    <span className="shrink-0 px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-100 text-amber-800 whitespace-nowrap">
                      Menunggu
                    </span>
                  ) : isRejected ? (
                    <span className="shrink-0 px-2 py-0.5 rounded text-[10px] font-semibold bg-rose-100 text-rose-800 whitespace-nowrap">
                      Dikunci
                    </span>
                  ) : (
                    <span
                      className={`shrink-0 px-2 py-0.5 rounded text-[10px] font-semibold whitespace-nowrap ${
                        isSelected
                          ? 'bg-emerald-600 text-white'
                          : 'bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      {isSelected && u.role !== 'admin'
                        ? `Aktif · ${activeModsCount} Modul Terbuka`
                        : 'Aktif'}
                    </span>
                  )}
                </div>
                <div className="mt-1 text-[11px] text-slate-500 truncate">
                  {u.email} · {roleDisplay}
                </div>
              </button>
            );
          })}

          {filteredUsers.length === 0 && (
            <OdooSearchEmptyState
              hasActiveFilter={Boolean(searchQuery.trim())}
              title={
                registeredUsers.length === 0
                  ? 'Belum ada akun karyawan terdaftar'
                  : 'Tidak ada akun yang cocok'
              }
              onReset={() => setSearchQuery('')}
              resetLabel="Reset Pencarian"
              className="border border-dashed border-slate-200 rounded-lg"
            />
          )}
            </>
          )}
        </div>
      </section>

      {/* KOLOM KANAN: DETAIL USER, MULTI-COMPANY & MATRIKS IZIN GRANULAR */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5 w-full min-w-0">
        {selectedUser ? (
          <>
            {/* HEADER PROFIL USER */}
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
              <div className="flex items-center gap-3.5 min-w-0 flex-1">
                <div
                  className="w-11 h-11 rounded-full flex items-center justify-center text-sm font-bold text-white shrink-0 shadow-xs"
                  style={{ backgroundColor: accentColor || '#16A34A' }}
                >
                  {getInitials(
                    isSelf
                      ? currentDisplayName || selectedUser.displayName || selectedUser.email
                      : selectedUser.displayName || selectedUser.email
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  {isSelf ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={currentDisplayName}
                        onChange={(e) => onChangeCurrentDisplayName(e.target.value)}
                        placeholder="Nama Administrator"
                        className="text-sm font-bold text-slate-900 bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1 max-w-xs focus:outline-none focus:border-emerald-500"
                      />
                      <span className="text-[11px] font-medium text-emerald-700 whitespace-nowrap">
                        Akun Anda · Administrator Utama
                      </span>
                    </div>
                  ) : (
                    <h3 className="text-base font-bold text-slate-900 truncate">
                      {selectedUser.displayName || selectedUser.email.split('@')[0]}
                    </h3>
                  )}

                  <div className="mt-0.5 text-xs text-slate-500 flex flex-wrap items-center gap-1.5">
                    <span className="font-mono truncate">{selectedUser.email}</span>
                    <span>·</span>
                    <span
                      className={
                        stagedApprovalStatus === 'approved'
                          ? 'text-emerald-700 font-medium'
                          : stagedApprovalStatus === 'pending'
                            ? 'text-amber-700 font-medium'
                            : 'text-rose-700 font-medium'
                      }
                    >
                      {stagedApprovalStatus === 'approved'
                        ? 'Akun Terverifikasi'
                        : stagedApprovalStatus === 'pending'
                          ? 'Menunggu Persetujuan'
                          : 'Akses Dikunci'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-slate-600">Status</span>
                  <ToggleSwitch
                    checked={stagedApprovalStatus === 'approved'}
                    disabled={isSelf || isRowBusy}
                    ariaLabel="Status aktif akun"
                    onChange={(checked) => {
                      setStatusDraftByUser((prev) => ({
                        ...prev,
                        [selectedUser.id]: checked ? 'approved' : 'rejected',
                      }));
                      setInlineNotice(
                        checked
                          ? 'Status diaktifkan di draft — klik "Simpan Perubahan Akses" untuk menyimpan.'
                          : 'Status dinonaktifkan di draft — klik "Simpan Perubahan Akses" untuk mengunci.'
                      );
                    }}
                  />
                </div>

                <button
                  type="button"
                  onClick={onOpenNewMemberForm}
                  className="px-3 py-1.5 text-xs font-semibold border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Akun</span>
                </button>
              </div>
            </div>

            {/* DROPDOWN JOB DESK / ROLE & DEPARTEMEN */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs [&>*]:min-w-0">
              <div className="flex items-center gap-3">
                <label className="text-slate-500 font-medium whitespace-nowrap w-24 shrink-0">
                  Job Desk / Role
                </label>
                <select
                  value={effectiveRole}
                  disabled={isSelf}
                  onChange={(e) => handleRoleChange(e.target.value)}
                  className="flex-1 min-w-0 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-medium text-slate-900 focus:outline-none focus:border-emerald-500 disabled:opacity-60"
                >
                  {Object.entries(jobDeskPresets).map(([roleKey, info]) => (
                    <option key={roleKey} value={roleKey}>
                      {info.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-3">
                <label className="text-slate-500 font-medium whitespace-nowrap w-24 shrink-0">
                  Departemen
                </label>
                {customDeptEditing ? (
                  <div className="flex items-center gap-1.5 flex-1 min-w-0">
                    <input
                      type="text"
                      value={effectiveDepartment}
                      onChange={(e) => handleDepartmentChange(e.target.value)}
                      placeholder="Nama departemen..."
                      className="flex-1 min-w-0 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-500"
                    />
                    <button
                      type="button"
                      onClick={() => setCustomDeptEditing(false)}
                      className="p-2 border border-slate-200 rounded-lg text-slate-500 hover:text-slate-800"
                      title="Kembali ke daftar departemen"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <select
                    value={effectiveDepartment}
                    disabled={isSelf}
                    onChange={(e) => {
                      if (e.target.value === '__custom__') {
                        setCustomDeptEditing(true);
                        return;
                      }
                      handleDepartmentChange(e.target.value);
                    }}
                    className="flex-1 min-w-0 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-medium text-slate-900 focus:outline-none focus:border-emerald-500 disabled:opacity-60"
                  >
                    {deptOptions.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                    <option value="__custom__">+ Tulis Departemen Lain...</option>
                  </select>
                )}
              </div>
            </div>

            {/* BAGIAN 1: HAK AKSES MULTI-COMPANY */}
            {allCompanies.length > 0 && (
              <div className="space-y-3 pt-1">
                <div>
                  <h4 className="text-[13px] font-bold text-slate-900">
                    1. Hak Akses Multi-Company
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Pilih perusahaan untuk mengatur hak akses modul spesifik user ini
                  </p>
                </div>

                {/* Company Selector Tabs */}
                <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-0.5">
                  {allCompanies.map((c) => {
                    const assign = companyMatrixDrafts[selectedUser.id]?.[c.id];
                    const isSelectedTab = currentCompany?.id === c.id;
                    const isDefault = Boolean(assign?.isDefault);
                    const isCoActive = Boolean(assign?.isActive);
                    const isTrading = c.companyRole === 'trading';

                    return (
                      <div
                        key={c.id}
                        className={`relative flex items-center gap-2 px-3 py-2 text-xs font-medium transition-colors border-b-2 -mb-[2px] ${
                          isSelectedTab
                            ? 'border-emerald-500 text-slate-900 font-semibold'
                            : 'border-transparent text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            if (!isCoActive) return;
                            setCompanyMatrixDrafts((prev) => {
                              const userMap = { ...(prev[selectedUser.id] || {}) };
                              for (const k of Object.keys(userMap)) {
                                const cid = Number(k);
                                userMap[cid] = { ...userMap[cid], isDefault: cid === c.id };
                              }
                              return { ...prev, [selectedUser.id]: userMap };
                            });
                          }}
                          title={
                            isDefault
                              ? 'Perusahaan Default saat login'
                              : isCoActive
                                ? 'Klik untuk jadikan perusahaan Default'
                                : 'Aktifkan perusahaan untuk menjadikannya Default'
                          }
                          className={`${isCoActive ? 'cursor-pointer' : 'cursor-default opacity-40'}`}
                        >
                          <Star
                            className={`w-3.5 h-3.5 ${
                              isDefault
                                ? 'fill-amber-400 text-amber-400'
                                : 'text-slate-400 hover:text-amber-400'
                            }`}
                          />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCompanyId(c.id);
                            setShowCopyMenu(false);
                          }}
                          className="inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                              isTrading
                                ? 'bg-slate-100 text-slate-700'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {c.code}
                          </span>
                          <span className={!isCoActive ? 'opacity-60' : ''}>
                            {c.shortName}
                            {isDefault ? ' (Default)' : ''}
                            {!isCoActive ? ' (Nonaktif)' : ''}
                          </span>
                        </button>
                      </div>
                    );
                  })}

                  {/* + Tambah Company button */}
                  <div className="relative" ref={addCoMenuRef}>
                    <button
                      type="button"
                      onClick={() => {
                        if (inactiveCompaniesForUser.length === 1) {
                          const targetCo = inactiveCompaniesForUser[0];
                          setSelectedCompanyId(targetCo.id);
                          setCompanyMatrixDrafts((prev) => {
                            const userMap = { ...(prev[selectedUser.id] || {}) };
                            const existing = userMap[targetCo.id];
                            if (existing) {
                              userMap[targetCo.id] = { ...existing, isActive: true };
                            }
                            return { ...prev, [selectedUser.id]: userMap };
                          });
                          setInlineNotice(
                            `Akses ke ${targetCo.shortName} diaktifkan di draft.`
                          );
                        } else if (inactiveCompaniesForUser.length > 1) {
                          setShowAddCompanyMenu((v) => !v);
                        } else {
                          onChangeSubMenu('general');
                        }
                      }}
                      className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-slate-500 hover:text-emerald-700 whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Tambah Company</span>
                    </button>

                    {showAddCompanyMenu && inactiveCompaniesForUser.length > 0 && (
                      <div className="absolute left-0 top-full mt-1 w-60 bg-white border border-slate-200 rounded-lg shadow-lg p-1.5 z-20 space-y-1 text-xs">
                        <div className="px-2 py-1 text-[10px] font-semibold uppercase text-slate-400">
                          Aktifkan Perusahaan untuk User
                        </div>
                        {inactiveCompaniesForUser.map((co) => (
                          <button
                            key={co.id}
                            type="button"
                            onClick={() => {
                              setSelectedCompanyId(co.id);
                              setCompanyMatrixDrafts((prev) => {
                                const userMap = { ...(prev[selectedUser.id] || {}) };
                                if (userMap[co.id]) {
                                  userMap[co.id] = { ...userMap[co.id], isActive: true };
                                }
                                return { ...prev, [selectedUser.id]: userMap };
                              });
                              setShowAddCompanyMenu(false);
                            }}
                            className="w-full text-left px-2.5 py-1.5 rounded hover:bg-slate-100 flex items-center justify-between gap-2"
                          >
                            <span className="font-medium text-slate-800">{co.shortName}</span>
                            <span className="text-[10px] font-mono text-slate-500">{co.code}</span>
                          </button>
                        ))}
                        <div className="border-t border-slate-100 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setShowAddCompanyMenu(false);
                              onChangeSubMenu('general');
                            }}
                            className="w-full text-left px-2.5 py-1.5 rounded text-emerald-700 hover:bg-emerald-50 font-medium"
                          >
                            + Buat Perusahaan Baru di Pengaturan Umum
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Compact Per-Company Context Controls (Active, Approval Level, Cross-Company Finance) */}
                {currentCompany && currentAssign && (
                  <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                    <div className="flex flex-wrap items-center gap-4">
                      <label className="inline-flex items-center gap-2 font-medium text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={
                            isSelf ||
                            (currentAssign.isActive && activeCompanyCountForUser.length <= 1)
                          }
                          checked={currentAssign.isActive}
                          onChange={(e) =>
                            updateCurrentCompanyAssignment({ isActive: e.target.checked })
                          }
                          className="accent-emerald-600 rounded"
                        />
                        <span>Akses aktif di {currentCompany.shortName}</span>
                      </label>

                      {currentAssign.isActive && (
                        <>
                          <label className="inline-flex items-center gap-1.5 text-slate-700">
                            <span className="text-slate-500">Level Approval:</span>
                            <select
                              disabled={isSelf}
                              value={currentAssign.approvalLevel}
                              onChange={(e) =>
                                updateCurrentCompanyAssignment({
                                  approvalLevel: Number(e.target.value),
                                })
                              }
                              className="px-2 py-1 bg-white border border-slate-200 rounded text-[11px] font-medium"
                            >
                              <option value={0}>0 · Staff</option>
                              <option value={1}>1 · Supervisor / Lead</option>
                              <option value={2}>2 · Manager</option>
                              <option value={3}>3 · Finance / Direktur</option>
                              <option value={9}>9 · Administrator</option>
                            </select>
                          </label>

                          <label className="inline-flex items-center gap-1.5 text-slate-700 cursor-pointer">
                            <input
                              type="checkbox"
                              disabled={isSelf}
                              checked={currentAssign.canCrossCompanyFinance}
                              onChange={(e) =>
                                updateCurrentCompanyAssignment({
                                  canCrossCompanyFinance: e.target.checked,
                                })
                              }
                              className="accent-emerald-600 rounded"
                            />
                            <span>Izin Finance Lintas PT</span>
                          </label>
                        </>
                      )}
                    </div>

                    {currentAssign.isActive && !currentAssign.isDefault && (
                      <button
                        type="button"
                        onClick={() => updateCurrentCompanyAssignment({ isDefault: true })}
                        className="text-[11px] font-semibold text-emerald-700 hover:underline whitespace-nowrap"
                      >
                        Jadikan Default
                      </button>
                    )}
                  </div>
                )}

                {/* BAGIAN 2: MATRIKS MODUL & AKSI GRANULAR */}
                {currentCompany && currentAssign && (
                  <div className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50/40">
                    <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-white">
                      <h4 className="text-[13px] font-bold text-slate-900">
                        2. Matriks Modul &amp; Aksi Granular: {currentCompany.shortName}
                      </h4>

                      <div className="flex items-center gap-3">
                        {!isEffectiveAdmin && !isSelf && (
                          <button
                            type="button"
                            onClick={() => {
                              updateCurrentCompanyAssignment({
                                allowedActions: getDefaultActionsForRole(
                                  currentAssign.role,
                                  Boolean(isTradingCompany)
                                ),
                              });
                              setInlineNotice(
                                `Aksi modular ${currentCompany.code} direset sesuai preset role.`
                              );
                            }}
                            className="text-[11px] font-medium text-slate-500 hover:text-slate-800 inline-flex items-center gap-1 whitespace-nowrap"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Reset Preset</span>
                          </button>
                        )}

                        {otherCompanies.length > 0 && !isSelf && (
                          <div className="relative" ref={copyMenuRef}>
                            <button
                              type="button"
                              onClick={() => setShowCopyMenu((v) => !v)}
                              className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1.5 whitespace-nowrap"
                            >
                              <Copy className="w-3.5 h-3.5" />
                              <span>Salin izin dari company lain</span>
                            </button>

                            {showCopyMenu && (
                              <div className="absolute right-0 top-full mt-1.5 w-64 bg-white border border-slate-200 rounded-lg shadow-lg p-1.5 z-20 text-xs">
                                <div className="px-2.5 py-1 text-[10px] font-semibold uppercase text-slate-400">
                                  Pilih Company Sumber
                                </div>
                                {otherCompanies.map((src) => {
                                  const srcAssign =
                                    companyMatrixDrafts[selectedUser.id]?.[src.id];
                                  return (
                                    <button
                                      key={src.id}
                                      type="button"
                                      onClick={() => handleCopyFromCompany(src.id)}
                                      className="w-full text-left px-2.5 py-2 rounded hover:bg-slate-100 flex items-center justify-between gap-2"
                                    >
                                      <div>
                                        <div className="font-semibold text-slate-800">
                                          {src.code} · {src.shortName}
                                        </div>
                                        <div className="text-[10px] text-slate-500">
                                          {srcAssign?.isActive
                                            ? `${srcAssign.allowedModules.length} modul aktif`
                                            : 'Menggunakan preset role'}
                                        </div>
                                      </div>
                                      <Copy className="w-3 h-3 text-emerald-600 shrink-0" />
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {!currentAssign.isActive && !isSelf && (
                      <div className="px-4 py-2.5 bg-amber-50/70 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
                        <span>
                          User ini belum memiliki akses aktif ke <strong>{currentCompany.shortName}</strong>. Aktifkan di atas atau salin izin dari perusahaan lain.
                        </span>
                        <button
                          type="button"
                          onClick={() => updateCurrentCompanyAssignment({ isActive: true })}
                          className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold text-[11px] hover:bg-emerald-700 whitespace-nowrap"
                        >
                          Aktifkan {currentCompany.code}
                        </button>
                      </div>
                    )}

                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                            <th className="py-2.5 px-4">Modul</th>
                            <th className="py-2.5 px-3 text-center w-20">Status</th>
                            {GRANULAR_COLUMNS.map((col) => (
                              <th
                                key={col.key}
                                className="py-2.5 px-3 text-center w-16 whitespace-nowrap"
                              >
                                {col.label}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 bg-white">
                          {MATRIX_MODULES_ORDER.map((mod) => {
                            const disabledForTrading =
                              Boolean(isTradingCompany) && Boolean(mod.manufacturingOnly);
                            const modEnabled =
                              !disabledForTrading &&
                              (isEffectiveAdmin ||
                                currentAssign.allowedModules.includes(mod.key));
                            const currentModActions =
                              currentAssign.allowedActions?.[mod.key] || [];
                            const displayName = appLabels[mod.key] || mod.defaultLabel;
                            const isRowLocked =
                              isSelf || isEffectiveAdmin || disabledForTrading || !currentAssign.isActive;

                            return (
                              <tr
                                key={mod.key}
                                className={
                                  disabledForTrading
                                    ? 'opacity-45 bg-slate-50/40'
                                    : 'hover:bg-slate-50/70'
                                }
                              >
                                <td className="py-2.5 px-4 font-medium text-slate-800 whitespace-nowrap">
                                  <span>{displayName}</span>
                                  {disabledForTrading && (
                                    <span className="ml-2 text-[10px] text-slate-400">
                                      (Khusus Manufaktur)
                                    </span>
                                  )}
                                </td>

                                <td className="py-2.5 px-3 text-center">
                                  <div className="inline-flex justify-center">
                                    <ToggleSwitch
                                      checked={modEnabled}
                                      disabled={isRowLocked}
                                      ariaLabel={`Status modul ${displayName}`}
                                      onChange={(next) =>
                                        handleToggleModuleStatus(mod.key, next)
                                      }
                                    />
                                  </div>
                                </td>

                                {GRANULAR_COLUMNS.map((col) => {
                                  const bucketKeys =
                                    MODULE_GRANULAR_MAP[mod.key]?.[col.key] || [];
                                  if (bucketKeys.length === 0) {
                                    return (
                                      <td
                                        key={col.key}
                                        className="py-2.5 px-3 text-center text-slate-300 select-none"
                                      >
                                        —
                                      </td>
                                    );
                                  }

                                  const checked =
                                    !disabledForTrading &&
                                    (isEffectiveAdmin ||
                                      (modEnabled &&
                                        bucketKeys.some((k) =>
                                          currentModActions.includes(k)
                                        )));

                                  return (
                                    <td key={col.key} className="py-2.5 px-3 text-center">
                                      <div className="inline-flex justify-center">
                                        <MatrixCheckbox
                                          checked={checked}
                                          disabled={isRowLocked}
                                          ariaLabel={`${col.label} ${displayName}`}
                                          onChange={() =>
                                            handleToggleGranularBucket(mod.key, col.key)
                                          }
                                        />
                                      </div>
                                    </td>
                                  );
                                })}
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}

            {inlineNotice && (
              <div className="px-3.5 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                {inlineNotice}
              </div>
            )}

            {/* FOOTER AKSI */}
            <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {!isSelf && (
                  confirmDeleteUserId === selectedUser.id ? (
                    <div className="flex items-center gap-1.5 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5 text-xs">
                      <span className="text-rose-800 font-medium">Hapus akun?</span>
                      <button
                        type="button"
                        disabled={isRowBusy}
                        onClick={async () => {
                          await onDeleteCompanyUser(selectedUser.id);
                          setConfirmDeleteUserId(null);
                        }}
                        className="px-2 py-0.5 bg-rose-700 text-white rounded text-[11px] font-semibold"
                      >
                        Ya
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteUserId(null)}
                        className="px-2 py-0.5 bg-white border border-slate-300 text-slate-700 rounded text-[11px]"
                      >
                        Batal
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteUserId(selectedUser.id)}
                      className="px-2.5 py-1.5 text-xs text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Hapus Akun</span>
                    </button>
                  )
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {!isSelf && (
                  <button
                    type="button"
                    disabled={isRowBusy || selectedUser.approvalStatus === 'rejected'}
                    onClick={handleLockAccess}
                    className="px-3.5 py-2 text-xs font-semibold border border-slate-300 bg-slate-50 hover:bg-rose-50 hover:border-rose-300 hover:text-rose-700 text-slate-700 rounded-lg inline-flex items-center gap-1.5 disabled:opacity-45 whitespace-nowrap transition-colors"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Kunci Akses</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={
                    isRowBusy ||
                    isSavingSelfProfile ||
                    (!isSelf && !canSaveSelectedUser)
                  }
                  onClick={handleSaveAllChanges}
                  className="px-4 py-2 text-xs font-semibold text-white rounded-lg inline-flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap transition-opacity hover:opacity-95"
                  style={{ backgroundColor: accentColor || '#16A34A' }}
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>
                    {isRowBusy || isSavingSelfProfile
                      ? 'Menyimpan...'
                      : selectedUser.approvalStatus === 'pending' &&
                          stagedApprovalStatus !== 'rejected'
                        ? 'Setujui & Simpan Akses'
                        : 'Simpan Perubahan Akses'}
                  </span>
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="py-12 text-center space-y-3">
            <UserPlus className="w-8 h-8 text-slate-400 mx-auto" />
            <div className="text-sm font-semibold text-slate-800">
              Pilih atau Tambah Akun Tim
            </div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Akun karyawan yang mendaftar melalui halaman login akan muncul di daftar sebelah kiri untuk persetujuan dan pengaturan matriks akses multi-company.
            </p>
            <button
              type="button"
              onClick={onOpenNewMemberForm}
              className="px-3.5 py-2 text-xs font-semibold text-white rounded-lg inline-flex items-center gap-1.5"
              style={{ backgroundColor: accentColor || '#16A34A' }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Akun</span>
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
