import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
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
import { CompanyMatrixRow, CompanyProfile, RegisteredCompanyUser } from '../../types/erp';
import type { SettingsSubMenu, UserCompanyAssignmentDraft } from './OdooSettingsView';
import { OdooSearchBar, OdooSearchEmptyState } from './OdooSearchBar';
import { SkeletonCards } from '../ui/Skeleton';
import { useI18n } from '../../lib/i18n';
import {
  deepEqualSettings,
  useRegisterSettingsSection,
  useSettingsSave,
} from './SettingsSaveContext';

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

const GRANULAR_COLUMNS: Array<{ key: GranularColumnKey; labelKey: string }> = [
  { key: 'view', labelKey: 'access.col.view' },
  { key: 'create', labelKey: 'access.col.create' },
  { key: 'edit', labelKey: 'access.col.edit' },
  { key: 'delete', labelKey: 'access.col.delete' },
  { key: 'approve', labelKey: 'access.col.approve' },
];

const MATRIX_MODULES_ORDER: Array<{
  key: string;
  labelKey: string;
  manufacturingOnly?: boolean;
}> = [
  { key: 'dashboard', labelKey: 'access.mod.dashboard' },
  { key: 'sales', labelKey: 'access.mod.sales' },
  { key: 'inventory', labelKey: 'access.mod.inventory' },
  { key: 'manufacturing', labelKey: 'access.mod.manufacturing', manufacturingOnly: true },
  { key: 'invoicing', labelKey: 'access.mod.invoicing' },
  { key: 'expenses', labelKey: 'access.mod.expenses' },
  { key: 'contacts', labelKey: 'access.mod.contacts' },
  { key: 'purchase', labelKey: 'access.mod.purchase' },
  { key: 'quality', labelKey: 'access.mod.quality', manufacturingOnly: true },
  { key: 'repair', labelKey: 'access.mod.repair' },
  { key: 'shopfloor', labelKey: 'access.mod.shopfloor', manufacturingOnly: true },
  { key: 'settings', labelKey: 'access.mod.settings' },
];

/**
 * Lossless mapping from the 5 high-level granular matrix columns
 * (Lihat, Tambah, Edit, Hapus, Approve) to the real backend action keys
 * enforced by `requirePermission` / `MODULE_ACTION_CATALOG`.
 */
const MODULE_GRANULAR_MAP: Record<string, ModuleColumnActionMap> = {
  dashboard: {
    view: ['view'],
    create: [],
    edit: [],
    delete: [],
    approve: [],
  },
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
  expenses: {
    view: ['view_own'],
    create: ['create', 'create_report', 'submit'],
    edit: ['configure'],
    delete: [],
    approve: ['approve_team'],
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
  repair: {
    view: ['view'],
    create: ['create', 'create_quotation'],
    edit: ['configure'],
    delete: ['cancel'],
    approve: ['confirm', 'start', 'end'],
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

function isDashboardAllowedInMatrix(
  allowedModules: string[] | undefined,
  allowedActions: Record<string, string[]> | undefined
): boolean {
  const hasExplicit =
    allowedActions !== undefined &&
    allowedActions !== null &&
    Object.prototype.hasOwnProperty.call(allowedActions, 'dashboard');
  if (hasExplicit) {
    return (
      Boolean(allowedModules?.includes('dashboard')) &&
      (allowedActions.dashboard || []).includes('view')
    );
  }
  return true;
}

function isModuleEnabledInMatrix(
  mod: { key: string; manufacturingOnly?: boolean },
  assign: UserCompanyAssignmentDraft | null,
  isTradingCo: boolean,
  isEffAdmin: boolean
): boolean {
  if (isTradingCo && mod.manufacturingOnly) return false;
  if (isEffAdmin) return true;
  if (!assign) return false;
  if (mod.key === 'dashboard') {
    return isDashboardAllowedInMatrix(assign.allowedModules, assign.allowedActions);
  }
  return Boolean(assign.allowedModules?.includes(mod.key));
}

const DEPARTMENT_LABEL_KEYS: Record<string, string> = {
  'Sales & Maklon': 'access.dept.sales',
  'Purchasing & Vendor': 'access.dept.purchasing',
  'Produksi & Shop Floor': 'access.dept.production',
  'Produksi (Leader)': 'access.dept.productionLead',
  'Quality Control / QA': 'access.dept.qc',
  'Gudang Fisik SHI': 'access.dept.warehouse',
  'Keuangan & Pajak': 'access.dept.finance',
  Operasional: 'access.dept.operations',
  Administrator: 'access.dept.admin',
  'Menunggu Penempatan': 'access.dept.unassigned',
};

const ROLE_LABEL_KEYS: Record<string, string> = {
  sales: 'access.role.sales',
  purchasing: 'access.role.purchasing',
  manufacturing: 'access.role.manufacturing',
  production_leader: 'access.role.production_leader',
  qc: 'access.role.qc',
  warehouse: 'access.role.warehouse',
  accounting: 'access.role.accounting',
  staff: 'access.role.staff',
  admin: 'access.role.admin',
};

const STANDARD_DEPARTMENTS = Object.keys(DEPARTMENT_LABEL_KEYS);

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
  userCompanyMatrix?: CompanyMatrixRow[];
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
    },
    options?: { silent?: boolean }
  ) => Promise<void>;
  onUpdateUserCompanies?: (
    userId: number,
    assignments: UserCompanyAssignmentDraft[],
    options?: { silent?: boolean }
  ) => Promise<void>;
  onDeleteCompanyUser: (userId: number) => Promise<void>;
  onOpenNewMemberForm: () => void;
  onChangeSubMenu: (sub: SettingsSubMenu) => void;
}

