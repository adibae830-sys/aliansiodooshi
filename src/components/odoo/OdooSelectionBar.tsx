import { ReactNode, useEffect, useRef, useState } from 'react';
import { ChevronDown, Printer, Settings2, X } from 'lucide-react';
import { useI18n } from '../../lib/i18n';

export interface SelectionActionItem {
  id: string;
  label: string;
  onClick: () => void;
  icon?: ReactNode;
  disabled?: boolean;
  danger?: boolean;
  title?: string;
}

export interface OdooSelectionBarProps {
  count: number;
  onClear: () => void;
  extraContent?: ReactNode;
  primaryActions?: SelectionActionItem[];
  printActions?: SelectionActionItem[];
  menuActions?: SelectionActionItem[];
  printLabel?: string;
  menuLabel?: string;
  disabled?: boolean;
  className?: string;
}

export const SELECTED_ROW_CLASS =
  'bg-[#E6F4F5]/75 dark:bg-teal-950/45 hover:bg-[#D9EEF0]/85 dark:hover:bg-teal-900/50';

export const SELECTED_STICKY_CELL_CLASS =
  'bg-[#E6F4F5] dark:bg-[#0f2f33] group-hover:bg-[#D9EEF0] dark:group-hover:bg-[#133b40]';

export function OdooSelectionBar({
  count,
  onClear,
  extraContent,
  primaryActions = [],
  printActions = [],
  menuActions = [],
  printLabel,
  menuLabel,
  disabled = false,
  className = '',
}: OdooSelectionBarProps) {
  const { t } = useI18n();
  const resolvedPrintLabel = printLabel ?? t('selection.print');
  const resolvedMenuLabel = menuLabel ?? t('selection.actions');
  const [openMenu, setOpenMenu] = useState<'print' | 'actions' | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openMenu) return;
    const handleOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [openMenu]);

  if (count <= 0) return null;

  const hasSinglePrint = printActions.length === 1;

  return (
    <div
      ref={rootRef}
      className={`inline-flex flex-wrap items-center gap-1.5 ${className}`}
      role="toolbar"
      aria-label={t('selection.ariaSelected', { count })}
    >
      {/* Selected count pill — matches Sales #017E84 style */}
      <button
        type="button"
        onClick={onClear}
        title={t('selection.clearTitle')}
        className="px-2.5 py-1.5 text-xs font-semibold border border-[#017E84]/60 bg-[#E6F4F5] text-[#017E84] dark:border-teal-400/50 dark:bg-teal-950/60 dark:text-teal-200 hover:bg-[#d5ecee] dark:hover:bg-teal-900/70 rounded inline-flex items-center gap-1.5 transition-colors tabular-nums"
      >
        <span>{t('selection.countSelected', { count })}</span>
        <X className="w-3.5 h-3.5" />
      </button>

      {extraContent}

      {/* Primary actions */}
      {primaryActions.map((act) => (
        <button
          key={act.id}
          type="button"
          disabled={disabled || act.disabled}
          onClick={() => {
            setOpenMenu(null);
            act.onClick();
          }}
          title={act.title}
          className={`px-3 py-1.5 text-xs font-medium rounded border inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 ${
            act.danger
              ? 'border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-500/40 dark:bg-rose-950/50 dark:text-rose-200 dark:hover:bg-rose-900/60'
              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700'
          }`}
        >
          {act.icon}
          <span>{act.label}</span>
        </button>
      ))}

      {/* Print button / dropdown */}
      {printActions.length > 0 &&
        (hasSinglePrint ? (
          <button
            type="button"
            disabled={disabled || printActions[0].disabled}
            onClick={() => {
              setOpenMenu(null);
              printActions[0].onClick();
            }}
            title={printActions[0].title}
            className="px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 rounded inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            {printActions[0].icon ?? <Printer className="w-3.5 h-3.5" />}
            <span>{printActions[0].label}</span>
          </button>
        ) : (
          <div className="relative">
            <button
              type="button"
              disabled={disabled}
              onClick={() => setOpenMenu((m) => (m === 'print' ? null : 'print'))}
              className="px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 rounded inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{resolvedPrintLabel}</span>
              <ChevronDown className="w-3 h-3" />
            </button>
            {openMenu === 'print' && (
              <div className="absolute left-0 top-full mt-1 w-56 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md shadow-xl py-1 z-40 text-xs">
                {printActions.map((act) => (
                  <button
                    key={act.id}
                    type="button"
                    disabled={act.disabled}
                    onClick={() => {
                      setOpenMenu(null);
                      act.onClick();
                    }}
                    title={act.title}
                    className="w-full text-left px-3 py-2 flex items-center gap-2 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-45"
                  >
                    {act.icon ?? <Printer className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />}
                    <span>{act.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}

      {/* Actions dropdown */}
      {menuActions.length > 0 && (
        <div className="relative">
          <button
            type="button"
            disabled={disabled}
            onClick={() => setOpenMenu((m) => (m === 'actions' ? null : 'actions'))}
            className="px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 rounded inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Settings2 className="w-3.5 h-3.5" />
            <span>{resolvedMenuLabel}</span>
            <ChevronDown className="w-3 h-3" />
          </button>
          {openMenu === 'actions' && (
            <div className="absolute left-0 top-full mt-1 w-60 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md shadow-xl py-1 z-40 text-xs">
              {menuActions.map((act) => (
                <button
                  key={act.id}
                  type="button"
                  disabled={act.disabled}
                  onClick={() => {
                    setOpenMenu(null);
                    act.onClick();
                  }}
                  title={act.title}
                  className={`w-full text-left px-3 py-2 flex items-center gap-2 disabled:opacity-45 ${
                    act.danger
                      ? 'text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {act.icon}
                  <span>{act.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
