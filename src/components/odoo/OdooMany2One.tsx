import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, ChevronLeft, ChevronRight, Loader2, Search, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';
import { useI18n } from '../../lib/i18n';

// ============================================================================
// SHARED TYPES
// ============================================================================

export type OdooLookupEntity = 'products' | 'partners' | 'boms' | 'lots';

export type OdooLookupSource =
  | 'sales'
  | 'purchase'
  | 'repair'
  | 'manufacturing'
  | 'inventory'
  | 'quality'
  | 'invoicing'
  | 'accounting'
  | 'expenses'
  | 'contacts'
  | 'settings';

export interface LookupProductItem {
  id: number;
  sku: string;
  barcode?: string | null;
  name: string;
  uom: string;
  productType: string;
  category: string;
  unitCost: number;
  salePrice: number;
  salesTaxRate?: number | null;
  requiresLot: boolean;
  canSell: boolean;
  canPurchase: boolean;
  defaultSalesTaxId: number | null;
  createsRepairOrder: boolean;
  ownership?: string | null;
  expenseAccount?: string | null;
  isFavorite: boolean;
}

export interface LookupPartnerItem {
  id: number;
  name: string;
  partnerType: string;
  city?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
}

export interface LookupBomItem {
  id: number;
  code: string;
  version: string;
  versionStatus: string;
  isActive: boolean;
  batchSize?: string | number | null;
  productId: number;
  productName: string;
  productSku: string;
  dosageForm: string;
  uom: string;
  salePrice: number;
  salesTaxRate?: number | null;
  maklonFeePerUnit: number;
  defaultSalesTaxId: number | null;
}

export interface LookupLotItem {
  id: number;
  productId: number;
  lotNumber: string;
  expiryDate?: string | null;
  warehouseLocation: string;
  stockStatus: string;
  qtyOnHand: string | number;
  qtyReserved: string | number;
}

export interface LookupApiResponse<T> {
  items: T[];
  hasMore: boolean;
  total?: number;
  limit: number;
  offset: number;
}

export interface OdooMany2OneColumn<T> {
  key: string;
  label: string;
  align?: 'left' | 'right';
  render: (item: T) => React.ReactNode;
}

export interface OdooMany2OneProps<T extends { id: number }> {
  entity: OdooLookupEntity;
  source: OdooLookupSource;
  value: number | null;
  /** Optional known item or fallback label so selected value renders immediately without waiting for network */
  selectedItem?: T | null;
  selectedLabel?: string;
  onChange: (id: number | null, item: T | null) => void;
  getLabel: (item: T) => string;
  getSublabel?: (item: T) => string | undefined;
  /** Optional extra query params passed to /api/lookup/<entity> (e.g. { type: 'sellable' }, { sellableOnly: '1' }) */
  extraParams?: Record<string, string | number | boolean | undefined | null>;
  placeholder?: string;
  disabled?: boolean;
  allowClear?: boolean;
  className?: string;
  inputClassName?: string;
  modalTitle?: string;
  modalColumns?: OdooMany2OneColumn<T>[];
  dropdownLimit?: number;
  modalPageSize?: number;
}

const DEFAULT_DROPDOWN_LIMIT = 8;
const DEFAULT_MODAL_PAGE_SIZE = 15;
const DEBOUNCE_MS = 250;

function isAbortError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string };
  return e.name === 'AbortError';
}

function buildLookupUrl(
  entity: OdooLookupEntity,
  source: OdooLookupSource,
  params: {
    q?: string;
    limit?: number;
    offset?: number;
    ids?: number[];
    includeTotal?: boolean;
    extraParams?: Record<string, string | number | boolean | undefined | null>;
  }
): string {
  const qs = new URLSearchParams();
  qs.set('source', source);
  if (params.extraParams) {
    for (const [k, v] of Object.entries(params.extraParams)) {
      if (v !== undefined && v !== null && String(v) !== '') {
        qs.set(k, String(v));
      }
    }
  }
  if (params.ids && params.ids.length > 0) {
    qs.set('ids', params.ids.join(','));
  } else {
    if (params.q !== undefined && params.q.trim().length >= 1) {
      qs.set('q', params.q.trim());
    }
    if (params.limit !== undefined) {
      qs.set('limit', String(params.limit));
    }
    if (params.offset !== undefined && params.offset > 0) {
      qs.set('offset', String(params.offset));
    }
    if (params.includeTotal) {
      qs.set('includeTotal', '1');
    }
  }
  return `/api/lookup/${entity}?${qs.toString()}`;
}

