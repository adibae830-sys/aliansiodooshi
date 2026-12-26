import { type ReactNode, useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Filter,
  Layers,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useI18n } from '../../lib/i18n';

export interface SearchFilterChildOption {
  key: string;
  label: string;
}

export interface SearchFilterOption {
  key: string;
  label: string;
  children?: SearchFilterChildOption[];
}

export interface SearchGroupOption {
  key: string;
  label: string;
  section?: 'main' | 'custom';
  children?: Array<{ key: string; label: string }>;
}

export interface SearchCustomFieldOption {
  key: string;
  label: string;
}

export interface CustomFilterRule {
  id: string;
  field: string;
  fieldLabel: string;
  value: string;
}

interface SavedFavoriteSearch {
  id: string;
  name: string;
  filters: string[];
  groupBy: string;
  query: string;
}

export interface SearchExtraChip {
  key: string;
  label: string;
  removeAriaLabel?: string;
  onRemove: () => void;
}

interface OdooSearchBarProps {
  storageKey?: string;
  accentColor?: string;
  search: string;
  onSearchChange: (value: string) => void;
  placeholder?: string;
  showFilters?: boolean;
  showCustomFilters?: boolean;
  showGroupBy?: boolean;
  showFavorites?: boolean;
  filterSections?: SearchFilterOption[][];
  activeFilters?: string[];
  onToggleFilter?: (key: string) => void;
  customFilterFields?: SearchCustomFieldOption[];
  customFilters?: CustomFilterRule[];
  onAddCustomFilter?: (rule: { field: string; fieldLabel: string; value: string }) => void;
  onRemoveCustomFilter?: (id: string) => void;
  groupOptions?: SearchGroupOption[];
  groupBy?: string;
  onChangeGroupBy?: (key: string) => void;
  groupByKeys?: string[];
  onChangeGroupByKeys?: (keys: string[]) => void;
  maxGroupLevels?: number;
  customGroupEmptyHint?: string;
  saveFavoriteLabel?: string;
  onApplyAll?: (next: { filters: string[]; groupBy: string; query: string }) => void;
  maxWidthClass?: string;
  className?: string;
  filterChipTags?: Record<string, string>;
  extraChips?: SearchExtraChip[];
}

const EMPTY_FILTER_SECTIONS: SearchFilterOption[][] = [];
const EMPTY_STRING_ARRAY: string[] = [];
const EMPTY_CUSTOM_FIELDS: SearchCustomFieldOption[] = [];
const EMPTY_CUSTOM_FILTERS: CustomFilterRule[] = [];
const EMPTY_GROUP_OPTIONS: SearchGroupOption[] = [];
const EMPTY_EXTRA_CHIPS: SearchExtraChip[] = [];
const NOOP = () => {};

