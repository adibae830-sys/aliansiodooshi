import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  LayoutGrid,
  List,
  Loader2,
  MoreVertical,
  Package,
  Plus,
  Trash2,
  Upload,
  AlertTriangle,
  X,
} from 'lucide-react';
import { Product } from '../../types/erp';
import { ApiError, apiRequest } from '../../lib/api';
import { formatIDR, formatQty } from '../../lib/format';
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
import { ExportDialogField, OdooExportDialog } from './OdooExportDialog';
import { OdooImportDialog } from './OdooImportDialog';

export const PRODUCT_BROWSER_PAGE_SIZE = 80;
const EXPORT_FETCH_BATCH_SIZE = 100;
const EXPORT_FETCH_MAX_ROWS = 5_000;
const SEARCH_DEBOUNCE_MS = 250;

type ProductViewMode = 'kanban' | 'list';

interface PaginatedProductsResponse {
  items: Product[];
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}

interface BulkMutationResponse {
  ok: boolean;
  count: number;
}

interface ProductFilterQueryState {
  q: string;
  category: string;
  ownership: string;
  tracking: string;
  canSell: string;
  canPurchase: string;
  archived: string;
}

export interface OdooProductsBrowserProps {
  accentColor: string;
  uiDensity?: string;
  isTradingCompany: boolean;
  canImportData: boolean;
  canManageProducts: boolean;
  userId?: number | null;
  activeCompanyCode: string;
  activeCompanyIdsKey: string;
  refreshKey?: number;
  getToken: () => Promise<string | null>;
  onOpenNew: () => void;
  onOpenEdit: (product: Product) => void;
  onImportComplete?: () => void;
  onToast?: (type: 'ok' | 'err', text: string) => void;
}

function getViewModeStorageKey(userId?: number | null): string {
  return `shi_products_view_mode_${userId ?? 'anon'}`;
}

function readSavedViewMode(userId?: number | null): ProductViewMode {
  try {
    if (typeof localStorage === 'undefined') return 'kanban';
    const raw = localStorage.getItem(getViewModeStorageKey(userId));
    return raw === 'list' ? 'list' : 'kanban';
  } catch {
    return 'kanban';
  }
}

function saveViewMode(userId: number | null | undefined, mode: ProductViewMode): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(getViewModeStorageKey(userId), mode);
  } catch {
    // ignore storage quota/privacy errors
  }
}

function formatProductsPagerLabel(offset: number, rowCount: number, total: number): string {
  const safeTotal = Math.max(0, Math.trunc(total));
  const safeCount = Math.max(0, Math.trunc(rowCount));
  if (safeTotal === 0 || safeCount === 0) return `0 / ${safeTotal}`;
  const start = Math.max(0, Math.trunc(offset)) + 1;
  const end = Math.min(safeTotal, start + safeCount - 1);
  return `${start}-${end} / ${safeTotal}`;
}

function buildFilterStateFromFacets(
  activeFilters: string[],
  searchQuery: string
): ProductFilterQueryState {
  const categories: string[] = [];
  const ownerships: string[] = [];
  let hasLot = false;
  let hasNoLot = false;
  let canSell = '';
  let canPurchase = '';
  let archived = '';

  for (const fk of activeFilters) {
    if (fk === 'cat_finished_good') categories.push('finished_good');
    else if (fk === 'cat_raw_material') categories.push('raw_material');
    else if (fk === 'cat_packaging') categories.push('packaging');
    else if (fk === 'own_factory') ownerships.push('factory');
    else if (fk === 'own_client_consigned') ownerships.push('client_consigned');
    else if (fk === 'own_trading_owned') ownerships.push('trading_owned');
    else if (fk === 'trk_lot') hasLot = true;
    else if (fk === 'trk_none') hasNoLot = true;
    else if (fk === 'can_sell') canSell = '1';
    else if (fk === 'can_purchase') canPurchase = '1';
    else if (fk === 'archived') archived = '1';
  }

  let tracking = '';
  if (hasLot && !hasNoLot) tracking = 'lot';
  else if (hasNoLot && !hasLot) tracking = 'none';

  return {
    q: searchQuery.trim(),
    category: categories.join(','),
    ownership: ownerships.join(','),
    tracking,
    canSell,
    canPurchase,
    archived,
  };
}

