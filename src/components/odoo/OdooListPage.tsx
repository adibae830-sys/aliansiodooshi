import { ReactNode } from 'react';
import { OdooListToolbar, OdooListToolbarProps } from './OdooListToolbar';

/**
 * Shared table density & theme styling constants aligned with the Sales > Orders reference.
 * All classes pair light and dark mode tokens cleanly so dark mode renders identically
 * across Sales, Purchase, and Manufacturing list views.
 */
export const ODOO_LIST_THEAD_ROW_CLASS =
  'border-b border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 text-[11px] font-semibold text-slate-800 dark:text-slate-100';

export const ODOO_LIST_TBODY_CLASS =
  'divide-y divide-slate-100 dark:divide-slate-800 text-xs';

export const ODOO_LIST_ROW_HOVER_CLASS =
  'hover:bg-[#2E7D32]/5 dark:hover:bg-slate-800/70';

export const ODOO_LIST_GROUP_ROW_CLASS =
  'bg-slate-50/90 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 font-semibold text-slate-800 dark:text-slate-100';

export const ODOO_LIST_STICKY_HEADER_CELL_CLASS =
  'bg-slate-100 dark:bg-slate-900';

export const ODOO_LIST_STICKY_BODY_CELL_CLASS =
  'bg-white dark:bg-slate-900/95 group-hover:bg-[#f2f7f3] dark:group-hover:bg-slate-800/95';

export function getOdooListRowPad(uiDensity?: string): string {
  return uiDensity === 'comfortable' ? 'py-3 px-3.5' : 'py-2 px-3.5';
}

export interface OdooListPageProps {
  /** Toolbar props forwarded directly to the shared OdooListToolbar. */
  toolbar: OdooListToolbarProps;
  /** Optional KPI / summary strip rendered directly above the table. */
  kpiStrip?: ReactNode;
  /** Optional banner rendered between the KPI strip and the table (e.g. maklon queue or bulk notice). */
  banner?: ReactNode;
  /** Full-width table (or raw body content when rawBody is true). */
  children: ReactNode;
  /** Optional sibling elements (e.g. modals, drawers) rendered outside the table scroll wrapper. */
  afterTable?: ReactNode;
  /** Render children without the full-width edge-to-edge table shell (e.g. Kanban, Form, Pivot, Chart). */
  rawBody?: boolean;
  /** Body wrapper classes used only when rawBody is true. */
  bodyClassName?: string;
  /** Max-height utility applied to the table scroll container. */
  tableScrollClassName?: string;
  /** Extra wrapper classes on the outer page element. */
  className?: string;
}

/**
 * Shared Odoo 19 style list page shell for Sales, Purchase, and Manufacturing:
 * - Sticky toolbar (left actions/title OR selection bar, center search, right pagination + view switcher)
 * - Optional KPI strip right above the table
 * - Edge-to-edge table container (no rounded card) with sticky header, optional horizontal scroll,
 *   and right-aligned total row inside the same table container
 * - Pagination lives exclusively in the toolbar (never duplicated in a bottom footer).
 */
export function OdooListPage({
  toolbar,
  kpiStrip,
  banner,
  children,
  afterTable,
  rawBody = false,
  bodyClassName = 'p-4 sm:p-5 flex-1 w-full min-w-0',
  tableScrollClassName = 'max-h-[calc(100vh-175px)]',
  className = '',
}: OdooListPageProps) {
  return (
    <div
      className={`min-h-[calc(100vh-48px)] w-full min-w-0 bg-transparent flex flex-col relative z-10 ${className}`}
    >
      <OdooListToolbar {...toolbar} />

      {rawBody ? (
        <div className={bodyClassName}>
          {banner}
          {children}
        </div>
      ) : (
        <div className="flex-1 flex flex-col w-full min-w-0">
          {kpiStrip && (
            <div className="px-4 py-2.5 bg-white dark:bg-slate-900/75 border-b border-slate-200/70 dark:border-slate-700/80">
              {kpiStrip}
            </div>
          )}
          {banner}
          <div className="flex-1 w-full min-w-0 bg-white dark:bg-slate-900/75 border-t border-slate-200 dark:border-slate-700">
            <div className={`erp-table-scroll w-full ${tableScrollClassName}`}>
              {children}
            </div>
          </div>
        </div>
      )}

      {afterTable}
    </div>
  );
}
