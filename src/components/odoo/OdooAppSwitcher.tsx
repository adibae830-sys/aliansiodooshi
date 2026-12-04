import { ErpWorkspace } from '../../types/erp';

export type OdooAppKey =
  | 'home'
  | 'sales'
  | 'manufacturing'
  | 'shopfloor'
  | 'inventory'
  | 'purchase'
  | 'invoicing'
  | 'contacts'
  | 'settings';

interface OdooAppSwitcherProps {
  data: ErpWorkspace;
  onSelectApp: (app: OdooAppKey) => void;
}

function AppIconSvg({ appKey }: { appKey: OdooAppKey }) {
  switch (appKey) {
    case 'sales':
      return (
        <svg viewBox="0 0 40 40" className="w-10 h-10" aria-hidden="true">
          <rect x="6" y="20" width="8" height="14" rx="2" fill="#F59E0B" />
          <rect x="16" y="13" width="8" height="21" rx="2" fill="#EA580C" />
          <rect x="26" y="6" width="8" height="28" rx="2" fill="#714B67" />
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
            stroke="#017E84"
            strokeWidth="5.5"
            strokeLinecap="round"
          />
          <circle cx="12" cy="12" r="4.5" fill="#714B67" />
          <circle cx="28" cy="28" r="4.5" fill="#F59E0B" />
        </svg>
      );
    case 'purchase':
      return (
        <svg viewBox="0 0 40 40" className="w-10 h-10" aria-hidden="true">
          <rect x="6" y="8" width="28" height="8" rx="2" fill="#017E84" />
          <rect x="6" y="16" width="28" height="16" rx="2" fill="#714B67" />
          <rect x="11" y="22" width="10" height="3" rx="1" fill="#FCD34D" />
        </svg>
      );
    case 'inventory':
      return (
        <svg viewBox="0 0 40 40" className="w-10 h-10" aria-hidden="true">
          <polygon points="20,5 33,12.5 20,20 7,12.5" fill="#F59E0B" />
          <polygon points="7,12.5 20,20 20,35 7,27.5" fill="#D97706" />
          <polygon points="33,12.5 20,20 20,35 33,27.5" fill="#714B67" />
        </svg>
      );
    case 'manufacturing':
      return (
        <svg viewBox="0 0 40 40" className="w-10 h-10" aria-hidden="true">
          <path d="M6 31V18l9-5v18H6z" fill="#017E84" />
          <path d="M15 31V15l10-5v21H15z" fill="#10B981" />
          <path d="M25 31V12l9-4v23h-9z" fill="#EA580C" />
        </svg>
      );
    case 'shopfloor':
      return (
        <svg viewBox="0 0 40 40" className="w-10 h-10" aria-hidden="true">
          <polygon points="8,11 32,7 28,28 8,32" fill="#0284C7" />
          <polygon points="18,17 28,21 18,26" fill="#F43F5E" />
        </svg>
      );
    case 'contacts':
      return (
        <svg viewBox="0 0 40 40" className="w-10 h-10" aria-hidden="true">
          <circle cx="20" cy="13" r="5" fill="#714B67" />
          <circle cx="10" cy="17" r="3.5" fill="#F59E0B" />
          <circle cx="30" cy="17" r="3.5" fill="#017E84" />
          <path d="M12 31c0-4.4 3.6-8 8-8s8 3.6 8 8H12z" fill="#714B67" />
          <path d="M5 31c0-3 2.2-5.5 5-5.5v5.5H5z" fill="#F59E0B" />
          <path d="M35 31c0-3-2.2-5.5-5-5.5v5.5h5z" fill="#017E84" />
        </svg>
      );
    case 'settings':
      return (
        <svg viewBox="0 0 40 40" className="w-10 h-10" aria-hidden="true">
          <polygon points="20,6 32,13 32,27 20,34 20,27 26,23.5 26,16.5 20,13" fill="#F59E0B" />
          <polygon points="20,6 8,13 8,27 20,34 20,27 14,23.5 14,16.5 20,13" fill="#714B67" />
          <circle cx="20" cy="20" r="3.5" fill="#FFFFFF" />
        </svg>
      );
    default:
      return null;
  }
}

export function OdooAppSwitcher({ data, onSelectApp }: OdooAppSwitcherProps) {
  const baseApps: Array<{ key: OdooAppKey; label: string }> = [
    { key: 'sales', label: 'Sales' },
    { key: 'invoicing', label: 'Akuntansi' },
    { key: 'purchase', label: 'Purchase' },
    { key: 'inventory', label: 'Inventaris' },
    { key: 'manufacturing', label: 'Manufaktur' },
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

  const apps = baseApps
    .filter((a) => a.key === 'settings' || visibleKeys.includes(a.key))
    .map((a) => ({
      ...a,
      label: customLabels[a.key]?.trim() || a.label,
    }));

  const accentColor = data.appSettings?.accentColor || '#714B67';

  return (
    <div
      className="min-h-[calc(100vh-48px)] flex flex-col items-center pt-16 sm:pt-24 px-6 pb-16"
      style={{
        background:
          'radial-gradient(circle at 50% 25%, #ffffff 0%, #f1f2f5 60%, #eaecf0 100%)',
      }}
    >
      <div className="w-full max-w-[740px]">
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-x-6 gap-y-8 justify-items-center">
          {apps.map((app) => (
            <button
              key={app.key}
              onClick={() => onSelectApp(app.key)}
              className="group flex flex-col items-center focus:outline-none"
            >
              <div className="w-[74px] h-[74px] bg-white rounded-xl border border-slate-200/80 shadow-[0_3px_10px_rgba(15,23,42,0.06)] group-hover:shadow-[0_6px_16px_rgba(113,75,103,0.16)] group-hover:-translate-y-0.5 transition-all flex items-center justify-center">
                <AppIconSvg appKey={app.key} />
              </div>
              <span
                className="mt-2 text-[13px] font-medium text-slate-800 whitespace-nowrap transition-colors"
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
