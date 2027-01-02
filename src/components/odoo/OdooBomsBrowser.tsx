import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  FlaskConical,
  LayoutGrid,
  List,
  Loader2,
  MoreVertical,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ErpWorkspace } from '../../types/erp';
import { ApiError, apiRequest } from '../../lib/api';
import { formatQty } from '../../lib/format';
import { useI18n } from '../../lib/i18n';
import { useRowSelection } from '../../lib/useRowSelection';
import { GroupDimensionSpec, useGroupedRows } from '../../lib/useGroupedRows';
import {
  ODOO_LIST_ROW_HOVER_CLASS,
  ODOO_LIST_TBODY_CLASS,
  ODOO_LIST_THEAD_ROW_CLASS,
  OdooListPage,
  getOdooListRowPad,
} from './OdooListPage';
import { OdooSearchBar, OdooSearchEmptyState, SearchFilterOption } from './OdooSearchBar';
import { OdooGroupExpandControls, OdooGroupedRows } from './OdooGroupedTable';
import { SELECTED_ROW_CLASS, SelectionActionItem } from './OdooSelectionBar';
import { OdooImportDialog } from './OdooImportDialog';
import { OdooMany2One, type LookupProductItem } from './OdooMany2One';

export const BOM_BROWSER_PAGE_SIZE = 80;
const SEARCH_DEBOUNCE_MS = 250;

const BOM_DOSAGE_FORMS = [
  'Kapsul',
  'Sirup',
  'Teh Celup',
  'Serbuk Instan',
  'Minyak Balur',
] as const;

const BOM_BPOM_STATUSES = ['Draft R&D', 'Uji Stabilitas', 'Terdaftar'] as const;

type BomViewMode = 'list' | 'kanban';
type BomGroupByKey = '' | 'product_category' | 'bom_type' | 'dosage_form' | 'bpom_status';

export interface BomBrowserItem {
  id: number;
  code: string;
  version?: string;
  versionStatus?: 'draft' | 'active' | 'archived' | string;
  isActive?: boolean;
  productId: number;
  productName: string;
  productSku: string;
  productCategory?: string | null;
  uom: string;
  clientId: number | null;
  batchSize: string;
  dosageForm: string;
  bpomStatus: string;
  bomType?: 'manufacture' | 'kit' | 'subcontract' | string;
  maklonFeePerUnit: number;
  companyId?: number | null;
  companyName?: string | null;
  companyCode?: string | null;
  isShared?: boolean;
  externalId?: string | null;
}

interface PaginatedBomsResponse {
  items: BomBrowserItem[];
  total: number;
  page?: number;
  pageSize?: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}

interface BulkMutationResponse {
  ok: boolean;
  count: number;
}

interface BomFilterQueryState {
  search: string;
  filter: string;
  groupBy: BomGroupByKey;
}

export interface OdooBomsBrowserProps {
  data: ErpWorkspace;
  accentColor: string;
  uiDensity?: string;
  isTradingCompany: boolean;
  canCreateMo: boolean;
  canImportData: boolean;
  busyId: string | null;
  userId?: number | null;
  activeCompanyCode: string;
  activeCompanyIdsKey: string;
  refreshKey?: number;
  getToken?: () => Promise<string | null>;
  onOpenNew: () => void;
  onOpenBom: (
    bomId: number,
    navContext?: { ids: number[]; offset: number; total: number }
  ) => void;
  onBulkReplaceBomComponent?: (payload: {
    fromComponentId: number;
    toComponentId: number;
    bomIds?: number[];
    ratioMultiplier?: number;
    reason?: string;
  }) => Promise<void>;
  onImportComplete?: () => void;
  onToast?: (type: 'ok' | 'err', text: string) => void;
}

function getBomViewModeStorageKey(userId?: number | null): string {
  return `shi_boms_view_mode_${userId ?? 'anon'}`;
}

function readSavedBomViewMode(userId?: number | null): BomViewMode {
  try {
    if (typeof localStorage === 'undefined') return 'list';
    const raw = localStorage.getItem(getBomViewModeStorageKey(userId));
    return raw === 'kanban' ? 'kanban' : 'list';
  } catch {
    return 'list';
  }
}

function saveBomViewMode(userId: number | null | undefined, mode: BomViewMode): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(getBomViewModeStorageKey(userId), mode);
  } catch {
    // ignore storage quota/privacy errors
  }
}

function formatBomsPagerLabel(offset: number, rowCount: number, total: number): string {
  const safeTotal = Math.max(0, Math.trunc(total));
  const safeCount = Math.max(0, Math.trunc(rowCount));
  if (safeTotal === 0 || safeCount === 0) return `0 / ${safeTotal}`;
  const start = Math.max(0, Math.trunc(offset)) + 1;
  const end = Math.min(safeTotal, start + safeCount - 1);
  return `${start}-${end} / ${safeTotal}`;
}

function buildBomsQueryString(
  filterState: BomFilterQueryState,
  page: number,
  pageSize: number
): string {
  const qs = new URLSearchParams();
  qs.set('source', 'manufacturing');
  qs.set('page', String(page));
  qs.set('pageSize', String(pageSize));
  if (filterState.search) qs.set('search', filterState.search);
  if (filterState.filter) qs.set('filter', filterState.filter);
  if (filterState.groupBy) qs.set('groupBy', filterState.groupBy);
  return qs.toString();
}