function buildProductsQueryString(
  filterState: ProductFilterQueryState,
  limit: number,
  offset: number
): string {
  const qs = new URLSearchParams();
  qs.set('source', 'inventory');
  qs.set('limit', String(limit));
  qs.set('offset', String(offset));
  if (filterState.q) qs.set('q', filterState.q);
  if (filterState.category) qs.set('category', filterState.category);
  if (filterState.ownership) qs.set('ownership', filterState.ownership);
  if (filterState.tracking) qs.set('tracking', filterState.tracking);
  if (filterState.canSell) qs.set('canSell', filterState.canSell);
  if (filterState.canPurchase) qs.set('canPurchase', filterState.canPurchase);
  if (filterState.archived) qs.set('archived', filterState.archived);
  return qs.toString();
}

export function OdooProductsBrowser({
  accentColor,
  uiDensity,
  isTradingCompany,
  canImportData,
  canManageProducts,
  userId,
  activeCompanyCode,
  activeCompanyIdsKey,
  refreshKey = 0,
  getToken,
  onOpenNew,
  onOpenEdit,
  onImportComplete,
  onToast,
}: OdooProductsBrowserProps) {
  const { t, language } = useI18n();
  const [viewMode, setViewMode] = useState<ProductViewMode>(() => readSavedViewMode(userId));
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [activeFilters, setActiveFilters] = useState<string[]>([]);
  const [groupBy, setGroupBy] = useState<'' | 'category' | 'ownership'>('');
  const [offset, setOffset] = useState(0);

  const [items, setItems] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [localRefreshTick, setLocalRefreshTick] = useState(0);

  const [selectAllMatching, setSelectAllMatching] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportRows, setExportRows] = useState<Product[]>([]);
  const [exportLoading, setExportLoading] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleteBlockedMessage, setDeleteBlockedMessage] = useState<string | null>(null);
  const [collapsedKanbanGroups, setCollapsedKanbanGroups] = useState<Record<string, boolean>>({});

  const requestSeqRef = useRef(0);

  // Sync saved view preference when user changes
  useEffect(() => {
    setViewMode(readSavedViewMode(userId));
  }, [userId]);

  const handleSetViewMode = useCallback(
    (nextMode: ProductViewMode) => {
      setViewMode(nextMode);
      saveViewMode(userId, nextMode);
    },
    [userId]
  );

  // Debounce server-side search by 250ms
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput);
      setOffset(0);
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Reset pagination when filters or company scope change
  const filterSignature = useMemo(
    () => `${activeCompanyIdsKey}|${[...activeFilters].sort().join(',')}|${debouncedSearch.trim()}`,
    [activeCompanyIdsKey, activeFilters, debouncedSearch]
  );

  const prevFilterSigRef = useRef(filterSignature);
  useEffect(() => {
    if (prevFilterSigRef.current !== filterSignature) {
      prevFilterSigRef.current = filterSignature;
      setOffset(0);
      setSelectAllMatching(false);
    }
  }, [filterSignature]);

  useEffect(() => {
    setCollapsedKanbanGroups({});
  }, [groupBy]);

  const filterState = useMemo(
    () => buildFilterStateFromFacets(activeFilters, debouncedSearch),
    [activeFilters, debouncedSearch]
  );

  const viewingArchived = activeFilters.includes('archived');
  const hasActiveFilter = Boolean(searchInput.trim() || activeFilters.length > 0);

  const fetchProductsPage = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    setLoading(true);
    setError(null);
    try {
      const qs = buildProductsQueryString(filterState, PRODUCT_BROWSER_PAGE_SIZE, offset);
      const res = await apiRequest<PaginatedProductsResponse>(
        `/api/products?${qs}`,
        getToken
      );
      if (seq !== requestSeqRef.current) return;
      const nextItems = Array.isArray(res.items) ? res.items : [];
      const nextTotal = Number(res.total || 0);
      // If deleting/archiving left offset past the end, jump back one page safely
      if (nextItems.length === 0 && offset > 0 && nextTotal > 0) {
        const lastOffset = Math.max(
          0,
          Math.floor((nextTotal - 1) / PRODUCT_BROWSER_PAGE_SIZE) * PRODUCT_BROWSER_PAGE_SIZE
        );
        setOffset(lastOffset);
        return;
      }
      setItems(nextItems);
      setTotal(nextTotal);
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      const msg = err instanceof Error ? err.message : t('inventory.products.loadError');
      setError(msg);
      setItems([]);
      setTotal(0);
    } finally {
      if (seq === requestSeqRef.current) setLoading(false);
    }
  }, [filterState, getToken, offset, t]);

  useEffect(() => {
    void fetchProductsPage();
  }, [fetchProductsPage, refreshKey, localRefreshTick]);

  const pageIds = useMemo(() => items.map((p) => p.id), [items]);
  const selection = useRowSelection<number>(pageIds, [
    filterSignature,
    offset,
    viewMode,
    refreshKey,
    localRefreshTick,
  ]);

  // Clear cross-page flag when page selection clears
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
      return category || '-';
    },
    [t]
  );

  const formatOwnershipLabel = useCallback(
    (ownership?: string | null) => {
      if (ownership === 'client_consigned') return t('inventory.products.ownClientConsigned');
      if (ownership === 'trading_owned') return t('inventory.products.ownTradingOwned');
      return t('inventory.products.ownFactory');
    },
    [t]
  );

  const groupDimensions = useMemo<Record<string, GroupDimensionSpec<Product>>>(
    () => ({
      category: {
        key: 'category',
        getValue: (p) => {
          const val = p.category || '';
          return {
            key: val || '__empty__',
            label: val ? formatCategoryLabel(val) : t('inventory.products.groupUncategorized'),
            hasValue: Boolean(val),
          };
        },
      },
      ownership: {
        key: 'ownership',
        getValue: (p) => {
          const val = p.ownership || 'factory';
          return {
            key: val,
            label: formatOwnershipLabel(val),
            hasValue: true,
          };
        },
      },
    }),
    [formatCategoryLabel, formatOwnershipLabel, t]
  );

  const grouped = useGroupedRows<Product, number>({
    items,
    groupByKeys: groupBy ? [groupBy] : [],
    dimensions: groupDimensions,
    getId: (p) => p.id,
    getSubtotal: (p) => Number(p.salePrice || 0),
    language,
    maxLevels: 1,
  });

  const filterSections = useMemo<SearchFilterOption[][]>(
    () => [
      [
        { key: 'cat_finished_good', label: t('inventory.products.catFinishedGood') },
        { key: 'cat_raw_material', label: t('inventory.products.catRawMaterial') },
        { key: 'cat_packaging', label: t('inventory.products.catPackaging') },
      ],
      [
        { key: 'own_factory', label: t('inventory.products.ownFactory') },
        { key: 'own_client_consigned', label: t('inventory.products.ownClientConsigned') },
        { key: 'own_trading_owned', label: t('inventory.products.ownTradingOwned') },
      ],
      [
        { key: 'trk_lot', label: t('inventory.products.fltTrackingLot') },
        { key: 'trk_none', label: t('inventory.products.fltTrackingNone') },
      ],
      [
        { key: 'can_sell', label: t('inventory.products.fltCanSell') },
        { key: 'can_purchase', label: t('inventory.products.fltCanPurchase') },
      ],
      [{ key: 'archived', label: t('inventory.products.fltArchived') }],
    ],
    [t]
  );

  const groupOptions = useMemo(
    () => [
      { key: 'category', label: t('inventory.products.colCategory') },
      { key: 'ownership', label: t('inventory.products.colOwnership') },
    ],
    [t]
  );

  const exportFields = useMemo<Array<ExportDialogField<Product>>>(
    () => [
      {
        id: 'name',
        label: t('inventory.products.colName'),
        defaultSelected: true,
        getter: (p) => p.name,
      },
      {
        id: 'sku',
        label: t('inventory.products.colInternalRef'),
        defaultSelected: true,
        getter: (p) => p.sku,
      },
      {
        id: 'barcode',
        label: t('inventory.products.expBarcode'),
        defaultSelected: false,
        getter: (p) => p.barcode || '',
      },
      {
        id: 'category',
        label: t('inventory.products.colCategory'),
        defaultSelected: true,
        getter: (p) => formatCategoryLabel(p.category),
      },
      {
        id: 'ownership',
        label: t('inventory.products.colOwnership'),
        defaultSelected: true,
        getter: (p) => formatOwnershipLabel(p.ownership),
      },
      {
        id: 'salePrice',
        label: t('inventory.products.colSalesPrice'),
        defaultSelected: true,
        getter: (p) => Number(p.salePrice || 0),
      },
      {
        id: 'unitCost',
        label: t('inventory.products.colCost'),
        defaultSelected: true,
        getter: (p) => (p.ownership === 'client_consigned' ? 0 : Number(p.unitCost || 0)),
      },
      {
        id: 'qtyOnHand',
        label: t('inventory.products.colOnHand'),
        defaultSelected: true,
        getter: (p) => Number(p.qtyOnHand || 0),
      },
      {
        id: 'forecastedQty',
        label: t('inventory.products.colForecasted'),
        defaultSelected: true,
        getter: (p) => Number(p.forecastedQty || 0),
      },
      {
        id: 'uom',
        label: t('inventory.products.colUom'),
        defaultSelected: true,
        getter: (p) => p.uom || '',
      },
      {
        id: 'requiresLot',
        label: t('inventory.products.expTracking'),
        defaultSelected: false,
        getter: (p) =>
          p.requiresLot
            ? t('inventory.products.fltTrackingLot')
            : t('inventory.products.fltTrackingNone'),
      },
      {
        id: 'status',
        label: t('common.status'),
        defaultSelected: false,
        getter: (p) =>
          p.isActive === false
            ? t('inventory.products.badgeArchived')
            : t('inventory.products.statusActive'),
      },
    ],
    [formatCategoryLabel, formatOwnershipLabel, t]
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
      productIds: Array.from(selection.selectedIds),
    };
  }, [filterState, selectAllMatching, selection.selectedIds]);

  const handleOpenExport = useCallback(async () => {
    if (exportLoading) return;
    if (!selectAllMatching) {
      const picked = items.filter((p) => selection.selectedIds.has(p.id));
      setExportRows(picked);
      setShowExportModal(true);
      return;
    }

    setExportLoading(true);
    try {
      const collected: Product[] = [];
      let nextOffset = 0;
      let serverTotal = total;
      while (nextOffset < serverTotal && collected.length < EXPORT_FETCH_MAX_ROWS) {
        const qs = buildProductsQueryString(filterState, EXPORT_FETCH_BATCH_SIZE, nextOffset);
        const res = await apiRequest<PaginatedProductsResponse>(
          `/api/products?${qs}`,
          getToken
        );
        const batch = Array.isArray(res.items) ? res.items : [];
        serverTotal = Number(res.total || serverTotal);
        if (batch.length === 0) break;
        collected.push(...batch);
        nextOffset += batch.length;
      }
      setExportRows(collected);
      setShowExportModal(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('inventory.products.exportFetchError');
      onToast?.('err', msg);
    } finally {
      setExportLoading(false);
    }
  }, [exportLoading, filterState, getToken, items, onToast, selectAllMatching, selection.selectedIds, t, total]);

  const handleBulkArchive = useCallback(
    async (action: 'archive' | 'unarchive') => {
      if (bulkBusy) return;
      setBulkBusy(true);
      try {
        const endpoint =
          action === 'archive' ? '/api/products/bulk-archive' : '/api/products/bulk-unarchive';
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
            ? t('inventory.products.archiveSuccess', { count: res.count })
            : t('inventory.products.unarchiveSuccess', { count: res.count })
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : t('inventory.products.bulkActionError');
        onToast?.('err', msg);
      } finally {
        setBulkBusy(false);
      }
    },
    [buildBulkPayload, bulkBusy, getToken, onImportComplete, onToast, selection, t]
  );

  const handleConfirmDelete = useCallback(async () => {
    if (bulkBusy) return;
    setBulkBusy(true);
    setDeleteBlockedMessage(null);
    try {
      const res = await apiRequest<BulkMutationResponse>('/api/products/bulk-delete', getToken, {
        method: 'POST',
        body: JSON.stringify(buildBulkPayload()),
      });
      setConfirmDeleteOpen(false);
      selection.clear();
      setSelectAllMatching(false);
      setLocalRefreshTick((n) => n + 1);
      onImportComplete?.();
      onToast?.('ok', t('inventory.products.deleteSuccess', { count: res.count }));
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setDeleteBlockedMessage(err.message);
      } else {
        const msg = err instanceof Error ? err.message : t('inventory.products.deleteError');
        setDeleteBlockedMessage(msg);
      }
    } finally {
      setBulkBusy(false);
    }
  }, [buildBulkPayload, bulkBusy, getToken, onImportComplete, onToast, selection, t]);

  const effectiveSelectedCount = selectAllMatching ? total : selection.count;
  const allowBulkMutations = canManageProducts && !isTradingCompany;

  const selectionMenuActions = useMemo<SelectionActionItem[]>(() => {
    const actions: SelectionActionItem[] = [
      {
        id: 'export',
        label: exportLoading
          ? t('inventory.products.exportPreparing')
          : t('inventory.products.actionExport'),
        icon: exportLoading ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : (
          <Download className="w-3.5 h-3.5" />
        ),
        disabled: exportLoading,
        onClick: () => {
          void handleOpenExport();
        },
      },
    ];
    if (allowBulkMutations) {
      if (!viewingArchived) {
        actions.push({
          id: 'archive',
          label: t('inventory.products.actionArchive'),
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
          label: t('inventory.products.actionUnarchive'),
          icon: <ArchiveRestore className="w-3.5 h-3.5" />,
          disabled: bulkBusy,
          onClick: () => {
            void handleBulkArchive('unarchive');
          },
        });
      }
      actions.push({
        id: 'delete',
        label: t('inventory.products.actionDelete'),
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
    handleOpenExport,
    t,
    viewingArchived,
  ]);

  const canPrev = offset > 0;
  const canNext = offset + items.length < total;
  const padClass = getOdooListRowPad(uiDensity);

  const handleResetFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setActiveFilters([]);
    setGroupBy('');
    setOffset(0);
    selection.clear();
    setSelectAllMatching(false);
  };

  const renderListRow = (p: Product) => {
    const selected = selectAllMatching || selection.isSelected(p.id);
    const isArchived = p.isActive === false;
    return (
      <tr
        key={p.id}
        onClick={() => onOpenEdit(p)}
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
              selection.toggle(p.id);
            }}
            aria-label={t('inventory.products.selectRowAria', { name: p.name })}
            className="rounded border-slate-300 dark:border-slate-600 accent-emerald-600 cursor-pointer"
          />
        </td>
        <td className={`${padClass} font-medium text-slate-900 dark:text-slate-100 max-w-[300px]`}>
          <div className="flex items-center gap-2 min-w-0">
            <span className="truncate">{p.name}</span>
            {isArchived && (
              <span className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 shrink-0">
                {t('inventory.products.badgeArchived')}
              </span>
            )}
          </div>
        </td>
        <td className={`${padClass} font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap`}>
          {p.sku}
        </td>
        <td className={`${padClass} text-slate-600 dark:text-slate-300 whitespace-nowrap`}>
          {formatCategoryLabel(p.category)}
        </td>
        <td className={`${padClass} whitespace-nowrap`}>
          <span
            className={
              p.ownership === 'client_consigned'
                ? 'text-indigo-700 dark:text-indigo-300 font-medium'
                : 'text-slate-700 dark:text-slate-300'
            }
          >
            {formatOwnershipLabel(p.ownership)}
          </span>
        </td>
        <td className={`${padClass} text-right font-mono tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap`}>
          {formatIDR(p.salePrice || 0)}
        </td>
        <td className={`${padClass} text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap`}>
          {p.ownership === 'client_consigned' ? formatIDR(0) : formatIDR(p.unitCost || 0)}
        </td>
        <td className={`${padClass} text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap`}>
          {formatQty(Number(p.qtyOnHand || 0))}
        </td>
        <td className={`${padClass} text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap`}>
          {formatQty(Number(p.forecastedQty || 0))}
        </td>
        <td className={`${padClass} text-slate-600 dark:text-slate-300 whitespace-nowrap`}>
          {p.uom}
        </td>
      </tr>
    );
  };

  const renderKanbanCard = (p: Product) => {
    const isArchived = p.isActive === false;
    return (
      <button
        key={p.id}
        type="button"
        onClick={() => onOpenEdit(p)}
        className={`group text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-[#2E7D32]/60 dark:hover:border-emerald-500/60 hover:shadow-sm rounded-md p-3 flex items-start gap-3 transition-all min-w-0 ${
          isArchived ? 'opacity-65' : ''
        }`}
      >
        <div className="w-16 h-16 shrink-0 rounded border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 flex items-center justify-center relative overflow-hidden">
          <Package className="w-7 h-7 text-slate-400 dark:text-slate-500 group-hover:text-[#2E7D32] dark:group-hover:text-emerald-400 transition-colors" />
          {isArchived && (
            <span className="absolute inset-x-0 bottom-0 bg-slate-700/85 text-white text-[9px] font-semibold text-center py-0.5 leading-none">
              {t('inventory.products.badgeArchived')}
            </span>
          )}
        </div>
        <div className="flex-1 min-w-0 space-y-1">
          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 line-clamp-2 leading-snug">
            {p.name}
          </div>
          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
            [{p.sku}]
          </div>
          <div className="text-xs font-medium font-mono tabular-nums text-slate-800 dark:text-slate-200">
            {formatIDR(p.salePrice || 0)}
          </div>
          <div className="text-[11px] text-slate-600 dark:text-slate-300 font-mono tabular-nums">
            {t('inventory.products.kanbanOnHand')}: {formatQty(Number(p.qtyOnHand || 0))} {p.uom}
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
          <div className="flex items-center gap-2.5">
            {!isTradingCompany && (
              <button
                type="button"
                onClick={onOpenNew}
                className="px-3 py-1.5 text-xs font-semibold text-white rounded flex items-center gap-1 whitespace-nowrap shrink-0"
                style={{ backgroundColor: accentColor }}
              >
                <Plus className="w-3.5 h-3.5" /> {t('inventory.view.btnNew')}
              </button>
            )}
            {!isTradingCompany && canImportData && (
              <button
                type="button"
                onClick={() => setShowImportModal(true)}
                className="px-2.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 rounded inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{t('inventory.toolbar.import')}</span>
              </button>
            )}
            <div className="flex items-center gap-1">
              <h1 className="text-sm font-medium text-slate-800 dark:text-slate-100 whitespace-nowrap">
                {t('inventory.view.subProducts')}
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
                extraContent:
                  selectAllMatching ? (
                    <span className="px-2 py-1 text-[11px] font-medium text-teal-800 dark:text-teal-200 bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-700 rounded whitespace-nowrap">
                      {t('inventory.products.allMatchingSelected', { total })}
                    </span>
                  ) : selection.isAllOnPage && total > items.length ? (
                    <button
                      type="button"
                      onClick={() => setSelectAllMatching(true)}
                      className="px-2.5 py-1.5 text-xs font-semibold border border-[#017E84]/40 bg-white dark:bg-slate-800 text-[#017E84] dark:text-teal-300 hover:bg-[#E6F4F5] dark:hover:bg-teal-950/60 rounded whitespace-nowrap transition-colors"
                    >
                      {t('inventory.products.selectAllMatching', { total })}
                    </button>
                  ) : undefined,
                menuActions: selectionMenuActions,
              }
            : undefined,
        searchBar: (
          <OdooSearchBar
            storageKey="herbamaklon_inventory_products_v2"
            accentColor={accentColor}
            search={searchInput}
            onSearchChange={setSearchInput}
            placeholder={t('inventory.products.searchPlaceholder')}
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
            onChangeGroupBy={(next) =>
              setGroupBy(next === 'category' || next === 'ownership' ? next : '')
            }
            onApplyAll={({ filters, groupBy: nextGrp, query }) => {
              setActiveFilters(filters);
              setGroupBy(nextGrp === 'category' || nextGrp === 'ownership' ? nextGrp : '');
              setSearchInput(query);
              setDebouncedSearch(query);
              setOffset(0);
            }}
          />
        ),
        rightContent: (
          <div className="flex items-center gap-2 shrink-0">
            {viewMode === 'list' && grouped.isGrouped && (
              <OdooGroupExpandControls
                expandLabel={t('inventory.products.expandAll')}
                collapseLabel={t('inventory.products.collapseAll')}
                onExpandAll={grouped.expandAll}
                onCollapseAll={grouped.collapseAll}
              />
            )}
            <span className="text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums whitespace-nowrap">
              {formatProductsPagerLabel(offset, items.length, total)}
            </span>
            <div className="flex items-center border border-slate-300 dark:border-slate-600 rounded overflow-hidden bg-white dark:bg-slate-800">
              <button
                type="button"
                disabled={!canPrev || loading}
                onClick={() => setOffset((prev) => Math.max(0, prev - PRODUCT_BROWSER_PAGE_SIZE))}
                aria-label={t('inventory.products.prevPage')}
                title={t('inventory.products.prevPage')}
                className="p-1.5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-35 disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={!canNext || loading}
                onClick={() => setOffset((prev) => prev + PRODUCT_BROWSER_PAGE_SIZE)}
                aria-label={t('inventory.products.nextPage')}
                title={t('inventory.products.nextPage')}
                className="p-1.5 border-l border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-35 disabled:cursor-not-allowed"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div
              className="flex items-center border border-slate-300 dark:border-slate-600 rounded overflow-hidden bg-white dark:bg-slate-800"
              role="group"
              aria-label={t('inventory.products.viewSwitcherAria')}
            >
              <button
                type="button"
                onClick={() => handleSetViewMode('kanban')}
                aria-pressed={viewMode === 'kanban'}
                title={t('inventory.products.viewKanban')}
                aria-label={t('inventory.products.viewKanban')}
                className={`p-1.5 transition-colors ${
                  viewMode === 'kanban'
                    ? 'bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white'
                    : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700/60'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleSetViewMode('list')}
                aria-pressed={viewMode === 'list'}
                title={t('inventory.products.viewList')}
                aria-label={t('inventory.products.viewList')}
                className={`p-1.5 border-l border-slate-300 dark:border-slate-600 transition-colors ${
                  viewMode === 'list'
                    ? 'bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white'
                    : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700/60'
                }`}
              >
                <List className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ),
      }}
      banner={
        error ? (
          <div className="px-4 py-2.5 bg-rose-50 dark:bg-rose-950/40 border-b border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200 flex items-center justify-between gap-2">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void fetchProductsPage()}
              className="px-2.5 py-1 rounded border border-rose-300 dark:border-rose-700 bg-white dark:bg-slate-900 text-rose-700 dark:text-rose-200 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-[11px] font-medium"
            >
              {t('inventory.products.retryBtn')}
            </button>
          </div>
        ) : undefined
      }
      afterTable={
        <>
          <OdooExportDialog<Product>
            isOpen={showExportModal}
            moduleKey="products"
            moduleLabel={t('inventory.view.subProducts')}
            filePrefix="products"
            sheetName={t('inventory.view.subProducts')}
            fields={exportFields}
            rows={exportRows}
            selectedRows={exportRows}
            accentColor={accentColor}
            onClose={() => setShowExportModal(false)}
            onExported={(msg) => onToast?.('ok', msg)}
          />

          {!isTradingCompany && canImportData && (
            <OdooImportDialog
              isOpen={showImportModal}
              entity="products"
              entityLabel={t('inventory.view.subProducts')}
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
                      {t('inventory.products.deleteModalTitle')}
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
                      ? t('inventory.products.deleteConfirmAll', { total })
                      : t('inventory.products.deleteConfirmCount', {
                          count: selection.count,
                        })}
                  </p>
                  <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
                    {t('inventory.products.deleteGuardHint')}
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
                    <span>{t('inventory.products.deleteConfirmBtn')}</span>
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
                <div className="w-16 h-16 rounded bg-slate-200 dark:bg-slate-800 shrink-0" />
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
                      {node.rows.map((p) => renderKanbanCard(p))}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {items.map((p) => renderKanbanCard(p))}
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
                  aria-label={t('inventory.products.selectPageAria')}
                  className="rounded border-slate-300 dark:border-slate-600 accent-emerald-600 cursor-pointer"
                />
              </th>
              <th className={`${padClass} whitespace-nowrap`}>
                {t('inventory.products.colName')}
              </th>
              <th className={`${padClass} whitespace-nowrap`}>
                {t('inventory.products.colInternalRef')}
              </th>
              <th className={`${padClass} whitespace-nowrap`}>
                {t('inventory.products.colCategory')}
              </th>
              <th className={`${padClass} whitespace-nowrap`}>
                {t('inventory.products.colOwnership')}
              </th>
              <th className={`${padClass} text-right whitespace-nowrap`}>
                {t('inventory.products.colSalesPrice')}
              </th>
              <th className={`${padClass} text-right whitespace-nowrap`}>
                {t('inventory.products.colCost')}
              </th>
              <th className={`${padClass} text-right whitespace-nowrap`}>
                {t('inventory.products.colOnHand')}
              </th>
              <th className={`${padClass} text-right whitespace-nowrap`}>
                {t('inventory.products.colForecasted')}
              </th>
              <th className={`${padClass} whitespace-nowrap`}>
                {t('inventory.products.colUom')}
              </th>
            </tr>
          </thead>
          <tbody className={ODOO_LIST_TBODY_CLASS}>
            {loading && items.length === 0 ? (
              <tr>
                <td colSpan={10} className="py-12 text-center text-xs text-slate-500">
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{t('inventory.products.loading')}</span>
                  </span>
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={10}>
                  <OdooSearchEmptyState
                    hasActiveFilter={hasActiveFilter}
                    onReset={handleResetFilters}
                  />
                </td>
              </tr>
            ) : grouped.isGrouped ? (
              <OdooGroupedRows<Product, number>
                nodes={grouped.tree}
                colSpan={10}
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
                  t('inventory.products.selectGroupAria', { label })
                }
                renderRow={renderListRow}
                formatSubtotal={(val) => formatIDR(val)}
              />
            ) : (
              items.map((p) => renderListRow(p))
            )}
          </tbody>
        </table>
      )}
    </OdooListPage>
  );
}
