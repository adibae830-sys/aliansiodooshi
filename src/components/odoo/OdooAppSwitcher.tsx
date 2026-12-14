import { useState } from 'react';
import { ErpWorkspace } from '../../types/erp';
import {
  DashboardSummaryData,
  IntegrityCheckReport,
  OdooExecutiveDashboard,
} from './OdooExecutiveDashboard';

export type OdooAppKey =
  | 'home'
  | 'sales'
  | 'manufacturing'
  | 'quality'
  | 'shopfloor'
  | 'inventory'
  | 'purchase'
  | 'invoicing'
  | 'contacts'
  | 'settings';

interface OdooAppSwitcherProps {
  data: ErpWorkspace;
  onSelectApp: (app: OdooAppKey) => void;
  onOpenUserApprovals?: () => void;
  onJumpToSubMenu?: (app: Exclude<OdooAppKey, 'home'>, subMenu: string) => void;
  onFetchDashboardSummary?: (params: {
    dateFrom: string;
    dateTo: string;
  }) => Promise<DashboardSummaryData>;
  onFetchOperationalReport?: (
    reportType: string,
    params: { dateFrom: string; dateTo: string }
  ) => Promise<Record<string, unknown>>;
  onFetchIntercompanyReport?: (params: {
    dateFrom: string;
    dateTo: string;
  }) => Promise<Record<string, unknown>>;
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
}

const SHI_LOGO_PATH = '/assets/aistudio/Logo_SHI_png_2ef5be9e.png';

