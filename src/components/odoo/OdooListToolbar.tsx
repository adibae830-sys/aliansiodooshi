import { ReactNode } from 'react';
import { useI18n } from '../../lib/i18n';
import { OdooSelectionBar, OdooSelectionBarProps } from './OdooSelectionBar';

export interface OdooListToolbarProps {
  /** Content shown on the left side when not in selection mode (e.g. Baru button + Title/Breadcrumb). */
  leftContent: ReactNode;
  /** Optional selection bar configuration. When count > 0, replaces leftContent cleanly. */
  selection?: Omit<OdooSelectionBarProps, 'menuLabel'> & { menuLabel?: string };
  /** Centered search bar (e.g. OdooSearchBar). Rendered in the exact same center slot across modules. */
  searchBar?: ReactNode;
  /** Right side content (e.g. pagination + view switcher). */
  rightContent?: ReactNode;
  /** Hide the search bar while rows are selected (defaults to false so search stays accessible). */
  hideSearchWhenSelected?: boolean;
  className?: string;
}

/**
 * Shared Odoo 19 style sticky list/form control panel.
 * Ensures uniform placement across Sales, Purchase, and other ERP list modules:
 * - Left: Baru + Title (normal mode) OR pill "N dipilih" + actions (selection mode: pill, primary, Cetak, Tindakan).
 * - Center: OdooSearchBar in the same slot.
 * - Right: Pagination + view mode switcher.
 */
export function OdooListToolbar({
  leftContent,
  selection,
  searchBar,
  rightContent,
  hideSearchWhenSelected = false,
  className = '',
}: OdooListToolbarProps) {
  const { t } = useI18n();
  const isSelecting = Boolean(selection && selection.count > 0);
  const showSearch = Boolean(searchBar && (!isSelecting || !hideSearchWhenSelected));

  return (
    <div
      className={`erp-sticky-controlbar border-b border-[#2E7D32]/15 dark:border-slate-700 px-4 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-2.5 ${className}`}
    >
      {/* Left: Baru + Title (normal) OR Selection Bar (selecting) */}
      <div className="flex flex-wrap items-center gap-2 min-w-0 shrink-0 max-w-full">
        {isSelecting && selection ? (
          <OdooSelectionBar
            {...selection}
            menuLabel={selection.menuLabel ?? t('selection.actions')}
          />
        ) : (
          leftContent
        )}
      </div>

      {/* Center: Search Bar in identical position across Sales & Purchase */}
      {showSearch && (
        <div className="flex-1 flex justify-center min-w-[200px] px-1">
          {searchBar}
        </div>
      )}

      {/* Right: Pager + View Switcher */}
      {rightContent && (
        <div className="flex items-center gap-2 shrink-0 ml-auto">
          {rightContent}
        </div>
      )}
    </div>
  );
}
