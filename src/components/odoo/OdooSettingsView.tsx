import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  FileText,
  Globe,
  Hash,
  Image as ImageIcon,
  Loader2,
  Palette,
  Play,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Upload,
  Users,
  Wrench,
} from 'lucide-react';
import {
  CompanyProfile,
  CompanySequence,
  ErpWorkspace,
  UserPreferences,
} from '../../types/erp';
import { IntegrityCheckReport } from './OdooExecutiveDashboard';
import { LandingPageOption, PersonalSettingsPanel } from './PersonalSettingsPanel';
import { DocumentPrintTemplatesPanel } from './DocumentPrintTemplatesPanel';
import { UserAccessManagementPanel } from './UserAccessManagementPanel';
import {
  getRepairPermissions,
  type RepairPricelistRow,
  type RepairSettingsPayload,
} from './repair/repairTypes';
import { useI18n } from '../../lib/i18n';
import { translateApiError } from '../../lib/apiErrors';
import { SkeletonTable } from '../ui/Skeleton';
import { OrbitLoadingPillDemo } from '../ui/OrbitLoadingPillDemo';
import {
  buildCompanyFaviconDataUrl,
  buildErpTabTitle,
  FaviconCompanyInput,
} from '../../lib/dynamicFavicon';
import {
  inspectLogoFile,
  LogoInspectionResult,
} from '../../lib/logoProcessor';
import { CompanyLogoImg } from '../ui/CompanyLogoImg';
import { LogoUploadProcessorModal } from './LogoUploadProcessorModal';
import {
  deepEqualSettings,
  SettingsSaveProvider,
  type SettingsSaveResult,
  useRegisterSettingsSection,
  useSettingsSave,
} from './SettingsSaveContext';

export type SettingsSubMenu =
  | 'general'
  | 'users'
  | 'appearance'
  | 'print_templates'
  | 'repair'
  | 'personal'
  | 'integrations';

export interface UserCompanyAssignmentDraft {
  companyId: number;
  isActive: boolean;
  role: string;
  department: string;
  approvalLevel: number;
  allowedModules: string[];
  allowedActions: Record<string, string[]>;
  canCrossCompanyFinance: boolean;
  isDefault: boolean;
}

interface OdooSettingsViewProps {
  data: ErpWorkspace;
  subMenu: SettingsSubMenu;
  busyId: string | null;
  isLoading?: boolean;
  onChangeSubMenu: (sub: SettingsSubMenu) => void;
  onToast?: (type: 'ok' | 'err', msg: string) => void;
  onSaveSettings: (
    payload: Record<string, unknown>,
    options?: { silent?: boolean }
  ) => Promise<void>;
  onCreateMember: (payload: {
    fullName: string;
    email: string;
    role: string;
    department: string;
    allowedModules: string[];
  }) => Promise<void>;
  onToggleMember: (memberId: number) => Promise<void>;
  onDeleteMember: (memberId: number) => Promise<void>;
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
  onDeleteCompanyUser: (userId: number) => Promise<void>;
  onCreateIntegration: (payload: {
    name: string;
    category: string;
    baseUrl: string;
    httpMethod: string;
    authType: string;
    envVarName?: string;
    customHeaderName?: string;
    customHeaderValue?: string;
    triggerEvent: string;
  }) => Promise<void>;
  onToggleIntegration: (id: number) => Promise<void>;
  onTestIntegration: (id: number) => Promise<{
    ok: boolean;
    statusCode: number;
    statusText: string;
  }>;
  onDeleteIntegration: (id: number) => Promise<void>;
  onCreateCompany?: (
    payload: {
      code: string;
      legalName: string;
      shortName: string;
      companyRole: 'trading' | 'manufacturer_maklon';
      npwp?: string;
      phone?: string;
      email?: string;
      address?: string;
      bpomFacilityCode?: string;
    },
    logoFile?: File | null
  ) => Promise<void>;
  onUpdateCompanyProfile?: (
    companyId: number,
    payload: Partial<CompanyProfile>,
    options?: { silent?: boolean }
  ) => Promise<void>;
  onUploadCompanyLogo?: (companyId: number, file: File) => Promise<void>;
  onClearCompanyLogo?: (companyId: number) => Promise<void>;
  onFetchLogoStorageStatus?: () => Promise<{ configured: boolean; bucket: string }>;
  onDeleteCompany?: (companyId: number) => Promise<void>;
  onUpdateUserCompanies?: (
    userId: number,
    assignments: UserCompanyAssignmentDraft[],
    options?: { silent?: boolean }
  ) => Promise<void>;
  onFetchCompanySequences?: () => Promise<CompanySequence[]>;
  onUpdateCompanySequence?: (
    sequenceId: number,
    payload: { prefix?: string; nextNumber?: number; padding?: number },
    options?: { silent?: boolean }
  ) => Promise<void>;
  onFetchIntegrityCheck?: () => Promise<IntegrityCheckReport>;
  onRepairIntegrityCheck?: () => Promise<{
    repaired: {
      residualsRepaired: number;
      generatedInvoiceJournals: number;
      generatedPaymentJournals: number;
      sosResynced: number;
    };
    report: IntegrityCheckReport;
  }>;
  userPreferences?: UserPreferences;
  availableLandingPages?: LandingPageOption[];
  onPreviewPersonalPreferences?: (draft: UserPreferences | null) => void;
  onSavePersonalPreferences?: (
    draft: UserPreferences,
    options?: { silent?: boolean }
  ) => Promise<void>;
  onResetPersonalPreferences?: () => Promise<void>;
  onFetchRepairSettings?: () => Promise<RepairSettingsPayload>;
  onSaveRepairSettings?: (payload: {
    repairRequireQc: boolean;
    repairDefaultSrcLocation: string;
    repairDefaultDestLocation: string;
    repairDefaultPartsLocation: string;
    repairDefaultRemovedLocation: string;
    repairDefaultRecycleLocation: string;
  }) => Promise<RepairSettingsPayload>;
  onFetchRepairPricelists?: () => Promise<RepairPricelistRow[]>;
  onCreateRepairPricelist?: (payload: {
    name: string;
    currencyCode: string;
    isActive: boolean;
  }) => Promise<RepairPricelistRow>;
  onUpdateRepairPricelist?: (
    id: number,
    payload: { name: string; currencyCode: string; isActive: boolean }
  ) => Promise<RepairPricelistRow>;
}

const THEME_PRESETS = [
  { hex: '#2E7D32', name: 'SHI Botanical Green (Default)' },
  { hex: '#66B82D', name: 'SHI Fresh Leaf' },
  { hex: '#017E84', name: 'Odoo Teal' },
  { hex: '#714B67', name: 'Odoo Plum' },
  { hex: '#1E293B', name: 'Slate Navy' },
  { hex: '#B45309', name: 'Amber Copper' },
];

const ALL_MODULES = [
  { key: 'sales', defaultLabel: 'Sales' },
  { key: 'invoicing', defaultLabel: 'Akuntansi' },
  { key: 'purchase', defaultLabel: 'Purchase' },
  { key: 'inventory', defaultLabel: 'Inventaris' },
  { key: 'manufacturing', defaultLabel: 'Manufaktur' },
  { key: 'quality', defaultLabel: 'Kualitas' },
  { key: 'repair', defaultLabel: 'Repair' },
  { key: 'shopfloor', defaultLabel: 'Shop Floor' },
  { key: 'expenses', defaultLabel: 'Biaya' },
  { key: 'contacts', defaultLabel: 'Kontak' },
];

const ACCESSIBLE_MODULES = [
  ...ALL_MODULES,
  { key: 'settings', defaultLabel: 'Pengaturan' },
];

const APPEARANCE_MODULES = [
  { key: 'dashboard', defaultLabel: 'Dashboard' },
  ...ALL_MODULES,
];

const CLIENT_ACTION_CATALOG: Record<
  string,
  Array<{ key: string; label: string }>
> = {
  dashboard: [{ key: 'view', label: 'Lihat Dashboard' }],
  sales: [
    { key: 'view', label: 'Lihat SO' },
    { key: 'create', label: 'Buat SO' },
    { key: 'edit', label: 'Edit SO' },
    { key: 'confirm', label: 'Konfirmasi SO' },
    { key: 'lock_unlock', label: 'Kunci/Buka SO' },
    { key: 'create_di', label: 'Buat DI' },
    { key: 'create_do', label: 'Buat SJ' },
    { key: 'validate_do', label: 'Validasi DO Cust' },
    { key: 'create_draft_invoice', label: 'Draft Faktur' },
    { key: 'cancel', label: 'Batal/Hapus SO' },
  ],
  purchase: [
    { key: 'view', label: 'Lihat PR/PO' },
    { key: 'create_pr', label: 'Buat PR' },
    { key: 'approve_pr', label: 'Approve PR' },
    { key: 'consolidate_pr', label: 'Konsolidasi PR' },
    { key: 'create_po', label: 'Buat PO' },
    { key: 'edit_po', label: 'Edit PO' },
    { key: 'confirm_po', label: 'Konfirmasi PO' },
    { key: 'receive', label: 'Terima PO' },
    { key: 'cancel', label: 'Batal PO' },
  ],
  inventory: [
    { key: 'view', label: 'Lihat Stok' },
    { key: 'receive', label: 'Terima Barang' },
    { key: 'qc_quarantine_move', label: 'Karantina QC' },
    { key: 'pick_component', label: 'Picking MO' },
    { key: 'receive_fg', label: 'Terima FG' },
    { key: 'validate_do', label: 'Validasi DO Gudang' },
    { key: 'adjust_stock', label: 'Adjust Stok' },
  ],
  manufacturing: [
    { key: 'view', label: 'Lihat MO' },
    { key: 'create_mo', label: 'Buat MO & BoM' },
    { key: 'produce', label: 'Produksi/Stage' },
    { key: 'complete_output', label: 'Catat Output' },
    { key: 'validate_mo', label: 'Validasi MO (Leader)' },
    { key: 'cancel_mo', label: 'Batal MO' },
  ],
  quality: [
    { key: 'view', label: 'Lihat QC' },
    { key: 'inspect_incoming', label: 'Inspeksi Datang' },
    { key: 'inspect_ipc', label: 'Inspeksi IPC' },
    { key: 'decide', label: 'Keputusan Release/Reject' },
    { key: 'manage_alerts', label: 'Kelola Alert' },
    { key: 'manage_config', label: 'Konfigurasi QC' },
  ],
  repair: [
    { key: 'view', label: 'Lihat Repair' },
    { key: 'create', label: 'Buat RO Repair' },
    { key: 'confirm', label: 'Konfirmasi Repair' },
    { key: 'start', label: 'Mulai Repair' },
    { key: 'end', label: 'Selesaikan Repair' },
    { key: 'cancel', label: 'Batalkan / Draft RO' },
    { key: 'create_quotation', label: 'Buat Quotation' },
    { key: 'configure', label: 'Konfigurasi Repair' },
  ],
  shopfloor: [
    { key: 'view', label: 'Lihat Shop Floor' },
    { key: 'produce', label: 'Input Operator' },
  ],
  expenses: [
    { key: 'view_own', label: 'Lihat Biaya Saya' },
    { key: 'create', label: 'Buat Klaim' },
    { key: 'create_report', label: 'Buat Laporan' },
    { key: 'submit', label: 'Ajukan Biaya' },
    { key: 'approve_team', label: 'Approve Tim' },
    { key: 'approve_all', label: 'Approve Semua' },
    { key: 'post', label: 'Posting Jurnal' },
    { key: 'pay', label: 'Bayar / Reimburse' },
    { key: 'configure', label: 'Konfigurasi Biaya' },
  ],
  invoicing: [
    { key: 'view', label: 'Lihat Akuntansi' },
    { key: 'create_draft', label: 'Buat Draft' },
    { key: 'post_invoice', label: 'Post Invoice/Bill' },
    { key: 'register_payment', label: 'Catat Pembayaran' },
    { key: 'manage_coa', label: 'Kelola COA' },
    { key: 'close_period', label: 'Tutup Periode' },
  ],
  contacts: [
    { key: 'view', label: 'Lihat Mitra' },
    { key: 'create', label: 'Tambah Mitra' },
    { key: 'edit', label: 'Edit Mitra' },
  ],
  settings: [
    { key: 'view', label: 'Lihat Setting' },
    { key: 'edit', label: 'Ubah Setting' },
    { key: 'manage_companies', label: 'Kelola PT' },
    { key: 'manage_users', label: 'Kelola User' },
    { key: 'import_data', label: 'Impor Data' },
  ],
};

function getClientDefaultActionsForRole(
  role: string,
  isTrading: boolean
): Record<string, string[]> {
  switch (role) {
    case 'admin':
      return Object.fromEntries(
        Object.entries(CLIENT_ACTION_CATALOG)
          .filter(
            ([k]) => !isTrading || !['manufacturing', 'quality', 'shopfloor'].includes(k)
          )
          .map(([k, list]) => [
            k,
            isTrading && k === 'inventory' ? ['view'] : list.map((a) => a.key),
          ])
      );
    case 'sales':
      return {
        sales: isTrading
          ? [
              'view',
              'create',
              'edit',
              'confirm',
              'lock_unlock',
              'create_di',
              'create_do',
              'validate_do',
              'create_draft_invoice',
              'cancel',
            ]
          : [
              'view',
              'create',
              'edit',
              'confirm',
              'lock_unlock',
              'create_di',
              'create_draft_invoice',
              'cancel',
            ],
        contacts: ['view', 'create', 'edit'],
        inventory: ['view'],
        invoicing: ['view'],
        expenses: ['view_own', 'create', 'create_report', 'submit'],
      };
    case 'purchasing':
      return {
        purchase: [
          'view',
          'create_pr',
          'approve_pr',
          'consolidate_pr',
          'create_po',
          'edit_po',
          'confirm_po',
          'cancel',
        ],
        inventory: ['view'],
        contacts: ['view', 'create', 'edit'],
        expenses: ['view_own', 'create', 'create_report', 'submit'],
      };
    case 'warehouse':
      return isTrading
        ? {
            inventory: ['view'],
            purchase: ['view'],
            contacts: ['view'],
            expenses: ['view_own', 'create', 'create_report', 'submit'],
          }
        : {
            inventory: [
              'view',
              'receive',
              'qc_quarantine_move',
              'pick_component',
              'receive_fg',
              'validate_do',
              'adjust_stock',
            ],
            purchase: ['view', 'create_pr', 'consolidate_pr', 'create_po', 'receive'],
            contacts: ['view'],
            expenses: ['view_own', 'create', 'create_report', 'submit'],
          };
    case 'manufacturing':
      return isTrading
        ? { expenses: ['view_own', 'create', 'create_report', 'submit'] }
        : {
            manufacturing: ['view', 'create_mo', 'produce', 'complete_output'],
            quality: ['view', 'inspect_ipc'],
            shopfloor: ['view', 'produce'],
            purchase: ['view', 'create_pr'],
            inventory: ['view', 'pick_component'],
            expenses: ['view_own', 'create', 'create_report', 'submit'],
          };
    case 'production_leader':
      return isTrading
        ? { expenses: ['view_own', 'create', 'create_report', 'submit', 'approve_team'] }
        : {
            manufacturing: [
              'view',
              'create_mo',
              'produce',
              'complete_output',
              'validate_mo',
              'cancel_mo',
            ],
            quality: ['view', 'inspect_ipc'],
            shopfloor: ['view', 'produce'],
            purchase: ['view', 'create_pr'],
            inventory: ['view', 'pick_component', 'receive_fg'],
            expenses: ['view_own', 'create', 'create_report', 'submit', 'approve_team'],
          };
    case 'qc':
      return isTrading
        ? { expenses: ['view_own', 'create', 'create_report', 'submit'] }
        : {
            quality: [
              'view',
              'inspect_incoming',
              'inspect_ipc',
              'decide',
              'manage_alerts',
              'manage_config',
            ],
            inventory: ['view', 'qc_quarantine_move'],
            manufacturing: ['view'],
            expenses: ['view_own', 'create', 'create_report', 'submit'],
          };
    case 'accounting':
      return {
        invoicing: [
          'view',
          'create_draft',
          'post_invoice',
          'register_payment',
          'manage_coa',
          'close_period',
        ],
        expenses: ['view_own', 'create', 'create_report', 'submit', 'approve_all', 'post', 'pay'],
        contacts: ['view', 'create', 'edit'],
        sales: ['view'],
        purchase: ['view'],
      };
    default:
      return {
        sales: ['view'],
        inventory: ['view'],
        contacts: ['view'],
        expenses: ['view_own', 'create', 'create_report', 'submit'],
      };
  }
}