interface PopoverCoords {
  top: number;
  left: number;
  width: number;
  openUp: boolean;
  maxHeight: number;
}

// ============================================================================
// COMPONENT
// ============================================================================

export function OdooMany2One<T extends { id: number }>({
  entity,
  source,
  value,
  selectedItem = null,
  selectedLabel,
  onChange,
  getLabel,
  getSublabel,
  extraParams,
  placeholder = '',
  disabled = false,
  allowClear = false,
  className = '',
  inputClassName = '',
  modalTitle,
  modalColumns,
  dropdownLimit = DEFAULT_DROPDOWN_LIMIT,
  modalPageSize = DEFAULT_MODAL_PAGE_SIZE,
}: OdooMany2OneProps<T>) {
  const { getToken } = useAuth();
  const { t } = useI18n();
  const instanceId = useId();
  const listboxId = `${instanceId}-listbox`;

  const anchorRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const dropdownAbortRef = useRef<AbortController | null>(null);
  const hydrateAbortRef = useRef<AbortController | null>(null);
  const modalAbortRef = useRef<AbortController | null>(null);
  const debounceTimerRef = useRef<number | null>(null);
  const modalDebounceRef = useRef<number | null>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<T[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [popoverCoords, setPopoverCoords] = useState<PopoverCoords | null>(null);

  // Selected item cache (preserves label even when item is outside current result page)
  const [hydratedItem, setHydratedItem] = useState<T | null>(null);

  // Search More modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [modalQuery, setModalQuery] = useState('');
  const [modalItems, setModalItems] = useState<T[]>([]);
  const [modalOffset, setModalOffset] = useState(0);
  const [modalHasMore, setModalHasMore] = useState(false);
  const [modalTotal, setModalTotal] = useState<number | undefined>(undefined);
  const [modalLoading, setModalLoading] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Stable key for extraParams to avoid unnecessary re-fetches
  const extraParamsKey = useMemo(() => {
    if (!extraParams) return '';
    return Object.entries(extraParams)
      .filter(([, v]) => v !== undefined && v !== null && String(v) !== '')
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${k}=${String(v)}`)
      .join('&');
  }, [extraParams]);

  const stableExtraParams = useMemo(() => extraParams, [extraParamsKey]);

  // Resolved label for currently selected value
  const effectiveSelectedLabel = useMemo(() => {
    if (!value || value <= 0) return '';
    if (selectedItem && selectedItem.id === value) return getLabel(selectedItem);
    if (hydratedItem && hydratedItem.id === value) return getLabel(hydratedItem);
    if (selectedLabel) return selectedLabel;
    return `#${value}`;
  }, [value, selectedItem, hydratedItem, selectedLabel, getLabel]);

  // Keep input text synced to selected label when dropdown is closed
  useEffect(() => {
    if (!isOpen) {
      setQuery(effectiveSelectedLabel);
    }
  }, [effectiveSelectedLabel, isOpen]);

  // Hydrate missing label via ?ids= when selected item is outside current result page
  useEffect(() => {
    if (!value || value <= 0) {
      setHydratedItem(null);
      return;
    }
    if (selectedItem && selectedItem.id === value) {
      return;
    }
    if (hydratedItem && hydratedItem.id === value) {
      return;
    }

    hydrateAbortRef.current?.abort();
    const controller = new AbortController();
    hydrateAbortRef.current = controller;

    const url = buildLookupUrl(entity, source, {
      ids: [value],
      extraParams: stableExtraParams,
    });

    apiRequest<LookupApiResponse<T>>(url, getToken, { signal: controller.signal })
      .then((res) => {
        if (controller.signal.aborted) return;
        const found = res.items?.find((it) => it.id === value) || null;
        if (found) setHydratedItem(found);
      })
      .catch(() => {
        // Silent fallback: keep selectedLabel or #id
      });

    return () => {
      controller.abort();
    };
  }, [value, selectedItem, hydratedItem, entity, source, stableExtraParams, getToken]);

  const updatePopoverPosition = useCallback(() => {
    const el = anchorRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const viewportH = window.innerHeight;
    const viewportW = window.innerWidth;
    const spaceBelow = viewportH - rect.bottom - 8;
    const spaceAbove = rect.top - 8;
    const openUp = spaceBelow < 240 && spaceAbove > spaceBelow;
    const maxHeight = Math.max(180, Math.min(340, openUp ? spaceAbove : spaceBelow));
    const width = Math.max(rect.width, 280);
    const maxLeft = Math.max(8, viewportW - width - 8);
    const left = Math.min(Math.max(8, rect.left), maxLeft);

    setPopoverCoords({
      top: openUp ? rect.top - 4 : rect.bottom + 4,
      left,
      width,
      openUp,
      maxHeight,
    });
  }, []);

  const fetchDropdown = useCallback(
    async (searchText: string) => {
      dropdownAbortRef.current?.abort();
      const controller = new AbortController();
      dropdownAbortRef.current = controller;

      setLoading(true);
      setErrorMsg(null);
      try {
        const url = buildLookupUrl(entity, source, {
          q: searchText,
          limit: dropdownLimit,
          offset: 0,
          extraParams: stableExtraParams,
        });
        const res = await apiRequest<LookupApiResponse<T>>(url, getToken, {
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        const nextItems = Array.isArray(res.items) ? res.items : [];
        setItems(nextItems);
        setHasMore(Boolean(res.hasMore));
        setActiveIndex(nextItems.length > 0 ? 0 : -1);
      } catch (err) {
        if (isAbortError(err) || controller.signal.aborted) return;
        setItems([]);
        setHasMore(false);
        setActiveIndex(-1);
        setErrorMsg(t('many2one.error'));
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    },
    [entity, source, dropdownLimit, stableExtraParams, getToken, t]
  );

  // Schedule debounced dropdown fetch (250 ms)
  const scheduleDropdownFetch = useCallback(
    (nextQuery: string, immediate = false) => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      if (immediate) {
        void fetchDropdown(nextQuery);
        return;
      }
      debounceTimerRef.current = window.setTimeout(() => {
        void fetchDropdown(nextQuery);
      }, DEBOUNCE_MS);
    },
    [fetchDropdown]
  );

  const closeDropdown = useCallback(() => {
    setIsOpen(false);
    setActiveIndex(-1);
    setErrorMsg(null);
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    dropdownAbortRef.current?.abort();
    setQuery(effectiveSelectedLabel);
  }, [effectiveSelectedLabel]);

  const openDropdown = useCallback(() => {
    if (disabled) return;
    updatePopoverPosition();
    setIsOpen(true);
    // When opening on an already-selected field, fetch default 8 items (q="")
    scheduleDropdownFetch('', true);
    if (inputRef.current) {
      inputRef.current.select();
    }
  }, [disabled, updatePopoverPosition, scheduleDropdownFetch]);

  const handleSelectItem = useCallback(
    (item: T) => {
      setHydratedItem(item);
      setQuery(getLabel(item));
      setIsOpen(false);
      setModalOpen(false);
      setActiveIndex(-1);
      setErrorMsg(null);
      dropdownAbortRef.current?.abort();
      onChange(item.id, item);
    },
    [getLabel, onChange]
  );

  const handleClear = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      setHydratedItem(null);
      setQuery('');
      onChange(null, null);
      if (isOpen) {
        scheduleDropdownFetch('', true);
      }
    },
    [isOpen, onChange, scheduleDropdownFetch]
  );

  // Track scroll / resize while popover is open
  useEffect(() => {
    if (!isOpen) return;
    updatePopoverPosition();
    const onScrollOrResize = () => updatePopoverPosition();
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize);
    return () => {
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [isOpen, updatePopoverPosition]);

  // Close when clicking outside anchor + portal popover
  useEffect(() => {
    if (!isOpen) return;
    const onMouseDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (anchorRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      closeDropdown();
    };
    document.addEventListener('mousedown', onMouseDown);
    return () => document.removeEventListener('mousedown', onMouseDown);
  }, [isOpen, closeDropdown]);

  // Auto-scroll highlighted option into view
  useEffect(() => {
    if (!isOpen || activeIndex < 0) return;
    optionRefs.current[activeIndex]?.scrollIntoView({ block: 'nearest' });
  }, [isOpen, activeIndex]);

  // Cleanup timers and AbortControllers on unmount
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current !== null) window.clearTimeout(debounceTimerRef.current);
      if (modalDebounceRef.current !== null) window.clearTimeout(modalDebounceRef.current);
      dropdownAbortRef.current?.abort();
      hydrateAbortRef.current?.abort();
      modalAbortRef.current?.abort();
    };
  }, []);

  // ---- Search More Modal Fetch ----
  const fetchModal = useCallback(
    async (searchText: string, offset: number) => {
      modalAbortRef.current?.abort();
      const controller = new AbortController();
      modalAbortRef.current = controller;

      setModalLoading(true);
      setModalError(null);
      try {
        const url = buildLookupUrl(entity, source, {
          q: searchText,
          limit: modalPageSize,
          offset,
          includeTotal: true,
          extraParams: stableExtraParams,
        });
        const res = await apiRequest<LookupApiResponse<T>>(url, getToken, {
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        setModalItems(Array.isArray(res.items) ? res.items : []);
        setModalHasMore(Boolean(res.hasMore));
        setModalTotal(typeof res.total === 'number' ? res.total : undefined);
        setModalOffset(offset);
      } catch (err) {
        if (isAbortError(err) || controller.signal.aborted) return;
        setModalItems([]);
        setModalHasMore(false);
        setModalError(t('many2one.error'));
      } finally {
        if (!controller.signal.aborted) {
          setModalLoading(false);
        }
      }
    },
    [entity, source, modalPageSize, stableExtraParams, getToken, t]
  );

  const openSearchMoreModal = useCallback(() => {
    const initialQ = query === effectiveSelectedLabel ? '' : query;
    setIsOpen(false);
    dropdownAbortRef.current?.abort();
    setModalQuery(initialQ);
    setModalOffset(0);
    setModalOpen(true);
    void fetchModal(initialQ, 0);
  }, [query, effectiveSelectedLabel, fetchModal]);

  const closeSearchMoreModal = useCallback(() => {
    setModalOpen(false);
    modalAbortRef.current?.abort();
    if (modalDebounceRef.current !== null) {
      window.clearTimeout(modalDebounceRef.current);
      modalDebounceRef.current = null;
    }
    setQuery(effectiveSelectedLabel);
  }, [effectiveSelectedLabel]);

  // Escape key closes Search More modal
  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeSearchMoreModal();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modalOpen, closeSearchMoreModal]);

  const handleModalQueryChange = (nextQ: string) => {
    setModalQuery(nextQ);
    if (modalDebounceRef.current !== null) {
      window.clearTimeout(modalDebounceRef.current);
      modalDebounceRef.current = null;
    }
    modalDebounceRef.current = window.setTimeout(() => {
      void fetchModal(nextQ, 0);
    }, DEBOUNCE_MS);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (disabled) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isOpen) {
        openDropdown();
        return;
      }
      setActiveIndex((prev) => (items.length === 0 ? -1 : (prev + 1) % items.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!isOpen) {
        openDropdown();
        return;
      }
      setActiveIndex((prev) =>
        items.length === 0 ? -1 : prev <= 0 ? items.length - 1 : prev - 1
      );
    } else if (e.key === 'Enter') {
      if (isOpen && activeIndex >= 0 && items[activeIndex]) {
        e.preventDefault();
        handleSelectItem(items[activeIndex]);
      }
    } else if (e.key === 'Escape') {
      if (isOpen) {
        e.preventDefault();
        e.stopPropagation();
        closeDropdown();
      }
    } else if (e.key === 'Tab') {
      if (isOpen) {
        closeDropdown();
      }
    }
  };

  const activeDescendantId =
    isOpen && activeIndex >= 0 && items[activeIndex]
      ? `${listboxId}-opt-${items[activeIndex].id}`
      : undefined;

  const modalRangeFrom = modalItems.length > 0 ? modalOffset + 1 : 0;
  const modalRangeTo = modalOffset + modalItems.length;

  const resolvedColumns = useMemo<OdooMany2OneColumn<T>[]>(() => {
    if (modalColumns && modalColumns.length > 0) return modalColumns;
    return [
      {
        key: 'name',
        label: t('many2one.colName'),
        render: (item) => (
          <div>
            <div className="font-medium text-slate-900 dark:text-slate-100">{getLabel(item)}</div>
            {getSublabel?.(item) && (
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {getSublabel(item)}
              </div>
            )}
          </div>
        ),
      },
    ];
  }, [modalColumns, getLabel, getSublabel, t]);

  if (disabled) {
    return (
      <div
        className={`py-1 font-medium text-slate-900 dark:text-slate-100 truncate ${className}`}
        title={effectiveSelectedLabel || undefined}
      >
        {effectiveSelectedLabel || '-'}
      </div>
    );
  }

  return (
    <div ref={anchorRef} className={`relative w-full ${className}`}>
      <div className="flex items-center gap-1 border-b border-transparent hover:border-slate-300 dark:hover:border-slate-600 focus-within:border-[#2E7D32] dark:focus-within:border-emerald-500 transition-colors">
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={isOpen}
          aria-haspopup="listbox"
          aria-controls={isOpen ? listboxId : undefined}
          aria-activedescendant={activeDescendantId}
          aria-autocomplete="list"
          value={query}
          placeholder={placeholder}
          onFocus={() => {
            if (!isOpen) openDropdown();
          }}
          onChange={(e) => {
            const nextVal = e.target.value;
            setQuery(nextVal);
            if (!isOpen) {
              updatePopoverPosition();
              setIsOpen(true);
            }
            scheduleDropdownFetch(nextVal);
          }}
          onKeyDown={handleKeyDown}
          className={`w-full py-1 bg-transparent text-xs font-medium placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none ${
            value && value > 0
              ? 'text-slate-900 dark:text-slate-100'
              : 'text-slate-600 dark:text-slate-300'
          } ${inputClassName}`}
        />
        {allowClear && value && value > 0 && (
          <button
            type="button"
            tabIndex={-1}
            title={t('many2one.clear')}
            onClick={handleClear}
            className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded"
          >
            <X className="w-3 h-3" />
          </button>
        )}
        <button
          type="button"
          tabIndex={-1}
          aria-label={placeholder || t('many2one.searchMore')}
          onClick={() => {
            if (isOpen) closeDropdown();
            else {
              inputRef.current?.focus();
              openDropdown();
            }
          }}
          className="p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 shrink-0"
        >
          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
        </button>
      </div>

      {/* Portal Dropdown Popover (never clipped by table overflow) */}
      {isOpen &&
        popoverCoords &&
        createPortal(
          <div
            ref={popoverRef}
            id={listboxId}
            role="listbox"
            style={{
              top: popoverCoords.top,
              left: popoverCoords.left,
              width: popoverCoords.width,
              maxHeight: popoverCoords.maxHeight,
              transform: popoverCoords.openUp ? 'translateY(-100%)' : undefined,
            }}
            className="fixed z-[90] flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded shadow-xl overflow-hidden text-xs"
          >
            <div className="overflow-y-auto py-1 flex-1">
              {loading && (
                <div className="flex items-center gap-2 px-3 py-2.5 text-[11px] text-slate-500 dark:text-slate-400">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#017E84]" />
                  <span>{t('many2one.loading')}</span>
                </div>
              )}

              {!loading && errorMsg && (
                <div className="px-3 py-2 text-[11px] text-rose-600 dark:text-rose-400">
                  {errorMsg}
                </div>
              )}

              {!loading && !errorMsg && items.length === 0 && (
                <div className="px-3 py-2.5 text-[11px] text-slate-400 dark:text-slate-500">
                  {t('many2one.empty')}
                </div>
              )}

              {!loading &&
                !errorMsg &&
                items.map((item, idx) => {
                  const isSelected = value === item.id;
                  const isHighlighted = idx === activeIndex;
                  const sublabel = getSublabel?.(item);
                  return (
                    <button
                      key={item.id}
                      ref={(el) => {
                        optionRefs.current[idx] = el;
                      }}
                      id={`${listboxId}-opt-${item.id}`}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onMouseDown={(e) => {
                        // Prevent blur before click selection commits
                        e.preventDefault();
                      }}
                      onClick={() => handleSelectItem(item)}
                      className={`w-full text-left px-3 py-1.5 flex items-center justify-between gap-2 transition-colors ${
                        isSelected
                          ? 'bg-[#E9F5EC] dark:bg-emerald-950/60 font-semibold text-[#2E7D32] dark:text-emerald-300'
                          : isHighlighted
                            ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                            : 'text-slate-700 dark:text-slate-200 hover:bg-[#E9F5EC] dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className="truncate">{getLabel(item)}</span>
                      {sublabel && (
                        <span className="text-[10px] text-slate-400 dark:text-slate-500 whitespace-nowrap shrink-0">
                          {sublabel}
                        </span>
                      )}
                    </button>
                  );
                })}
            </div>

            <div className="border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/90 px-1 py-1 shrink-0">
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={openSearchMoreModal}
                className="w-full text-left px-2.5 py-1.5 rounded text-[11px] font-medium text-[#017E84] dark:text-teal-400 hover:bg-[#E6F2F3] dark:hover:bg-slate-800 flex items-center gap-1.5"
              >
                <Search className="w-3 h-3" />
                <span>
                  {t('many2one.searchMore')}
                  {hasMore ? '+' : ''}
                </span>
              </button>
            </div>
          </div>,
          document.body
        )}

      {/* Search More Paginated Dialog */}
      {modalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-900/45 dark:bg-slate-950/70 p-4"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) closeSearchMoreModal();
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label={modalTitle || t('many2one.modalTitle')}
              className="w-full max-w-3xl max-h-[82vh] flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-2xl overflow-hidden text-xs"
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {modalTitle || t('many2one.modalTitle')}
                </h3>
                <button
                  type="button"
                  onClick={closeSearchMoreModal}
                  aria-label={t('many2one.close')}
                  className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Search Input */}
              <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900">
                <div className="flex items-center gap-2 px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded focus-within:border-[#017E84]">
                  <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    autoFocus
                    value={modalQuery}
                    onChange={(e) => handleModalQueryChange(e.target.value)}
                    placeholder={t('many2one.modalSearchPh')}
                    className="w-full bg-transparent text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
                  />
                  {modalQuery && (
                    <button
                      type="button"
                      onClick={() => handleModalQueryChange('')}
                      className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Results Table */}
              <div className="flex-1 overflow-auto">
                {modalLoading ? (
                  <div className="flex items-center justify-center gap-2 py-12 text-slate-500 dark:text-slate-400">
                    <Loader2 className="w-4 h-4 animate-spin text-[#017E84]" />
                    <span>{t('many2one.loading')}</span>
                  </div>
                ) : modalError ? (
                  <div className="py-10 text-center text-rose-600 dark:text-rose-400">
                    {modalError}
                  </div>
                ) : modalItems.length === 0 ? (
                  <div className="py-10 text-center text-slate-400 dark:text-slate-500">
                    {t('many2one.modalEmpty')}
                  </div>
                ) : (
                  <table className="w-full border-collapse text-left">
                    <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      <tr>
                        {resolvedColumns.map((col) => (
                          <th
                            key={col.key}
                            className={`px-4 py-2 whitespace-nowrap ${
                              col.align === 'right' ? 'text-right' : 'text-left'
                            }`}
                          >
                            {col.label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {modalItems.map((item) => {
                        const isSelected = value === item.id;
                        return (
                          <tr
                            key={item.id}
                            onClick={() => handleSelectItem(item)}
                            className={`cursor-pointer transition-colors ${
                              isSelected
                                ? 'bg-[#E9F5EC] dark:bg-emerald-950/60 text-[#2E7D32] dark:text-emerald-300'
                                : 'hover:bg-slate-50 dark:hover:bg-slate-800/80 text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            {resolvedColumns.map((col) => (
                              <td
                                key={col.key}
                                className={`px-4 py-2 ${
                                  col.align === 'right' ? 'text-right' : 'text-left'
                                }`}
                              >
                                {col.render(item)}
                              </td>
                            ))}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>

              {/* Pagination Footer */}
              <div className="flex items-center justify-between px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 text-[11px] text-slate-600 dark:text-slate-400">
                <div className="flex items-center gap-2">
                  <span>
                    {t('many2one.modalRange', {
                      from: modalRangeFrom,
                      to: modalRangeTo,
                    })}
                  </span>
                  {typeof modalTotal === 'number' && (
                    <span className="text-slate-400 dark:text-slate-500">
                      · {t('many2one.modalTotal', { total: modalTotal })}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={modalOffset <= 0 || modalLoading}
                    onClick={() => void fetchModal(modalQuery, Math.max(0, modalOffset - modalPageSize))}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 dark:hover:bg-slate-700"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>{t('many2one.prev')}</span>
                  </button>
                  <button
                    type="button"
                    disabled={!modalHasMore || modalLoading}
                    onClick={() => void fetchModal(modalQuery, modalOffset + modalPageSize)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 dark:hover:bg-slate-700"
                  >
                    <span>{t('many2one.next')}</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