export function OdooSearchBar({
  storageKey = '',
  accentColor = '#2E7D32',
  search,
  onSearchChange,
  placeholder,
  showFilters = true,
  showCustomFilters = true,
  showGroupBy = true,
  showFavorites = true,
  filterSections = EMPTY_FILTER_SECTIONS,
  activeFilters = EMPTY_STRING_ARRAY,
  onToggleFilter = NOOP,
  customFilterFields = EMPTY_CUSTOM_FIELDS,
  customFilters = EMPTY_CUSTOM_FILTERS,
  onAddCustomFilter = NOOP,
  onRemoveCustomFilter = NOOP,
  groupOptions = EMPTY_GROUP_OPTIONS,
  groupBy = '',
  onChangeGroupBy = NOOP,
  groupByKeys,
  onChangeGroupByKeys,
  maxGroupLevels = 1,
  customGroupEmptyHint,
  saveFavoriteLabel,
  onApplyAll,
  maxWidthClass = 'max-w-xl',
  className = '',
  filterChipTags,
  extraChips = EMPTY_EXTRA_CHIPS,
}: OdooSearchBarProps) {
  const { t } = useI18n();
  const resolvedPlaceholder = placeholder ?? t('search.placeholder');
  const resolvedSaveFavLabel = saveFavoriteLabel ?? t('search.saveFavorite');
  const [open, setOpen] = useState(false);
  const [expandedFilterSub, setExpandedFilterSub] = useState<Record<string, boolean>>({});
  const [expandedGroupSub, setExpandedGroupSub] = useState<Record<string, boolean>>({});
  const [showCustomGroupSub, setShowCustomGroupSub] = useState(true);
  const [showCustomFilterForm, setShowCustomFilterForm] = useState(false);
  const [customField, setCustomField] = useState(customFilterFields[0]?.key || '');
  const [customVal, setCustomVal] = useState('');
  const [showSaveFavForm, setShowSaveFavForm] = useState(false);
  const [favName, setFavName] = useState('');

  const favoritesEnabled = showFavorites && Boolean(storageKey);
  const favStorageKey = favoritesEnabled ? `${storageKey}_favs_v1` : '';
  const hasFilterColumn = showFilters;
  const hasGroupColumn = showGroupBy;
  const hasFavColumn = favoritesEnabled;
  const enabledColCount =
    (hasFilterColumn ? 1 : 0) + (hasGroupColumn ? 1 : 0) + (hasFavColumn ? 1 : 0);
  const hasPanel = enabledColCount > 0;

  const [favorites, setFavorites] = useState<SavedFavoriteSearch[]>(() => {
    if (!favStorageKey) return [];
    try {
      const raw = localStorage.getItem(favStorageKey);
      return raw ? (JSON.parse(raw) as SavedFavoriteSearch[]) : [];
    } catch {
      return [];
    }
  });

  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!favStorageKey) {
      setFavorites([]);
      return;
    }
    try {
      const raw = localStorage.getItem(favStorageKey);
      setFavorites(raw ? (JSON.parse(raw) as SavedFavoriteSearch[]) : []);
    } catch {
      setFavorites([]);
    }
  }, [favStorageKey]);

  useEffect(() => {
    if (!favStorageKey) return;
    try {
      localStorage.setItem(favStorageKey, JSON.stringify(favorites));
    } catch {
      // ignore storage errors
    }
  }, [favStorageKey, favorites]);

  useEffect(() => {
    if (
      customFilterFields.length > 0 &&
      !customFilterFields.some((f) => f.key === customField)
    ) {
      setCustomField(customFilterFields[0].key);
    }
  }, [customFilterFields, customField]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Build flat label lookups for chips
  const filterLabelMap = new Map<string, string>();
  filterSections.forEach((sec) => {
    sec.forEach((opt) => {
      filterLabelMap.set(opt.key, opt.label);
      opt.children?.forEach((ch) => filterLabelMap.set(ch.key, `${opt.label}: ${ch.label}`));
    });
  });

  const groupLabelMap = new Map<string, string>();
  groupOptions.forEach((opt) => {
    groupLabelMap.set(opt.key, opt.label);
    opt.children?.forEach((ch) => groupLabelMap.set(ch.key, `${opt.label}: ${ch.label}`));
  });

  const mainGroups = groupOptions.filter((g) => g.section !== 'custom');
  const customGroups = groupOptions.filter((g) => g.section === 'custom');

  const handleAddCustom = () => {
    const val = customVal.trim();
    if (!val || !customField) return;
    const fieldLabel =
      customFilterFields.find((f) => f.key === customField)?.label || customField;
    onAddCustomFilter({ field: customField, fieldLabel, value: val });
    setCustomVal('');
    setShowCustomFilterForm(false);
  };

  const isMultiGroup = Boolean(groupByKeys && onChangeGroupByKeys);
  const activeGroupKeys = isMultiGroup
    ? groupByKeys!
    : groupBy
      ? [groupBy]
      : [];
  const effectiveMaxLevels = isMultiGroup ? Math.max(1, maxGroupLevels) : 1;

  const handleToggleGroupKey = (key: string) => {
    if (!isMultiGroup) {
      onChangeGroupBy(groupBy === key ? '' : key);
      return;
    }
    const existingIdx = activeGroupKeys.indexOf(key);
    if (existingIdx >= 0) {
      onChangeGroupByKeys!(activeGroupKeys.filter((k) => k !== key));
      return;
    }
    if (activeGroupKeys.length >= effectiveMaxLevels) return;
    onChangeGroupByKeys!([...activeGroupKeys, key]);
  };

  const handleClearGroups = () => {
    if (isMultiGroup) {
      onChangeGroupByKeys!([]);
    } else {
      onChangeGroupBy('');
    }
  };

  const handleSaveFavorite = () => {
    const name = favName.trim();
    if (!name) return;
    setFavorites((prev) => [
      ...prev,
      {
        id: `fav-${Date.now()}`,
        name,
        filters: [...activeFilters],
        groupBy: isMultiGroup ? '' : groupBy,
        query: search,
      },
    ]);
    setFavName('');
    setShowSaveFavForm(false);
  };

  const handleApplyFavorite = (fav: SavedFavoriteSearch) => {
    if (onApplyAll) {
      onApplyAll({
        filters: [...fav.filters],
        groupBy: fav.groupBy,
        query: fav.query,
      });
    } else {
      onSearchChange(fav.query);
      if (!isMultiGroup) {
        onChangeGroupBy(fav.groupBy);
      }
      activeFilters.forEach((f) => {
        if (!fav.filters.includes(f)) onToggleFilter(f);
      });
      fav.filters.forEach((f) => {
        if (!activeFilters.includes(f)) onToggleFilter(f);
      });
    }
    setOpen(false);
  };

  const panelWidthClass =
    enabledColCount === 1
      ? 'w-[min(95vw,280px)] sm:grid-cols-1'
      : enabledColCount === 2
        ? 'w-[min(95vw,480px)] sm:grid-cols-2'
        : 'w-[min(95vw,690px)] sm:grid-cols-3';

  return (
    <div
      ref={containerRef}
      className={`relative flex-1 ${maxWidthClass} ${className || 'mx-auto'} w-full min-w-0`}
    >
      <div
        onDoubleClick={hasPanel ? () => setOpen(true) : undefined}
        title={hasPanel ? t('search.openPanelHint') : undefined}
        className={`w-full min-h-[34px] flex flex-wrap items-center gap-1.5 px-2.5 py-1 border rounded-md bg-white dark:bg-slate-800/95 transition-colors ${
          open
            ? 'border-[#2E7D32] dark:border-emerald-400 ring-1 ring-[#2E7D32]/30 dark:ring-emerald-400/30'
            : 'border-slate-300 dark:border-slate-600 hover:border-slate-400 dark:hover:border-slate-500'
        }`}
      >
        <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-400 shrink-0" />

        {hasFilterColumn &&
          activeFilters.map((fk) => {
            const shortTag = filterChipTags?.[fk];
            return (
              <span
                key={fk}
                className="inline-flex items-center overflow-hidden rounded border border-emerald-600/30 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/60 text-[11px] font-medium whitespace-nowrap"
              >
                {shortTag ? (
                  <span className="px-1.5 py-0.5 bg-[#2E7D32] text-white font-bold leading-none flex items-center justify-center">
                    {shortTag}
                  </span>
                ) : (
                  <span className="pl-1.5 text-[#2E7D32] dark:text-emerald-400 flex items-center">
                    <Filter className="w-2.5 h-2.5" />
                  </span>
                )}
                <span className="px-1.5 py-0.5 text-slate-800 dark:text-emerald-200 leading-none">
                  {filterLabelMap.get(fk) || fk}
                </span>
                <button
                  type="button"
                  onClick={() => onToggleFilter(fk)}
                  aria-label={t('search.removeFilterAria', {
                    label: filterLabelMap.get(fk) || fk,
                  })}
                  className="pr-1.5 pl-0.5 py-0.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 leading-none"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            );
          })}

        {extraChips.map((chip) => (
          <span
            key={chip.key}
            className="inline-flex items-center overflow-hidden rounded border border-emerald-600/30 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/60 text-[11px] font-medium whitespace-nowrap"
          >
            <span className="pl-1.5 text-[#2E7D32] dark:text-emerald-400 flex items-center">
              <Filter className="w-2.5 h-2.5" />
            </span>
            <span className="px-1.5 py-0.5 text-slate-800 dark:text-emerald-200 leading-none">
              {chip.label}
            </span>
            <button
              type="button"
              onClick={chip.onRemove}
              aria-label={
                chip.removeAriaLabel ??
                t('search.removeFilterAria', { label: chip.label })
              }
              className="pr-1.5 pl-0.5 py-0.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 leading-none"
            >
              <X className="w-3 h-3" />
            </button>
          </span>
        ))}

        {hasFilterColumn &&
          showCustomFilters &&
          customFilters.map((cf) => (
            <span
              key={cf.id}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-emerald-600/30 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 text-[11px] font-medium whitespace-nowrap"
            >
              <Filter className="w-2.5 h-2.5" />
              {cf.fieldLabel}: &quot;{cf.value}&quot;
              <button
                type="button"
                onClick={() => onRemoveCustomFilter(cf.id)}
                className="hover:text-rose-700 dark:hover:text-rose-400"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}

        {hasGroupColumn && activeGroupKeys.length > 0 && (() => {
          const pathLabel = activeGroupKeys
            .map((k) => groupLabelMap.get(k) || k)
            .join(' > ');
          return (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-teal-600/30 dark:border-teal-400/40 bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-200 text-[11px] font-medium whitespace-nowrap">
              <Layers className="w-2.5 h-2.5 shrink-0" />
              <span>{pathLabel}</span>
              <button
                type="button"
                onClick={handleClearGroups}
                aria-label={t('search.clearGroupAria', { label: pathLabel })}
                className="hover:text-rose-700 dark:hover:text-rose-400"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          );
        })()}

        <input
          type="text"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          onDoubleClick={hasPanel ? () => setOpen(true) : undefined}
          placeholder={resolvedPlaceholder}
          aria-label={resolvedPlaceholder}
          className="flex-1 min-w-[90px] text-xs bg-transparent focus:outline-none text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-400"
        />

        {search && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            title={t('search.clear')}
            aria-label={t('search.clear')}
            className="p-0.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}

        {hasPanel && (
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            title={t('search.openPanelTooltip')}
            className="p-0.5 text-slate-400 hover:text-[#017E84] dark:hover:text-teal-300 rounded shrink-0"
          >
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Multi-Column Odoo Search Panel */}
      {hasPanel && open && (
        <div
          className={`absolute left-1/2 -translate-x-1/2 top-full mt-1.5 ${panelWidthClass} bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md shadow-xl z-50 grid grid-cols-1 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-700 text-xs`}
        >
          {/* COLUMN 1: FILTER */}
          {hasFilterColumn && (
          <div className="py-2.5 max-h-[75vh] overflow-y-auto">
            <div className="px-3.5 pb-2 font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
              <Filter className="w-3.5 h-3.5 text-[#714B67] dark:text-purple-300" />
              <span>{t('search.filterHeading')}</span>
            </div>

            {filterSections.map((section, sIdx) => (
              <div key={sIdx}>
                {sIdx > 0 && <div className="my-1.5 border-t border-slate-100" />}
                <div className="space-y-0.5">
                  {section.map((opt) => {
                    if (opt.children && opt.children.length > 0) {
                      const isExpanded = Boolean(expandedFilterSub[opt.key]);
                      return (
                        <div key={opt.key}>
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedFilterSub((prev) => ({
                                ...prev,
                                [opt.key]: !prev[opt.key],
                              }))
                            }
                            className="w-full px-3.5 py-1 text-left hover:bg-slate-100 flex items-center justify-between text-slate-700"
                          >
                            <span>{opt.label}</span>
                            <span className="text-[10px] text-slate-500">
                              {isExpanded ? '▾' : '▸'}
                            </span>
                          </button>
                          {isExpanded && (
                            <div className="pl-6 pr-3 py-1 space-y-0.5 bg-slate-50/70">
                              {opt.children.map((ch) => (
                                <button
                                  key={ch.key}
                                  type="button"
                                  onClick={() => onToggleFilter(ch.key)}
                                  className="w-full py-0.5 text-left hover:text-[#2E7D32] flex items-center justify-between text-slate-600"
                                >
                                  <span>{ch.label}</span>
                                  {activeFilters.includes(ch.key) && (
                                    <Check className="w-3 h-3 text-[#2E7D32]" />
                                  )}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    }

                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => onToggleFilter(opt.key)}
                        className="w-full px-3.5 py-1 text-left hover:bg-slate-100 flex items-center justify-between text-slate-700"
                      >
                        <span>{opt.label}</span>
                        {activeFilters.includes(opt.key) && (
                          <Check className="w-3.5 h-3.5 text-[#2E7D32]" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            {showCustomFilters && customFilterFields.length > 0 && (
              <>
                <div className="my-1.5 border-t border-slate-100" />
                <button
                  type="button"
                  onClick={() => setShowCustomFilterForm((v) => !v)}
                  className="w-full px-3.5 py-1 text-left hover:bg-slate-100 font-medium text-slate-700"
                >
                  {t('search.customFilterBtn')}
                </button>
                {showCustomFilterForm && (
                  <div className="px-3.5 pt-2 pb-1 space-y-1.5 bg-slate-50 border-t border-slate-100 mt-1">
                    <select
                      value={customField}
                      onChange={(e) => setCustomField(e.target.value)}
                      className="w-full px-2 py-1 border border-slate-300 rounded bg-white text-[11px]"
                    >
                      {customFilterFields.map((f) => (
                        <option key={f.key} value={f.key}>
                          {f.label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={customVal}
                      onChange={(e) => setCustomVal(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCustom();
                        }
                      }}
                      placeholder={t('search.containsPlaceholder')}
                      className="w-full px-2 py-1 border border-slate-300 rounded bg-white text-[11px]"
                    />
                    <button
                      type="button"
                      onClick={handleAddCustom}
                      className="w-full py-1 rounded text-[11px] font-semibold text-white"
                      style={{ backgroundColor: accentColor }}
                    >
                      {t('search.applyFilter')}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
          )}

          {/* COLUMN 2: DIKELOMPOKKAN BERDASARKAN */}
          {hasGroupColumn && (
          <div className="py-2.5 max-h-[75vh] overflow-y-auto">
            <div className="px-3.5 pb-2 font-semibold text-slate-800 dark:text-slate-100 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-[#017E84] dark:text-teal-300" />
                <span>{t('search.groupByHeading')}</span>
              </div>
              {isMultiGroup && effectiveMaxLevels > 1 && (
                <span className="text-[10px] font-normal text-slate-400 dark:text-slate-500 whitespace-nowrap">
                  {activeGroupKeys.length}/{effectiveMaxLevels}
                </span>
              )}
            </div>

            <div className="space-y-0.5">
              {mainGroups.map((opt) => {
                if (opt.children && opt.children.length > 0) {
                  const isExpanded = Boolean(expandedGroupSub[opt.key]);
                  const hasSelectedChild = opt.children.some((ch) =>
                    activeGroupKeys.includes(ch.key)
                  );
                  return (
                    <div key={opt.key}>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedGroupSub((prev) => ({
                            ...prev,
                            [opt.key]: !prev[opt.key],
                          }))
                        }
                        className={`w-full px-3.5 py-1 text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between ${
                          hasSelectedChild
                            ? 'text-[#017E84] dark:text-teal-300 font-medium'
                            : 'text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        <span>{opt.label}</span>
                        <span className="text-[10px] text-slate-500">
                          {isExpanded ? '▾' : '▸'}
                        </span>
                      </button>
                      {isExpanded && (
                        <div className="pl-6 pr-3 py-1 space-y-0.5 bg-slate-50/70 dark:bg-slate-800/40">
                          {opt.children.map((ch) => {
                            const orderIdx = activeGroupKeys.indexOf(ch.key);
                            const selected = orderIdx >= 0;
                            const blocked =
                              !selected && activeGroupKeys.length >= effectiveMaxLevels;
                            return (
                              <button
                                key={ch.key}
                                type="button"
                                disabled={blocked}
                                title={
                                  blocked
                                    ? t('search.groupMaxHint', { max: effectiveMaxLevels })
                                    : undefined
                                }
                                onClick={() => handleToggleGroupKey(ch.key)}
                                className={`w-full py-0.5 text-left flex items-center justify-between ${
                                  blocked
                                    ? 'text-slate-400 dark:text-slate-600 cursor-not-allowed opacity-60'
                                    : 'hover:text-[#017E84] dark:hover:text-teal-300 text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                <span>{ch.label}</span>
                                {selected && (
                                  <span className="inline-flex items-center gap-1 text-[#017E84] dark:text-teal-300">
                                    {isMultiGroup && effectiveMaxLevels > 1 && (
                                      <span className="text-[10px] font-bold leading-none px-1 py-0.5 rounded bg-teal-100 dark:bg-teal-900/60">
                                        {orderIdx + 1}
                                      </span>
                                    )}
                                    <Check className="w-3 h-3" />
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                }

                const orderIdx = activeGroupKeys.indexOf(opt.key);
                const selected = orderIdx >= 0;
                const blocked = !selected && activeGroupKeys.length >= effectiveMaxLevels;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    disabled={blocked}
                    title={
                      blocked
                        ? t('search.groupMaxHint', { max: effectiveMaxLevels })
                        : undefined
                    }
                    onClick={() => handleToggleGroupKey(opt.key)}
                    className={`w-full px-3.5 py-1 text-left flex items-center justify-between ${
                      blocked
                        ? 'text-slate-400 dark:text-slate-600 cursor-not-allowed opacity-60'
                        : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <span>{opt.label}</span>
                    {selected && (
                      <span className="inline-flex items-center gap-1 text-[#017E84] dark:text-teal-300">
                        {isMultiGroup && effectiveMaxLevels > 1 && (
                          <span className="text-[10px] font-bold leading-none px-1 py-0.5 rounded bg-teal-100 dark:bg-teal-900/60">
                            {orderIdx + 1}
                          </span>
                        )}
                        <Check className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {(customGroups.length > 0 || customGroupEmptyHint) && (
              <>
                <div className="my-1.5 border-t border-slate-100 dark:border-slate-800" />
                <div>
                  <button
                    type="button"
                    onClick={() => setShowCustomGroupSub((s) => !s)}
                    className="w-full px-3.5 py-1 text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between text-slate-700 dark:text-slate-200"
                  >
                    <span>{t('search.customGroupHeading')}</span>
                    <span className="text-[10px] text-slate-500">
                      {showCustomGroupSub ? '▾' : '▸'}
                    </span>
                  </button>
                  {showCustomGroupSub && (
                    <div className="pl-6 pr-3 py-1 space-y-0.5 bg-slate-50/70 dark:bg-slate-800/40">
                      {customGroups.length === 0 ? (
                        <div className="text-[11px] text-slate-400">
                          {customGroupEmptyHint}
                        </div>
                      ) : (
                        customGroups.map((opt) => {
                          const orderIdx = activeGroupKeys.indexOf(opt.key);
                          const selected = orderIdx >= 0;
                          const blocked =
                            !selected && activeGroupKeys.length >= effectiveMaxLevels;
                          return (
                            <button
                              key={opt.key}
                              type="button"
                              disabled={blocked}
                              title={
                                blocked
                                  ? t('search.groupMaxHint', { max: effectiveMaxLevels })
                                  : undefined
                              }
                              onClick={() => handleToggleGroupKey(opt.key)}
                              className={`w-full py-0.5 text-left flex items-center justify-between ${
                                blocked
                                  ? 'text-slate-400 dark:text-slate-600 cursor-not-allowed opacity-60'
                                  : 'hover:text-[#017E84] dark:hover:text-teal-300 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              <span>{opt.label}</span>
                              {selected && (
                                <span className="inline-flex items-center gap-1 text-[#017E84] dark:text-teal-300">
                                  {isMultiGroup && effectiveMaxLevels > 1 && (
                                    <span className="text-[10px] font-bold leading-none px-1 py-0.5 rounded bg-teal-100 dark:bg-teal-900/60">
                                      {orderIdx + 1}
                                    </span>
                                  )}
                                  <Check className="w-3 h-3" />
                                </span>
                              )}
                            </button>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
          )}

          {/* COLUMN 3: FAVORIT */}
          {hasFavColumn && (
          <div className="py-2.5 flex flex-col justify-between max-h-[75vh] overflow-y-auto">
            <div>
              <div className="px-3.5 pb-2 font-semibold text-slate-800 flex items-center gap-1.5">
                <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
                <span>{t('search.favoritesHeading')}</span>
              </div>

              <button
                type="button"
                onClick={() => setShowSaveFavForm((s) => !s)}
                className="w-full px-3.5 py-1 text-left hover:bg-slate-100 flex items-center justify-between text-slate-700"
              >
                <span>{resolvedSaveFavLabel}</span>
                <span className="text-[10px] text-slate-500">▾</span>
              </button>

              {showSaveFavForm && (
                <div className="px-3.5 py-2 bg-slate-50 border-y border-slate-100 space-y-1.5 mt-1">
                  <input
                    type="text"
                    value={favName}
                    onChange={(e) => setFavName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleSaveFavorite();
                      }
                    }}
                    placeholder={t('search.favNamePlaceholder')}
                    className="w-full px-2 py-1 border border-slate-300 rounded bg-white text-[11px]"
                  />
                  <button
                    type="button"
                    onClick={handleSaveFavorite}
                    className="w-full py-1 rounded text-[11px] font-semibold text-white"
                    style={{ backgroundColor: accentColor }}
                  >
                    {t('common.save')}
                  </button>
                </div>
              )}

              {favorites.length > 0 && (
                <div className="mt-1.5 divide-y divide-slate-100">
                  {favorites.map((fav) => (
                    <div
                      key={fav.id}
                      className="px-3.5 py-1 flex items-center justify-between hover:bg-slate-50"
                    >
                      <button
                        type="button"
                        onClick={() => handleApplyFavorite(fav)}
                        className="text-left text-slate-700 hover:text-[#2E7D32] truncate flex-1"
                      >
                        {fav.name}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setFavorites((prev) => prev.filter((f) => f.id !== fav.id))
                        }
                        className="text-slate-400 hover:text-rose-600 ml-2"
                        title={t('search.deleteFavorite')}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="px-3.5 pt-3 border-t border-slate-100 mt-3 text-[11px] text-slate-400">
              {t('search.doubleClickHint')}
            </div>
          </div>
          )}
        </div>
      )}
    </div>
  );
}

export interface OdooSearchEmptyStateProps {
  title?: string;
  description?: string;
  hasActiveFilter?: boolean;
  onReset?: () => void;
  resetLabel?: string;
  className?: string;
  children?: ReactNode;
}

export function OdooSearchEmptyState({
  title,
  description,
  hasActiveFilter = false,
  onReset,
  resetLabel,
  className = '',
  children,
}: OdooSearchEmptyStateProps) {
  const { t } = useI18n();
  const heading =
    title || (hasActiveFilter ? t('search.emptyNoMatch') : t('search.emptyNoData'));
  const desc = description ?? (hasActiveFilter ? t('search.emptyHint') : undefined);
  const resolvedResetLabel = resetLabel ?? t('search.resetBtn');

  return (
    <div
      className={`flex flex-col items-center justify-center px-4 py-8 text-center ${className}`}
    >
      <div className="w-10 h-10 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mb-2.5">
        <Search className="w-4 h-4" />
      </div>
      <div className="text-xs font-semibold text-slate-800">{heading}</div>
      {desc && (
        <p className="mt-1 text-[11px] text-slate-500 max-w-sm leading-relaxed">
          {desc}
        </p>
      )}
      {hasActiveFilter && onReset && (
        <button
          type="button"
          onClick={onReset}
          className="mt-3 px-3 py-1 text-[11px] font-medium bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded"
        >
          {resolvedResetLabel}
        </button>
      )}
      {children}
    </div>
  );
}
