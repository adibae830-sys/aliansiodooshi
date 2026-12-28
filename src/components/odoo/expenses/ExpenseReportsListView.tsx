import { useCallback, useMemo, useState } from 'react';
import {
  Building2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Filter,
  Printer,
  Users,
} from 'lucide-react';
import { formatDate, formatGroupMonthLabel, formatIDR } from '../../../lib/format';
import { useI18n } from '../../../lib/i18n';
import { type GroupDimensionSpec, useGroupedRows } from '../../../lib/useGroupedRows';
import { SkeletonTable } from '../../ui/Skeleton';
import { OdooExportDialog, type ExportDialogField } from '../OdooExportDialog';
import { OdooGroupExpandControls, OdooGroupedRows } from '../OdooGroupedTable';
import {
  ODOO_LIST_ROW_HOVER_CLASS,
  ODOO_LIST_TBODY_CLASS,
  ODOO_LIST_THEAD_ROW_CLASS,
  OdooListPage,
  getOdooListRowPad,
} from '../OdooListPage';
import {
  OdooSearchBar,
  OdooSearchEmptyState,
  type SearchExtraChip,
  type SearchFilterOption,
  type SearchGroupOption,
} from '../OdooSearchBar';
import { SELECTED_ROW_CLASS, type SelectionActionItem } from '../OdooSelectionBar';
import {
  type ExpenseReportRow,
  type ExpenseReportState,
  getExpenseReportStateBadgeClass,
  getPaymentStatusBadgeClass,
} from './expenseTypes';

const PAGE_SIZE = 50;

const FACET_STATES: ExpenseReportState[] = [
  'draft',
  'submitted',
  'approved',
  'posted',
  'done',
  'refused',
];

interface ExpenseReportsListViewProps {
  title: string;
  scope: 'my' | 'all';
  companyName: string;
  rows: ExpenseReportRow[];
  statusCounts: Record<ExpenseReportState, number>;
  loading: boolean;
  busy: boolean;
  accentColor: string;
  uiDensity?: string;
  onOpenReport: (reportId: number) => void;
  onPrintReportPdf: (reportId: number, reportNumber: string) => Promise<void>;
  onToast: (type: 'ok' | 'err', text: string) => void;
}

