import { Fragment, ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import type { GroupNode } from '../../lib/useGroupedRows';
import { formatIDR } from '../../lib/format';
import { ODOO_LIST_GROUP_ROW_CLASS } from './OdooListPage';

const DEPTH_PADDING_CLASS = ['pl-3.5 pr-3.5', 'pl-9 pr-3.5', 'pl-14 pr-3.5'] as const;

const DEPTH_BG_CLASS = [
  ODOO_LIST_GROUP_ROW_CLASS,
  'bg-slate-50/55 dark:bg-slate-800/50 border-b border-slate-200/80 dark:border-slate-700/80 font-medium text-slate-700 dark:text-slate-200',
  'bg-white dark:bg-slate-900/50 border-b border-slate-100 dark:border-slate-800 font-medium text-slate-700 dark:text-slate-200',
] as const;

export interface OdooGroupedRowsProps<T, TId extends number | string = number> {
  nodes: readonly GroupNode<T, TId>[];
  colSpan: number;
  isExpanded: (pathKey: string) => boolean;
  onToggleGroup: (pathKey: string) => void;
  isSelected: (id: TId) => boolean;
  onToggleMany: (ids: readonly TId[]) => void;
  selectGroupAriaLabel: (label: string) => string;
  checkboxAccentClass?: string;
  renderRow: (item: T) => ReactNode;
  formatSubtotal?: (value: number) => string;
}

/**
 * Shared recursive renderer for multi-level Odoo-style table group headers (up to 3 levels).
 * Only renders children/rows for expanded group paths so large datasets (>2,000 rows) stay fast.
 */
export function OdooGroupedRows<T, TId extends number | string = number>({
  nodes,
  colSpan,
  isExpanded,
  onToggleGroup,
  isSelected,
  onToggleMany,
  selectGroupAriaLabel,
  checkboxAccentClass = 'accent-emerald-600',
  renderRow,
  formatSubtotal = formatIDR,
}: OdooGroupedRowsProps<T, TId>) {
  return (
    <>
      {nodes.map((node) => {
        const expanded = isExpanded(node.pathKey);
        const padClass = DEPTH_PADDING_CLASS[Math.min(node.depth, 2)];
        const rowClass = DEPTH_BG_CLASS[Math.min(node.depth, 2)];
        const hasSelected = node.rowIds.some((id) => isSelected(id));
        const allSelected =
          node.rowIds.length > 0 && node.rowIds.every((id) => isSelected(id));
        const someSelected = hasSelected && !allSelected;

        return (
          <Fragment key={node.pathKey}>
            <tr className={rowClass}>
              <td colSpan={colSpan} className={`py-2 ${padClass}`}>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      ref={(el) => {
                        if (el) el.indeterminate = someSelected;
                      }}
                      onChange={() => onToggleMany(node.rowIds)}
                      onClick={(e) => e.stopPropagation()}
                      aria-label={selectGroupAriaLabel(node.label)}
                      className={`rounded border-slate-300 dark:border-slate-600 cursor-pointer shrink-0 ${checkboxAccentClass}`}
                    />
                    <button
                      type="button"
                      onClick={() => onToggleGroup(node.pathKey)}
                      aria-expanded={expanded}
                      className="flex items-center gap-2 hover:text-[#2E7D32] dark:hover:text-emerald-300 min-w-0 text-left"
                    >
                      <ChevronDown
                        className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                          expanded ? '' : '-rotate-90'
                        }`}
                      />
                      <span className="truncate">
                        {node.label}{' '}
                        <span className="text-slate-500 dark:text-slate-400 font-normal">
                          ({node.rows.length})
                        </span>
                      </span>
                    </button>
                  </div>
                  <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0">
                    {formatSubtotal(node.subtotal)}
                  </span>
                </div>
              </td>
            </tr>

            {expanded &&
              (node.children.length > 0 ? (
                <OdooGroupedRows
                  nodes={node.children}
                  colSpan={colSpan}
                  isExpanded={isExpanded}
                  onToggleGroup={onToggleGroup}
                  isSelected={isSelected}
                  onToggleMany={onToggleMany}
                  selectGroupAriaLabel={selectGroupAriaLabel}
                  checkboxAccentClass={checkboxAccentClass}
                  renderRow={renderRow}
                  formatSubtotal={formatSubtotal}
                />
              ) : (
                node.rows.map((item) => renderRow(item))
              ))}
          </Fragment>
        );
      })}
    </>
  );
}

export interface OdooGroupExpandControlsProps {
  expandLabel: string;
  collapseLabel: string;
  onExpandAll: () => void;
  onCollapseAll: () => void;
}

/** Shared "Buka semua" / "Tutup semua" toolbar button pair shown when Group By is active. */
export function OdooGroupExpandControls({
  expandLabel,
  collapseLabel,
  onExpandAll,
  onCollapseAll,
}: OdooGroupExpandControlsProps) {
  return (
    <div className="flex items-center border border-slate-300 dark:border-slate-600 rounded overflow-hidden bg-white dark:bg-slate-800 text-[11px] font-medium">
      <button
        type="button"
        onClick={onExpandAll}
        className="px-2 py-1 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap"
      >
        {expandLabel}
      </button>
      <button
        type="button"
        onClick={onCollapseAll}
        className="px-2 py-1 border-l border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap"
      >
        {collapseLabel}
      </button>
    </div>
  );
}
