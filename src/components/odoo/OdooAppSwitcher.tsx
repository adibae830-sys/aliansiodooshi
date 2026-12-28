import { useEffect, useState } from 'react';
import { ErpWorkspace } from '../../types/erp';
import { useI18n } from '../../lib/i18n';
import { CompanyLogoImg } from '../ui/CompanyLogoImg';

export type OdooAppKey =
  | 'home'
  | 'dashboard'
  | 'sales'
  | 'manufacturing'
  | 'quality'
  | 'shopfloor'
  | 'inventory'
  | 'purchase'
  | 'invoicing'
  | 'expenses'
  | 'repair'
  | 'contacts'
  | 'settings';

interface OdooAppSwitcherProps {
  data: ErpWorkspace;
  onSelectApp: (app: OdooAppKey) => void;
  onOpenUserApprovals?: () => void;
}

const SHI_LOGO_PATH = '/assets/aistudio/Logo_SHI_png_2ef5be9e.png';

function AppIconSvg({ appKey }: { appKey: OdooAppKey }) {
  switch (appKey) {
    case 'dashboard':
      return (
        <svg viewBox="0 0 40 40" className="w-10 h-10" aria-hidden="true">
          <rect x="6" y="7" width="12" height="11" rx="2.5" fill="#2E7D32" />
          <rect x="22" y="7" width="12" height="16" rx="2.5" fill="#0F766E" />
          <rect x="6" y="22" width="12" height="11" rx="2.5" fill="#66B82D" />
          <rect x="22" y="27" width="12" height="6" rx="2" fill="#F59E0B" />
        </svg>
      );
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
    case 'expenses':
      return (
        <svg viewBox="0 0 40 40" className="w-10 h-10" aria-hidden="true">
          <rect x="8" y="6" width="24" height="28" rx="3" fill="#0F766E" />
          <rect x="12" y="11" width="16" height="3.2" rx="1.6" fill="#A7F3D0" />
          <rect x="12" y="17.5" width="11" height="2.6" rx="1.3" fill="#FFFFFF" opacity="0.9" />
          <rect x="12" y="23" width="8" height="2.6" rx="1.3" fill="#FFFFFF" opacity="0.7" />
          <circle cx="27" cy="26" r="6" fill="#F59E0B" />
          <path d="M27 23v6M24.5 26h5" stroke="#FFFFFF" strokeWidth="1.9" strokeLinecap="round" />
        </svg>
      );
    case 'repair':
      return (
        <svg viewBox="0 0 40 40" className="w-10 h-10" aria-hidden="true">
          <rect x="6" y="6" width="28" height="28" rx="6" fill="#0F766E" />
          <path
            d="M25.6 13.4a5.2 5.2 0 0 0-6.8 6.8L12.6 26.4a2 2 0 0 0 2.8 2.8l6.2-6.2a5.2 5.2 0 0 0 6.8-6.8l-3 3-2.8-2.8 3-3z"
            fill="#FFFFFF"
          />
          <circle cx="14.2" cy="27.6" r="1.2" fill="#F59E0B" />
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
}: OdooAppSwitcherProps) {
  const { t } = useI18n();
  const [logoFailed, setLogoFailed] = useState(false);

  const baseApps: Array<{ key: OdooAppKey; label: string }> = [
    { key: 'dashboard', label: t('app.dashboard', 'Dashboard') },
    { key: 'sales', label: t('app.sales', 'Sales') },
    { key: 'invoicing', label: t('app.invoicing', 'Akuntansi') },
    { key: 'expenses', label: t('app.expenses', 'Biaya') },
    { key: 'purchase', label: t('app.purchase', 'Purchase') },
    { key: 'inventory', label: t('app.inventory', 'Inventaris') },
    { key: 'manufacturing', label: t('app.manufacturing', 'Manufaktur') },
    { key: 'quality', label: t('app.quality', 'Kualitas') },
    { key: 'repair', label: t('app.repair', 'Repair') },
    { key: 'shopfloor', label: t('app.shopfloor', 'Shop Floor') },
    { key: 'contacts', label: t('app.contacts', 'Kontak') },
    { key: 'settings', label: t('app.settings', 'Pengaturan') },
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

  useEffect(() => {
    setLogoFailed(false);
  }, [activeCompany?.id, activeCompany?.logoUrl]);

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
  const showDashboard =
    visibleKeys.includes('dashboard') || !visibleKeys.includes('__dashboard_off');

  const apps = baseApps
    .filter((a) => {
      if (isTradingContext && ['manufacturing', 'quality', 'shopfloor'].includes(a.key)) {
        return false;
      }
      const hasExplicitDashboard = Boolean(
        activeCompany?.allowedActions &&
          Object.prototype.hasOwnProperty.call(activeCompany.allowedActions, 'dashboard')
      );
      const hasDashboardPerm = hasExplicitDashboard
        ? userAllowedSet.has('dashboard') &&
          (activeCompany?.allowedActions?.dashboard || []).includes('view')
        : true;
      const hasUserPermission =
        a.key === 'settings' ||
        isCompanyAdmin ||
        (a.key === 'dashboard' ? hasDashboardPerm : userAllowedSet.has(a.key));
      if (!hasUserPermission) return false;
      if (a.key === 'dashboard') return showDashboard;
      if (a.key === 'expenses') return !visibleKeys.includes('__expenses_off');
      if (a.key === 'repair') return !visibleKeys.includes('__repair_off');
      return a.key === 'settings' || visibleKeys.includes(a.key);
    })
    .map((a) => ({
      ...a,
      label: customLabels[a.key]?.trim() || a.label,
    }));

  const accentColor = data.appSettings?.accentColor || '#2E7D32';
  const companyTitle =
    activeCompany?.legalName || data.user?.companyName || 'ERP Workspace';
  const companySubtitle = isTradingContext
    ? t('switcher.subtitleTrading')
    : t('switcher.subtitleMaklon');
  const needsTradingLegalName =
    isAdmin &&
    isTradingContext &&
    companyTitle.toLowerCase().includes('lengkapi nama badan hukum');
  const resolvedLogoSrc = activeCompany?.logoUrl || (!isTradingContext ? SHI_LOGO_PATH : null);

  return (
    <div className="min-h-[calc(100vh-48px)] relative overflow-hidden flex flex-col items-center justify-center px-6 py-10 bg-transparent">
      <div className="relative z-10 w-full max-w-[680px] flex flex-col items-center">
        {/* Corporate Identity Header */}
        <div className="mb-10 flex flex-col items-center text-center">
          {resolvedLogoSrc && !logoFailed ? (
            <CompanyLogoImg
              src={resolvedLogoSrc}
              companyId={activeCompany?.id}
              alt={companyTitle}
              surface="launcher"
              className="mb-3"
              fallback={
                <div
                  className={`h-14 w-14 rounded-2xl text-white font-bold text-lg flex items-center justify-center shadow-sm ${
                    isTradingContext ? 'bg-[#0F766E]' : 'bg-[#2E7D32]'
                  }`}
                >
                  {activeCompany?.code || 'ERP'}
                </div>
              }
            />
          ) : (
            <div className="w-[220px] h-[96px] flex items-center justify-center mb-3">
              <div
                className={`h-14 w-14 rounded-2xl text-white font-bold text-lg flex items-center justify-center shadow-sm ${
                  isTradingContext ? 'bg-[#0F766E]' : 'bg-[#2E7D32]'
                }`}
              >
                {activeCompany?.code || 'ERP'}
              </div>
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
                {activeCompany.code} · {isTradingContext ? t('nav.roleTradingBadge') : t('nav.roleMaklonBadge')}
              </span>
            )}
          </div>
          <h1 className="text-base sm:text-lg font-bold tracking-tight text-[#17331C]">
            {companyTitle}
          </h1>
          <p className="text-xs text-[#436449] mt-0.5">{companySubtitle}</p>
        </div>

        {needsTradingLegalName && (
          <div className="mb-6 w-full max-w-[540px] bg-amber-50/95 border border-amber-300/80 rounded-xl px-4 py-3 flex items-center justify-between gap-3 shadow-xs">
            <div className="text-xs text-amber-950 leading-snug">
              {t('switcher.missingLegalName')}
            </div>
            <button
              type="button"
              onClick={() => onSelectApp('settings')}
              className="px-3 py-1.5 bg-[#0F766E] hover:bg-[#0D5F59] text-white text-[11px] font-semibold rounded-md shrink-0 transition-colors"
            >
              {t('switcher.completeNow')}
            </button>
          </div>
        )}

        {/* Admin notification when new staff registrations await approval */}
        {isAdmin && pendingUsersCount > 0 && (
          <div className="mb-7 w-full max-w-[540px] bg-amber-50/95 border border-amber-300/80 rounded-xl px-4 py-3 flex items-center justify-between gap-3 shadow-xs">
            <div className="text-xs text-amber-950 leading-snug font-medium">
              {t('switcher.pendingApprovals', { count: pendingUsersCount })}
            </div>
            {onOpenUserApprovals && (
              <button
                type="button"
                onClick={onOpenUserApprovals}
                className="px-3 py-1.5 bg-[#2E7D32] hover:bg-[#236327] text-white text-[11px] font-semibold rounded-md shrink-0 transition-colors"
              >
                {t('switcher.manageAccess')}
              </button>
            )}
          </div>
        )}

        {/* Odoo-style App Launcher Grid */}
        <div className="w-full grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-x-6 gap-y-8 justify-items-center">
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
    </div>
  );
}