export function ExpenseReportsListView({
  title,
  scope,
  companyName,
  rows,
  statusCounts,
  loading,
  busy,
  accentColor,
  uiDensity,
  onOpenReport,
  onPrintReportPdf,
  onToast,
}: ExpenseReportsListViewProps) {
  const { t, language } = useI18n();
  const cellPad = getOdooListRowPad(uiDensity);

  const [search, setSearch] = useState('');
  const [activeFilters, setActiveFilters] = useState<string[]>([]);
  const [groupByKeys, setGroupByKeys] = useState<string[]>([]);
  const [facetState, setFacetState] = useState<ExpenseReportState | null>(null);
  const [facetEmployeeId, setFacetEmployeeId] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [exportOpen, setExportOpen] = useState(false);

  const employeeCounts = useMemo(() => {
    const map = new Map<number, { id: number; name: string; count: number }>();
    for (const r of rows) {
      const existing = map.get(r.employeeUserId);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(r.employeeUserId, {
          id: r.employeeUserId,
          name: r.employeeName || `User #${r.employeeUserId}`,
          count: 1,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [rows]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const stateChips = activeFilters
      .filter((k) => k.startsWith('state:'))
      .map((k) => k.slice(6));
    const payChips = activeFilters
      .filter((k) => k.startsWith('pay:'))
      .map((k) => k.slice(4));

    return rows.filter((r) => {
      if (facetState && r.state !== facetState) return false;
      if (facetEmployeeId !== null && r.employeeUserId !== facetEmployeeId) return false;
      if (stateChips.length > 0 && !stateChips.includes(r.state)) return false;
      if (payChips.length > 0 && !payChips.includes(r.paymentStatus)) return false;
      if (q) {
        const hit =
          r.reportNumber.toLowerCase().includes(q) ||
          r.name.toLowerCase().includes(q) ||
          r.employeeName.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [rows, facetState, facetEmployeeId, activeFilters, search]);

  const sumFilteredAmount = useMemo(
    () => filteredRows.reduce((s, r) => s + r.totalAmount, 0),
    [filteredRows]
  );

  const groupDimensions = useMemo<Record<string, GroupDimensionSpec<ExpenseReportRow>>>(
    () => ({
      date_month: {
        key: 'date_month',
        isDate: true,
        getValue: (r) =>
          r.accountingDate
            ? {
                key: r.accountingDate.slice(0, 7),
                label: formatGroupMonthLabel(r.accountingDate, language),
                sortKey: r.accountingDate.slice(0, 7),
                hasValue: true,
              }
            : { key: '__no_date__', label: t('expenses.search.noDate'), hasValue: false },
      },
      employee: {
        key: 'employee',
        getValue: (r) => ({
          key: String(r.employeeUserId),
          label: r.employeeName || `User #${r.employeeUserId}`,
          hasValue: Boolean(r.employeeName),
        }),
      },
      state: {
        key: 'state',
        getValue: (r) => ({
          key: r.state,
          label: t(`expenses.report.state.${r.state}`),
          hasValue: true,
        }),
      },
      payment_status: {
        key: 'payment_status',
        getValue: (r) => ({
          key: r.paymentStatus,
          label: t(`expenses.report.payStatus.${r.paymentStatus}`),
          hasValue: true,
        }),
      },
    }),
    [language, t]
  );

  const getRowId = useCallback((r: ExpenseReportRow) => r.id, []);
  const getRowSubtotal = useCallback((r: ExpenseReportRow) => r.totalAmount, []);

  const grouping = useGroupedRows<ExpenseReportRow, number>({
    items: filteredRows,
    groupByKeys,
    dimensions: groupDimensions,
    getId: getRowId,
    getSubtotal: getRowSubtotal,
    language,
    maxLevels: 3,
  });

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageStart = (safePage - 1) * PAGE_SIZE;
  const pageEnd = Math.min(filteredRows.length, pageStart + PAGE_SIZE);
  const pagedRows = useMemo(
    () => (grouping.isGrouped ? filteredRows : filteredRows.slice(pageStart, pageEnd)),
    [grouping.isGrouped, filteredRows, pageStart, pageEnd]
  );

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedRows = useMemo(
    () => filteredRows.filter((r) => selectedSet.has(r.id)),
    [filteredRows, selectedSet]
  );

  const toggleRowSelect = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleManySelect = useCallback((ids: readonly number[]) => {
    setSelectedIds((prev) => {
      const prevSet = new Set(prev);
      const allIn = ids.length > 0 && ids.every((id) => prevSet.has(id));
      if (allIn) {
        const drop = new Set(ids);
        return prev.filter((id) => !drop.has(id));
      }
      const next = new Set(prev);
      ids.forEach((id) => next.add(id));
      return Array.from(next);
    });
  }, []);

  const visibleRowIds = useMemo(() => pagedRows.map((r) => r.id), [pagedRows]);
  const allVisibleSelected =
    visibleRowIds.length > 0 && visibleRowIds.every((id) => selectedSet.has(id));
  const someVisibleSelected =
    visibleRowIds.some((id) => selectedSet.has(id)) && !allVisibleSelected;

  const filterSections = useMemo<SearchFilterOption[][]>(
    () => [
      FACET_STATES.map((st) => ({
        key: `state:${st}`,
        label: t(`expenses.report.state.${st}`),
      })),
      [
        { key: 'pay:not_paid', label: t('expenses.report.payStatus.not_paid') },
        { key: 'pay:partial', label: t('expenses.report.payStatus.partial') },
        { key: 'pay:paid', label: t('expenses.report.payStatus.paid') },
      ],
    ],
    [t]
  );

  const groupOptions = useMemo<SearchGroupOption[]>(
    () => [
      { key: 'date_month', label: t('expenses.search.groupMonth') },
      { key: 'employee', label: t('expenses.search.groupEmployee') },
      { key: 'state', label: t('expenses.search.groupStatus') },
      { key: 'payment_status', label: t('expenses.report.colPaymentStatus') },
    ],
    [t]
  );

  const extraChips = useMemo<SearchExtraChip[]>(() => {
    const chips: SearchExtraChip[] = [];
    if (facetState) {
      chips.push({
        key: `facet-state-${facetState}`,
        label: t(`expenses.report.state.${facetState}`),
        onRemove: () => {
          setFacetState(null);
          setPage(1);
        },
      });
    }
    if (facetEmployeeId !== null) {
      const emp = employeeCounts.find((e) => e.id === facetEmployeeId);
      chips.push({
        key: `facet-emp-${facetEmployeeId}`,
        label: emp?.name || `#${facetEmployeeId}`,
        onRemove: () => {
          setFacetEmployeeId(null);
          setPage(1);
        },
      });
    }
    return chips;
  }, [facetState, facetEmployeeId, employeeCounts, t]);

  const exportFields = useMemo<Array<ExportDialogField<ExpenseReportRow>>>(
    () => [
      { id: 'reportNumber', label: t('expenses.col.number'), getter: (r) => r.reportNumber, group: t('expenses.export.grpMain'), defaultSelected: true },
      { id: 'name', label: t('expenses.report.colReport'), getter: (r) => r.name, group: t('expenses.export.grpMain'), defaultSelected: true },
      { id: 'employeeName', label: t('expenses.col.employee'), getter: (r) => r.employeeName, group: t('expenses.export.grpMain'), defaultSelected: true },
      { id: 'accountingDate', label: t('expenses.report.fieldAccountingDate'), getter: (r) => r.accountingDate, group: t('expenses.export.grpMain'), defaultSelected: true },
      { id: 'paymentMode', label: t('expenses.col.paymentMode'), getter: (r) => t(`expenses.mode.${r.paymentMode}`), group: t('expenses.export.grpAmount'), defaultSelected: true },
      { id: 'lineCount', label: t('expenses.report.lineCountCol'), getter: (r) => r.lineCount, group: t('expenses.export.grpMain') },
      { id: 'totalAmount', label: t('expenses.report.colTotal'), getter: (r) => r.totalAmount, group: t('expenses.export.grpAmount'), defaultSelected: true },
      { id: 'paidAmount', label: t('expenses.report.paidAmount'), getter: (r) => r.paidAmount, group: t('expenses.export.grpAmount'), defaultSelected: true },
      { id: 'remainingAmount', label: t('expenses.report.remainingAmount'), getter: (r) => r.remainingAmount, group: t('expenses.export.grpAmount') },
      { id: 'state', label: t('expenses.col.state'), getter: (r) => t(`expenses.report.state.${r.state}`), group: t('expenses.export.grpMain'), defaultSelected: true },
      { id: 'paymentStatus', label: t('expenses.report.colPaymentStatus'), getter: (r) => t(`expenses.report.payStatus.${r.paymentStatus}`), group: t('expenses.export.grpAmount'), defaultSelected: true },
    ],
    [t]
  );

  const primarySelectionActions: SelectionActionItem[] = [];
  if (selectedRows.length === 1) {
    primarySelectionActions.push({
      id: 'print-report',
      label: t('expenses.report.btnPrint'),
      icon: <Printer className="w-3.5 h-3.5" />,
      onClick: () => {
        const target = selectedRows[0];
        void onPrintReportPdf(target.id, target.reportNumber);
      },
    });
  }

  const menuSelectionActions: SelectionActionItem[] = [
    {
      id: 'export',
      label: t('expenses.btn.export'),
      icon: <Download className="w-3.5 h-3.5" />,
      onClick: () => setExportOpen(true),
    },
  ];

  const renderReportRow = (row: ExpenseReportRow) => {
    const isSelected = selectedSet.has(row.id);
    const hasActivity = row.state === 'submitted' || row.state === 'approved' || row.paymentStatus === 'partial';
    return (
      <tr
        key={row.id}
        onClick={() => onOpenReport(row.id)}
        className={`cursor-pointer transition-colors ${
          isSelected ? SELECTED_ROW_CLASS : ODOO_LIST_ROW_HOVER_CLASS
        }`}
      >
        <td
          className={`${cellPad} w-10`}
          onClick={(e) => {
            e.stopPropagation();
            toggleRowSelect(row.id);
          }}
        >
          <input
            type="checkbox"
            checked={isSelected}
            onChange={() => {}}
            aria-label={t('expenses.col.selectRowAria', { number: row.reportNumber })}
            className="rounded border-slate-300 dark:border-slate-600 accent-emerald-600 cursor-pointer"
          />
        </td>
        <td className={`${cellPad} text-slate-800 dark:text-slate-200 whitespace-nowrap font-medium`}>
          {row.employeeName}
        </td>
        <td className={`${cellPad} text-slate-900 dark:text-slate-100 min-w-[220px]`}>
          <div className="font-medium truncate max-w-[320px]">{row.name}</div>
          <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
            {row.reportNumber} · {formatDate(row.accountingDate)} · {t('expenses.report.linesBadge', { count: row.lineCount })}
          </div>
        </td>
        <td className={`${cellPad} text-slate-600 dark:text-slate-300 whitespace-nowrap`}>
          {companyName}
        </td>
        <td className={`${cellPad} text-center whitespace-nowrap`}>
          {hasActivity ? (
            <span
              className="inline-flex items-center justify-center text-amber-600 dark:text-amber-400"
              title={t('expenses.report.activityPending')}
            >
              <Clock className="w-3.5 h-3.5" />
            </span>
          ) : (
            <span className="text-slate-300 dark:text-slate-600">-</span>
          )}
        </td>
        <td className={`${cellPad} text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap`}>
          {formatIDR(row.totalAmount)}
        </td>
        <td className={`${cellPad} whitespace-nowrap`}>
          <span
            className={`px-2 py-0.5 text-[11px] font-medium rounded border ${getExpenseReportStateBadgeClass(row.state)}`}
          >
            {t(`expenses.report.state.${row.state}`)}
          </span>
        </td>
        <td className={`${cellPad} whitespace-nowrap`}>
          <span
            className={`px-2 py-0.5 text-[11px] font-medium rounded border ${getPaymentStatusBadgeClass(row.paymentStatus)}`}
          >
            {t(`expenses.report.payStatus.${row.paymentStatus}`)}
          </span>
        </td>
      </tr>
    );
  };

  const hasActiveFilter = Boolean(
    search.trim() || activeFilters.length > 0 || facetState || facetEmployeeId !== null
  );

  return (
    <OdooListPage
      rawBody
      bodyClassName="flex-1 flex flex-col lg:flex-row w-full min-w-0"
      toolbar={{
        leftContent: (
          <div className="flex items-center gap-2">
            <h1 className="text-sm font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
              {title}
            </h1>
          </div>
        ),
        selection: {
          count: selectedIds.length,
          onClear: () => setSelectedIds([]),
          primaryActions: primarySelectionActions,
          menuActions: menuSelectionActions,
          disabled: busy,
        },
        searchBar: (
          <OdooSearchBar
            storageKey={`expense_reports_${scope}`}
            accentColor={accentColor}
            search={search}
            onSearchChange={(val) => {
              setSearch(val);
              setPage(1);
            }}
            placeholder={t('expenses.report.searchPlaceholder')}
            filterSections={filterSections}
            activeFilters={activeFilters}
            onToggleFilter={(key) => {
              setActiveFilters((prev) =>
                prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
              );
              setPage(1);
            }}
            showCustomFilters={false}
            groupOptions={groupOptions}
            groupByKeys={groupByKeys}
            onChangeGroupByKeys={(keys) => {
              setGroupByKeys(keys);
              setPage(1);
            }}
            maxGroupLevels={3}
            extraChips={extraChips}
          />
        ),
        rightContent: (
          <div className="flex items-center gap-2">
            {grouping.isGrouped && (
              <OdooGroupExpandControls
                expandLabel={t('expenses.btn.expandAll')}
                collapseLabel={t('expenses.btn.collapseAll')}
                onExpandAll={grouping.expandAll}
                onCollapseAll={grouping.collapseAll}
              />
            )}
            <button
              type="button"
              onClick={() => setExportOpen(true)}
              title={t('expenses.btn.export')}
              className="p-1.5 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
            <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
              <span>
                {filteredRows.length === 0
                  ? '0 / 0'
                  : grouping.isGrouped
                    ? `1-${filteredRows.length} / ${filteredRows.length}`
                    : `${pageStart + 1}-${pageEnd} / ${filteredRows.length}`}
              </span>
              {!grouping.isGrouped && totalPages > 1 && (
                <div className="inline-flex border border-slate-300 dark:border-slate-600 rounded overflow-hidden bg-white dark:bg-slate-800">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="p-1 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-35"
                    aria-label={t('common.previous')}
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="p-1 border-l border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-35"
                    aria-label={t('common.next')}
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>
        ),
      }}
      afterTable={
        <OdooExportDialog<ExpenseReportRow>
          isOpen={exportOpen}
          moduleKey="expense_reports"
          moduleLabel={t('expenses.report.exportModuleLabel')}
          fields={exportFields}
          rows={filteredRows}
          selectedRows={selectedRows}
          filePrefix={t('expenses.report.exportFilePrefix')}
          sheetName={t('expenses.report.exportSheetName')}
          accentColor={accentColor}
          onClose={() => setExportOpen(false)}
          onExported={(msg) => onToast('ok', msg)}
        />
      }
    >
      {/* Left Odoo Facet Panel */}
      <aside className="w-full lg:w-56 shrink-0 bg-white dark:bg-slate-900/75 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-700 p-3.5 space-y-4 text-xs">
        <div>
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
            <Filter className="w-3 h-3" />
            <span>{t('expenses.col.state')}</span>
          </div>
          <div className="space-y-0.5">
            <button
              type="button"
              onClick={() => {
                setFacetState(null);
                setPage(1);
              }}
              className={`w-full flex items-center justify-between px-2 py-1 rounded transition-colors ${
                facetState === null
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 font-semibold'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <span>{t('expenses.report.facetAll')}</span>
              <span className="tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                {rows.length}
              </span>
            </button>
            {FACET_STATES.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => {
                  setFacetState((prev) => (prev === st ? null : st));
                  setPage(1);
                }}
                className={`w-full flex items-center justify-between px-2 py-1 rounded transition-colors ${
                  facetState === st
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 font-semibold'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span>{t(`expenses.report.state.${st}`)}</span>
                <span className="tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                  {statusCounts[st] ?? 0}
                </span>
              </button>
            ))}
          </div>
        </div>

        {scope === 'all' && employeeCounts.length > 0 && (
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
              <Users className="w-3 h-3" />
              <span>{t('expenses.col.employee')}</span>
            </div>
            <div className="space-y-0.5 max-h-48 overflow-y-auto">
              <button
                type="button"
                onClick={() => {
                  setFacetEmployeeId(null);
                  setPage(1);
                }}
                className={`w-full flex items-center justify-between px-2 py-1 rounded transition-colors ${
                  facetEmployeeId === null
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 font-semibold'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span className="truncate">{t('expenses.report.facetAll')}</span>
                <span className="tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                  {rows.length}
                </span>
              </button>
              {employeeCounts.map((emp) => (
                <button
                  key={emp.id}
                  type="button"
                  onClick={() => {
                    setFacetEmployeeId((prev) => (prev === emp.id ? null : emp.id));
                    setPage(1);
                  }}
                  className={`w-full flex items-center justify-between px-2 py-1 rounded transition-colors ${
                    facetEmployeeId === emp.id
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 font-semibold'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="truncate pr-2">{emp.name}</span>
                  <span className="tabular-nums text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                    {emp.count}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div>
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
            <Building2 className="w-3 h-3" />
            <span>{t('expenses.report.colCompany')}</span>
          </div>
          <div className="px-2 py-1 rounded bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 text-slate-700 dark:text-slate-200">
            <span className="truncate font-medium">{companyName}</span>
            <span className="tabular-nums text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
              {rows.length}
            </span>
          </div>
        </div>
      </aside>

      {/* Main Reports Table */}
      <div className="flex-1 min-w-0 bg-white dark:bg-slate-900/75">
        <div className="erp-table-scroll w-full max-h-[calc(100vh-140px)]">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-10">
              <tr className={ODOO_LIST_THEAD_ROW_CLASS}>
                <th className="py-2.5 px-3.5 w-10">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    ref={(el) => {
                      if (el) el.indeterminate = someVisibleSelected;
                    }}
                    onChange={() => toggleManySelect(visibleRowIds)}
                    aria-label={t('expenses.col.selectAllAria')}
                    className="rounded border-slate-300 dark:border-slate-600 accent-emerald-600 cursor-pointer"
                  />
                </th>
                <th className="py-2.5 px-3.5 whitespace-nowrap">{t('expenses.col.employee')}</th>
                <th className="py-2.5 px-3.5 min-w-[220px]">{t('expenses.report.colReport')}</th>
                <th className="py-2.5 px-3.5 whitespace-nowrap">{t('expenses.report.colCompany')}</th>
                <th className="py-2.5 px-3.5 text-center whitespace-nowrap">{t('expenses.col.activities')}</th>
                <th className="py-2.5 px-3.5 text-right whitespace-nowrap">{t('expenses.report.colTotal')}</th>
                <th className="py-2.5 px-3.5 whitespace-nowrap">{t('expenses.col.state')}</th>
                <th className="py-2.5 px-3.5 whitespace-nowrap">{t('expenses.report.colPaymentStatus')}</th>
              </tr>
            </thead>
            <tbody className={ODOO_LIST_TBODY_CLASS}>
              {loading ? (
                <SkeletonTable bodyOnly rows={7} cols={8} />
              ) : filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={8}>
                    <OdooSearchEmptyState
                      title={hasActiveFilter ? undefined : t('expenses.report.emptyTitle')}
                      description={hasActiveFilter ? undefined : t('expenses.report.emptyDesc')}
                      hasActiveFilter={hasActiveFilter}
                      onReset={() => {
                        setSearch('');
                        setActiveFilters([]);
                        setFacetState(null);
                        setFacetEmployeeId(null);
                        setGroupByKeys([]);
                        setPage(1);
                      }}
                    />
                  </td>
                </tr>
              ) : grouping.isGrouped ? (
                <OdooGroupedRows<ExpenseReportRow, number>
                  nodes={grouping.tree}
                  colSpan={8}
                  isExpanded={grouping.isExpanded}
                  onToggleGroup={grouping.toggleGroup}
                  isSelected={(id) => selectedSet.has(id)}
                  onToggleMany={toggleManySelect}
                  selectGroupAriaLabel={(label) =>
                    t('expenses.search.selectGroupAria', { label })
                  }
                  renderRow={renderReportRow}
                  formatSubtotal={formatIDR}
                />
              ) : (
                pagedRows.map(renderReportRow)
              )}
            </tbody>
            {!loading && filteredRows.length > 0 && (
              <tfoot className="sticky bottom-0 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100">
                <tr>
                  <td colSpan={5} className="py-2.5 px-3.5 text-right text-slate-600 dark:text-slate-400">
                    {t('expenses.report.footerTotal', { count: filteredRows.length })}
                  </td>
                  <td className="py-2.5 px-3.5 text-right font-mono tabular-nums whitespace-nowrap">
                    {formatIDR(sumFilteredAmount)}
                  </td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </OdooListPage>
  );
}