function deriveBomStatus(bom: BomBrowserItem): 'active' | 'draft' | 'archived' {
  const vs = String(bom.versionStatus || '').toLowerCase();
  if (vs === 'archived') return 'archived';
  if (vs === 'draft') return 'draft';
  if (bom.isActive === false) return 'draft';
  return 'active';
}

function isValidBomGroupBy(next: string): next is BomGroupByKey {
  return (
    next === '' ||
    next === 'product_category' ||
    next === 'bom_type' ||
    next === 'dosage_form' ||
    next === 'bpom_status'
  );
}

export function OdooBomsBrowser({
  data,
  accentColor,
  uiDensity,
  isTradingCompany,
  canCreateMo,
  canImportData,
  busyId,
  userId,
  activeCompanyCode,
  activeCompanyIdsKey,
  refreshKey = 0,
  getToken,
  onOpenNew,
  onOpenBom,
  onBulkReplaceBomComponent,
  onImportComplete,
  onToast,
}: OdooBomsBrowserProps) {
  const { t, language } = useI18n();
  const [viewMode, setViewMode] = useState<BomViewMode>(() => readSavedBomViewMode(userId));
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [activeFilters, setActiveFilters] = useState<string[]>([]);
  const [groupBy, setGroupBy] = useState<BomGroupByKey>('');
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<BomBrowserItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [localRefreshTick, setLocalRefreshTick] = useState(0);

  const [selectAllMatching, setSelectAllMatching] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [exportLoading, setExportLoading] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleteBlockedMessage, setDeleteBlockedMessage] = useState<string | null>(null);
  const [collapsedKanbanGroups, setCollapsedKanbanGroups] = useState<Record<string, boolean>>({});

  // Bulk replace component panel (preserved existing feature)
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkFromId, setBulkFromId] = useState<number>(0);
  const [bulkToId, setBulkToId] = useState<number>(0);
  const [bulkRatio, setBulkRatio] = useState('1');
  const [bulkReason, setBulkReason] = useState('');

  const requestSeqRef = useRef(0);

  useEffect(() => {
    setViewMode(readSavedBomViewMode(userId));
  }, [userId]);

  const handleSetViewMode = useCallback(
    (nextMode: BomViewMode) => {
      setViewMode(nextMode);
      saveBomViewMode(userId, nextMode);
    },
    [userId]
  );

  // Debounce server-side search by 250ms
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const filterSignature = useMemo(
    () =>
      `${activeCompanyIdsKey}|${[...activeFilters].sort().join(',')}|${groupBy}|${debouncedSearch.trim()}`,
    [activeCompanyIdsKey, activeFilters, groupBy, debouncedSearch]
  );

  const prevFilterSigRef = useRef(filterSignature);
  useEffect(() => {
    if (prevFilterSigRef.current !== filterSignature) {
      prevFilterSigRef.current = filterSignature;
      setPage(1);
      setSelectAllMatching(false);
    }
  }, [filterSignature]);

  useEffect(() => {
    setCollapsedKanbanGroups({});
  }, [groupBy]);

  const filterState = useMemo<BomFilterQueryState>(
    () => ({
      search: debouncedSearch.trim(),
      filter: activeFilters.join(','),
      groupBy,
    }),
    [activeFilters, debouncedSearch, groupBy]
  );

  const viewingArchived = activeFilters.includes('archived');
  const viewingOnlyArchived =
    activeFilters.includes('archived') &&
    !activeFilters.includes('active') &&
    !activeFilters.includes('draft');
  const hasActiveFilter = Boolean(searchInput.trim() || activeFilters.length > 0);
  const offset = (page - 1) * BOM_BROWSER_PAGE_SIZE;

  const fetchBomsPage = useCallback(async () => {
    if (!getToken) {
      setLoading(false);
      return;
    }
    const seq = ++requestSeqRef.current;
    setLoading(true);
    setError(null);
    try {
      const qs = buildBomsQueryString(filterState, page, BOM_BROWSER_PAGE_SIZE);
      const res = await apiRequest<PaginatedBomsResponse>(`/api/boms?${qs}`, getToken);
      if (seq !== requestSeqRef.current) return;
      const nextItems = Array.isArray(res.items) ? res.items : [];
      const nextTotal = Number(res.total || 0);
      if (nextItems.length === 0 && page > 1 && nextTotal > 0) {
        const lastPage = Math.max(1, Math.ceil(nextTotal / BOM_BROWSER_PAGE_SIZE));
        setPage(lastPage);
        return;
      }
      setItems(nextItems);
      setTotal(nextTotal);
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      const msg = err instanceof Error ? err.message : t('boms.browser.loadError');
      setError(msg);
      setItems([]);
      setTotal(0);
    } finally {
      if (seq === requestSeqRef.current) setLoading(false);
    }
  }, [filterState, getToken, page, t]);

  useEffect(() => {
    void fetchBomsPage();
  }, [fetchBomsPage, refreshKey, localRefreshTick]);

  const pageIds = useMemo(() => items.map((b) => b.id), [items]);
  const selection = useRowSelection<number>(pageIds, [
    filterSignature,
    page,
    viewMode,
    refreshKey,
    localRefreshTick,
  ]);

  useEffect(() => {
    if (selection.count === 0 && selectAllMatching) {
      setSelectAllMatching(false);
    }
  }, [selection.count, selectAllMatching]);

  const formatCategoryLabel = useCallback(
    (category?: string | null) => {
      if (category === 'finished_good') return t('inventory.products.catFinishedGood');
      if (category === 'raw_material') return t('inventory.products.catRawMaterial');
      if (category === 'packaging') return t('inventory.products.catPackaging');
      return category || t('boms.browser.uncategorized');
    },
    [t]
  );

  const formatBomTypeLabel = useCallback(
    (bomType?: string | null) => {
      const lower = String(bomType || 'manufacture').toLowerCase();
      if (lower === 'kit' || lower === 'phantom') return t('manufacturing.bom.typeKit');
      if (lower === 'subcontract' || lower === 'subcontracting') {
        return t('manufacturing.bom.typeSubcontract');
      }
      return t('manufacturing.bom.typeManufacture');
    },
    [t]
  );

  const formatStatusLabel = useCallback(
    (status: 'active' | 'draft' | 'archived') => {
      if (status === 'archived') return t('boms.browser.statusArchived');
      if (status === 'draft') return t('boms.browser.statusDraft');
      return t('boms.browser.statusActive');
    },
    [t]
  );

  const formatCompanyLabel = useCallback(
    (bom: BomBrowserItem) => {
      if (bom.companyName) return bom.companyName;
      if (bom.companyCode) return bom.companyCode;
      if (bom.isShared || !bom.companyId) return t('boms.browser.companyShared');
      return '-';
    },
    [t]
  );

  const groupDimensions = useMemo<Record<string, GroupDimensionSpec<BomBrowserItem>>>(
    () => ({
      product_category: {
        key: 'product_category',
        getValue: (b) => {
          const val = b.productCategory || '';
          return {
            key: val || '__empty__',
            label: formatCategoryLabel(val),
            hasValue: Boolean(val),
          };
        },
      },
      bom_type: {
        key: 'bom_type',
        getValue: (b) => {
          const val = String(b.bomType || 'manufacture').toLowerCase();
          return {
            key: val,
            label: formatBomTypeLabel(val),
            hasValue: true,
          };
        },
      },
      dosage_form: {
        key: 'dosage_form',
        getValue: (b) => {
          const val = b.dosageForm || '';
          return {
            key: val || '__empty__',
            label: val || '-',
            hasValue: Boolean(val),
          };
        },
      },
      bpom_status: {
        key: 'bpom_status',
        getValue: (b) => {
          const val = b.bpomStatus || '';
          return {
            key: val || '__empty__',
            label: val || '-',
            hasValue: Boolean(val),
          };
        },
      },
    }),
    [formatBomTypeLabel, formatCategoryLabel]
  );

  const grouped = useGroupedRows<BomBrowserItem, number>({
    items,
    groupByKeys: groupBy ? [groupBy] : [],
    dimensions: groupDimensions,
    getId: (b) => b.id,
    getSubtotal: (b) => Number(b.batchSize || 0),
    language,
    maxLevels: 1,
  });

  const filterSections = useMemo<SearchFilterOption[][]>(
    () => [
      [
        { key: 'active', label: t('boms.browser.statusActive') },
        { key: 'archived', label: t('boms.browser.statusArchived') },
        { key: 'draft', label: t('boms.browser.statusDraft') },
      ],
      [
        { key: 'type_manufacture', label: t('manufacturing.bom.typeManufacture') },
        { key: 'type_kit', label: t('manufacturing.bom.typeKit') },
      ],
      BOM_DOSAGE_FORMS.map((form) => ({ key: `dosage_${form}`, label: form })),
      BOM_BPOM_STATUSES.map((st) => ({ key: `bpom_${st}`, label: st })),
    ],
    [t]
  );

  const groupOptions = useMemo(
    () => [
      { key: 'product_category', label: t('boms.browser.grpProductCategory') },
      { key: 'bom_type', label: t('manufacturing.bom.bomType') },
      { key: 'dosage_form', label: t('manufacturing.bom.dosageForm') },
      { key: 'bpom_status', label: t('manufacturing.bom.bpomStatus') },
    ],
    [t]
  );

  const buildBulkPayload = useCallback(() => {
    if (selectAllMatching) {
      return {
        selectAll: true,
        filters: filterState,
      };
    }
    return {
      selectAll: false,
      bomIds: Array.from(selection.selectedIds),
    };
  }, [filterState, selectAllMatching, selection.selectedIds]);

  const handleExportCsv = useCallback(async () => {
    if (exportLoading || !getToken) return;
    setExportLoading(true);
    try {
      const token = await getToken();
      const resp = await fetch('/api/boms/export', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(buildBulkPayload()),
      });
      if (!resp.ok) {
        const body = await resp.json().catch(() => ({}));
        throw new Error(body?.error || t('boms.browser.exportError'));
      }
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `boms_export_${activeCompanyCode || 'erp'}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onToast?.(
        'ok',
        t('boms.browser.exportSuccess', {
          count: selectAllMatching ? total : selection.count,
        })
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('boms.browser.exportError');
      onToast?.('err', msg);
    } finally {
      setExportLoading(false);
    }
  }, [
    activeCompanyCode,
    buildBulkPayload,
    exportLoading,
    getToken,
    onToast,
    selectAllMatching,
    selection.count,
    t,
    total,
  ]);

  const handleBulkArchive = useCallback(
    async (action: 'archive' | 'unarchive') => {
      if (bulkBusy || !getToken) return;
      setBulkBusy(true);
      try {
        const endpoint =
          action === 'archive' ? '/api/boms/bulk-archive' : '/api/boms/bulk-unarchive';
        const res = await apiRequest<BulkMutationResponse>(endpoint, getToken, {
          method: 'POST',
          body: JSON.stringify(buildBulkPayload()),
        });
        selection.clear();
        setSelectAllMatching(false);
        setLocalRefreshTick((n) => n + 1);
        onImportComplete?.();
        onToast?.(
          'ok',
          action === 'archive'
            ? t('boms.browser.archiveSuccess', { count: res.count })
            : t('boms.browser.unarchiveSuccess', { count: res.count })
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : t('boms.browser.bulkActionError');
        onToast?.('err', msg);
      } finally {
        setBulkBusy(false);
      }
    },
    [buildBulkPayload, bulkBusy, getToken, onImportComplete, onToast, selection, t]
  );

  const handleConfirmDelete = useCallback(async () => {
    if (bulkBusy || !getToken) return;
    setBulkBusy(true);
    setDeleteBlockedMessage(null);
    try {
      const res = await apiRequest<BulkMutationResponse>('/api/boms/bulk-delete', getToken, {
        method: 'POST',
        body: JSON.stringify(buildBulkPayload()),
      });
      setConfirmDeleteOpen(false);
      selection.clear();
      setSelectAllMatching(false);
      setLocalRefreshTick((n) => n + 1);
      onImportComplete?.();
      onToast?.('ok', t('boms.browser.deleteSuccess', { count: res.count }));
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setDeleteBlockedMessage(err.message);
      } else {
        const msg = err instanceof Error ? err.message : t('boms.browser.deleteError');
        setDeleteBlockedMessage(msg);
      }
    } finally {
      setBulkBusy(false);
    }
  }, [buildBulkPayload, bulkBusy, getToken, onImportComplete, onToast, selection, t]);

  const effectiveSelectedCount = selectAllMatching ? total : selection.count;
  const allowBulkMutations = canCreateMo && !isTradingCompany;

  const selectionMenuActions = useMemo<SelectionActionItem[]>(() => {
    const actions: SelectionActionItem[] = [
      {
        id: 'export',
        label: exportLoading ? t('boms.browser.exportPreparing') : t('boms.browser.actionExport'),
        icon: exportLoading ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : (
          <Download className="w-3.5 h-3.5" />
        ),
        disabled: exportLoading,
        onClick: () => {
          void handleExportCsv();
        },
      },
    ];
    if (allowBulkMutations) {
      if (!viewingOnlyArchived) {
        actions.push({
          id: 'archive',
          label: t('boms.browser.actionArchive'),
          icon: <Archive className="w-3.5 h-3.5" />,
          disabled: bulkBusy,
          onClick: () => {
            void handleBulkArchive('archive');
          },
        });
      }
      if (viewingArchived) {
        actions.push({
          id: 'unarchive',
          label: t('boms.browser.actionUnarchive'),
          icon: <ArchiveRestore className="w-3.5 h-3.5" />,
          disabled: bulkBusy,
          onClick: () => {
            void handleBulkArchive('unarchive');
          },
        });
      }
      actions.push({
        id: 'delete',
        label: t('boms.browser.actionDelete'),
        icon: <Trash2 className="w-3.5 h-3.5" />,
        danger: true,
        disabled: bulkBusy,
        onClick: () => {
          setDeleteBlockedMessage(null);
          setConfirmDeleteOpen(true);
        },
      });
    }
    return actions;
  }, [
    allowBulkMutations,
    bulkBusy,
    exportLoading,
    handleBulkArchive,
    handleExportCsv,
    t,
    viewingArchived,
    viewingOnlyArchived,
  ]);

  const canPrev = page > 1;
  const canNext = offset + items.length < total;
  const padClass = getOdooListRowPad(uiDensity);

  const handleResetFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setActiveFilters([]);
    setGroupBy('');
    setPage(1);
    selection.clear();
    setSelectAllMatching(false);
  };

  const renderStatusBadge = (status: 'active' | 'draft' | 'archived') => {
    const cls =
      status === 'active'
        ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-700/60'
        : status === 'archived'
          ? 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-600'
          : 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-700/60';
    return (
      <span
        className={`inline-block px-2 py-0.5 text-[10px] font-semibold rounded border whitespace-nowrap ${cls}`}
      >
        {formatStatusLabel(status)}
      </span>
    );
  };

  const renderListRow = (b: BomBrowserItem) => {
    const selected = selectAllMatching || selection.isSelected(b.id);
    const status = deriveBomStatus(b);
    const isArchived = status === 'archived';
    const productLabel = `[${b.productSku}] ${b.productName}`;
    return (
      <tr
        key={b.id}
        onClick={() =>
          onOpenBom(b.id, {
            ids: items.map((x) => x.id),
            offset,
            total,
          })
        }
        className={`cursor-pointer transition-colors ${
          selected ? SELECTED_ROW_CLASS : ODOO_LIST_ROW_HOVER_CLASS
        } ${isArchived ? 'opacity-65' : ''}`}
      >
        <td
          className={`${padClass} w-10 text-center`}
          onClick={(e) => e.stopPropagation()}
        >
          <input
            type="checkbox"
            checked={selected}
            onChange={() => {
              if (selectAllMatching) {
                setSelectAllMatching(false);
                selection.clear();
                return;
              }
              selection.toggle(b.id);
            }}
            aria-label={t('boms.browser.selectRowAria', { code: b.code })}
            className="rounded border-slate-300 dark:border-slate-600 accent-emerald-600 cursor-pointer"
          />
        </td>
        <td className={`${padClass} font-medium text-slate-900 dark:text-slate-100 max-w-[320px]`}>
          <div className="truncate" title={productLabel}>
            <span className="font-mono text-slate-500 dark:text-slate-400 mr-1">
              [{b.productSku}]
            </span>
            <span>{b.productName}</span>
          </div>
        </td>
        <td className={`${padClass} font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap`}>
          {b.code}
        </td>
        <td className={`${padClass} text-slate-700 dark:text-slate-300 whitespace-nowrap`}>
          {formatBomTypeLabel(b.bomType)}
        </td>
        <td className={`${padClass} text-slate-600 dark:text-slate-300 max-w-[200px]`}>
          <div className="truncate" title={formatCompanyLabel(b)}>
            {formatCompanyLabel(b)}
          </div>
        </td>
        <td className={`${padClass} text-slate-700 dark:text-slate-300 whitespace-nowrap`}>
          {b.dosageForm || '-'}
        </td>
        <td className={`${padClass} text-slate-700 dark:text-slate-300 whitespace-nowrap`}>
          {b.bpomStatus || '-'}
        </td>
        <td className={`${padClass} whitespace-nowrap`}>{renderStatusBadge(status)}</td>
      </tr>
    );
  };

  const renderKanbanCard = (b: BomBrowserItem) => {
    const status = deriveBomStatus(b);
    const isArchived = status === 'archived';
    return (
      <button
        key={b.id}
        type="button"
        onClick={() =>
          onOpenBom(b.id, {
            ids: items.map((x) => x.id),
            offset,
            total,
          })
        }
        className={`group text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-[#017E84]/60 dark:hover:border-teal-500/60 hover:shadow-sm rounded-md p-3 flex items-start gap-3 transition-all min-w-0 ${
          isArchived ? 'opacity-65' : ''
        }`}
      >
        <div className="w-12 h-12 shrink-0 rounded border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
          <FlaskConical className="w-5 h-5 text-slate-400 dark:text-slate-500 group-hover:text-[#017E84] dark:group-hover:text-teal-400 transition-colors" />
        </div>
        <div className="flex-1 min-w-0 space-y-1">
          <div className="flex items-start justify-between gap-2">
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 line-clamp-2 leading-snug">
              [{b.productSku}] {b.productName}
            </div>
          </div>
          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
            {b.code} • {formatBomTypeLabel(b.bomType)}
          </div>
          <div className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
            {b.dosageForm || '-'} / {b.bpomStatus || '-'} • {formatQty(Number(b.batchSize || 0))}{' '}
            {b.uom}
          </div>
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {formatCompanyLabel(b)}
            </span>
            {renderStatusBadge(status)}
          </div>
        </div>
      </button>
    );
  };

  return (
    <OdooListPage
      rawBody={viewMode === 'kanban'}
      bodyClassName="p-4 sm:p-5 flex-1 w-full min-w-0 space-y-4"
      toolbar={{
        leftContent: (
          <div className="flex items-center gap-2.5 flex-wrap">
            {canCreateMo && (
              <button
                type="button"
                onClick={onOpenNew}
                className="px-3 py-1.5 text-xs font-semibold text-white rounded flex items-center gap-1 whitespace-nowrap shrink-0"
                style={{ backgroundColor: accentColor }}
              >
                <Plus className="w-3.5 h-3.5" /> {t('manufacturing.bom.newBtn')}
              </button>
            )}
            {!isTradingCompany && canImportData && getToken && (
              <button
                type="button"
                onClick={() => setShowImportModal(true)}
                className="px-2.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 rounded inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{t('manufacturing.bom.importBtn')}</span>
              </button>
            )}
            {!isTradingCompany && onBulkReplaceBomComponent && (
              <button
                type="button"
                onClick={() => {
                  setBulkFromId(data.products[0]?.id || 0);
                  setBulkToId(data.products[1]?.id || data.products[0]?.id || 0);
                  setBulkRatio('1');
                  setBulkReason('');
                  setBulkOpen((v) => !v);
                }}
                className="px-2.5 py-1.5 text-xs font-medium border border-[#017E84] text-[#017E84] dark:text-teal-300 dark:border-teal-500/60 bg-white dark:bg-slate-800 hover:bg-[#017E84]/5 rounded whitespace-nowrap shrink-0"
              >
                {bulkOpen
                  ? t('manufacturing.view.bulkReplaceClose')
                  : t('manufacturing.view.bulkReplaceOpen')}
              </button>
            )}
            <div className="flex items-center gap-1">
              <h1 className="text-sm font-medium text-slate-800 dark:text-slate-100 whitespace-nowrap">
                {t('manufacturing.bom.breadcrumbTitle')}
              </h1>
              <MoreVertical className="w-3.5 h-3.5 text-slate-400" />
            </div>
          </div>
        ),
        selection:
          viewMode === 'list' && effectiveSelectedCount > 0
            ? {
                count: effectiveSelectedCount,
                disabled: bulkBusy || exportLoading,
                onClear: () => {
                  setSelectAllMatching(false);
                  selection.clear();
                },
                extraContent: selectAllMatching ? (
                  <span className="px-2 py-1 text-[11px] font-medium text-teal-800 dark:text-teal-200 bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-700 rounded whitespace-nowrap">
                    {t('boms.browser.allMatchingSelected', { total })}
                  </span>
                ) : selection.isAllOnPage && total > items.length ? (
                  <button
                    type="button"
                    onClick={() => setSelectAllMatching(true)}
                    className="px-2.5 py-1.5 text-xs font-semibold border border-[#017E84]/40 bg-white dark:bg-slate-800 text-[#017E84] dark:text-teal-300 hover:bg-[#E6F4F5] dark:hover:bg-teal-950/60 rounded whitespace-nowrap transition-colors"
                  >
                    {t('boms.browser.selectAllMatching', { total })}
                  </button>
                ) : undefined,
                menuActions: selectionMenuActions,
              }
            : undefined,
        searchBar: (
          <OdooSearchBar
            storageKey="herbamaklon_mrp_boms_v2"
            accentColor={accentColor}
            search={searchInput}
            onSearchChange={setSearchInput}
            placeholder={t('boms.browser.searchPlaceholder')}
            showCustomFilters={false}
            filterSections={filterSections}
            activeFilters={activeFilters}
            onToggleFilter={(k) =>
              setActiveFilters((prev) =>
                prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k]
              )
            }
            groupOptions={groupOptions}
            groupBy={groupBy}
            onChangeGroupBy={(next) => setGroupBy(isValidBomGroupBy(next) ? next : '')}
            onApplyAll={({ filters, groupBy: nextGrp, query }) => {
              setActiveFilters(filters);
              setGroupBy(isValidBomGroupBy(nextGrp) ? nextGrp : '');
              setSearchInput(query);
              setDebouncedSearch(query);
              setPage(1);
            }}
          />
        ),
        rightContent: (
          <div className="flex items-center gap-2 shrink-0">
            {viewMode === 'list' && grouped.isGrouped && (
              <OdooGroupExpandControls
                expandLabel={t('boms.browser.expandAll')}
                collapseLabel={t('boms.browser.collapseAll')}
                onExpandAll={grouped.expandAll}
                onCollapseAll={grouped.collapseAll}
              />
            )}
            <span className="text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums whitespace-nowrap">
              {formatBomsPagerLabel(offset, items.length, total)}
            </span>
            <div className="flex items-center border border-slate-300 dark:border-slate-600 rounded overflow-hidden bg-white dark:bg-slate-800">
              <button
                type="button"
                disabled={!canPrev || loading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                aria-label={t('boms.browser.prevPage')}
                title={t('boms.browser.prevPage')}
                className="p-1.5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-35 disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={!canNext || loading}
                onClick={() => setPage((p) => p + 1)}
                aria-label={t('boms.browser.nextPage')}
                title={t('boms.browser.nextPage')}
                className="p-1.5 border-l border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-35 disabled:cursor-not-allowed"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div
              className="flex items-center border border-slate-300 dark:border-slate-600 rounded overflow-hidden bg-white dark:bg-slate-800"
              role="group"
              aria-label={t('boms.browser.viewSwitcherAria')}
            >
              <button
                type="button"
                onClick={() => handleSetViewMode('list')}
                aria-pressed={viewMode === 'list'}
                title={t('boms.browser.viewList')}
                aria-label={t('boms.browser.viewList')}
                className={`p-1.5 transition-colors ${
                  viewMode === 'list'
                    ? 'bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white'
                    : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700/60'
                }`}
              >
                <List className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleSetViewMode('kanban')}
                aria-pressed={viewMode === 'kanban'}
                title={t('boms.browser.viewKanban')}
                aria-label={t('boms.browser.viewKanban')}
                className={`p-1.5 border-l border-slate-300 dark:border-slate-600 transition-colors ${
                  viewMode === 'kanban'
                    ? 'bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white'
                    : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700/60'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ),
      }}
      banner={
        <>
          {error && (
            <div className="px-4 py-2.5 bg-rose-50 dark:bg-rose-950/40 border-b border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200 flex items-center justify-between gap-2">
              <span>{error}</span>
              <button
                type="button"
                onClick={() => void fetchBomsPage()}
                className="px-2.5 py-1 rounded border border-rose-300 dark:border-rose-700 bg-white dark:bg-slate-900 text-rose-700 dark:text-rose-200 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-[11px] font-medium"
              >
                {t('boms.browser.retryBtn')}
              </button>
            </div>
          )}
          {bulkOpen && onBulkReplaceBomComponent && (
            <div className="mx-4 sm:mx-5 my-3 bg-white dark:bg-slate-900 border border-[#017E84]/40 rounded p-4 space-y-3 text-xs shadow-xs">
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                {t('manufacturing.view.bulkReplaceTitle')}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                    {t('manufacturing.view.bulkOldComp')}
                  </label>
                  <OdooMany2One<LookupProductItem>
                    entity="products"
                    source="manufacturing"
                    value={bulkFromId || null}
                    selectedLabel={(() => {
                      const p = data.products.find((item) => item.id === bulkFromId);
                      return p ? `[${p.sku}] ${p.name}` : '';
                    })()}
                    onChange={(id) => setBulkFromId(id ?? 0)}
                    getLabel={(p) => `[${p.sku}] ${p.name}`}
                    getSublabel={(p) => p.uom}
                    inputClassName="w-full px-2 py-1.5 border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                    {t('manufacturing.view.bulkNewComp')}
                  </label>
                  <OdooMany2One<LookupProductItem>
                    entity="products"
                    source="manufacturing"
                    value={bulkToId || null}
                    selectedLabel={(() => {
                      const p = data.products.find((item) => item.id === bulkToId);
                      return p ? `[${p.sku}] ${p.name}` : '';
                    })()}
                    onChange={(id) => setBulkToId(id ?? 0)}
                    getLabel={(p) => `[${p.sku}] ${p.name}`}
                    getSublabel={(p) => p.uom}
                    inputClassName="w-full px-2 py-1.5 border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                    {t('manufacturing.view.bulkRatio')}
                  </label>
                  <input
                    type="number"
                    min="0.001"
                    step="0.001"
                    value={bulkRatio}
                    onChange={(e) => setBulkRatio(e.target.value)}
                    className="w-full px-2 py-1.5 border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                    {t('manufacturing.view.bulkReason')}
                  </label>
                  <input
                    type="text"
                    value={bulkReason}
                    onChange={(e) => setBulkReason(e.target.value)}
                    placeholder={t('manufacturing.view.bulkReasonPlaceholder')}
                    className="w-full px-2 py-1.5 border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-slate-500">
                  {!selectAllMatching && selection.count > 0
                    ? t('manufacturing.view.bulkScopeSelected', { n: selection.count })
                    : t('manufacturing.view.bulkScopeAll')}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setBulkOpen(false)}
                    className="px-3 py-1.5 border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700"
                  >
                    {t('common.cancel')}
                  </button>
                  <button
                    type="button"
                    disabled={
                      busyId === 'bom-bulk-replace' ||
                      !bulkFromId ||
                      !bulkToId ||
                      bulkFromId === bulkToId
                    }
                    onClick={async () => {
                      await onBulkReplaceBomComponent({
                        fromComponentId: bulkFromId,
                        toComponentId: bulkToId,
                        bomIds:
                          !selectAllMatching && selection.count > 0
                            ? Array.from(selection.selectedIds)
                            : undefined,
                        ratioMultiplier: Number(bulkRatio) || 1,
                        reason: bulkReason.trim() || undefined,
                      });
                      setBulkOpen(false);
                      setLocalRefreshTick((n) => n + 1);
                    }}
                    className="px-3.5 py-1.5 bg-[#017E84] text-white font-semibold rounded hover:bg-[#01666b] disabled:opacity-60"
                  >
                    {busyId === 'bom-bulk-replace'
                      ? t('manufacturing.view.bulkProcessing')
                      : t('manufacturing.view.bulkRunBtn')}
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      }
      afterTable={
        <>
          {!isTradingCompany && canImportData && getToken && (
            <OdooImportDialog
              isOpen={showImportModal}
              entity="bom"
              entityLabel={t('import.bom.entityLabel')}
              activeCompanyCode={activeCompanyCode}
              accentColor={accentColor}
              getToken={getToken}
              onClose={() => setShowImportModal(false)}
              onImportComplete={() => {
                setLocalRefreshTick((n) => n + 1);
                onImportComplete?.();
              }}
              onToast={onToast}
            />
          )}

          {confirmDeleteOpen && (
            <div
              className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
              onClick={() => {
                if (!bulkBusy) setConfirmDeleteOpen(false);
              }}
            >
              <div
                className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-2xl overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-rose-700 dark:text-rose-400">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <h2 className="text-sm font-semibold">
                      {t('boms.browser.deleteModalTitle')}
                    </h2>
                  </div>
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => setConfirmDeleteOpen(false)}
                    className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    aria-label={t('common.cancel')}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="px-5 py-4 space-y-3 text-xs text-slate-700 dark:text-slate-200">
                  <p className="leading-relaxed">
                    {selectAllMatching
                      ? t('boms.browser.deleteConfirmAll', { total })
                      : t('boms.browser.deleteConfirmCount', { count: selection.count })}
                  </p>
                  <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
                    {t('boms.browser.deleteGuardHint')}
                  </p>
                  {deleteBlockedMessage && (
                    <div className="p-3 rounded border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 leading-relaxed">
                      {deleteBlockedMessage}
                    </div>
                  )}
                </div>
                <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => setConfirmDeleteOpen(false)}
                    className="px-3.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 rounded disabled:opacity-50"
                  >
                    {t('common.cancel')}
                  </button>
                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => void handleConfirmDelete()}
                    className="px-3.5 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {bulkBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{t('boms.browser.deleteConfirmBtn')}</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      }
    >
      {viewMode === 'kanban' ? (
        loading && items.length === 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {Array.from({ length: 12 }).map((_, idx) => (
              <div
                key={idx}
                className="h-24 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 flex gap-3 animate-pulse"
              >
                <div className="w-12 h-12 rounded bg-slate-200 dark:bg-slate-800 shrink-0" />
                <div className="flex-1 space-y-2 py-1">
                  <div className="h-3.5 bg-slate-200 dark:bg-slate-800 rounded w-3/4" />
                  <div className="h-2.5 bg-slate-200 dark:bg-slate-800 rounded w-1/3" />
                  <div className="h-3 bg-slate-200 dark:bg-slate-800 rounded w-1/2" />
                </div>
              </div>
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md">
            <OdooSearchEmptyState
              hasActiveFilter={hasActiveFilter}
              onReset={handleResetFilters}
            />
          </div>
        ) : grouped.isGrouped ? (
          <div className="space-y-4">
            {grouped.tree.map((node) => {
              const isCollapsed = Boolean(collapsedKanbanGroups[node.pathKey]);
              return (
                <section key={node.pathKey} className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      setCollapsedKanbanGroups((prev) => ({
                        ...prev,
                        [node.pathKey]: !prev[node.pathKey],
                      }))
                    }
                    className="w-full px-3 py-2 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-700/70"
                  >
                    <span className="flex items-center gap-2">
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform ${
                          isCollapsed ? '-rotate-90' : ''
                        }`}
                      />
                      <span>{node.label}</span>
                      <span className="font-normal text-slate-500 dark:text-slate-400">
                        ({node.rows.length})
                      </span>
                    </span>
                  </button>
                  {!isCollapsed && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                      {node.rows.map((b) => renderKanbanCard(b))}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {items.map((b) => renderKanbanCard(b))}
          </div>
        )
      ) : (
        <table className="w-full text-left border-collapse">
          <thead className="sticky top-0 z-10">
            <tr className={ODOO_LIST_THEAD_ROW_CLASS}>
              <th className={`${padClass} w-10 text-center`}>
                <input
                  type="checkbox"
                  checked={items.length > 0 && (selectAllMatching || selection.isAllOnPage)}
                  ref={(el) => {
                    if (el) {
                      el.indeterminate = !selectAllMatching && selection.isSomeOnPage;
                    }
                  }}
                  onChange={() => {
                    if (selectAllMatching) {
                      setSelectAllMatching(false);
                      selection.clear();
                      return;
                    }
                    selection.togglePage();
                  }}
                  aria-label={t('boms.browser.selectPageAria')}
                  className="rounded border-slate-300 dark:border-slate-600 accent-emerald-600 cursor-pointer"
                />
              </th>
              <th className={`${padClass} whitespace-nowrap`}>
                {t('manufacturing.bom.product')}
              </th>
              <th className={`${padClass} whitespace-nowrap`}>
                {t('manufacturing.bom.reference')}
              </th>
              <th className={`${padClass} whitespace-nowrap`}>
                {t('manufacturing.bom.bomType')}
              </th>
              <th className={`${padClass} whitespace-nowrap`}>
                {t('boms.browser.colCompany')}
              </th>
              <th className={`${padClass} whitespace-nowrap`}>
                {t('manufacturing.bom.dosageForm')}
              </th>
              <th className={`${padClass} whitespace-nowrap`}>
                {t('manufacturing.bom.bpomStatus')}
              </th>
              <th className={`${padClass} whitespace-nowrap`}>
                {t('common.status')}
              </th>
            </tr>
          </thead>
          <tbody className={ODOO_LIST_TBODY_CLASS}>
            {loading && items.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-12 text-center text-xs text-slate-500">
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {t('boms.browser.loading')}
                  </span>
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={8} className="p-0">
                  <OdooSearchEmptyState
                    hasActiveFilter={hasActiveFilter}
                    onReset={handleResetFilters}
                  />
                </td>
              </tr>
            ) : grouped.isGrouped ? (
              <OdooGroupedRows<BomBrowserItem, number>
                nodes={grouped.tree}
                colSpan={8}
                isExpanded={grouped.isExpanded}
                onToggleGroup={grouped.toggleGroup}
                isSelected={(id) => selectAllMatching || selection.isSelected(id)}
                onToggleMany={(ids) => {
                  if (selectAllMatching) {
                    setSelectAllMatching(false);
                    selection.clear();
                    return;
                  }
                  selection.toggleMany(ids);
                }}
                selectGroupAriaLabel={(label) =>
                  t('boms.browser.selectGroupAria', { label })
                }
                renderRow={renderListRow}
              />
            ) : (
              items.map((b) => renderListRow(b))
            )}
          </tbody>
        </table>
      )}
    </OdooListPage>
  );
}