const JOB_DESK_PRESETS: Record<
  string,
  { label: string; department: string; modules: string[]; defaultApprovalLevel: number }
> = {
  sales: {
    label: 'Sales & Marketing',
    department: 'Sales & Maklon',
    modules: ['sales', 'contacts', 'inventory', 'invoicing', 'expenses'],
    defaultApprovalLevel: 1,
  },
  purchasing: {
    label: 'Purchasing / Pengadaan',
    department: 'Purchasing & Vendor',
    modules: ['purchase', 'inventory', 'contacts', 'expenses'],
    defaultApprovalLevel: 2,
  },
  manufacturing: {
    label: 'Operator / Staff Produksi',
    department: 'Produksi & Shop Floor',
    modules: ['manufacturing', 'shopfloor', 'quality', 'inventory', 'purchase', 'expenses'],
    defaultApprovalLevel: 0,
  },
  production_leader: {
    label: 'Leader Produksi (Validasi MO)',
    department: 'Produksi (Leader)',
    modules: ['manufacturing', 'shopfloor', 'quality', 'inventory', 'purchase', 'expenses'],
    defaultApprovalLevel: 1,
  },
  qc: {
    label: 'Quality Control (QC / QA CPOBAB)',
    department: 'Quality Control / QA',
    modules: ['quality', 'inventory', 'manufacturing', 'expenses'],
    defaultApprovalLevel: 1,
  },
  warehouse: {
    label: 'Gudang & Logistik',
    department: 'Gudang Fisik SHI',
    modules: ['inventory', 'purchase', 'contacts', 'expenses'],
    defaultApprovalLevel: 1,
  },
  accounting: {
    label: 'Akuntansi & Keuangan',
    department: 'Keuangan & Pajak',
    modules: ['invoicing', 'contacts', 'sales', 'purchase', 'expenses'],
    defaultApprovalLevel: 3,
  },
  staff: {
    label: 'Viewer / Pilih Modul Manual',
    department: 'Operasional',
    modules: ['sales', 'inventory', 'contacts', 'expenses'],
    defaultApprovalLevel: 0,
  },
  admin: {
    label: 'Administrator (Akses Penuh)',
    department: 'Administrator',
    modules: ACCESSIBLE_MODULES.map((m) => m.key),
    defaultApprovalLevel: 9,
  },
};

function parseVisibleApps(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return APPEARANCE_MODULES.map((m) => m.key).concat('settings');
    }
    const cleaned = parsed.filter((k): k is string => typeof k === 'string');
    const hasDashboardOff = cleaned.includes('__dashboard_off');
    const hasRepairOff = cleaned.includes('__repair_off');
    const filtered = cleaned.filter(
      (k) => k !== '__dashboard_off' && k !== '__repair_off'
    );
    if (!hasDashboardOff && !filtered.includes('dashboard')) {
      filtered.unshift('dashboard');
    }
    if (!hasRepairOff && !filtered.includes('repair')) {
      filtered.push('repair');
    }
    return filtered;
  } catch {
    return APPEARANCE_MODULES.map((m) => m.key).concat('settings');
  }
}

function parseAppLabels(raw: string): Record<string, string> {
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

const MAX_COMPANY_LOGO_BYTES = 2 * 1024 * 1024;
const ALLOWED_COMPANY_LOGO_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
]);

function validateClientLogoFile(file: File): string | null {
  const mime = (file.type || '').toLowerCase();
  if (!ALLOWED_COMPANY_LOGO_MIME_TYPES.has(mime)) {
    return 'Format logo harus PNG, JPG, atau WEBP.';
  }
  if (file.size <= 0 || file.size > MAX_COMPANY_LOGO_BYTES) {
    return 'Ukuran file logo maksimal 2MB.';
  }
  return null;
}

function CompanyFaviconPreview({
  company,
  tabLightLabel,
  tabDarkLabel,
  headingLabel,
}: {
  company: FaviconCompanyInput;
  tabLightLabel: string;
  tabDarkLabel: string;
  headingLabel: string;
}) {
  const [lightIcon, setLightIcon] = useState<string | null>(null);
  const [darkIcon, setDarkIcon] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void buildCompanyFaviconDataUrl(company, false).then((url) => {
      if (!cancelled) setLightIcon(url);
    });
    void buildCompanyFaviconDataUrl(company, true).then((url) => {
      if (!cancelled) setDarkIcon(url);
    });
    return () => {
      cancelled = true;
    };
  }, [
    company.id,
    company.code,
    company.shortName,
    company.legalName,
    company.companyRole,
    company.logoUrl,
    company.accentColor,
  ]);

  const tabTitle = buildErpTabTitle({
    isLoggedIn: true,
    companyShortName: company.shortName || company.code || company.legalName || 'ERP',
  });

  return (
    <div className="flex flex-wrap items-center gap-2 pt-1.5">
      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-0.5">
        {headingLabel}:
      </span>
      <div
        title={tabLightLabel}
        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-t-md border border-b-0 border-slate-300 bg-white text-slate-800 text-[11px] font-medium shadow-2xs max-w-[180px]"
      >
        {lightIcon ? (
          <img
            src={lightIcon}
            alt={tabLightLabel}
            className="w-4 h-4 shrink-0 object-contain"
          />
        ) : (
          <span className="w-4 h-4 rounded-xs bg-slate-200 shrink-0" />
        )}
        <span className="truncate">{tabTitle}</span>
      </div>
      <div
        title={tabDarkLabel}
        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-t-md border border-b-0 border-slate-700 bg-slate-800 text-slate-100 text-[11px] font-medium shadow-2xs max-w-[180px]"
      >
        {darkIcon ? (
          <img
            src={darkIcon}
            alt={tabDarkLabel}
            className="w-4 h-4 shrink-0 object-contain"
          />
        ) : (
          <span className="w-4 h-4 rounded-xs bg-slate-600 shrink-0" />
        )}
        <span className="truncate">{tabTitle}</span>
      </div>
    </div>
  );
}

export function OdooSettingsView(props: OdooSettingsViewProps) {
  const { t } = useI18n();
  const handleAfterSaveAll = useCallback(
    (result: SettingsSaveResult) => {
      if (result.cancelled) return;
      const okLabels = result.succeeded.map((s) => s.label).join(', ');
      const failLabels = result.failed.map((f) => `${f.label}: ${f.error}`).join('; ');
      if (result.failed.length === 0 && result.succeeded.length > 0) {
        props.onToast?.('ok', t('settings.save.summaryOk', { sections: okLabels }));
      } else if (result.failed.length > 0 && result.succeeded.length > 0) {
        props.onToast?.(
          'err',
          t('settings.save.summaryPartial', { ok: okLabels, fail: failLabels })
        );
      } else if (result.failed.length > 0) {
        props.onToast?.('err', t('settings.save.summaryFail', { fail: failLabels }));
      }
    },
    [props.onToast, t]
  );

  return (
    <SettingsSaveProvider onAfterSaveAll={handleAfterSaveAll}>
      <OdooSettingsViewInner {...props} />
    </SettingsSaveProvider>
  );
}