function AppIconSvg({ appKey }: { appKey: OdooAppKey }) {
  switch (appKey) {
    case 'sales':
      return (
        <svg viewBox="0 0 40 40" className="w-10 h-10" aria-hidden="true">
          <rect x="6" y="20" width="8" height="14" rx="2" fill="#84CC16" />
          <rect x="16" y="13" width="8" height="21" rx="2" fill="#66B82D" />
          <rect x="26" y="6" width="8" height="28" rx="2" fill="#2E7D32" />
        </svg>
      );
    case 'invoicing':
      return (
        <svg viewBox="0 0 40 40" className="w-10 h-10" aria-hidden="true">
          <line
            x1="10"
            y1="30"
            x2="30"
            y2="10"
            stroke="#0F766E"
            strokeWidth="5.5"
            strokeLinecap="round"
          />
          <circle cx="12" cy="12" r="4.5" fill="#2E7D32" />
          <circle cx="28" cy="28" r="4.5" fill="#F59E0B" />
        </svg>
      );
    case 'purchase':
      return (
        <svg viewBox="0 0 40 40" className="w-10 h-10" aria-hidden="true">
          <rect x="6" y="8" width="28" height="8" rx="2" fill="#66B82D" />
          <rect x="6" y="16" width="28" height="16" rx="2" fill="#2E7D32" />
          <rect x="11" y="22" width="10" height="3" rx="1" fill="#FDE68A" />
        </svg>
      );
    case 'inventory':
      return (
        <svg viewBox="0 0 40 40" className="w-10 h-10" aria-hidden="true">
          <polygon points="20,5 33,12.5 20,20 7,12.5" fill="#F59E0B" />
          <polygon points="7,12.5 20,20 20,35 7,27.5" fill="#D97706" />
          <polygon points="33,12.5 20,20 20,35 33,27.5" fill="#2E7D32" />
        </svg>
      );
    case 'manufacturing':
      return (
        <svg viewBox="0 0 40 40" className="w-10 h-10" aria-hidden="true">
          <path d="M6 31V18l9-5v18H6z" fill="#0F766E" />
          <path d="M15 31V15l10-5v21H15z" fill="#2E7D32" />
          <path d="M25 31V12l9-4v23h-9z" fill="#66B82D" />
        </svg>
      );
    case 'quality':
      return (
        <svg viewBox="0 0 40 40" className="w-10 h-10" aria-hidden="true">
          <path
            d="M20 5l12 4.5v9.5c0 7.5-5.1 13.7-12 16-6.9-2.3-12-8.5-12-16V9.5L20 5z"
            fill="#0F766E"
          />
          <path
            d="M20 5l12 4.5v9.5c0 7.5-5.1 13.7-12 16V5z"
            fill="#2E7D32"
          />
          <path
            d="M14.5 20.5l3.8 3.8 7.4-7.8"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'shopfloor':
      return (
        <svg viewBox="0 0 40 40" className="w-10 h-10" aria-hidden="true">
          <polygon points="8,11 32,7 28,28 8,32" fill="#0284C7" />
          <polygon points="18,17 28,21 18,26" fill="#66B82D" />
        </svg>
      );
    case 'contacts':
      return (
        <svg viewBox="0 0 40 40" className="w-10 h-10" aria-hidden="true">
          <circle cx="20" cy="13" r="5" fill="#2E7D32" />
          <circle cx="10" cy="17" r="3.5" fill="#F59E0B" />
          <circle cx="30" cy="17" r="3.5" fill="#0F766E" />
          <path d="M12 31c0-4.4 3.6-8 8-8s8 3.6 8 8H12z" fill="#2E7D32" />
          <path d="M5 31c0-3 2.2-5.5 5-5.5v5.5H5z" fill="#F59E0B" />
          <path d="M35 31c0-3-2.2-5.5-5-5.5v5.5h5z" fill="#0F766E" />
        </svg>
      );
    case 'settings':
      return (
        <svg viewBox="0 0 40 40" className="w-10 h-10" aria-hidden="true">
          <polygon points="20,6 32,13 32,27 20,34 20,27 26,23.5 26,16.5 20,13" fill="#66B82D" />
          <polygon points="20,6 8,13 8,27 20,34 20,27 14,23.5 14,16.5 20,13" fill="#2E7D32" />
          <circle cx="20" cy="20" r="3.5" fill="#FFFFFF" />
        </svg>
      );
    default:
      return null;
  }
}

export function OdooAppSwitcher({
  data,
  onSelectApp,
  onOpenUserApprovals,
  onJumpToSubMenu,
  onFetchDashboardSummary,
  onFetchOperationalReport,
  onFetchIntercompanyReport,
  onFetchIntegrityCheck,
  onRepairIntegrityCheck,
}: OdooAppSwitcherProps) {
  const [logoFailed, setLogoFailed] = useState(false);

  const baseApps: Array<{ key: OdooAppKey; label: string }> = [
    { key: 'sales', label: 'Sales' },
    { key: 'invoicing', label: 'Akuntansi' },
    { key: 'purchase', label: 'Purchase' },
    { key: 'inventory', label: 'Inventaris' },
    { key: 'manufacturing', label: 'Manufaktur' },
    { key: 'quality', label: 'Kualitas' },
    { key: 'shopfloor', label: 'Shop Floor' },
    { key: 'contacts', label: 'Kontak' },
    { key: 'settings', label: 'Pengaturan' },
  ];

  let visibleKeys: string[] = baseApps.map((a) => a.key);
  let customLabels: Record<string, string> = {};
  try {
    const parsed = JSON.parse(data.appSettings?.visibleAppsJson || '[]');
    if (Array.isArray(parsed) && parsed.length > 0) {
      visibleKeys = parsed;
    }
  } catch {
    // fallback to all
  }
  try {
    const parsedLabels = JSON.parse(data.appSettings?.appLabelsJson || '{}');
    if (parsedLabels && typeof parsedLabels === 'object') {
      customLabels = parsedLabels;
    }
  } catch {
    // fallback to defaults
  }

  const activeCompany = data.activeCompany ?? null;
  const isTradingContext = activeCompany?.companyRole === 'trading';
  const isAdmin =
    data.user?.role === 'admin' && data.user?.approvalStatus === 'approved';
  const effectiveCompanyRole = activeCompany?.role || data.user?.role;
  const isCompanyAdmin = isAdmin || effectiveCompanyRole === 'admin';
  const userAllowedSet = new Set<string>(
    activeCompany?.allowedModules?.length
      ? activeCompany.allowedModules
      : data.user?.allowedModules || []
  );
  const pendingUsersCount = isAdmin
    ? (data.registeredUsers || []).filter((u) => u.approvalStatus === 'pending').length
    : 0;

  const apps = baseApps
    .filter((a) => {
      if (isTradingContext && ['manufacturing', 'quality', 'shopfloor'].includes(a.key)) {
        return false;
      }
      const hasUserPermission = isCompanyAdmin || userAllowedSet.has(a.key);
      if (!hasUserPermission) return false;
      return a.key === 'settings' || visibleKeys.includes(a.key);
    })
    .map((a) => ({
      ...a,
      label: customLabels[a.key]?.trim() || a.label,
    }));

  const accentColor = data.appSettings?.accentColor || '#2E7D32';
  const companyTitle =
    activeCompany?.legalName || data.user?.companyName || 'PT. Sentra Herbal Internasional';
  const companySubtitle = isTradingContext
    ? 'Sistem Enterprise Resource Planning — Trading & Distribusi Produk'
    : 'Sistem Enterprise Resource Planning — Manufaktur & Maklon Herbal';
  const needsTradingLegalName =
    isAdmin &&
    isTradingContext &&
    companyTitle.toLowerCase().includes('lengkapi nama badan hukum');

  return (
    <div className="min-h-[calc(100vh-48px)] relative overflow-hidden flex flex-col items-center pt-10 sm:pt-14 px-6 pb-16 bg-transparent">
      <div className="relative z-10 w-full max-w-[740px] flex flex-col items-center">
        {/* Corporate Identity Header */}
        <div className="mb-10 flex flex-col items-center text-center">
          {!isTradingContext && !logoFailed ? (
            <img
              src={activeCompany?.logoUrl || SHI_LOGO_PATH}
              alt={companyTitle}
              onError={() => setLogoFailed(true)}
              className="h-14 sm:h-16 w-auto object-contain mb-3 drop-shadow-[0_2px_6px_rgba(46,125,50,0.08)]"
            />
          ) : (
            <div className="h-14 w-14 rounded-2xl bg-[#0F766E] text-white font-bold text-lg flex items-center justify-center mb-3 shadow-sm">
              {activeCompany?.code || 'TRD'}
            </div>
          )}
          <div className="inline-flex items-center gap-2 mb-1">
            {activeCompany?.code && (
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-bold tracking-wide uppercase ${
                  isTradingContext
                    ? 'bg-teal-100 text-teal-900 border border-teal-300'
                    : 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                }`}
              >
                {activeCompany.code} · {isTradingContext ? 'Trading' : 'Manufaktur & Maklon'}
              </span>
            )}
          </div>
          <h1 className="text-base sm:text-lg font-bold tracking-tight text-[#17331C]">
            {companyTitle}
          </h1>
          <p className="text-xs text-[#436449] mt-0.5">{companySubtitle}</p>
        </div>

        {needsTradingLegalName && (
          <div className="mb-5 w-full max-w-[540px] bg-amber-50/95 border border-amber-300/80 rounded-xl px-4 py-3 flex items-center justify-between gap-3 shadow-xs">
            <div className="text-xs text-amber-950 leading-snug">
              Nama badan hukum resmi <span className="font-bold">Trading Company</span> belum dilengkapi. Lengkapi di Pengaturan Umum agar dokumen PO &amp; Faktur akurat.
            </div>
            <button
              type="button"
              onClick={() => onSelectApp('settings')}
              className="px-3 py-1.5 bg-[#0F766E] hover:bg-[#0D5F59] text-white text-[11px] font-semibold rounded-md shrink-0 transition-colors"
            >
              Lengkapi &rarr;
            </button>
          </div>
        )}

        {/* Admin notification when new staff registrations await approval */}
        {isAdmin && pendingUsersCount > 0 && (
          <div className="mb-7 w-full max-w-[540px] bg-amber-50/95 border border-amber-300/80 rounded-xl px-4 py-3 flex items-center justify-between gap-3 shadow-xs">
            <div className="text-xs text-amber-950 leading-snug">
              <span className="font-bold">{pendingUsersCount} akun karyawan baru</span> menunggu persetujuan &amp; pembukaan akses job desk.
            </div>
            {onOpenUserApprovals && (
              <button
                type="button"
                onClick={onOpenUserApprovals}
                className="px-3 py-1.5 bg-[#2E7D32] hover:bg-[#236327] text-white text-[11px] font-semibold rounded-md shrink-0 transition-colors"
              >
                Atur Akses &rarr;
              </button>
            )}
          </div>
        )}

        {/* App Launcher Grid */}
        <div className="w-full grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-x-6 gap-y-8 justify-items-center print:hidden">
          {apps.map((app) => (
            <button
              key={app.key}
              onClick={() => onSelectApp(app.key)}
              className="group flex flex-col items-center focus:outline-none"
            >
              <div className="w-[74px] h-[74px] bg-white rounded-xl border border-[#2E7D32]/15 shadow-[0_4px_14px_rgba(23,51,28,0.06)] group-hover:border-[#2E7D32]/40 group-hover:shadow-[0_8px_20px_rgba(46,125,50,0.16)] group-hover:-translate-y-0.5 transition-all flex items-center justify-center">
                <AppIconSvg appKey={app.key} />
              </div>
              <span
                className="mt-2 text-[13px] font-medium text-[#1D3521] whitespace-nowrap transition-colors group-hover:text-[#2E7D32]"
                style={{ ['--hover-color' as string]: accentColor }}
              >
                {app.label}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Role-Aware Executive & Operational Dashboard + Reports Hub */}
      {onFetchDashboardSummary && (
        <div className="relative z-10 w-full flex justify-center">
          <OdooExecutiveDashboard
            data={data}
            onSelectApp={onSelectApp}
            onJumpToSubMenu={onJumpToSubMenu}
            onFetchDashboardSummary={onFetchDashboardSummary}
            onFetchOperationalReport={onFetchOperationalReport}
            onFetchIntercompanyReport={onFetchIntercompanyReport}
            onFetchIntegrityCheck={onFetchIntegrityCheck}
            onRepairIntegrityCheck={onRepairIntegrityCheck}
          />
        </div>
      )}
    </div>
  );
}