export function UserAccessManagementPanel({
  currentUserId,
  currentDisplayName,
  onChangeCurrentDisplayName,
  registeredUsers,
  userCompanyMatrix = [],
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
  const { t } = useI18n();
  const settingsSave = useSettingsSave();
  const getDeptLabel = (dept: string) =>
    DEPARTMENT_LABEL_KEYS[dept] ? t(DEPARTMENT_LABEL_KEYS[dept]) : dept;
  const getRoleLabel = (roleKey: string, fallback?: string) =>
    ROLE_LABEL_KEYS[roleKey] ? t(ROLE_LABEL_KEYS[roleKey]) : fallback || roleKey;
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
      const rawRoleLabel = (jobDeskPresets[u.role]?.label || u.role || '').toLowerCase();
      const trRoleLabel = getRoleLabel(u.role, jobDeskPresets[u.role]?.label).toLowerCase();
      const dept = (u.department || '').toLowerCase();
      const trDept = getDeptLabel(u.department || '').toLowerCase();
      return (
        name.includes(q) ||
        email.includes(q) ||
        rawRoleLabel.includes(q) ||
        trRoleLabel.includes(q) ||
        dept.includes(q) ||
        trDept.includes(q)
      );
    });
  }, [sortedUsers, searchQuery, jobDeskPresets, t]);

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
    if (moduleKey === 'dashboard') {
      nextActions.dashboard = enabled ? ['view'] : [];
    } else if (enabled && (!nextActions[moduleKey] || nextActions[moduleKey].length === 0)) {
      const presetActs = getDefaultActionsForRole(
        currentAssign.role,
        Boolean(isTradingCompany)
      )[moduleKey];
      const viewKeys = MODULE_GRANULAR_MAP[moduleKey]?.view || ['view'];
      nextActions[moduleKey] =
        presetActs && presetActs.length > 0 ? [...presetActs] : [...viewKeys];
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

    if (moduleKey === 'dashboard') {
      const currentlyOn = isDashboardAllowedInMatrix(
        currentAssign.allowedModules,
        currentAssign.allowedActions
      );
      const nextOn = !currentlyOn;
      const nextMods = nextOn
        ? Array.from(new Set([...currentAssign.allowedModules, 'dashboard']))
        : currentAssign.allowedModules.filter((m) => m !== 'dashboard');
      updateCurrentCompanyAssignment({
        isActive: true,
        allowedModules: nextMods,
        allowedActions: {
          ...(currentAssign.allowedActions || {}),
          dashboard: nextOn ? ['view'] : [],
        },
      });
      return;
    }

    const isExpensesApprove = moduleKey === 'expenses' && colKey === 'approve';
    const effectiveBucketKeys = isExpensesApprove
      ? ['approve_team', 'approve_all']
      : bucketKeys;
    const viewKeys = MODULE_GRANULAR_MAP[moduleKey]?.view || ['view'];

    const modEnabled = currentAssign.allowedModules.includes(moduleKey);
    const currentModActs = currentAssign.allowedActions?.[moduleKey] || [];
    const isChecked =
      modEnabled && effectiveBucketKeys.some((k) => currentModActs.includes(k));

    let nextModActs: string[];
    if (isChecked) {
      nextModActs = currentModActs.filter((k) => !effectiveBucketKeys.includes(k));
    } else {
      nextModActs = Array.from(new Set([...currentModActs, ...bucketKeys, ...viewKeys]));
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

  const handleExpenseApproverLevelChange = (level: 'none' | 'team' | 'all') => {
    if (!selectedUser || !currentAssign || isEffectiveAdmin) return;
    const modEnabled = currentAssign.allowedModules.includes('expenses');
    const currentModActs = currentAssign.allowedActions?.expenses || [];
    const stripped = currentModActs.filter(
      (k) => k !== 'approve_team' && k !== 'approve_all'
    );
    let nextModActs: string[];
    if (level === 'team') {
      nextModActs = Array.from(new Set([...stripped, 'view_own', 'approve_team']));
    } else if (level === 'all') {
      nextModActs = Array.from(new Set([...stripped, 'view_own', 'approve_all']));
    } else {
      nextModActs = stripped;
    }
    const nextMods =
      !modEnabled && level !== 'none'
        ? Array.from(new Set([...currentAssign.allowedModules, 'expenses']))
        : currentAssign.allowedModules;
    updateCurrentCompanyAssignment({
      isActive: true,
      allowedModules: nextMods,
      allowedActions: {
        ...(currentAssign.allowedActions || {}),
        expenses: nextModActs,
      },
    });
  };

  const handleToggleExpenseAccountant = (enabled: boolean) => {
    if (!selectedUser || !currentAssign || isEffectiveAdmin) return;
    const modEnabled = currentAssign.allowedModules.includes('expenses');
    const currentModActs = currentAssign.allowedActions?.expenses || [];
    let nextModActs: string[];
    if (enabled) {
      nextModActs = Array.from(
        new Set([
          ...currentModActs.filter((k) => k !== 'approve_team'),
          'view_own',
          'approve_all',
          'post',
          'pay',
        ])
      );
    } else {
      nextModActs = currentModActs.filter((k) => k !== 'post' && k !== 'pay');
    }
    const nextMods =
      !modEnabled && enabled
        ? Array.from(new Set([...currentAssign.allowedModules, 'expenses']))
        : currentAssign.allowedModules;
    updateCurrentCompanyAssignment({
      isActive: true,
      allowedModules: nextMods,
      allowedActions: {
        ...(currentAssign.allowedActions || {}),
        expenses: nextModActs,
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
      t('access.matrix.copiedNotice', { code: sourceCo.code, name: sourceCo.shortName })
    );
  };

  const handleSaveAllChanges = async () => {
    if (!selectedUser || !userDraft) return;
    setSavingAllForUserId(selectedUser.id);
    setInlineNotice(null);
    try {
      if (isSelf) {
        // Note: displayName is owned and saved once by the companySettings section via PUT /api/settings
        if (onUpdateUserCompanies && allCompanies.length > 0) {
          const perUser = companyMatrixDrafts[selectedUser.id] || {};
          const assignments = allCompanies
            .map((c) => perUser[c.id])
            .filter((item): item is UserCompanyAssignmentDraft => Boolean(item));
          if (assignments.some((a) => a.isActive)) {
            await onUpdateUserCompanies(selectedUser.id, assignments, { silent: true });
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

      await onUpdateUserAccess(
        selectedUser.id,
        {
          approvalStatus: nextStatus,
          role: resolvedRole,
          department: resolvedDept,
          allowedModules: nextStatus === 'approved' ? effectiveGlobalModules : [],
        },
        { silent: true }
      );

      if (
        nextStatus === 'approved' &&
        onUpdateUserCompanies &&
        assignments.length > 0 &&
        assignments.some((a) => a.isActive)
      ) {
        await onUpdateUserCompanies(selectedUser.id, assignments, { silent: true });
      }
      setInlineNotice(t('access.notice.saved'));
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
      setInlineNotice(t('access.notice.locked'));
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

  const selectedUserBaseline = useMemo(() => {
    if (!selectedUser) return null;
    const baseApproval: 'approved' | 'pending' | 'rejected' =
      selectedUser.approvalStatus === 'approved' || selectedUser.approvalStatus === 'rejected'
        ? selectedUser.approvalStatus
        : 'pending';
    const baseUserDraft = {
      role: selectedUser.role || 'staff',
      department: selectedUser.department || 'Menunggu Penempatan',
      allowedModules: Array.isArray(selectedUser.allowedModules)
        ? [...selectedUser.allowedModules]
        : [],
    };
    const baseMatrix: Record<number, UserCompanyAssignmentDraft> = {};
    for (const c of allCompanies) {
      const match = userCompanyMatrix.find(
        (r) => r.userId === selectedUser.id && r.companyId === c.id
      );
      const isTradingCo = c.companyRole === 'trading';
      if (match) {
        const existingActions =
          match.allowedActions && Object.keys(match.allowedActions).length > 0
            ? match.allowedActions
            : getDefaultActionsForRole(match.role || 'staff', isTradingCo);
        baseMatrix[c.id] = {
          companyId: c.id,
          isActive: match.isActive,
          role: match.role || 'staff',
          department: match.department || 'Operasional',
          approvalLevel: match.approvalLevel ?? 1,
          allowedModules: [...(match.allowedModules || [])],
          allowedActions: existingActions,
          canCrossCompanyFinance: Boolean(match.canCrossCompanyFinance),
          isDefault: Boolean(match.isDefault),
        };
      } else {
        const fallbackRole = selectedUser.role || 'staff';
        baseMatrix[c.id] = {
          companyId: c.id,
          isActive: false,
          role: fallbackRole,
          department: selectedUser.department || 'Operasional',
          approvalLevel: fallbackRole === 'admin' ? 9 : 1,
          allowedModules: isTradingCo
            ? (selectedUser.allowedModules || []).filter(
                (m) => !TRADING_EXCLUDED_MODULES.has(m)
              )
            : [...(selectedUser.allowedModules || [])],
          allowedActions: getDefaultActionsForRole(fallbackRole, isTradingCo),
          canCrossCompanyFinance: false,
          isDefault: false,
        };
      }
    }
    return {
      approvalStatus: baseApproval,
      userDraft: baseUserDraft,
      matrix: baseMatrix,
    };
  }, [selectedUser, allCompanies, userCompanyMatrix, getDefaultActionsForRole]);

  const isAccessMatrixDirty = useMemo(() => {
    if (!selectedUser || !selectedUserBaseline) return false;
    const currentMatrix = companyMatrixDrafts[selectedUser.id] ?? selectedUserBaseline.matrix;
    if (isSelf) {
      return !deepEqualSettings(currentMatrix, selectedUserBaseline.matrix);
    }
    const currentDraft = userDrafts[selectedUser.id] ?? selectedUserBaseline.userDraft;
    return !deepEqualSettings(
      {
        approvalStatus: stagedApprovalStatus,
        userDraft: currentDraft,
        matrix: currentMatrix,
      },
      selectedUserBaseline
    );
  }, [
    selectedUser,
    selectedUserBaseline,
    companyMatrixDrafts,
    userDrafts,
    stagedApprovalStatus,
    isSelf,
  ]);

  const accessSaveButtonLabel =
    selectedUser &&
    !isSelf &&
    selectedUser.approvalStatus === 'pending' &&
    stagedApprovalStatus !== 'rejected'
      ? t('access.footer.approveAndSave')
      : undefined;

  useRegisterSettingsSection(
    selectedUser
      ? {
          id: 'accessMatrix',
          label: t('settings.save.secAccessMatrix'),
          subMenus: ['users'],
          isDirty: isAccessMatrixDirty,
          saveButtonLabel: accessSaveButtonLabel,
          save: async () => {
            if (!isSelf && !canSaveSelectedUser) {
              throw new Error(t('settings.save.errAccessInvalid'));
            }
            await handleSaveAllChanges();
          },
          discard: () => {
            if (!selectedUserBaseline) return;
            setStatusDraftByUser((prev) => ({
              ...prev,
              [selectedUser.id]: selectedUserBaseline.approvalStatus,
            }));
            setUserDrafts((prev) => ({
              ...prev,
              [selectedUser.id]: selectedUserBaseline.userDraft,
            }));
            setCompanyMatrixDrafts((prev) => ({
              ...prev,
              [selectedUser.id]: selectedUserBaseline.matrix,
            }));
            setInlineNotice(null);
          },
        }
      : null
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
            {t('access.list.title', { count: registeredUsers.length })}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {t('access.list.subtitle')}
          </p>
        </div>

        <OdooSearchBar
          search={searchQuery}
          onSearchChange={setSearchQuery}
          placeholder={t('access.list.searchPlaceholder')}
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
                ? t('access.role.primaryAdmin')
                : getRoleLabel(u.role, jobDeskPresets[u.role]?.label) || t('access.role.staffFallback');

            const userMatrix = companyMatrixDrafts[u.id] || {};
            const selectedCoForBadge =
              u.id === selectedUser?.id ? currentCompany : null;
            const assignForBadge =
              selectedCoForBadge ? userMatrix[selectedCoForBadge.id] ?? null : null;
            const isTradingForBadge = selectedCoForBadge?.companyRole === 'trading';
            const isEffAdminForBadge =
              (assignForBadge?.isActive ? assignForBadge.role : u.role) === 'admin';
            const activeModsCount = MATRIX_MODULES_ORDER.filter((mod) =>
              isModuleEnabledInMatrix(
                mod,
                assignForBadge,
                Boolean(isTradingForBadge),
                isEffAdminForBadge
              )
            ).length;

            const isPending = u.approvalStatus === 'pending';
            const isRejected = u.approvalStatus === 'rejected';

            return (
              <button
                key={u.id}
                type="button"
                onClick={() => {
                  if (u.id === selectedUser?.id) return;
                  if (settingsSave) {
                    settingsSave.requestLeaveGuard(() => setSelectedUserId(u.id), ['accessMatrix']);
                  } else {
                    setSelectedUserId(u.id);
                  }
                }}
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
                      {t('access.status.pending')}
                    </span>
                  ) : isRejected ? (
                    <span className="shrink-0 px-2 py-0.5 rounded text-[10px] font-semibold bg-rose-100 text-rose-800 whitespace-nowrap">
                      {t('access.status.locked')}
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
                        ? t('access.status.activeModules', { count: activeModsCount })
                        : t('access.status.active')}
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
                  ? t('access.list.emptyNone')
                  : t('access.list.emptyNoMatch')
              }
              onReset={() => setSearchQuery('')}
              resetLabel={t('access.list.resetSearch')}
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
                        placeholder={t('access.profile.namePlaceholder')}
                        className="text-sm font-bold text-slate-900 bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1 max-w-xs focus:outline-none focus:border-emerald-500"
                      />
                      <span className="text-[11px] font-medium text-emerald-700 whitespace-nowrap">
                        {t('access.profile.yourAccountAdmin')}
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
                        ? t('access.status.verified')
                        : stagedApprovalStatus === 'pending'
                          ? t('access.status.pendingApproval')
                          : t('access.status.accessLocked')}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-slate-600">{t('common.status')}</span>
                  <ToggleSwitch
                    checked={stagedApprovalStatus === 'approved'}
                    disabled={isSelf || isRowBusy}
                    ariaLabel={t('access.profile.activeAria')}
                    onChange={(checked) => {
                      setStatusDraftByUser((prev) => ({
                        ...prev,
                        [selectedUser.id]: checked ? 'approved' : 'rejected',
                      }));
                      setInlineNotice(
                        checked
                          ? t('access.profile.draftEnabled')
                          : t('access.profile.draftDisabled')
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
                  <span>{t('access.profile.addAccount')}</span>
                </button>
              </div>
            </div>

            {/* DROPDOWN JOB DESK / ROLE & DEPARTEMEN */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs [&>*]:min-w-0">
              <div className="flex items-center gap-3">
                <label className="text-slate-500 font-medium whitespace-nowrap w-24 shrink-0">
                  {t('access.form.roleLabel')}
                </label>
                <select
                  value={effectiveRole}
                  disabled={isSelf}
                  onChange={(e) => handleRoleChange(e.target.value)}
                  className="flex-1 min-w-0 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-medium text-slate-900 focus:outline-none focus:border-emerald-500 disabled:opacity-60"
                >
                  {Object.entries(jobDeskPresets).map(([roleKey, info]) => (
                    <option key={roleKey} value={roleKey}>
                      {getRoleLabel(roleKey, info.label)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-3">
                <label className="text-slate-500 font-medium whitespace-nowrap w-24 shrink-0">
                  {t('access.form.deptLabel')}
                </label>
                {customDeptEditing ? (
                  <div className="flex items-center gap-1.5 flex-1 min-w-0">
                    <input
                      type="text"
                      value={effectiveDepartment}
                      onChange={(e) => handleDepartmentChange(e.target.value)}
                      placeholder={t('access.form.deptPlaceholder')}
                      className="flex-1 min-w-0 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-500"
                    />
                    <button
                      type="button"
                      onClick={() => setCustomDeptEditing(false)}
                      className="p-2 border border-slate-200 rounded-lg text-slate-500 hover:text-slate-800"
                      title={t('access.form.deptBackTitle')}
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
                        {getDeptLabel(dept)}
                      </option>
                    ))}
                    <option value="__custom__">{t('access.form.deptCustomOption')}</option>
                  </select>
                )}
              </div>
            </div>

            {/* BAGIAN 1: HAK AKSES MULTI-COMPANY */}
            {allCompanies.length > 0 && (
              <div className="space-y-3 pt-1">
                <div>
                  <h4 className="text-[13px] font-bold text-slate-900">
                    {t('access.company.sectionTitle')}
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {t('access.company.sectionDesc')}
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
                              ? t('access.company.defaultTitle')
                              : isCoActive
                                ? t('access.company.setDefaultTitle')
                                : t('access.company.enableForDefaultTitle')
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
                            {isDefault ? t('access.company.tagDefault') : ''}
                            {!isCoActive ? t('access.company.tagInactive') : ''}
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
                            t('access.company.draftActivated', { name: targetCo.shortName })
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
                      <span>{t('access.company.addButton')}</span>
                    </button>

                    {showAddCompanyMenu && inactiveCompaniesForUser.length > 0 && (
                      <div className="absolute left-0 top-full mt-1 w-60 bg-white border border-slate-200 rounded-lg shadow-lg p-1.5 z-20 space-y-1 text-xs">
                        <div className="px-2 py-1 text-[10px] font-semibold uppercase text-slate-400">
                          {t('access.company.menuHeader')}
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
                            {t('access.company.createInGeneral')}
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
                        <span>{t('access.company.activeIn', { name: currentCompany.shortName })}</span>
                      </label>

                      {currentAssign.isActive && (
                        <>
                          <label className="inline-flex items-center gap-1.5 text-slate-700">
                            <span className="text-slate-500">{t('access.company.approvalLevel')}</span>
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
                              <option value={0}>{t('access.company.level0')}</option>
                              <option value={1}>{t('access.company.level1')}</option>
                              <option value={2}>{t('access.company.level2')}</option>
                              <option value={3}>{t('access.company.level3')}</option>
                              <option value={9}>{t('access.company.level9')}</option>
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
                            <span>{t('access.company.crossFinance')}</span>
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
                        {t('access.company.makeDefault')}
                      </button>
                    )}
                  </div>
                )}

                {/* BAGIAN 2: MATRIKS MODUL & AKSI GRANULAR */}
                {currentCompany && currentAssign && (
                  <div className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50/40">
                    <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-white">
                      <h4 className="text-[13px] font-bold text-slate-900">
                        {t('access.matrix.sectionTitle', { name: currentCompany.shortName })}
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
                                t('access.matrix.resetNotice', { code: currentCompany.code })
                              );
                            }}
                            className="text-[11px] font-medium text-slate-500 hover:text-slate-800 inline-flex items-center gap-1 whitespace-nowrap"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>{t('access.matrix.resetPreset')}</span>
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
                              <span>{t('access.matrix.copyFromOther')}</span>
                            </button>

                            {showCopyMenu && (
                              <div className="absolute right-0 top-full mt-1.5 w-64 bg-white border border-slate-200 rounded-lg shadow-lg p-1.5 z-20 text-xs">
                                <div className="px-2.5 py-1 text-[10px] font-semibold uppercase text-slate-400">
                                  {t('access.matrix.selectSource')}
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
                                            ? t('access.matrix.activeModCount', { count: srcAssign.allowedModules.length })
                                            : t('access.matrix.usingPreset')}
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
                          {t('access.matrix.inactiveBanner', { name: currentCompany.shortName })}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateCurrentCompanyAssignment({ isActive: true })}
                          className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold text-[11px] hover:bg-emerald-700 whitespace-nowrap"
                        >
                          {t('access.matrix.enableCode', { code: currentCompany.code })}
                        </button>
                      </div>
                    )}

                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                            <th className="py-2.5 px-4">{t('access.matrix.colModule')}</th>
                            <th className="py-2.5 px-3 text-center w-20">{t('common.status')}</th>
                            {GRANULAR_COLUMNS.map((col) => (
                              <th
                                key={col.key}
                                className="py-2.5 px-3 text-center w-16 whitespace-nowrap"
                              >
                                {t(col.labelKey)}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 bg-white">
                          {MATRIX_MODULES_ORDER.map((mod) => {
                            const disabledForTrading =
                              Boolean(isTradingCompany) && Boolean(mod.manufacturingOnly);
                            const modEnabled = isModuleEnabledInMatrix(
                              mod,
                              currentAssign,
                              Boolean(isTradingCompany),
                              isEffectiveAdmin
                            );
                            const currentModActions =
                              currentAssign.allowedActions?.[mod.key] || [];
                            const displayName = t(mod.labelKey) || appLabels[mod.key] || mod.key;
                            const isRowLocked =
                              isSelf || isEffectiveAdmin || disabledForTrading || !currentAssign.isActive;
                            const isSettingsRow = mod.key === 'settings';
                            const isDashboardRow = mod.key === 'dashboard';

                            const isExpensesRow = mod.key === 'expenses';
                            const expenseApproverLevel: 'none' | 'team' | 'all' =
                              isEffectiveAdmin
                                ? 'all'
                                : modEnabled && currentModActions.includes('approve_all')
                                  ? 'all'
                                  : modEnabled && currentModActions.includes('approve_team')
                                    ? 'team'
                                    : 'none';
                            const expenseAccountantEnabled =
                              isEffectiveAdmin ||
                              (modEnabled &&
                                currentModActions.includes('post') &&
                                currentModActions.includes('pay'));

                            return (
                              <Fragment key={mod.key}>
                                <tr
                                  className={
                                    disabledForTrading
                                      ? 'opacity-45 bg-slate-50/40'
                                      : 'hover:bg-slate-50/70'
                                  }
                                >
                                  <td className="py-2.5 px-4 font-medium text-slate-800 whitespace-nowrap">
                                    <div>
                                      <span>{displayName}</span>
                                      {disabledForTrading && (
                                        <span className="ml-2 text-[10px] text-slate-400">
                                          {t('access.matrix.mfgOnlyTag')}
                                        </span>
                                      )}
                                    </div>
                                    {isSettingsRow && (
                                      <div className="mt-0.5 text-[10px] font-normal text-slate-400 whitespace-normal max-w-[260px]">
                                        {t('access.settings.personalHint')}
                                      </div>
                                    )}
                                  </td>

                                  <td className="py-2.5 px-3 text-center">
                                    <div className="inline-flex justify-center">
                                      <ToggleSwitch
                                        checked={modEnabled}
                                        disabled={isRowLocked}
                                        ariaLabel={t('access.matrix.moduleStatusAria', { name: displayName })}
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

                                    const isExpensesApprove =
                                      isExpensesRow && col.key === 'approve';
                                    const checked =
                                      !disabledForTrading &&
                                      (isEffectiveAdmin ||
                                        (isDashboardRow
                                          ? modEnabled
                                          : modEnabled &&
                                            (bucketKeys.some((k) =>
                                              currentModActions.includes(k)
                                            ) ||
                                              (isExpensesApprove &&
                                                currentModActions.includes('approve_all')))));

                                    return (
                                      <td key={col.key} className="py-2.5 px-3 text-center">
                                        <div className="inline-flex justify-center">
                                          <MatrixCheckbox
                                            checked={checked}
                                            disabled={isRowLocked}
                                            ariaLabel={`${t(col.labelKey)} ${displayName}`}
                                            onChange={() =>
                                              handleToggleGranularBucket(mod.key, col.key)
                                            }
                                          />
                                        </div>
                                      </td>
                                    );
                                  })}
                                </tr>

                                {isExpensesRow && (
                                  <tr className="bg-slate-50/75 dark:bg-slate-900/40">
                                    <td
                                      colSpan={2 + GRANULAR_COLUMNS.length}
                                      className="px-4 py-2 pl-7 text-[11px] text-slate-600 dark:text-slate-300"
                                    >
                                      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                                        <label className="inline-flex items-center gap-2 whitespace-nowrap">
                                          <span className="font-medium text-slate-500 dark:text-slate-400">
                                            {t('access.expenses.approverLevel')}
                                          </span>
                                          <select
                                            value={expenseApproverLevel}
                                            disabled={isRowLocked}
                                            aria-label={t('access.expenses.approverLevel')}
                                            onChange={(e) =>
                                              handleExpenseApproverLevelChange(
                                                e.target.value as 'none' | 'team' | 'all'
                                              )
                                            }
                                            className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-medium text-slate-800 dark:text-slate-100 disabled:opacity-50"
                                          >
                                            <option value="none">
                                              {t('access.expenses.approverNone')}
                                            </option>
                                            <option value="team">
                                              {t('access.expenses.approverTeam')}
                                            </option>
                                            <option value="all">
                                              {t('access.expenses.approverAll')}
                                            </option>
                                          </select>
                                        </label>

                                        <div
                                          className="inline-flex items-center gap-2 whitespace-nowrap"
                                          title={t('access.expenses.accountantHint')}
                                        >
                                          <ToggleSwitch
                                            checked={expenseAccountantEnabled}
                                            disabled={isRowLocked}
                                            ariaLabel={t('access.expenses.accountantToggle')}
                                            onChange={handleToggleExpenseAccountant}
                                          />
                                          <span className="font-medium text-slate-700 dark:text-slate-200">
                                            {t('access.expenses.accountantToggle')}
                                          </span>
                                          <span className="text-[10px] text-slate-400 hidden sm:inline">
                                            {t('access.expenses.accountantHint')}
                                          </span>
                                        </div>
                                      </div>
                                    </td>
                                  </tr>
                                )}
                              </Fragment>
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
                      <span className="text-rose-800 font-medium">{t('access.footer.deleteConfirm')}</span>
                      <button
                        type="button"
                        disabled={isRowBusy}
                        onClick={async () => {
                          await onDeleteCompanyUser(selectedUser.id);
                          setConfirmDeleteUserId(null);
                        }}
                        className="px-2 py-0.5 bg-rose-700 text-white rounded text-[11px] font-semibold"
                      >
                        {t('common.yes')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteUserId(null)}
                        className="px-2 py-0.5 bg-white border border-slate-300 text-slate-700 rounded text-[11px]"
                      >
                        {t('common.cancel')}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteUserId(selectedUser.id)}
                      className="px-2.5 py-1.5 text-xs text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{t('access.footer.deleteAccount')}</span>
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
                    <span>{t('access.footer.lockAccess')}</span>
                  </button>
                )}
              </div>
            </div>
          </>
        ) : (
          <div className="py-12 text-center space-y-3">
            <UserPlus className="w-8 h-8 text-slate-400 mx-auto" />
            <div className="text-sm font-semibold text-slate-800">
              {t('access.empty.title')}
            </div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {t('access.empty.desc')}
            </p>
            <button
              type="button"
              onClick={onOpenNewMemberForm}
              className="px-3.5 py-2 text-xs font-semibold text-white rounded-lg inline-flex items-center gap-1.5"
              style={{ backgroundColor: accentColor || '#16A34A' }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t('access.profile.addAccount')}</span>
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