function OdooSettingsViewInner({
  data,
  subMenu,
  busyId,
  isLoading = false,
  onChangeSubMenu,
  onSaveSettings,
  onCreateMember,
  onToggleMember,
  onDeleteMember,
  onUpdateUserAccess,
  onDeleteCompanyUser,
  onCreateIntegration,
  onToggleIntegration,
  onTestIntegration,
  onDeleteIntegration,
  onCreateCompany,
  onUpdateCompanyProfile,
  onUploadCompanyLogo,
  onClearCompanyLogo,
  onFetchLogoStorageStatus,
  onDeleteCompany,
  onUpdateUserCompanies,
  onFetchCompanySequences,
  onUpdateCompanySequence,
  onFetchIntegrityCheck,
  onRepairIntegrityCheck,
  userPreferences,
  availableLandingPages,
  onPreviewPersonalPreferences,
  onSavePersonalPreferences,
  onResetPersonalPreferences,
  onFetchRepairSettings,
  onSaveRepairSettings,
  onFetchRepairPricelists,
  onCreateRepairPricelist,
  onUpdateRepairPricelist,
}: OdooSettingsViewProps) {
  const settingsSave = useSettingsSave();
  const s = data.appSettings;
  const activeCompany = data.activeCompany ?? null;
  const isActiveTrading = activeCompany?.companyRole === 'trading';
  const { t, formatDateTime } = useI18n();
  const isAdmin = data.user.role === 'admin' && data.user.approvalStatus === 'approved';
  const activeModsSet = new Set(activeCompany?.allowedModules ?? data.user.allowedModules ?? []);
  const hasCompanySettingsAccess =
    isAdmin || activeCompany?.role === 'admin' || activeModsSet.has('settings');
  const canConfigureRepair = getRepairPermissions(data.user, activeCompany).canConfigure;
  const effectiveSubMenu: SettingsSubMenu =
    subMenu === 'repair' && canConfigureRepair
      ? 'repair'
      : !hasCompanySettingsAccess
        ? 'personal'
        : subMenu;
  const [integrityReport, setIntegrityReport] = useState<IntegrityCheckReport | null>(null);
  const [loadingIntegrity, setLoadingIntegrity] = useState(false);
  const [repairingIntegrity, setRepairingIntegrity] = useState(false);
  const [integrityNote, setIntegrityNote] = useState<string | null>(null);
  const [sequences, setSequences] = useState<CompanySequence[]>([]);
  const [loadingSequences, setLoadingSequences] = useState(false);
  const [sequenceError, setSequenceError] = useState<string | null>(null);
  const [sequenceDrafts, setSequenceDrafts] = useState<
    Record<number, { prefix: string; nextNumber: number; padding: number }>
  >({});

  // Profile & General Settings state
  const [displayName, setDisplayName] = useState(data.user.displayName || '');
  const [companyName, setCompanyName] = useState(
    activeCompany?.legalName || data.user.companyName || ''
  );
  const [companyPhone, setCompanyPhone] = useState(s.companyPhone || '');
  const [companyEmail, setCompanyEmail] = useState(s.companyEmail || '');
  const [companyAddress, setCompanyAddress] = useState(s.companyAddress || '');
  const [bpomFacilityCode, setBpomFacilityCode] = useState(
    s.bpomFacilityCode || 'CPOBAB-ID-2026'
  );
  const [defaultTaxRate, setDefaultTaxRate] = useState(s.defaultTaxRate ?? 11);
  const [defaultDpPercent, setDefaultDpPercent] = useState(s.defaultDpPercent ?? 50);
  const [defaultLeadDays, setDefaultLeadDays] = useState(s.defaultLeadDays ?? 14);
  const [autoTriggerMto, setAutoTriggerMto] = useState(s.autoTriggerMto ?? true);
  const [invoiceFooterNote, setInvoiceFooterNote] = useState(s.invoiceFooterNote || '');

  // Appearance & Module customization state
  const [accentColor, setAccentColor] = useState(s.accentColor || '#2E7D32');
  const [uiDensity, setUiDensity] = useState<string>(s.uiDensity || 'compact');
  const [showSalesSummary, setShowSalesSummary] = useState(s.showSalesSummary ?? true);
  const [visibleApps, setVisibleApps] = useState<string[]>(() =>
    parseVisibleApps(s.visibleAppsJson)
  );
  const [appLabels, setAppLabels] = useState<Record<string, string>>(() =>
    parseAppLabels(s.appLabelsJson)
  );

  // Add Member Form state
  const [showNewMember, setShowNewMember] = useState(false);
  const [memberName, setMemberName] = useState('');
  const [memberEmail, setMemberEmail] = useState('');
  const [memberRole, setMemberRole] = useState('sales');
  const [memberDept, setMemberDept] = useState('Sales Maklon');
  const [memberModules, setMemberModules] = useState<string[]>([
    'sales',
    'contacts',
    'invoicing',
  ]);

  // Add Integration Form state
  const [showNewApi, setShowNewApi] = useState(false);
  const [apiName, setApiName] = useState('');
  const [apiCategory, setApiCategory] = useState('webhook');
  const [apiUrl, setApiUrl] = useState('');
  const [apiMethod, setApiMethod] = useState('POST');
  const [apiAuthType, setApiAuthType] = useState('none');
  const [apiEnvVar, setApiEnvVar] = useState('');
  const [apiHeaderName, setApiHeaderName] = useState('X-Webhook-Source');
  const [apiHeaderValue, setApiHeaderValue] = useState('SHI-Maklon-ERP');
  const [apiTrigger, setApiTrigger] = useState('so.confirmed');
  const [testResultMap, setTestResultMap] = useState<
    Record<number, { ok: boolean; statusText: string }>
  >({});

  // Registered Company Users approval & RBAC draft state
  const [userDrafts, setUserDrafts] = useState<
    Record<number, { role: string; department: string; allowedModules: string[] }>
  >({});

  // Multi-company profiles & user-company matrix drafts
  const [companyDrafts, setCompanyDrafts] = useState<
    Record<
      number,
      {
        code: string;
        legalName: string;
        shortName: string;
        npwp: string;
        phone: string;
        email: string;
        address: string;
        bpomFacilityCode: string;
      }
    >
  >({});
  const [showNewCompany, setShowNewCompany] = useState(false);
  const [newCoCode, setNewCoCode] = useState('');
  const [newCoRole, setNewCoRole] = useState<'trading' | 'manufacturer_maklon'>('trading');
  const [newCoLegalName, setNewCoLegalName] = useState('');
  const [newCoShortName, setNewCoShortName] = useState('');
  const [newCoNpwp, setNewCoNpwp] = useState('');
  const [newCoPhone, setNewCoPhone] = useState('');
  const [newCoEmail, setNewCoEmail] = useState('');
  const [newCoAddress, setNewCoAddress] = useState('');
  const [newCoBpom, setNewCoBpom] = useState('CPOBAB-ID-2026');
  const [newCoLogoFile, setNewCoLogoFile] = useState<File | null>(null);
  const [newCoLogoPreviewUrl, setNewCoLogoPreviewUrl] = useState<string | null>(null);
  const [logoUploadError, setLogoUploadError] = useState<string | null>(null);
  const [logoUploadWarning, setLogoUploadWarning] = useState<string | null>(null);
  const [pendingLogoUpload, setPendingLogoUpload] = useState<{
    file: File;
    inspection: LogoInspectionResult;
    target: 'new' | number;
  } | null>(null);

  const openLogoProcessor = async (file: File, target: 'new' | number) => {
    const invalid = validateClientLogoFile(file);
    if (invalid) {
      setLogoUploadError(invalid);
      setLogoUploadWarning(null);
      return;
    }
    try {
      const inspection = await inspectLogoFile(file);
      setLogoUploadError(null);
      setPendingLogoUpload({ file, inspection, target });
    } catch {
      setLogoUploadError(t('settings.companyLogo.errInvalidImage'));
      setLogoUploadWarning(null);
    }
  };
  const [logoPreviewFailedIds, setLogoPreviewFailedIds] = useState<Record<number, boolean>>({});
  const [storageStatus, setStorageStatus] = useState<{
    configured: boolean;
    bucket: string;
  } | null>(null);
  const [confirmDeleteCompanyId, setConfirmDeleteCompanyId] = useState<number | null>(null);
  const [companyMatrixDrafts, setCompanyMatrixDrafts] = useState<
    Record<number, Record<number, UserCompanyAssignmentDraft>>
  >({});

  useEffect(() => {
    setDisplayName(data.user.displayName || '');
    setCompanyName(activeCompany?.legalName || data.user.companyName || '');
    setCompanyPhone(s.companyPhone || '');
    setCompanyEmail(s.companyEmail || '');
    setCompanyAddress(s.companyAddress || '');
    setBpomFacilityCode(s.bpomFacilityCode || 'CPOBAB-ID-2026');
    setDefaultTaxRate(s.defaultTaxRate ?? 11);
    setDefaultDpPercent(s.defaultDpPercent ?? 50);
    setDefaultLeadDays(s.defaultLeadDays ?? 14);
    setAutoTriggerMto(s.autoTriggerMto ?? true);
    setInvoiceFooterNote(s.invoiceFooterNote || '');
    setAccentColor(s.accentColor || '#2E7D32');
    setUiDensity(s.uiDensity || 'compact');
    setShowSalesSummary(s.showSalesSummary ?? true);
    setVisibleApps(parseVisibleApps(s.visibleAppsJson));
    setAppLabels(parseAppLabels(s.appLabelsJson));
  }, [data.user.displayName, data.user.companyName, activeCompany?.legalName, s]);

  useEffect(() => {
    const nextCompanies: typeof companyDrafts = {};
    for (const c of data.allCompanies || []) {
      nextCompanies[c.id] = {
        code: c.code || '',
        legalName: c.legalName || '',
        shortName: c.shortName || '',
        npwp: c.npwp || '',
        phone: c.phone || '',
        email: c.email || '',
        address: c.address || '',
        bpomFacilityCode: c.bpomFacilityCode || '',
      };
    }
    setCompanyDrafts(nextCompanies);
    setLogoPreviewFailedIds({});
  }, [data.allCompanies]);

  useEffect(() => {
    if (!newCoLogoFile) {
      setNewCoLogoPreviewUrl(null);
      return;
    }
    const objectUrl = URL.createObjectURL(newCoLogoFile);
    setNewCoLogoPreviewUrl(objectUrl);
    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [newCoLogoFile]);

  useEffect(() => {
    if (subMenu !== 'general' || !isAdmin || !onFetchLogoStorageStatus) return;
    let cancelled = false;
    onFetchLogoStorageStatus()
      .then((res) => {
        if (!cancelled) setStorageStatus(res);
      })
      .catch(() => {
        if (!cancelled) setStorageStatus(null);
      });
    return () => {
      cancelled = true;
    };
  }, [subMenu, isAdmin, onFetchLogoStorageStatus]);

  const loadCompanySequences = useCallback(async () => {
    if (!isAdmin || !onFetchCompanySequences) return;
    setLoadingSequences(true);
    setSequenceError(null);
    try {
      const rows = await onFetchCompanySequences();
      setSequences(rows);
      const drafts: Record<number, { prefix: string; nextNumber: number; padding: number }> = {};
      for (const r of rows) {
        drafts[r.id] = {
          prefix: r.prefix,
          nextNumber: r.nextNumber,
          padding: r.padding,
        };
      }
      setSequenceDrafts(drafts);
    } catch (err: unknown) {
      setSequenceError(translateApiError(err, t, 'Gagal memuat penomoran dokumen.'));
    } finally {
      setLoadingSequences(false);
    }
  }, [isAdmin, onFetchCompanySequences, t]);

  useEffect(() => {
    if (subMenu === 'general' && isAdmin && onFetchCompanySequences) {
      void loadCompanySequences();
    }
  }, [subMenu, isAdmin, activeCompany?.id, onFetchCompanySequences, loadCompanySequences]);

  useEffect(() => {
    const nextDrafts: Record<
      number,
      { role: string; department: string; allowedModules: string[] }
    > = {};
    for (const u of data.registeredUsers || []) {
      nextDrafts[u.id] = {
        role: u.role || 'staff',
        department: u.department || 'Menunggu Penempatan',
        allowedModules: Array.isArray(u.allowedModules) ? [...u.allowedModules] : [],
      };
    }
    setUserDrafts(nextDrafts);

    const nextMatrix: Record<number, Record<number, UserCompanyAssignmentDraft>> = {};
    const allCos = data.allCompanies || [];
    const matrixRows = data.userCompanyMatrix || [];
    for (const u of data.registeredUsers || []) {
      const perUser: Record<number, UserCompanyAssignmentDraft> = {};
      for (const c of allCos) {
        const match = matrixRows.find((r) => r.userId === u.id && r.companyId === c.id);
        const isTradingCo = c.companyRole === 'trading';
        if (match) {
          const existingActions =
            match.allowedActions && Object.keys(match.allowedActions).length > 0
              ? match.allowedActions
              : getClientDefaultActionsForRole(match.role || 'staff', isTradingCo);
          perUser[c.id] = {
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
          const fallbackRole = u.role || 'staff';
          perUser[c.id] = {
            companyId: c.id,
            isActive: false,
            role: fallbackRole,
            department: u.department || 'Operasional',
            approvalLevel: fallbackRole === 'admin' ? 9 : 1,
            allowedModules: isTradingCo
              ? (u.allowedModules || []).filter(
                  (m) => !['manufacturing', 'quality', 'shopfloor'].includes(m)
                )
              : [...(u.allowedModules || [])],
            allowedActions: getClientDefaultActionsForRole(fallbackRole, isTradingCo),
            canCrossCompanyFinance: false,
            isDefault: false,
          };
        }
      }
      nextMatrix[u.id] = perUser;
    }
    setCompanyMatrixDrafts(nextMatrix);
  }, [data.registeredUsers, data.allCompanies, data.userCompanyMatrix]);

  const companySettingsBaseline = useMemo(
    () => ({
      displayName: data.user.displayName || '',
      companyName: activeCompany?.legalName || data.user.companyName || '',
      companyPhone: s.companyPhone || '',
      companyEmail: s.companyEmail || '',
      companyAddress: s.companyAddress || '',
      bpomFacilityCode: s.bpomFacilityCode || 'CPOBAB-ID-2026',
      defaultTaxRate: s.defaultTaxRate ?? 11,
      defaultDpPercent: s.defaultDpPercent ?? 50,
      defaultLeadDays: s.defaultLeadDays ?? 14,
      autoTriggerMto: s.autoTriggerMto ?? true,
      invoiceFooterNote: s.invoiceFooterNote || '',
      accentColor: s.accentColor || '#2E7D32',
      uiDensity: s.uiDensity || 'compact',
      showSalesSummary: s.showSalesSummary ?? true,
      visibleApps: parseVisibleApps(s.visibleAppsJson),
      appLabels: parseAppLabels(s.appLabelsJson),
    }),
    [data.user.displayName, data.user.companyName, activeCompany?.legalName, s]
  );

  const companySettingsDraft = useMemo(
    () => ({
      displayName,
      companyName,
      companyPhone,
      companyEmail,
      companyAddress,
      bpomFacilityCode,
      defaultTaxRate,
      defaultDpPercent,
      defaultLeadDays,
      autoTriggerMto,
      invoiceFooterNote,
      accentColor,
      uiDensity,
      showSalesSummary,
      visibleApps,
      appLabels,
    }),
    [
      displayName,
      companyName,
      companyPhone,
      companyEmail,
      companyAddress,
      bpomFacilityCode,
      defaultTaxRate,
      defaultDpPercent,
      defaultLeadDays,
      autoTriggerMto,
      invoiceFooterNote,
      accentColor,
      uiDensity,
      showSalesSummary,
      visibleApps,
      appLabels,
    ]
  );

  const isCompanySettingsDirty = useMemo(
    () =>
      hasCompanySettingsAccess &&
      !deepEqualSettings(companySettingsDraft, companySettingsBaseline),
    [hasCompanySettingsAccess, companySettingsDraft, companySettingsBaseline]
  );

  const discardCompanySettings = useCallback(() => {
    setDisplayName(companySettingsBaseline.displayName);
    setCompanyName(companySettingsBaseline.companyName);
    setCompanyPhone(companySettingsBaseline.companyPhone);
    setCompanyEmail(companySettingsBaseline.companyEmail);
    setCompanyAddress(companySettingsBaseline.companyAddress);
    setBpomFacilityCode(companySettingsBaseline.bpomFacilityCode);
    setDefaultTaxRate(companySettingsBaseline.defaultTaxRate);
    setDefaultDpPercent(companySettingsBaseline.defaultDpPercent);
    setDefaultLeadDays(companySettingsBaseline.defaultLeadDays);
    setAutoTriggerMto(companySettingsBaseline.autoTriggerMto);
    setInvoiceFooterNote(companySettingsBaseline.invoiceFooterNote);
    setAccentColor(companySettingsBaseline.accentColor);
    setUiDensity(companySettingsBaseline.uiDensity);
    setShowSalesSummary(companySettingsBaseline.showSalesSummary);
    setVisibleApps(companySettingsBaseline.visibleApps);
    setAppLabels(companySettingsBaseline.appLabels);
  }, [companySettingsBaseline]);

  const handleSaveAllSettings = async () => {
    const payloadVisibleApps = companySettingsDraft.visibleApps.includes('repair')
      ? companySettingsDraft.visibleApps
      : [...companySettingsDraft.visibleApps, '__repair_off'];
    await onSaveSettings(
      { ...companySettingsDraft, visibleApps: payloadVisibleApps },
      { silent: true }
    );
  };

  useRegisterSettingsSection(
    hasCompanySettingsAccess
      ? {
          id: 'companySettings',
          label: t('settings.save.secCompanySettings'),
          subMenus: ['general', 'appearance'],
          isDirty: isCompanySettingsDirty,
          save: handleSaveAllSettings,
          discard: discardCompanySettings,
        }
      : null
  );

  const companyProfilesBaseline = useMemo(() => {
    const out: Record<
      number,
      {
        code: string;
        legalName: string;
        shortName: string;
        npwp: string;
        phone: string;
        email: string;
        address: string;
        bpomFacilityCode: string;
      }
    > = {};
    for (const c of data.allCompanies || []) {
      out[c.id] = {
        code: c.code || '',
        legalName: c.legalName || '',
        shortName: c.shortName || '',
        npwp: c.npwp || '',
        phone: c.phone || '',
        email: c.email || '',
        address: c.address || '',
        bpomFacilityCode: c.bpomFacilityCode || '',
      };
    }
    return out;
  }, [data.allCompanies]);

  const dirtyCompanyProfileIds = useMemo(() => {
    if (!isAdmin || !onUpdateCompanyProfile) return [];
    const ids: number[] = [];
    for (const c of data.allCompanies || []) {
      const d = companyDrafts[c.id];
      const b = companyProfilesBaseline[c.id];
      if (d && b && !deepEqualSettings(d, b)) {
        ids.push(c.id);
      }
    }
    return ids;
  }, [isAdmin, onUpdateCompanyProfile, data.allCompanies, companyDrafts, companyProfilesBaseline]);

  useRegisterSettingsSection(
    isAdmin && onUpdateCompanyProfile
      ? {
          id: 'companyProfiles',
          label: t('settings.save.secCompanyProfiles'),
          subMenus: ['general'],
          isDirty: dirtyCompanyProfileIds.length > 0,
          save: async () => {
            for (const coId of dirtyCompanyProfileIds) {
              const draft = companyDrafts[coId];
              if (!draft || !draft.legalName.trim() || draft.code.trim().length < 2) {
                throw new Error(t('settings.save.errCompanyProfileInvalid'));
              }
            }
            for (const coId of dirtyCompanyProfileIds) {
              await onUpdateCompanyProfile(coId, companyDrafts[coId], { silent: true });
            }
          },
          discard: () => {
            setCompanyDrafts(companyProfilesBaseline);
          },
        }
      : null
  );

  // Repair Settings (registered into unified SettingsSaveProvider — no standalone Save button)
  const [repairBaseline, setRepairBaseline] = useState<{
    repairRequireQc: boolean;
    repairDefaultSrcLocation: string;
    repairDefaultDestLocation: string;
    repairDefaultPartsLocation: string;
    repairDefaultRemovedLocation: string;
    repairDefaultRecycleLocation: string;
  } | null>(null);
  const [repairDraft, setRepairDraft] = useState<{
    repairRequireQc: boolean;
    repairDefaultSrcLocation: string;
    repairDefaultDestLocation: string;
    repairDefaultPartsLocation: string;
    repairDefaultRemovedLocation: string;
    repairDefaultRecycleLocation: string;
  } | null>(null);
  const [repairLocations, setRepairLocations] = useState<
    NonNullable<RepairSettingsPayload['locations']>
  >([]);
  const [loadingRepairSettings, setLoadingRepairSettings] = useState(false);
  const [repairSettingsError, setRepairSettingsError] = useState<string | null>(null);

  const loadRepairSettings = useCallback(async () => {
    if (!onFetchRepairSettings || !canConfigureRepair) return;
    setLoadingRepairSettings(true);
    setRepairSettingsError(null);
    try {
      const res = await onFetchRepairSettings();
      const snap = {
        repairRequireQc: Boolean(res.repairRequireQc),
        repairDefaultSrcLocation: res.repairDefaultSrcLocation || '',
        repairDefaultDestLocation: res.repairDefaultDestLocation || '',
        repairDefaultPartsLocation: res.repairDefaultPartsLocation || '',
        repairDefaultRemovedLocation: res.repairDefaultRemovedLocation || '',
        repairDefaultRecycleLocation: res.repairDefaultRecycleLocation || '',
      };
      setRepairBaseline(snap);
      setRepairDraft(snap);
      setRepairLocations(res.locations || []);
    } catch (err) {
      setRepairSettingsError(
        translateApiError(err, t, 'repair.settings.loadFailed')
      );
    } finally {
      setLoadingRepairSettings(false);
    }
  }, [onFetchRepairSettings, canConfigureRepair, t]);

  useEffect(() => {
    setRepairBaseline(null);
    setRepairDraft(null);
    setRepairLocations([]);
    setRepairSettingsError(null);
  }, [activeCompany?.id]);

  useEffect(() => {
    if (effectiveSubMenu === 'repair' && canConfigureRepair && !repairBaseline && !loadingRepairSettings) {
      void loadRepairSettings();
    }
  }, [effectiveSubMenu, canConfigureRepair, repairBaseline, loadingRepairSettings, loadRepairSettings]);

  const isRepairSettingsDirty = useMemo(
    () =>
      Boolean(
        canConfigureRepair &&
          repairBaseline &&
          repairDraft &&
          !deepEqualSettings(repairDraft, repairBaseline)
      ),
    [canConfigureRepair, repairBaseline, repairDraft]
  );

  useRegisterSettingsSection(
    canConfigureRepair && onSaveRepairSettings
      ? {
          id: 'repairSettings',
          label: t('settings.save.secRepairSettings'),
          subMenus: ['repair'],
          isDirty: isRepairSettingsDirty,
          save: async () => {
            if (!repairDraft) return;
            const updated = await onSaveRepairSettings(repairDraft);
            const snap = {
              repairRequireQc: Boolean(updated.repairRequireQc),
              repairDefaultSrcLocation: updated.repairDefaultSrcLocation || '',
              repairDefaultDestLocation: updated.repairDefaultDestLocation || '',
              repairDefaultPartsLocation: updated.repairDefaultPartsLocation || '',
              repairDefaultRemovedLocation: updated.repairDefaultRemovedLocation || '',
              repairDefaultRecycleLocation: updated.repairDefaultRecycleLocation || '',
            };
            setRepairBaseline(snap);
            setRepairDraft(snap);
            setRepairSettingsError(null);
          },
          discard: () => {
            if (repairBaseline) setRepairDraft(repairBaseline);
            setRepairSettingsError(null);
          },
        }
      : null
  );

  // Minimal Repair Pricelists management (edits go through SettingsSaveProvider; create stays in form)
  const [pricelistBaseline, setPricelistBaseline] = useState<RepairPricelistRow[]>([]);
  const [pricelistDrafts, setPricelistDrafts] = useState<RepairPricelistRow[]>([]);
  const [pricelistLoaded, setPricelistLoaded] = useState(false);
  const [loadingPricelists, setLoadingPricelists] = useState(false);
  const [pricelistError, setPricelistError] = useState<string | null>(null);
  const [newPricelistName, setNewPricelistName] = useState('');
  const [newPricelistCurrency, setNewPricelistCurrency] = useState('IDR');
  const [creatingPricelist, setCreatingPricelist] = useState(false);

  const loadRepairPricelists = useCallback(async () => {
    if (!onFetchRepairPricelists || !canConfigureRepair) return;
    setLoadingPricelists(true);
    setPricelistError(null);
    try {
      const rows = await onFetchRepairPricelists();
      const safe = Array.isArray(rows) ? rows : [];
      setPricelistBaseline(safe);
      setPricelistDrafts(safe.map((r) => ({ ...r })));
      setPricelistLoaded(true);
    } catch (err) {
      setPricelistError(translateApiError(err, t, t('repair.pricelist.loadFailed')));
    } finally {
      setLoadingPricelists(false);
    }
  }, [onFetchRepairPricelists, canConfigureRepair, t]);

  useEffect(() => {
    setPricelistBaseline([]);
    setPricelistDrafts([]);
    setPricelistLoaded(false);
    setPricelistError(null);
  }, [activeCompany?.id]);

  useEffect(() => {
    if (effectiveSubMenu === 'repair' && canConfigureRepair && !pricelistLoaded && !loadingPricelists) {
      void loadRepairPricelists();
    }
  }, [effectiveSubMenu, canConfigureRepair, pricelistLoaded, loadingPricelists, loadRepairPricelists]);

  const changedPricelists = useMemo(() => {
    return pricelistDrafts.filter((draft) => {
      const orig = pricelistBaseline.find((b) => b.id === draft.id);
      if (!orig) return false;
      return (
        draft.name.trim() !== orig.name.trim() ||
        draft.currencyCode.trim().toUpperCase() !== orig.currencyCode.trim().toUpperCase() ||
        Boolean(draft.isActive) !== Boolean(orig.isActive)
      );
    });
  }, [pricelistBaseline, pricelistDrafts]);

  useRegisterSettingsSection(
    canConfigureRepair && onUpdateRepairPricelist
      ? {
          id: 'repairPricelists',
          label: t('repair.pricelist.sectionLabel'),
          subMenus: ['repair'],
          isDirty: changedPricelists.length > 0,
          save: async () => {
            const updatedMap = new Map<number, RepairPricelistRow>();
            for (const row of changedPricelists) {
              const saved = await onUpdateRepairPricelist(row.id, {
                name: row.name.trim(),
                currencyCode: row.currencyCode.trim().toUpperCase() || 'IDR',
                isActive: Boolean(row.isActive),
              });
              updatedMap.set(saved.id, saved);
            }
            const next = pricelistDrafts.map((r) => updatedMap.get(r.id) ?? r);
            setPricelistBaseline(next);
            setPricelistDrafts(next.map((r) => ({ ...r })));
            setPricelistError(null);
          },
          discard: () => {
            setPricelistDrafts(pricelistBaseline.map((r) => ({ ...r })));
            setPricelistError(null);
          },
        }
      : null
  );

  const handleCreatePricelist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCreateRepairPricelist) return;
    const cleanName = newPricelistName.trim();
    if (!cleanName) {
      setPricelistError(t('err.repair.pricelistNameRequired'));
      return;
    }
    setCreatingPricelist(true);
    setPricelistError(null);
    try {
      const created = await onCreateRepairPricelist({
        name: cleanName,
        currencyCode: newPricelistCurrency.trim().toUpperCase() || 'IDR',
        isActive: true,
      });
      setPricelistBaseline((prev) => [...prev, created]);
      setPricelistDrafts((prev) => [...prev, { ...created }]);
      setNewPricelistName('');
      setNewPricelistCurrency('IDR');
    } catch (err) {
      setPricelistError(translateApiError(err, t, t('repair.pricelist.loadFailed')));
    } finally {
      setCreatingPricelist(false);
    }
  };

  const changedSequences = useMemo(() => {
    if (!isAdmin || !onUpdateCompanySequence) return [];
    return sequences.filter((seq) => {
      const d = sequenceDrafts[seq.id];
      if (!d) return false;
      return (
        d.prefix !== seq.prefix ||
        Number(d.nextNumber) !== seq.nextNumber ||
        Number(d.padding) !== seq.padding
      );
    });
  }, [isAdmin, onUpdateCompanySequence, sequences, sequenceDrafts]);

  useRegisterSettingsSection(
    isAdmin && onUpdateCompanySequence
      ? {
          id: 'companySequences',
          label: t('settings.save.secCompanySequences'),
          subMenus: ['general'],
          isDirty: changedSequences.length > 0,
          requiresConfirm: () => {
            if (changedSequences.length === 0) return null;
            return {
              title: t('settings.save.seqConfirmTitle'),
              description: t('settings.save.seqConfirmDesc'),
              items: changedSequences.map((seq) => {
                const d = sequenceDrafts[seq.id]!;
                return {
                  label: `${seq.docType} (${seq.fiscalYear})`,
                  before: `${seq.prefix} / ${seq.padding} / ${seq.nextNumber}`,
                  after: `${d.prefix} / ${d.padding} / ${d.nextNumber}`,
                };
              }),
            };
          },
          save: async () => {
            for (const seq of changedSequences) {
              const d = sequenceDrafts[seq.id]!;
              const nextNum = Number(d.nextNumber);
              const padNum = Number(d.padding);
              if (
                !d.prefix.trim() ||
                !Number.isFinite(nextNum) ||
                nextNum < seq.nextNumber ||
                !Number.isFinite(padNum) ||
                padNum < 3 ||
                padNum > 8
              ) {
                throw new Error(
                  t('settings.save.errSeqInvalid', {
                    docType: seq.docType,
                    min: seq.nextNumber,
                  })
                );
              }
            }
            for (const seq of changedSequences) {
              const d = sequenceDrafts[seq.id]!;
              await onUpdateCompanySequence(
                seq.id,
                {
                  prefix: d.prefix.trim(),
                  padding: Number(d.padding),
                  nextNumber: Number(d.nextNumber),
                },
                { silent: true }
              );
            }
            await loadCompanySequences();
          },
          discard: () => {
            const reset: Record<number, { prefix: string; nextNumber: number; padding: number }> =
              {};
            for (const r of sequences) {
              reset[r.id] = {
                prefix: r.prefix,
                nextNumber: r.nextNumber,
                padding: r.padding,
              };
            }
            setSequenceDrafts(reset);
            setSequenceError(null);
          },
        }
      : null
  );

  const toggleModuleVisibility = (appKey: string) => {
    setVisibleApps((prev) => {
      if (prev.includes(appKey)) {
        return prev.filter((k) => k !== appKey);
      }
      return [...prev, appKey];
    });
  };

  const handleCreateMemberSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberName.trim() || !memberEmail.trim()) return;
    await onCreateMember({
      fullName: memberName,
      email: memberEmail,
      role: memberRole,
      department: memberDept,
      allowedModules: memberModules,
    });
    setMemberName('');
    setMemberEmail('');
    setShowNewMember(false);
  };

  const handleCreateApiSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apiName.trim() || !apiUrl.trim()) return;
    await onCreateIntegration({
      name: apiName,
      category: apiCategory,
      baseUrl: apiUrl,
      httpMethod: apiMethod,
      authType: apiAuthType,
      envVarName: apiAuthType !== 'none' ? apiEnvVar : undefined,
      customHeaderName: apiHeaderName || undefined,
      customHeaderValue: apiAuthType !== 'header_env' ? apiHeaderValue : undefined,
      triggerEvent: apiTrigger,
    });
    setApiName('');
    setApiUrl('');
    setApiEnvVar('');
    setShowNewApi(false);
  };

  const pendingRegistrationsCount = (data.registeredUsers || []).filter(
    (u) => u.approvalStatus === 'pending'
  ).length;

  const sidebarItems: Array<{
    key: SettingsSubMenu;
    label: string;
    desc: string;
    icon: typeof Building2;
    badgeCount?: number;
  }> = [
    ...(hasCompanySettingsAccess
      ? [
          {
            key: 'general' as SettingsSubMenu,
            label: t('settings.tab.general'),
            desc: t('settings.tab.generalDesc'),
            icon: Building2,
          },
        ]
      : []),
    ...(isAdmin
      ? [
          {
            key: 'users' as SettingsSubMenu,
            label: t('settings.tab.users'),
            desc: t('settings.tab.usersDesc'),
            icon: Users,
            badgeCount: pendingRegistrationsCount,
          },
        ]
      : []),
    ...(hasCompanySettingsAccess
      ? [
          {
            key: 'appearance' as SettingsSubMenu,
            label: t('settings.tab.appearance'),
            desc: t('settings.tab.appearanceDesc'),
            icon: Palette,
          },
          {
            key: 'print_templates' as SettingsSubMenu,
            label: t('settings.tab.printTemplates'),
            desc: t('settings.tab.printTemplatesDesc'),
            icon: FileText,
          },
        ]
      : []),
    ...(canConfigureRepair
      ? [
          {
            key: 'repair' as SettingsSubMenu,
            label: t('settings.tab.repair'),
            desc: t('settings.tab.repairDesc'),
            icon: Wrench,
          },
        ]
      : []),
    {
      key: 'personal',
      label: t('settings.tab.personal'),
      desc: t('settings.tab.personalDesc'),
      icon: SlidersHorizontal,
    },
    ...(isAdmin
      ? [
          {
            key: 'integrations' as SettingsSubMenu,
            label: t('settings.tab.integrations'),
            desc: t('settings.tab.integrationsDesc'),
            icon: Globe,
          },
        ]
      : []),
  ];

  const isSaving = busyId === 'save-settings' || Boolean(settingsSave?.isSavingAll);
  const hasDirty = Boolean(settingsSave?.hasDirty);
  const dirtyCount = settingsSave?.dirtyCount ?? 0;
  const dirtySubMenus = settingsSave?.dirtySubMenus ?? new Set<string>();
  const saveButtonLabel = settingsSave?.saveButtonLabelOverride || t('settings.save.button');
  const resolvedPersonalPrefs: UserPreferences = userPreferences ??
    data.userPreferences ?? {
      theme: 'light',
      fontFamily: 'Inter',
      fontSize: 'normal',
      defaultLandingPage: 'home',
      tableDensity: 'compact',
      language: 'id',
      numberFormat: 'id-ID',
      dateFormat: 'DD/MM/YYYY',
    };

  const handleSelectSubMenu = (nextSub: SettingsSubMenu) => {
    if (nextSub === effectiveSubMenu) return;
    if (settingsSave) {
      // Allow moving freely between General and Appearance because they share companySettings
      const leavingGeneralOrAppearance =
        (effectiveSubMenu === 'general' && nextSub === 'appearance') ||
        (effectiveSubMenu === 'appearance' && nextSub === 'general');
      if (leavingGeneralOrAppearance) {
        onChangeSubMenu(nextSub);
        return;
      }
      const scopeIds = settingsSave.dirtySections
        .filter((s) => s.subMenus.includes(effectiveSubMenu))
        .map((s) => s.id);
      if (scopeIds.length > 0) {
        settingsSave.requestLeaveGuard(() => onChangeSubMenu(nextSub), scopeIds);
        return;
      }
    }
    onChangeSubMenu(nextSub);
  };

  return (
    <div className="min-h-[calc(100vh-48px)] w-full min-w-0 bg-transparent flex flex-col relative z-10">
      {/* Unified Sticky Control Panel (visible across ALL Settings sub-menus) */}
      <div className="erp-sticky-controlbar border-b border-[#2E7D32]/15 dark:border-slate-700 px-5 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void settingsSave?.saveAll()}
            disabled={!hasDirty || isSaving}
            title={
              hasDirty
                ? t('settings.save.unsavedTooltip', { count: dirtyCount })
                : t('settings.save.noChanges')
            }
            className={`px-3.5 py-1.5 text-xs font-semibold rounded flex items-center gap-1.5 whitespace-nowrap transition-colors ${
              hasDirty
                ? 'text-white hover:opacity-95'
                : 'bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400 cursor-not-allowed'
            } ${isSaving ? 'opacity-70 cursor-wait' : ''}`}
            style={hasDirty ? { backgroundColor: accentColor } : undefined}
          >
            {isSaving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            <span>{isSaving ? t('settings.save.saving') : saveButtonLabel}</span>
            {hasDirty && !isSaving && dirtyCount > 1 && (
              <span className="ml-0.5 px-1.5 py-0.2 rounded bg-white/25 text-[10px] font-bold">
                {dirtyCount}
              </span>
            )}
          </button>

          {hasDirty && !isSaving && (
            <button
              type="button"
              onClick={() => settingsSave?.discardAll()}
              className="px-2.5 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 rounded whitespace-nowrap"
            >
              {t('settings.save.discard')}
            </button>
          )}

          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {t('settings.appSettingsTitle')}
          </span>

          {hasDirty && (
            <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 whitespace-nowrap">
              {t('settings.save.unsavedCount', { count: dirtyCount })}
            </span>
          )}
        </div>

        <span className="text-xs text-slate-500 dark:text-slate-400 hidden sm:inline">
          {effectiveSubMenu === 'personal'
            ? t('settings.tab.personalDesc')
            : t('settings.savedToActiveCompany')}
        </span>
      </div>

      {/* Odoo Split Settings Body */}
      <div className="flex-1 w-full min-w-0 flex flex-col md:flex-row">
        {/* Left Sidebar Navigation */}
        <aside className="w-full md:w-64 bg-white/88 backdrop-blur-xs border-b md:border-b-0 md:border-r border-[#2E7D32]/15 p-3 space-y-1 shrink-0">
          {sidebarItems.map((item) => {
            const Icon = item.icon;
            const active = effectiveSubMenu === item.key;
            const isSubDirty = dirtySubMenus.has(item.key);
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleSelectSubMenu(item.key)}
                className={`w-full text-left px-3 py-2.5 rounded flex items-start gap-2.5 transition-colors ${
                  active
                    ? 'bg-slate-100 text-slate-900 font-semibold'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Icon
                  className="w-4 h-4 mt-0.5 shrink-0"
                  style={active ? { color: accentColor } : undefined}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs leading-tight inline-flex items-center gap-1.5 min-w-0">
                      <span className="truncate">{item.label}</span>
                      {isSubDirty && (
                        <span
                          className="w-2 h-2 rounded-full bg-amber-500 shrink-0"
                          title={t('settings.save.unsavedDot')}
                        />
                      )}
                    </span>
                    {item.badgeCount && item.badgeCount > 0 ? (
                      <span className="px-1.5 py-0.5 text-[10px] font-bold bg-amber-100 text-amber-800 rounded shrink-0">
                        {item.badgeCount}
                      </span>
                    ) : null}
                  </div>
                  <div className="text-[11px] text-slate-400 font-normal truncate mt-0.5">
                    {item.desc}
                  </div>
                </div>
              </button>
            );
          })}
        </aside>

        {/* Main Settings Content */}
        <main className="flex-1 min-w-0 w-full p-4 sm:p-6 lg:p-7 max-w-none space-y-6">
          {/* 1. GENERAL SETTINGS */}
          {effectiveSubMenu === 'general' && hasCompanySettingsAccess && (
            <div className="w-full min-w-0 space-y-6">
              <div className="bg-white border border-slate-200 rounded p-6 w-full min-w-0">
                <div className="border-b border-slate-100 pb-3 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-slate-900">
                    {isActiveTrading
                      ? t('settings.profileTradingTitle')
                      : t('settings.profileMaklonTitle')}
                  </h2>
                  {activeCompany?.code && (
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                        isActiveTrading
                          ? 'bg-teal-100 text-teal-900 border border-teal-300'
                          : 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                      }`}
                    >
                      {activeCompany.code} · {activeCompany.shortName}
                    </span>
                  )}
                </div>
                <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs [&>*]:min-w-0">
                  <div className={isActiveTrading ? 'sm:col-span-2' : ''}>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {isActiveTrading ? t('settings.field.legalName') : t('settings.field.factoryName')}
                    </label>
                    <input
                      type="text"
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded focus:outline-none focus:border-[#714B67]"
                    />
                  </div>
                  {!isActiveTrading && (
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        {t('settings.field.bpomCode')}
                      </label>
                      <input
                        type="text"
                        value={bpomFacilityCode}
                        onChange={(e) => setBpomFacilityCode(e.target.value)}
                        placeholder="CPOBAB-ID-2026"
                        className="w-full px-3 py-2 border border-slate-300 rounded font-mono focus:outline-none focus:border-[#714B67]"
                      />
                    </div>
                  )}
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {t('settings.field.phone')}
                    </label>
                    <input
                      type="text"
                      value={companyPhone}
                      onChange={(e) => setCompanyPhone(e.target.value)}
                      placeholder="021-8900-1122"
                      className="w-full px-3 py-2 border border-slate-300 rounded focus:outline-none focus:border-[#714B67]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {t('settings.field.email')}
                    </label>
                    <input
                      type="email"
                      value={companyEmail}
                      onChange={(e) => setCompanyEmail(e.target.value)}
                      placeholder="finance@perusahaan.co.id"
                      className="w-full px-3 py-2 border border-slate-300 rounded focus:outline-none focus:border-[#714B67]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">
                      {isActiveTrading
                        ? t('settings.field.tradingAddr')
                        : t('settings.field.factoryAddr')}
                    </label>
                    <input
                      type="text"
                      value={companyAddress}
                      onChange={(e) => setCompanyAddress(e.target.value)}
                      placeholder="Alamat lengkap perusahaan..."
                      className="w-full px-3 py-2 border border-slate-300 rounded focus:outline-none focus:border-[#714B67]"
                    />
                  </div>
                  {activeCompany && (
                    <div className="sm:col-span-2 pt-2 border-t border-slate-100 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          {activeCompany.logoUrl && !logoPreviewFailedIds[activeCompany.id] ? (
                            <CompanyLogoImg
                              src={activeCompany.logoUrl}
                              companyId={activeCompany.id}
                              alt={activeCompany.shortName || activeCompany.code}
                              surface="settings"
                              fallback={
                                <span className="text-[10px] font-bold uppercase text-slate-600">
                                  {activeCompany.code}
                                </span>
                              }
                            />
                          ) : (
                            <div className="h-12 w-12 rounded-md border border-slate-200 bg-slate-50 flex flex-col items-center justify-center text-slate-600 font-bold uppercase shrink-0 text-[10px]">
                              <ImageIcon className="w-4 h-4 text-slate-400" />
                              <span>{activeCompany.code}</span>
                            </div>
                          )}
                          <div>
                            <div className="font-semibold text-slate-800">
                              {t('settings.companyLogo.title', { code: activeCompany.code })}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {t('settings.companyLogo.hint')}
                            </div>
                          </div>
                        </div>
                        {isAdmin && onUploadCompanyLogo && (
                          <div className="flex items-center gap-2">
                            <label
                              className={`px-3 py-1.5 rounded text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                                busyId === `upload-logo-${activeCompany.id}`
                                  ? 'opacity-60 pointer-events-none'
                                  : 'hover:opacity-95'
                              }`}
                              style={{ backgroundColor: accentColor }}
                            >
                              {busyId === `upload-logo-${activeCompany.id}` ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Upload className="w-3.5 h-3.5" />
                              )}
                              <span>
                                {busyId === `upload-logo-${activeCompany.id}`
                                  ? t('settings.companyLogo.uploading')
                                  : activeCompany.logoUrl
                                    ? t('settings.companyLogo.change')
                                    : t('settings.companyLogo.upload')}
                              </span>
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                className="sr-only"
                                disabled={busyId === `upload-logo-${activeCompany.id}`}
                                onChange={async (e) => {
                                  const file = e.target.files?.[0];
                                  e.target.value = '';
                                  if (!file) return;
                                  await openLogoProcessor(file, activeCompany.id);
                                }}
                              />
                            </label>
                            {activeCompany.logoUrl && onClearCompanyLogo && (
                              <button
                                type="button"
                                disabled={busyId === `clear-logo-${activeCompany.id}`}
                                onClick={() => {
                                  setLogoUploadWarning(null);
                                  void onClearCompanyLogo(activeCompany.id);
                                }}
                                className="px-2.5 py-1.5 rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 font-medium disabled:opacity-50"
                              >
                                {busyId === `clear-logo-${activeCompany.id}`
                                  ? 'Menghapus...'
                                  : 'Hapus Logo'}
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                      {logoUploadWarning && (
                        <div className="bg-amber-50 border border-amber-200 rounded px-3 py-1.5 text-[11px] text-amber-900 flex items-start gap-2">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                          <span>{logoUploadWarning}</span>
                        </div>
                      )}
                      <CompanyFaviconPreview
                        company={{
                          id: activeCompany.id,
                          code: activeCompany.code,
                          shortName: activeCompany.shortName,
                          legalName: activeCompany.legalName,
                          companyRole: activeCompany.companyRole,
                          logoUrl: activeCompany.logoUrl,
                          accentColor,
                        }}
                        headingLabel={t('settings.companyLogo.faviconPreviewLabel')}
                        tabLightLabel={t('settings.companyLogo.tabLight')}
                        tabDarkLabel={t('settings.companyLogo.tabDark')}
                      />
                    </div>
                  )}
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded p-6 w-full min-w-0">
                <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-3">
                  Standar Operasional Order & Produksi (MTO)
                </h2>
                <div className="mt-4 space-y-4 text-xs">
                  <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-3">
                    <div>
                      <div className="font-semibold text-slate-800">
                        Otomatis Buat Manufacturing Order saat Sales Order Dikonfirmasi
                      </div>
                      <div className="text-slate-500 mt-0.5">
                        Memicu pengecekan stok bahan pabrik & bahan titipan klien secara otomatis.
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={autoTriggerMto}
                      onChange={(e) => setAutoTriggerMto(e.target.checked)}
                      className="w-4 h-4 accent-[#714B67]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Default Pajak PPN (%)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={30}
                        value={defaultTaxRate}
                        onChange={(e) => setDefaultTaxRate(Number(e.target.value))}
                        className="w-full px-3 py-2 border border-slate-300 rounded font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Default Uang Muka / DP (%)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={defaultDpPercent}
                        onChange={(e) => setDefaultDpPercent(Number(e.target.value))}
                        className="w-full px-3 py-2 border border-slate-300 rounded font-mono tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Standar Lead Time (Hari)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={180}
                        value={defaultLeadDays}
                        onChange={(e) => setDefaultLeadDays(Number(e.target.value))}
                        className="w-full px-3 py-2 border border-slate-300 rounded font-mono tabular-nums"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Catatan Bawah Penawaran & Faktur
                    </label>
                    <textarea
                      rows={2}
                      value={invoiceFooterNote}
                      onChange={(e) => setInvoiceFooterNote(e.target.value)}
                      placeholder="Pembayaran ditransfer ke rekening resmi perusahaan..."
                      className="w-full px-3 py-2 border border-slate-300 rounded focus:outline-none focus:border-[#714B67]"
                    />
                  </div>
                </div>
              </div>
              {isAdmin && (data.allCompanies || []).length > 0 && onUpdateCompanyProfile && (
                <div className="bg-white border border-slate-200 rounded p-6 space-y-4 w-full min-w-0">
                  <div className="border-b border-slate-100 pb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900">
                        Profil Badan Hukum Multi-Company (PT SHI &amp; Trading Company)
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Nama badan hukum &amp; kode unik masing-masing entitas digunakan untuk penomoran PO Vendor, Surat Jalan Customer, dan Faktur Pajak.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 rounded">
                        {(data.allCompanies || []).length} Perusahaan
                      </span>
                      {onCreateCompany && (
                        <button
                          type="button"
                          onClick={() => setShowNewCompany((v) => !v)}
                          className="px-3 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5"
                          style={{ backgroundColor: accentColor }}
                        >
                          <Plus className="w-3.5 h-3.5" />
                          {showNewCompany ? 'Tutup Form' : 'Tambah Perusahaan'}
                        </button>
                      )}
                    </div>
                  </div>

                  {storageStatus && !storageStatus.configured && (
                    <div className="bg-amber-50 border border-amber-200 rounded px-3.5 py-2.5 text-xs text-amber-900 flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-semibold">
                          Supabase Storage belum dikonfigurasi pada environment server
                        </div>
                        <div className="text-[11px] text-amber-800 mt-0.5">
                          Siapkan bucket publik <code className="font-mono font-semibold">{storageStatus.bucket}</code> di Supabase Storage serta isi env <code className="font-mono">SUPABASE_URL</code> dan <code className="font-mono">SUPABASE_SERVICE_ROLE_KEY</code> di server sebelum mengunggah logo perusahaan.
                        </div>
                      </div>
                    </div>
                  )}

                  {logoUploadError && (
                    <div className="bg-rose-50 border border-rose-200 rounded px-3.5 py-2 text-xs text-rose-800 flex items-center justify-between gap-2">
                      <span>{logoUploadError}</span>
                      <button
                        type="button"
                        onClick={() => setLogoUploadError(null)}
                        className="text-rose-700 underline font-semibold shrink-0"
                      >
                        Tutup
                      </button>
                    </div>
                  )}

                  {logoUploadWarning && (
                    <div className="bg-amber-50 border border-amber-200 rounded px-3.5 py-2 text-xs text-amber-900 flex items-center justify-between gap-2">
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                        <span>{logoUploadWarning}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setLogoUploadWarning(null)}
                        className="text-amber-800 underline font-semibold shrink-0"
                      >
                        Tutup
                      </button>
                    </div>
                  )}

                  {showNewCompany && onCreateCompany && (
                    <div className="border border-emerald-200 bg-emerald-50/40 rounded-lg p-4 space-y-3 text-xs">
                      <div className="flex items-center justify-between">
                        <h3 className="font-bold text-slate-900">
                          Tambah Entitas Perusahaan Baru (Trading / Cabang)
                        </h3>
                        <span className="text-[11px] text-slate-500">
                          Otomatis terdaftar di Company Switcher &amp; Urutan Dokumen
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            Kode Perusahaan (Unik)
                          </label>
                          <input
                            type="text"
                            value={newCoCode}
                            onChange={(e) =>
                              setNewCoCode(
                                e.target.value
                                  .toUpperCase()
                                  .replace(/[^A-Z0-9_-]/g, '')
                                  .slice(0, 12)
                              )
                            }
                            placeholder="Contoh: HCS / BBA / SNI"
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono uppercase"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            Nama Pendek (Header)
                          </label>
                          <input
                            type="text"
                            value={newCoShortName}
                            onChange={(e) => setNewCoShortName(e.target.value)}
                            placeholder="Contoh: HCS Trading"
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            Peran Bisnis Entitas
                          </label>
                          <select
                            value={newCoRole}
                            onChange={(e) =>
                              setNewCoRole(
                                e.target.value === 'manufacturer_maklon'
                                  ? 'manufacturer_maklon'
                                  : 'trading'
                              )
                            }
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                          >
                            <option value="trading">Trading Company (Penjualan &amp; Distribusi)</option>
                            <option value="manufacturer_maklon">Manufaktur &amp; Jasa Maklon</option>
                          </select>
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block font-semibold text-slate-700 mb-1">
                            Nama Badan Hukum Resmi
                          </label>
                          <input
                            type="text"
                            value={newCoLegalName}
                            onChange={(e) => setNewCoLegalName(e.target.value)}
                            placeholder="Contoh: PT Herbal Cipta Sejahtera"
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            NPWP Badan Hukum
                          </label>
                          <input
                            type="text"
                            value={newCoNpwp}
                            onChange={(e) => setNewCoNpwp(e.target.value)}
                            placeholder="00.000.000.0-000.000"
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            Telepon Resmi
                          </label>
                          <input
                            type="text"
                            value={newCoPhone}
                            onChange={(e) => setNewCoPhone(e.target.value)}
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            Email Resmi
                          </label>
                          <input
                            type="email"
                            value={newCoEmail}
                            onChange={(e) => setNewCoEmail(e.target.value)}
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                          />
                        </div>
                        {newCoRole === 'manufacturer_maklon' && (
                          <div>
                            <label className="block font-semibold text-slate-700 mb-1">
                              Kode Fasilitas CPOBAB / BPOM
                            </label>
                            <input
                              type="text"
                              value={newCoBpom}
                              onChange={(e) => setNewCoBpom(e.target.value)}
                              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono"
                            />
                          </div>
                        )}
                        <div className="sm:col-span-3">
                          <label className="block font-semibold text-slate-700 mb-1">
                            Alamat Badan Hukum
                          </label>
                          <input
                            type="text"
                            value={newCoAddress}
                            onChange={(e) => setNewCoAddress(e.target.value)}
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                          />
                        </div>
                        <div className="sm:col-span-3 space-y-2">
                          <label className="block font-semibold text-slate-700">
                            {t('settings.companyLogo.cardHint')}
                          </label>
                          <div className="flex flex-wrap items-center gap-3">
                            <label className="px-3 py-1.5 rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                              <Upload className="w-3.5 h-3.5" />
                              <span>{newCoLogoFile ? 'Ganti File Logo' : 'Pilih File Logo'}</span>
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                className="sr-only"
                                onChange={async (e) => {
                                  const file = e.target.files?.[0];
                                  e.target.value = '';
                                  if (!file) return;
                                  await openLogoProcessor(file, 'new');
                                }}
                              />
                            </label>
                            {newCoLogoFile && newCoLogoPreviewUrl ? (
                              <div className="flex items-center gap-2 bg-white border border-slate-200 rounded px-2 py-1">
                                <span className="h-9 w-9 rounded border border-slate-200 bg-white p-0.5 flex items-center justify-center shrink-0 overflow-hidden">
                                  <img
                                    src={newCoLogoPreviewUrl}
                                    alt="Preview Logo Baru"
                                    className="w-full h-full object-contain"
                                  />
                                </span>
                                <span className="text-[11px] text-slate-600 max-w-[180px] truncate">
                                  {newCoLogoFile.name} ({Math.max(1, Math.round(newCoLogoFile.size / 1024))} KB)
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setNewCoLogoFile(null);
                                    setLogoUploadWarning(null);
                                  }}
                                  className="text-[11px] text-rose-700 font-semibold hover:underline"
                                >
                                  Hapus
                                </button>
                              </div>
                            ) : (
                              <span className="text-[11px] text-slate-500">
                                Belum ada file dipilih. Logo diunggah ke bucket{' '}
                                <code className="font-mono">{storageStatus?.bucket || 'company-logos'}</code> setelah entitas dibuat.
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="flex justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setNewCoLogoFile(null);
                            setShowNewCompany(false);
                          }}
                          className="px-3 py-1.5 border border-slate-300 bg-white text-slate-700 rounded font-medium"
                        >
                          Batal
                        </button>
                        <button
                          type="button"
                          disabled={
                            busyId === 'create-company' ||
                            newCoCode.trim().length < 2 ||
                            !newCoLegalName.trim()
                          }
                          onClick={async () => {
                            await onCreateCompany(
                              {
                                code: newCoCode.trim(),
                                legalName: newCoLegalName.trim(),
                                shortName: newCoShortName.trim() || newCoCode.trim(),
                                companyRole: newCoRole,
                                npwp: newCoNpwp.trim(),
                                phone: newCoPhone.trim(),
                                email: newCoEmail.trim(),
                                address: newCoAddress.trim(),
                                bpomFacilityCode:
                                  newCoRole === 'manufacturer_maklon'
                                    ? newCoBpom.trim()
                                    : undefined,
                              },
                              newCoLogoFile
                            );
                            setNewCoCode('');
                            setNewCoLegalName('');
                            setNewCoShortName('');
                            setNewCoNpwp('');
                            setNewCoPhone('');
                            setNewCoEmail('');
                            setNewCoAddress('');
                            setNewCoLogoFile(null);
                            setShowNewCompany(false);
                          }}
                          className="px-3.5 py-1.5 text-white font-semibold rounded inline-flex items-center gap-1.5 disabled:opacity-50"
                          style={{ backgroundColor: accentColor }}
                        >
                          <Plus className="w-3.5 h-3.5" />
                          {busyId === 'create-company' ? 'Menyimpan...' : 'Simpan Perusahaan Baru'}
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 [&>*]:min-w-0">
                    {(data.allCompanies || []).map((c) => {
                      const draft = companyDrafts[c.id] || {
                        code: c.code,
                        legalName: c.legalName,
                        shortName: c.shortName,
                        npwp: c.npwp || '',
                        phone: c.phone || '',
                        email: c.email || '',
                        address: c.address || '',
                        bpomFacilityCode: c.bpomFacilityCode || '',
                      };
                      const isTrading = c.companyRole === 'trading';
                      const needsOfficialName =
                        isTrading &&
                        draft.legalName.toLowerCase().includes('lengkapi nama badan hukum');
                      const isCoBusy = busyId === `company-${c.id}`;
                      const isDeleteBusy = busyId === `delete-company-${c.id}`;
                      const isPrimaryShi = c.code === 'SHI' && !isTrading;
                      const canDeleteCo =
                        Boolean(onDeleteCompany) &&
                        !isPrimaryShi &&
                        (data.allCompanies || []).length > 1;

                      return (
                        <div
                          key={c.id}
                          className={`border rounded-lg p-4 space-y-3 text-xs ${
                            needsOfficialName
                              ? 'border-amber-300 bg-amber-50/30'
                              : 'border-slate-200 bg-slate-50/40'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                  isTrading
                                    ? 'bg-teal-700 text-white'
                                    : 'bg-[#2E7D32] text-white'
                                }`}
                              >
                                {draft.code || c.code}
                              </span>
                              <span className="font-bold text-slate-900">
                                {isTrading
                                  ? 'Perusahaan Trading & Distribusi'
                                  : 'Perusahaan Manufaktur & Maklon'}
                              </span>
                            </div>
                            {needsOfficialName && (
                              <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-semibold">
                                Lengkapi Badan Hukum
                              </span>
                            )}
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="sm:col-span-2">
                              <label className="block font-semibold text-slate-700 mb-1">
                                Nama Badan Hukum Resmi
                              </label>
                              <input
                                type="text"
                                value={draft.legalName}
                                onChange={(e) =>
                                  setCompanyDrafts((prev) => ({
                                    ...prev,
                                    [c.id]: { ...draft, legalName: e.target.value },
                                  }))
                                }
                                placeholder={
                                  isTrading
                                    ? 'Contoh: PT Sentra Niaga Herbal'
                                    : 'PT Sentra Herbal Internasional'
                                }
                                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                              />
                            </div>
                            <div>
                              <label className="block font-semibold text-slate-700 mb-1">
                                Kode Perusahaan
                              </label>
                              <input
                                type="text"
                                value={draft.code}
                                onChange={(e) =>
                                  setCompanyDrafts((prev) => ({
                                    ...prev,
                                    [c.id]: {
                                      ...draft,
                                      code: e.target.value
                                        .toUpperCase()
                                        .replace(/[^A-Z0-9_-]/g, '')
                                        .slice(0, 12),
                                    },
                                  }))
                                }
                                placeholder="SHI / HCS / BBA"
                                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono uppercase"
                              />
                            </div>
                            <div>
                              <label className="block font-semibold text-slate-700 mb-1">
                                Nama Pendek (Header)
                              </label>
                              <input
                                type="text"
                                value={draft.shortName}
                                onChange={(e) =>
                                  setCompanyDrafts((prev) => ({
                                    ...prev,
                                    [c.id]: { ...draft, shortName: e.target.value },
                                  }))
                                }
                                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                              />
                            </div>
                            <div>
                              <label className="block font-semibold text-slate-700 mb-1">
                                NPWP Badan Hukum
                              </label>
                              <input
                                type="text"
                                value={draft.npwp}
                                onChange={(e) =>
                                  setCompanyDrafts((prev) => ({
                                    ...prev,
                                    [c.id]: { ...draft, npwp: e.target.value },
                                  }))
                                }
                                placeholder="00.000.000.0-000.000"
                                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono"
                              />
                            </div>
                            <div>
                              <label className="block font-semibold text-slate-700 mb-1">
                                Telepon Resmi
                              </label>
                              <input
                                type="text"
                                value={draft.phone}
                                onChange={(e) =>
                                  setCompanyDrafts((prev) => ({
                                    ...prev,
                                    [c.id]: { ...draft, phone: e.target.value },
                                  }))
                                }
                                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <label className="block font-semibold text-slate-700 mb-1">
                                Email Resmi
                              </label>
                              <input
                                type="email"
                                value={draft.email}
                                onChange={(e) =>
                                  setCompanyDrafts((prev) => ({
                                    ...prev,
                                    [c.id]: { ...draft, email: e.target.value },
                                  }))
                                }
                                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                              />
                            </div>
                            {!isTrading && (
                              <div className="sm:col-span-2">
                                <label className="block font-semibold text-slate-700 mb-1">
                                  Kode Fasilitas CPOBAB / BPOM
                                </label>
                                <input
                                  type="text"
                                  value={draft.bpomFacilityCode}
                                  onChange={(e) =>
                                    setCompanyDrafts((prev) => ({
                                      ...prev,
                                      [c.id]: { ...draft, bpomFacilityCode: e.target.value },
                                    }))
                                  }
                                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono"
                                />
                              </div>
                            )}
                            <div className="sm:col-span-2">
                              <label className="block font-semibold text-slate-700 mb-1">
                                Alamat Badan Hukum
                              </label>
                              <input
                                type="text"
                                value={draft.address}
                                onChange={(e) =>
                                  setCompanyDrafts((prev) => ({
                                    ...prev,
                                    [c.id]: { ...draft, address: e.target.value },
                                  }))
                                }
                                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                              />
                            </div>
                            <div className="sm:col-span-2 space-y-1.5">
                              <label className="block font-semibold text-slate-700">
                                {t('settings.companyLogo.cardHint')}
                              </label>
                              <div className="flex flex-wrap items-center gap-2.5 bg-white border border-slate-200 rounded p-2">
                                {c.logoUrl && !logoPreviewFailedIds[c.id] ? (
                                  <CompanyLogoImg
                                    src={c.logoUrl}
                                    companyId={c.id}
                                    alt={draft.shortName || draft.code}
                                    surface="settings"
                                    className="w-10 h-10"
                                    fallback={
                                      <span className="text-[10px] font-bold uppercase text-slate-600">
                                        {draft.code || c.code}
                                      </span>
                                    }
                                  />
                                ) : (
                                  <span
                                    className={`h-10 w-10 rounded text-[10px] font-bold uppercase shrink-0 flex items-center justify-center ${
                                      isTrading
                                        ? 'bg-teal-100 text-teal-800'
                                        : 'bg-emerald-100 text-emerald-800'
                                    }`}
                                  >
                                    {draft.code || c.code}
                                  </span>
                                )}
                                <div className="flex-1 min-w-[150px] text-[11px] text-slate-500">
                                  {c.logoUrl
                                    ? 'Logo tersimpan & aktif di Navbar, App Switcher, serta Favicon.'
                                    : 'Belum ada logo khusus (memakai monogram kode perusahaan).'}
                                </div>
                                {onUploadCompanyLogo && (
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <label
                                      className={`px-2.5 py-1.5 rounded border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                                        busyId === `upload-logo-${c.id}`
                                          ? 'opacity-60 pointer-events-none'
                                          : ''
                                      }`}
                                    >
                                      {busyId === `upload-logo-${c.id}` ? (
                                        <Loader2 className="w-3 h-3 animate-spin" />
                                      ) : (
                                        <Upload className="w-3 h-3" />
                                      )}
                                      <span>
                                        {busyId === `upload-logo-${c.id}`
                                          ? 'Mengunggah...'
                                          : c.logoUrl
                                            ? 'Ganti Logo'
                                            : 'Upload Logo'}
                                      </span>
                                      <input
                                        type="file"
                                        accept="image/png,image/jpeg,image/webp"
                                        className="sr-only"
                                        disabled={busyId === `upload-logo-${c.id}`}
                                        onChange={async (e) => {
                                          const file = e.target.files?.[0];
                                          e.target.value = '';
                                          if (!file) return;
                                          await openLogoProcessor(file, c.id);
                                        }}
                                      />
                                    </label>
                                    {c.logoUrl && onClearCompanyLogo && (
                                      <button
                                        type="button"
                                        disabled={busyId === `clear-logo-${c.id}`}
                                        onClick={() => onClearCompanyLogo(c.id)}
                                        className="px-2 py-1.5 rounded border border-slate-200 text-slate-600 hover:bg-slate-100 font-medium disabled:opacity-50"
                                      >
                                        {busyId === `clear-logo-${c.id}` ? '...' : 'Hapus'}
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                              <CompanyFaviconPreview
                                company={{
                                  id: c.id,
                                  code: draft.code || c.code,
                                  shortName: draft.shortName || c.shortName,
                                  legalName: draft.legalName || c.legalName,
                                  companyRole: c.companyRole,
                                  logoUrl: c.logoUrl,
                                  accentColor: isTrading ? '#0F766E' : accentColor,
                                }}
                                headingLabel={t('settings.companyLogo.faviconPreviewLabel')}
                                tabLightLabel={t('settings.companyLogo.tabLight')}
                                tabDarkLabel={t('settings.companyLogo.tabDark')}
                              />
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-1">
                            <div>
                              {canDeleteCo && onDeleteCompany && (
                                confirmDeleteCompanyId === c.id ? (
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={isDeleteBusy}
                                      onClick={async () => {
                                        await onDeleteCompany(c.id);
                                        setConfirmDeleteCompanyId(null);
                                      }}
                                      className="px-2.5 py-1 bg-rose-600 text-white font-semibold rounded hover:bg-rose-700 disabled:opacity-50"
                                    >
                                      {isDeleteBusy ? 'Menghapus...' : 'Yakin Hapus'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteCompanyId(null)}
                                      className="px-2 py-1 border border-slate-300 bg-white text-slate-600 rounded"
                                    >
                                      Batal
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteCompanyId(c.id)}
                                    className="px-2.5 py-1.5 text-rose-700 hover:bg-rose-50 border border-rose-200 rounded inline-flex items-center gap-1"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    Hapus
                                  </button>
                                )
                              )}
                            </div>
                            {dirtyCompanyProfileIds.includes(c.id) && (
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                                {t('settings.save.seqModifiedTag')}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {isAdmin && onFetchCompanySequences && (
                <div className="bg-white border border-slate-200 rounded p-6 space-y-4 text-xs w-full min-w-0">
                  <div className="border-b border-slate-100 pb-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-start gap-2">
                      <Hash className="w-4 h-4 text-[#2E7D32] mt-0.5 shrink-0" />
                      <div>
                        <h2 className="text-sm font-bold text-slate-900">
                          Penomoran Dokumen Perusahaan ({activeCompany?.code || 'ERP'})
                        </h2>
                        <p className="text-slate-500 mt-0.5">
                          Atur prefix, digit padding (3–8), dan nomor urut berikutnya untuk perusahaan aktif. Nomor urut hanya boleh maju.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={loadingSequences}
                      onClick={() => void loadCompanySequences()}
                      className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded font-semibold inline-flex items-center gap-1.5"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${loadingSequences ? 'animate-spin' : ''}`} />
                      <span>Muat Ulang</span>
                    </button>
                  </div>

                  {sequenceError && (
                    <div className="px-3 py-2 rounded bg-rose-50 border border-rose-200 text-rose-800">
                      {sequenceError}
                    </div>
                  )}

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                          <th className="py-2 px-3">Dokumen</th>
                          <th className="py-2 px-3">Tahun</th>
                          <th className="py-2 px-3">Prefix</th>
                          <th className="py-2 px-3">Padding</th>
                          <th className="py-2 px-3">Next Number</th>
                          <th className="py-2 px-3">Preview</th>
                          <th className="py-2 px-3 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {isLoading || loadingSequences ? (
                          <SkeletonTable bodyOnly rows={5} cols={7} />
                        ) : (
                          <>
                        {sequences.map((seq) => {
                          const d = sequenceDrafts[seq.id] || {
                            prefix: seq.prefix,
                            nextNumber: seq.nextNumber,
                            padding: seq.padding,
                          };
                          const preview = `${d.prefix || seq.prefix}/${seq.fiscalYear}/${String(
                            Math.max(1, Number(d.nextNumber) || 1)
                          ).padStart(Math.min(8, Math.max(3, Number(d.padding) || 4)), '0')}`;
                          const isSeqBusy = busyId === `seq-${seq.id}`;
                          const changed =
                            d.prefix !== seq.prefix ||
                            Number(d.nextNumber) !== seq.nextNumber ||
                            Number(d.padding) !== seq.padding;

                          return (
                            <tr key={seq.id} className="hover:bg-slate-50/60">
                              <td className="py-2 px-3 font-mono font-bold text-slate-800">
                                {seq.docType}
                              </td>
                              <td className="py-2 px-3 font-mono text-slate-600">
                                {seq.fiscalYear}
                              </td>
                              <td className="py-2 px-3">
                                <input
                                  type="text"
                                  value={d.prefix}
                                  onChange={(e) =>
                                    setSequenceDrafts((prev) => ({
                                      ...prev,
                                      [seq.id]: { ...d, prefix: e.target.value },
                                    }))
                                  }
                                  className="w-36 px-2 py-1 border border-slate-300 rounded font-mono text-[11px] bg-white"
                                />
                              </td>
                              <td className="py-2 px-3">
                                <input
                                  type="number"
                                  min={3}
                                  max={8}
                                  value={d.padding}
                                  onChange={(e) =>
                                    setSequenceDrafts((prev) => ({
                                      ...prev,
                                      [seq.id]: { ...d, padding: Number(e.target.value) },
                                    }))
                                  }
                                  className="w-16 px-2 py-1 border border-slate-300 rounded font-mono text-[11px] bg-white"
                                />
                              </td>
                              <td className="py-2 px-3">
                                <input
                                  type="number"
                                  min={seq.nextNumber}
                                  value={d.nextNumber}
                                  onChange={(e) =>
                                    setSequenceDrafts((prev) => ({
                                      ...prev,
                                      [seq.id]: { ...d, nextNumber: Number(e.target.value) },
                                    }))
                                  }
                                  className="w-20 px-2 py-1 border border-slate-300 rounded font-mono text-[11px] bg-white"
                                />
                              </td>
                              <td className="py-2 px-3 font-mono text-[11px] text-emerald-800 font-semibold">
                                {preview}
                              </td>
                              <td className="py-2 px-3 text-right">
                                {changed ? (
                                  <span
                                    className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                                      Number(d.nextNumber) < seq.nextNumber || !d.prefix.trim()
                                        ? 'text-rose-700 dark:text-rose-400'
                                        : 'text-amber-700 dark:text-amber-400'
                                    }`}
                                  >
                                    <span
                                      className={`w-1.5 h-1.5 rounded-full ${
                                        Number(d.nextNumber) < seq.nextNumber || !d.prefix.trim()
                                          ? 'bg-rose-500'
                                          : 'bg-amber-500'
                                      }`}
                                    />
                                    {t('settings.save.seqModifiedTag')}
                                  </span>
                                ) : (
                                  <span className="text-slate-300 dark:text-slate-600">—</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                        {!loadingSequences && sequences.length === 0 && (
                          <tr>
                            <td colSpan={7} className="py-6 text-center text-slate-500">
                              Belum ada urutan nomor dokumen terdaftar untuk perusahaan ini.
                            </td>
                          </tr>
                        )}
                          </>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {isAdmin && onFetchIntegrityCheck && (
                <div className="bg-white border border-slate-200 rounded p-6 space-y-4 text-xs w-full min-w-0">
                  <div className="border-b border-slate-100 pb-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900">
                        Audit Integritas Data ERP ({data.activeCompany?.code || 'ERP'})
                      </h2>
                      <p className="text-slate-500 mt-0.5">
                        Validasi silang otomatis antar SO, DO 2-Layer, Faktur/Residual, Jurnal GL, dan Stok Lot tanpa mengubah histori transaksi.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={loadingIntegrity}
                        onClick={async () => {
                          setLoadingIntegrity(true);
                          setIntegrityNote(null);
                          try {
                            const rep = await onFetchIntegrityCheck();
                            setIntegrityReport(rep);
                          } catch (e: unknown) {
                            setIntegrityNote(translateApiError(e, t, 'Gagal menjalankan audit'));
                          } finally {
                            setLoadingIntegrity(false);
                          }
                        }}
                        className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded font-semibold inline-flex items-center gap-1.5"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${loadingIntegrity ? 'animate-spin' : ''}`} />
                        <span>Jalankan Cek Integritas</span>
                      </button>
                      {integrityReport && integrityReport.repairableIssues > 0 && onRepairIntegrityCheck && (
                        <button
                          type="button"
                          disabled={repairingIntegrity}
                          onClick={async () => {
                            setRepairingIntegrity(true);
                            try {
                              const res = await onRepairIntegrityCheck();
                              setIntegrityReport(res.report);
                              setIntegrityNote(
                                `Berhasil memperbaiki: ${res.repaired.residualsRepaired} residual, ${res.repaired.generatedInvoiceJournals} jurnal faktur, ${res.repaired.generatedPaymentJournals} jurnal pembayaran, ${res.repaired.sosResynced} SO.`
                              );
                            } catch (e: unknown) {
                              setIntegrityNote(translateApiError(e, t, 'Gagal memperbaiki integritas'));
                            } finally {
                              setRepairingIntegrity(false);
                            }
                          }}
                          className="px-3 py-1.5 bg-[#2E7D32] hover:bg-[#236327] text-white rounded font-semibold inline-flex items-center gap-1.5"
                        >
                          {repairingIntegrity ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wrench className="w-3.5 h-3.5" />}
                          <span>Perbaiki Non-Destruktif</span>
                        </button>
                      )}
                    </div>
                  </div>
                  {integrityNote && (
                    <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-3 py-2 rounded">
                      {integrityNote}
                    </div>
                  )}
                  {integrityReport && (
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded">
                      {integrityReport.checks.map((chk) => (
                        <div key={chk.key} className="p-3 flex items-start justify-between gap-3">
                          <div className="flex items-start gap-2">
                            {chk.severity === 'ok' ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                            ) : (
                              <AlertTriangle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                            )}
                            <div>
                              <div className="font-semibold text-slate-900">{chk.label}</div>
                              <div className="text-slate-600">{chk.detail}</div>
                              {chk.sampleRefs.length > 0 && (
                                <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                                  {chk.sampleRefs.join(', ')}
                                </div>
                              )}
                            </div>
                          </div>
                          <span className="font-mono text-[11px] font-semibold">
                            {chk.issueCount === 0 ? 'OK' : `${chk.issueCount} temuan`}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 2. USER ACCOUNT, APPROVALS & WORKSPACE MEMBERS */}
          {effectiveSubMenu === 'users' && isAdmin && (
            <div className="w-full min-w-0 space-y-6">
              {showNewMember && (
                <div className="bg-white border border-emerald-300 rounded-xl overflow-hidden w-full min-w-0">
                  <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between gap-2 bg-emerald-50/40">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        Tambah Akun Anggota Tim
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        Daftarkan profil tim internal (Sales, Produksi, Gudang, Keuangan).
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowNewMember(false)}
                      className="px-2.5 py-1 text-xs text-slate-600 hover:text-slate-900 border border-slate-200 bg-white rounded-lg"
                    >
                      Tutup
                    </button>
                  </div>
                  <form
                    onSubmit={handleCreateMemberSubmit}
                    className="p-5 bg-slate-50/50 space-y-4 text-xs"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Nama Lengkap
                        </label>
                        <input
                          required
                          type="text"
                          value={memberName}
                          onChange={(e) => setMemberName(e.target.value)}
                          placeholder="Budi Santoso"
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Email User
                        </label>
                        <input
                          required
                          type="email"
                          value={memberEmail}
                          onChange={(e) => setMemberEmail(e.target.value)}
                          placeholder="budi@perusahaan.co.id"
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Role / Jabatan
                        </label>
                        <select
                          value={memberRole}
                          onChange={(e) => setMemberRole(e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                        >
                          <option value="admin">Administrator</option>
                          <option value="sales">Sales &amp; Marketing</option>
                          <option value="purchasing">Purchasing / Pengadaan</option>
                          <option value="manufacturing">Operator / Staff Produksi</option>
                          <option value="production_leader">Leader Produksi</option>
                          <option value="qc">Quality Control (QC / QA CPOBAB)</option>
                          <option value="warehouse">Gudang &amp; Logistik</option>
                          <option value="accounting">Akuntansi &amp; Keuangan</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Departemen
                        </label>
                        <input
                          type="text"
                          value={memberDept}
                          onChange={(e) => setMemberDept(e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="font-semibold text-slate-700 mb-1.5">
                        Akses Modul yang Diizinkan:
                      </div>
                      <div className="flex flex-wrap gap-3">
                        {ALL_MODULES.map((m) => {
                          const checked = memberModules.includes(m.key);
                          return (
                            <label
                              key={m.key}
                              className="inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setMemberModules((prev) =>
                                    prev.includes(m.key)
                                      ? prev.filter((k) => k !== m.key)
                                      : [...prev, m.key]
                                  )
                                }
                                className="accent-[#714B67]"
                              />
                              <span>{appLabels[m.key] || m.defaultLabel}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowNewMember(false)}
                        className="px-3 py-1.5 border border-slate-300 bg-white rounded text-slate-700"
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        disabled={busyId === 'create-member'}
                        className="px-3.5 py-1.5 text-white font-semibold rounded"
                        style={{ backgroundColor: accentColor }}
                      >
                        Simpan User
                      </button>
                    </div>
                  </form>
                </div>
              )}

              <UserAccessManagementPanel
                currentUserId={data.user.id}
                currentDisplayName={displayName}
                onChangeCurrentDisplayName={setDisplayName}
                onSaveSelfProfile={handleSaveAllSettings}
                isSavingSelfProfile={isSaving}
                registeredUsers={data.registeredUsers || []}
                userCompanyMatrix={data.userCompanyMatrix || []}
                allCompanies={data.allCompanies || []}
                activeCompanyId={activeCompany?.id ?? null}
                appLabels={appLabels}
                accentColor={accentColor}
                busyId={busyId}
                isLoading={isLoading}
                jobDeskPresets={JOB_DESK_PRESETS}
                getDefaultActionsForRole={getClientDefaultActionsForRole}
                userDrafts={userDrafts}
                setUserDrafts={setUserDrafts}
                companyMatrixDrafts={companyMatrixDrafts}
                setCompanyMatrixDrafts={setCompanyMatrixDrafts}
                onUpdateUserAccess={onUpdateUserAccess}
                onUpdateUserCompanies={onUpdateUserCompanies}
                onDeleteCompanyUser={onDeleteCompanyUser}
                onOpenNewMemberForm={() => setShowNewMember(true)}
                onChangeSubMenu={handleSelectSubMenu}
              />

              {data.workspaceMembers.length > 0 && (
                <div className="bg-white border border-slate-200 rounded-xl w-full min-w-0">
                  <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-bold text-slate-900">
                        Daftar Anggota Tim Internal ({data.workspaceMembers.length})
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Profil anggota operasional perusahaan aktif.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowNewMember((v) => !v)}
                      className="px-3 py-1.5 text-xs font-semibold text-white rounded-lg flex items-center gap-1.5 shrink-0"
                      style={{ backgroundColor: accentColor }}
                    >
                      <Plus className="w-3.5 h-3.5" /> Tambah User
                    </button>
                  </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                      <th className="py-2.5 px-4">Nama</th>
                      <th className="py-2.5 px-4">Email</th>
                      <th className="py-2.5 px-4">Role & Departemen</th>
                      <th className="py-2.5 px-4">Modul Diizinkan</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.workspaceMembers.map((m) => {
                      let mods: string[] = [];
                      try {
                        mods = JSON.parse(m.allowedModulesJson);
                      } catch {
                        mods = [];
                      }
                      return (
                        <tr key={m.id}>
                          <td className="py-3 px-4 font-semibold text-slate-900">
                            {m.fullName}
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-600">{m.email}</td>
                          <td className="py-3 px-4 text-slate-700">
                            <span className="uppercase font-semibold">{m.role}</span> ·{' '}
                            {m.department}
                          </td>
                          <td className="py-3 px-4 text-slate-600">
                            {mods.join(', ') || '-'}
                          </td>
                          <td className="py-3 px-4">
                            <button
                              type="button"
                              onClick={() => onToggleMember(m.id)}
                              className={`font-semibold ${
                                m.isActive ? 'text-emerald-700' : 'text-slate-400'
                              }`}
                            >
                              {m.isActive ? 'Aktif' : 'Nonaktif'}
                            </button>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => onDeleteMember(m.id)}
                              className="text-slate-400 hover:text-rose-600"
                              title="Hapus User"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                    {data.workspaceMembers.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-slate-500">
                          Belum ada user tambahan. Klik &quot;Tambah User&quot; untuk mendaftarkan tim Anda.
                        </td>
                      </tr>
                    )}
                  </tbody>
                  </table>
                  </div>
                </div>
              )}

              <div className="bg-white border border-slate-200 rounded-xl w-full min-w-0">
                <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      {t('settings.audit.title')}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {t('settings.audit.subtitle')}
                    </p>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-semibold">
                    {t('settings.audit.recentCount', { count: (data.auditLogs || []).length })}
                  </span>
                </div>
                <div className="max-h-72 overflow-y-auto overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                        <th className="py-2 px-4">{t('settings.audit.colTime')}</th>
                        <th className="py-2 px-4">{t('settings.audit.colAction')}</th>
                        <th className="py-2 px-4">{t('settings.audit.colEntity')}</th>
                        <th className="py-2 px-4">{t('settings.audit.colSummary')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(data.auditLogs || []).slice(0, 30).map((log) => (
                        <tr key={log.id} className="hover:bg-slate-50/70">
                          <td className="py-2 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                            {log.createdAt ? formatDateTime(log.createdAt) : '-'}
                          </td>
                          <td className="py-2 px-4">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${
                                log.action === 'access_denied'
                                  ? 'bg-rose-100 text-rose-800'
                                  : log.action.includes('cross_company')
                                    ? 'bg-teal-100 text-teal-800'
                                    : 'bg-slate-100 text-slate-800'
                              }`}
                            >
                              {log.action}
                            </span>
                          </td>
                          <td className="py-2 px-4 text-slate-600">{log.entityType}</td>
                          <td className="py-2 px-4 text-slate-800">{log.summary}</td>
                        </tr>
                      ))}
                      {(data.auditLogs || []).length === 0 && (
                        <tr>
                          <td colSpan={4} className="py-6 text-center text-slate-500">
                            {t('settings.audit.empty')}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 3. APPEARANCE & MODULE CUSTOMIZATION */}
          {effectiveSubMenu === 'appearance' && hasCompanySettingsAccess && (
            <div className="w-full min-w-0 space-y-6">
              <div className="bg-white border border-slate-200 rounded p-6 space-y-5 text-xs w-full min-w-0">
                <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-3">
                  {t('settings.appearance.title')}
                </h2>

                <div>
                  <label className="block font-semibold text-slate-700 mb-2">
                    Warna Aksen Utama Aplikasi
                  </label>
                  <div className="flex flex-wrap gap-3">
                    {THEME_PRESETS.map((preset) => {
                      const active = accentColor.toLowerCase() === preset.hex.toLowerCase();
                      return (
                        <button
                          key={preset.hex}
                          type="button"
                          onClick={() => setAccentColor(preset.hex)}
                          className={`px-3 py-2 rounded border flex items-center gap-2 transition-colors ${
                            active
                              ? 'border-slate-900 bg-slate-50 font-semibold'
                              : 'border-slate-200 hover:border-slate-400'
                          }`}
                        >
                          <span
                            className="w-4 h-4 rounded-sm flex items-center justify-center text-white"
                            style={{ backgroundColor: preset.hex }}
                          >
                            {active && <Check className="w-3 h-3 stroke-[3]" />}
                          </span>
                          <span>{preset.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 [&>*]:min-w-0">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1.5">
                      Kepadatan Baris Tabel
                    </label>
                    <select
                      value={uiDensity}
                      onChange={(e) => setUiDensity(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded bg-white"
                    >
                      <option value="compact">Compact (Odoo Enterprise Dense)</option>
                      <option value="comfortable">Comfortable (Lebih Lega)</option>
                    </select>
                  </div>

                  <div className="flex items-center justify-between border border-slate-200 rounded px-3.5 py-2.5">
                    <div>
                      <div className="font-semibold text-slate-800">
                        Tampilkan Strip Ringkasan Sales
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Kartu Untuk Dikonfirmasi / Dikirim / Faktur & KPI 7 hari
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={showSalesSummary}
                      onChange={(e) => setShowSalesSummary(e.target.checked)}
                      className="w-4 h-4 accent-[#714B67]"
                    />
                  </div>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded p-6 text-xs w-full min-w-0">
                <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-3">
                  Kustomisasi Modul di Menu Utama (Tampil / Sembunyikan & Ubah Nama)
                </h2>
                <p className="text-slate-500 mt-2">
                  Centang modul yang ingin ditampilkan di layar utama Odoo, dan ubah nama label jika ingin disesuaikan dengan istilah pabrik Anda.
                </p>

                <div className="mt-4 divide-y divide-slate-100">
                  {APPEARANCE_MODULES.map((m) => {
                    const isVisible = visibleApps.includes(m.key);
                    return (
                      <div
                        key={m.key}
                        className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <label className="inline-flex items-center gap-2.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={isVisible}
                            onChange={() => toggleModuleVisibility(m.key)}
                            className="w-4 h-4 accent-[#714B67]"
                          />
                          <span className="font-semibold text-slate-800 w-32">
                            {m.defaultLabel}
                          </span>
                        </label>

                        <div className="flex items-center gap-2 flex-1 min-w-0 sm:max-w-lg">
                          <span className="text-slate-400 whitespace-nowrap">
                            Label Tampil:
                          </span>
                          <input
                            type="text"
                            value={appLabels[m.key] ?? ''}
                            placeholder={m.defaultLabel}
                            onChange={(e) =>
                              setAppLabels((prev) => ({
                                ...prev,
                                [m.key]: e.target.value,
                              }))
                            }
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded focus:outline-none focus:border-[#714B67]"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <OrbitLoadingPillDemo
                companies={data.allCompanies || (activeCompany ? [activeCompany] : [])}
                activeAccentColor={accentColor}
              />
            </div>
          )}

          {/* 3B. DOCUMENT PRINT TEMPLATES (PER COMPANY) */}
          {effectiveSubMenu === 'print_templates' && hasCompanySettingsAccess && (
            <DocumentPrintTemplatesPanel data={data} accentColor={accentColor} />
          )}

          {/* 3B2. REPAIR SETTINGS (UNIFIED SettingsSaveProvider — NO STANDALONE SAVE BUTTON) */}
          {effectiveSubMenu === 'repair' && canConfigureRepair && (
            <div className="w-full min-w-0 space-y-5">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded w-full min-w-0">
                <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {t('repair.settings.title')}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {t('repair.settings.subtitle')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadRepairSettings()}
                    disabled={loadingRepairSettings}
                    className="px-2.5 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 rounded inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${loadingRepairSettings ? 'animate-spin' : ''}`}
                    />
                    {t('repair.settings.reload')}
                  </button>
                </div>

                <div className="p-6 space-y-6">
                  {repairSettingsError && (
                    <div className="px-4 py-3 rounded border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300">
                      {repairSettingsError}
                    </div>
                  )}

                  {loadingRepairSettings && !repairDraft ? (
                    <SkeletonTable rows={4} cols={2} />
                  ) : repairDraft ? (
                    <>
                      <label className="flex items-start gap-3 p-4 rounded border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={repairDraft.repairRequireQc}
                          onChange={(e) =>
                            setRepairDraft((prev) =>
                              prev ? { ...prev, repairRequireQc: e.target.checked } : prev
                            )
                          }
                          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                        />
                        <div className="space-y-0.5">
                          <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {t('repair.settings.requireQcLabel')}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {t('repair.settings.requireQcHint')}
                          </div>
                        </div>
                      </label>

                      <div className="space-y-3">
                        <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                          {t('repair.settings.defaultLocationsTitle')}
                        </h3>
                        <datalist id="repair-location-options">
                          {repairLocations.map((loc) => (
                            <option key={loc.id} value={loc.code}>
                              {loc.name}
                            </option>
                          ))}
                        </datalist>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {(
                            [
                              ['repairDefaultSrcLocation', 'repair.settings.srcLocation'],
                              ['repairDefaultDestLocation', 'repair.settings.destLocation'],
                              ['repairDefaultPartsLocation', 'repair.settings.partsLocation'],
                              ['repairDefaultRemovedLocation', 'repair.settings.removedLocation'],
                              ['repairDefaultRecycleLocation', 'repair.settings.recycleLocation'],
                            ] as const
                          ).map(([field, labelKey]) => (
                            <div key={field} className="space-y-1">
                              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                                {t(labelKey)}
                              </label>
                              <input
                                type="text"
                                list="repair-location-options"
                                value={repairDraft[field]}
                                onChange={(e) =>
                                  setRepairDraft((prev) =>
                                    prev ? { ...prev, [field]: e.target.value } : prev
                                  )
                                }
                                className="w-full px-3 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                              />
                            </div>
                          ))}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {t('repair.settings.saveHint')}
                        </p>
                      </div>
                    </>
                  ) : null}
                </div>
              </div>

              {/* Minimal Pricelists Card (edits save via SettingsSaveProvider; new rows via compact form) */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded w-full min-w-0">
                <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {t('repair.pricelist.title')}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {t('repair.pricelist.subtitle')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadRepairPricelists()}
                    disabled={loadingPricelists}
                    className="px-2.5 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 rounded inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${loadingPricelists ? 'animate-spin' : ''}`}
                    />
                    {t('repair.settings.reload')}
                  </button>
                </div>

                <div className="p-6 space-y-4">
                  {pricelistError && (
                    <div className="px-4 py-3 rounded border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300">
                      {pricelistError}
                    </div>
                  )}

                  {onCreateRepairPricelist && (
                    <form
                      onSubmit={(e) => void handleCreatePricelist(e)}
                      className="flex flex-wrap items-end gap-2 pb-4 border-b border-slate-200 dark:border-slate-700"
                    >
                      <div className="flex-1 min-w-[200px] space-y-1">
                        <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                          {t('repair.pricelist.name')}
                        </label>
                        <input
                          type="text"
                          value={newPricelistName}
                          onChange={(e) => setNewPricelistName(e.target.value)}
                          placeholder={t('repair.pricelist.namePh')}
                          className="w-full px-3 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <div className="w-24 space-y-1">
                        <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                          {t('repair.pricelist.currency')}
                        </label>
                        <input
                          type="text"
                          maxLength={8}
                          value={newPricelistCurrency}
                          onChange={(e) => setNewPricelistCurrency(e.target.value.toUpperCase())}
                          className="w-full px-3 py-1.5 text-xs font-mono rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={creatingPricelist || !newPricelistName.trim()}
                        className="px-3 py-1.5 text-xs font-semibold rounded text-white inline-flex items-center gap-1.5 disabled:opacity-50"
                        style={{ backgroundColor: accentColor }}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{t('repair.pricelist.addBtn')}</span>
                      </button>
                    </form>
                  )}

                  {loadingPricelists && pricelistDrafts.length === 0 ? (
                    <SkeletonTable rows={3} cols={3} />
                  ) : pricelistDrafts.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                      {t('repair.pricelist.empty')}
                    </p>
                  ) : (
                    <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded">
                      <table className="w-full text-xs text-left border-collapse">
                        <thead>
                          <tr className="bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                            <th className="py-2 px-3">{t('repair.pricelist.name')}</th>
                            <th className="py-2 px-3 w-28">{t('repair.pricelist.currency')}</th>
                            <th className="py-2 px-3 w-28 text-center">{t('repair.pricelist.active')}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {pricelistDrafts.map((pl) => (
                            <tr key={pl.id}>
                              <td className="py-2 px-3">
                                <input
                                  type="text"
                                  value={pl.name}
                                  onChange={(e) =>
                                    setPricelistDrafts((prev) =>
                                      prev.map((item) =>
                                        item.id === pl.id ? { ...item, name: e.target.value } : item
                                      )
                                    )
                                  }
                                  className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                                />
                              </td>
                              <td className="py-2 px-3">
                                <input
                                  type="text"
                                  maxLength={8}
                                  value={pl.currencyCode}
                                  onChange={(e) =>
                                    setPricelistDrafts((prev) =>
                                      prev.map((item) =>
                                        item.id === pl.id
                                          ? { ...item, currencyCode: e.target.value.toUpperCase() }
                                          : item
                                      )
                                    )
                                  }
                                  className="w-full px-2 py-1 font-mono rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                                />
                              </td>
                              <td className="py-2 px-3 text-center">
                                <input
                                  type="checkbox"
                                  checked={Boolean(pl.isActive)}
                                  onChange={(e) =>
                                    setPricelistDrafts((prev) =>
                                      prev.map((item) =>
                                        item.id === pl.id
                                          ? { ...item, isActive: e.target.checked }
                                          : item
                                      )
                                    )
                                  }
                                  className="h-4 w-4 rounded border-slate-300 accent-emerald-600"
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 3C. PERSONAL SETTINGS (PER-USER PREFERENCES) */}
          {effectiveSubMenu === 'personal' && (
            <PersonalSettingsPanel
              savedPreferences={resolvedPersonalPrefs}
              availableLandingPages={
                availableLandingPages && availableLandingPages.length > 0
                  ? availableLandingPages
                  : [{ key: 'home', label: 'Beranda / App Launcher' }]
              }
              accentColor={accentColor}
              saving={busyId === 'save-personal-prefs' || busyId === 'reset-personal-prefs'}
              onPreviewChange={(draft) => onPreviewPersonalPreferences?.(draft)}
              onSavePreferences={async (draft, opts) => {
                if (onSavePersonalPreferences) {
                  await onSavePersonalPreferences(draft, opts);
                }
              }}
              onResetPreferences={async () => {
                if (onResetPersonalPreferences) {
                  await onResetPersonalPreferences();
                }
              }}
            />
          )}

          {/* 4. EXTERNAL API & WEBHOOK INTEGRATIONS */}
          {effectiveSubMenu === 'integrations' && isAdmin && (
            <div className="w-full min-w-0 space-y-5">
              <div className="bg-white border border-slate-200 rounded w-full min-w-0">
                <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      Integrasi API Eksternal & Webhook
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Hubungkan ke WhatsApp Gateway, e-Reg BPOM, Payment Gateway, Ekspedisi, atau REST API pihak ketiga via proxy server aman.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowNewApi((v) => !v)}
                    className="px-3 py-1.5 text-xs font-semibold text-white rounded flex items-center gap-1.5 shrink-0"
                    style={{ backgroundColor: accentColor }}
                  >
                    <Plus className="w-3.5 h-3.5" /> Tambah API Eksternal
                  </button>
                </div>

                {showNewApi && (
                  <form
                    onSubmit={handleCreateApiSubmit}
                    className="p-5 bg-slate-50 border-b border-slate-200 space-y-4 text-xs"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Nama Integrasi
                        </label>
                        <input
                          required
                          type="text"
                          value={apiName}
                          onChange={(e) => setApiName(e.target.value)}
                          placeholder="Notifikasi WhatsApp Maklon"
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Kategori Layanan
                        </label>
                        <select
                          value={apiCategory}
                          onChange={(e) => setApiCategory(e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                        >
                          <option value="webhook">Webhook Outbound</option>
                          <option value="whatsapp">WhatsApp Gateway</option>
                          <option value="bpom">BPOM / Regulasi</option>
                          <option value="payment">Payment Gateway</option>
                          <option value="shipping">Ekspedisi / Kurir</option>
                          <option value="custom_api">Custom REST API</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Event Pemicu Otomatis
                        </label>
                        <select
                          value={apiTrigger}
                          onChange={(e) => setApiTrigger(e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                        >
                          <option value="so.confirmed">Sales Order Dikonfirmasi</option>
                          <option value="mo.done">Batch Produksi Selesai (QC Pass)</option>
                          <option value="cmr.received">Bahan Titipan Klien Diterima</option>
                          <option value="invoice.posted">Faktur Penjualan Diterbitkan</option>
                          <option value="manual">Manual / On-Demand</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <div className="sm:col-span-3">
                        <label className="block font-semibold text-slate-700 mb-1">
                          Endpoint URL (HTTPS Publik)
                        </label>
                        <input
                          required
                          type="url"
                          value={apiUrl}
                          onChange={(e) => setApiUrl(e.target.value)}
                          placeholder="https://api.layanan-anda.com/v1/webhook"
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Metode HTTP
                        </label>
                        <select
                          value={apiMethod}
                          onChange={(e) => setApiMethod(e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono"
                        >
                          <option value="POST">POST</option>
                          <option value="GET">GET</option>
                          <option value="PUT">PUT</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Autentikasi Server Proxy
                        </label>
                        <select
                          value={apiAuthType}
                          onChange={(e) => setApiAuthType(e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                        >
                          <option value="none">Tanpa Auth (Publik / Signature)</option>
                          <option value="bearer_env">Bearer Token (dari Server Env)</option>
                          <option value="header_env">Custom Header (dari Server Env)</option>
                        </select>
                      </div>

                      {apiAuthType !== 'none' && (
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            Nama Variabel Secret Server
                          </label>
                          <input
                            required
                            type="text"
                            value={apiEnvVar}
                            onChange={(e) => setApiEnvVar(e.target.value.toUpperCase())}
                            placeholder="WA_GATEWAY_TOKEN"
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono"
                          />
                        </div>
                      )}

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          {apiAuthType === 'header_env'
                            ? 'Nama Header Token'
                            : 'Header Tambahan (Opsional)'}
                        </label>
                        <input
                          type="text"
                          value={apiHeaderName}
                          onChange={(e) => setApiHeaderName(e.target.value)}
                          placeholder="X-Api-Key"
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded font-mono"
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-2 text-[11px] text-slate-600 bg-white border border-slate-200 rounded px-3 py-2">
                      <ShieldCheck className="w-4 h-4 text-[#017E84] shrink-0" />
                      <span>
                        Demi keamanan, token/kredensial rahasia tidak disimpan di form UI. Simpan nilainya pada panel Secrets aplikasi dengan nama variabel yang sama (misal <span className="font-mono font-semibold">WA_GATEWAY_TOKEN</span>), lalu server proxy akan menyisipkannya otomatis saat memanggil API eksternal.
                      </span>
                    </div>

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowNewApi(false)}
                        className="px-3 py-1.5 border border-slate-300 bg-white rounded text-slate-700"
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        disabled={busyId === 'create-integration'}
                        className="px-3.5 py-1.5 text-white font-semibold rounded"
                        style={{ backgroundColor: accentColor }}
                      >
                        Simpan Endpoint API
                      </button>
                    </div>
                  </form>
                )}

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                      <th className="py-2.5 px-4">Integrasi</th>
                      <th className="py-2.5 px-4">Endpoint & Metode</th>
                      <th className="py-2.5 px-4">Pemicu & Auth</th>
                      <th className="py-2.5 px-4">Status Uji</th>
                      <th className="py-2.5 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.externalIntegrations.map((item) => {
                      const testInfo = testResultMap[item.id];
                      const statusDisplay = testInfo?.statusText || item.lastTestStatus || '-';
                      return (
                        <tr key={item.id}>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900">{item.name}</div>
                            <div className="text-[11px] text-slate-500 uppercase">
                              {item.category}
                            </div>
                          </td>
                          <td className="py-3 px-4 font-mono text-[11px] text-slate-700 max-w-xs truncate">
                            <span className="font-bold text-[#017E84] mr-1.5">
                              {item.httpMethod}
                            </span>
                            {item.baseUrl}
                          </td>
                          <td className="py-3 px-4 text-[11px] text-slate-600">
                            <div>Event: {item.triggerEvent}</div>
                            <div>
                              Auth:{' '}
                              {item.authType === 'none'
                                ? 'Tanpa Auth'
                                : `${item.authType} (${item.envVarName}) ${
                                    item.envConfigured ? '· Terpasang' : '· Belum diisi di Secrets'
                                  }`}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-[11px]">
                            <button
                              type="button"
                              onClick={() => onToggleIntegration(item.id)}
                              className={`block font-semibold ${
                                item.isActive ? 'text-emerald-700' : 'text-slate-400'
                              }`}
                            >
                              {item.isActive ? 'Aktif' : 'Nonaktif'}
                            </button>
                            <span className="text-slate-500">{statusDisplay}</span>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                            <button
                              type="button"
                              disabled={busyId === `test-api-${item.id}`}
                              onClick={async () => {
                                const res = await onTestIntegration(item.id);
                                setTestResultMap((prev) => ({
                                  ...prev,
                                  [item.id]: {
                                    ok: res.ok,
                                    statusText: res.statusText,
                                  },
                                }));
                              }}
                              className="px-2.5 py-1 border border-slate-300 bg-white hover:bg-slate-50 rounded text-[11px] font-medium inline-flex items-center gap-1"
                            >
                              <Play className="w-3 h-3 text-[#017E84]" />
                              {busyId === `test-api-${item.id}` ? 'Menguji...' : 'Uji Koneksi'}
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteIntegration(item.id)}
                              className="p-1 text-slate-400 hover:text-rose-600 inline-flex"
                              title="Hapus Integrasi"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                    {data.externalIntegrations.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-500">
                          Belum ada integrasi API eksternal terdaftar. Klik &quot;Tambah API Eksternal&quot; untuk mulai menghubungkan layanan luar.
                        </td>
                      </tr>
                    )}
                  </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
      {pendingLogoUpload && (
        <LogoUploadProcessorModal
          file={pendingLogoUpload.file}
          inspection={pendingLogoUpload.inspection}
          accentColor={accentColor}
          onCancel={() => setPendingLogoUpload(null)}
          onConfirm={async (finalFile, warnings) => {
            const target = pendingLogoUpload.target;
            setPendingLogoUpload(null);
            setLogoUploadWarning(warnings.length > 0 ? warnings.join(' ') : null);
            if (target === 'new') {
              setNewCoLogoFile(finalFile);
            } else if (onUploadCompanyLogo) {
              await onUploadCompanyLogo(target, finalFile);
            }
          }}
        />
      )}

      {/* Unsaved Changes Leave Confirmation Modal */}
      {settingsSave?.pendingLeaveAction && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => settingsSave.clearLeaveGuard()}
        >
          <div
            className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg shadow-xl w-full max-w-md p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {t('settings.save.leaveTitle')}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {t('settings.save.leaveDesc', {
                  sections: settingsSave.dirtySections.map((s) => s.label).join(', '),
                })}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-700">
              <button
                type="button"
                onClick={() => settingsSave.clearLeaveGuard()}
                className="px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 rounded"
              >
                {t('settings.save.leaveCancel')}
              </button>
              <button
                type="button"
                onClick={() => {
                  const action = settingsSave.pendingLeaveAction;
                  settingsSave.discardAll();
                  settingsSave.clearLeaveGuard();
                  action?.();
                }}
                className="px-3 py-1.5 text-xs font-semibold border border-rose-300 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 hover:bg-rose-100 rounded"
              >
                {t('settings.save.leaveDiscard')}
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={async () => {
                  const action = settingsSave.pendingLeaveAction;
                  const res = await settingsSave.saveAll();
                  if (!res.cancelled && res.failed.length === 0) {
                    settingsSave.clearLeaveGuard();
                    action?.();
                  }
                }}
                className="px-3.5 py-1.5 text-xs font-semibold text-white rounded disabled:opacity-50"
                style={{ backgroundColor: accentColor }}
              >
                {isSaving ? t('settings.save.saving') : t('settings.save.leaveSave')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sequence Changes Pre-Save Confirmation Modal */}
      {settingsSave?.confirmDialog && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => settingsSave.resolveConfirmDialog(false)}
        >
          <div
            className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg shadow-xl w-full max-w-lg p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {settingsSave.confirmDialog.title}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {settingsSave.confirmDialog.description}
              </p>
            </div>
            <div className="max-h-60 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded divide-y divide-slate-100 dark:divide-slate-700 text-xs">
              {settingsSave.confirmDialog.items.map((item) => (
                <div
                  key={item.label}
                  className="px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                >
                  <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                    {item.label}
                  </span>
                  <span className="font-mono text-[11px]">
                    <span className="text-slate-400 line-through mr-1.5">{item.before}</span>
                    <span className="text-slate-500 mr-1.5">&rarr;</span>
                    <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                      {item.after}
                    </span>
                  </span>
                </div>
              ))}
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-700">
              <button
                type="button"
                onClick={() => settingsSave.resolveConfirmDialog(false)}
                className="px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 rounded"
              >
                {t('settings.save.leaveCancel')}
              </button>
              <button
                type="button"
                onClick={() => settingsSave.resolveConfirmDialog(true)}
                className="px-3.5 py-1.5 text-xs font-semibold text-white rounded"
                style={{ backgroundColor: accentColor }}
              >
                {t('settings.save.seqConfirmProceed')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
