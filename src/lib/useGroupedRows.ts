import { useCallback, useEffect, useMemo, useState } from 'react';
import type { PreferenceLanguage } from '../types/erp';

export const MAX_GROUP_LEVELS = 3;
export const LARGE_GROUP_ROW_THRESHOLD = 2000;

export interface GroupDimensionValue {
  key: string;
  label: string;
  sortKey?: string;
  hasValue: boolean;
}

export interface GroupDimensionSpec<T> {
  key: string;
  isDate?: boolean;
  getValue: (item: T) => GroupDimensionValue;
}

export interface GroupNode<T, TId extends number | string = number> {
  pathKey: string;
  dimensionKey: string;
  key: string;
  label: string;
  depth: number;
  rows: T[];
  rowIds: TId[];
  subtotal: number;
  children: GroupNode<T, TId>[];
}

export interface UseGroupedRowsOptions<T, TId extends number | string = number> {
  items: readonly T[];
  groupByKeys: readonly string[];
  dimensions: Record<string, GroupDimensionSpec<T>>;
  getId: (item: T) => TId;
  getSubtotal: (item: T) => number;
  language: PreferenceLanguage;
  maxLevels?: number;
}

export interface UseGroupedRowsResult<T, TId extends number | string = number> {
  isGrouped: boolean;
  activeGroupKeys: string[];
  tree: GroupNode<T, TId>[];
  allPathKeys: string[];
  expandedPaths: Record<string, boolean>;
  isExpanded: (pathKey: string) => boolean;
  toggleGroup: (pathKey: string) => void;
  expandAll: () => void;
  collapseAll: () => void;
  isLargeDataset: boolean;
}

const PATH_SEP = '||__grp__||';

/**
 * Shared client-side multi-level grouping hook (up to 3 levels) for Odoo-style ERP tables.
 * - Computes tree, descendant rows/IDs, and subtotals via useMemo.
 * - Sorts date dimensions newest-first (missing/no-date groups always last).
 * - Sorts non-date dimensions alphabetically (empty values always last).
 * - All levels start CLOSED by default; expand state is tracked per full pathKey during session
 *   and resets automatically whenever the groupByKeys arrangement changes.
 */
export function useGroupedRows<T, TId extends number | string = number>({
  items,
  groupByKeys,
  dimensions,
  getId,
  getSubtotal,
  language,
  maxLevels = MAX_GROUP_LEVELS,
}: UseGroupedRowsOptions<T, TId>): UseGroupedRowsResult<T, TId> {
  const activeGroupKeys = useMemo(() => {
    const seen = new Set<string>();
    const unique: string[] = [];
    for (const k of groupByKeys) {
      if (!k || seen.has(k) || !dimensions[k]) continue;
      seen.add(k);
      unique.push(k);
      if (unique.length >= maxLevels) break;
    }
    return unique;
  }, [groupByKeys, dimensions, maxLevels]);

  const groupSig = activeGroupKeys.join('|');
  const [expandedPaths, setExpandedPaths] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setExpandedPaths({});
  }, [groupSig]);

  const { tree, allPathKeys } = useMemo(() => {
    if (activeGroupKeys.length === 0 || items.length === 0) {
      return { tree: [] as GroupNode<T, TId>[], allPathKeys: [] as string[] };
    }

    const locale = language === 'en' ? 'en' : 'id';
    const collectedPaths: string[] = [];

    const buildLevel = (
      levelItems: readonly T[],
      depth: number,
      parentPath: string
    ): GroupNode<T, TId>[] => {
      const dimKey = activeGroupKeys[depth];
      const spec = dimensions[dimKey];
      if (!spec) return [];

      const buckets = new Map<
        string,
        {
          key: string;
          label: string;
          sortKey: string;
          hasValue: boolean;
          rows: T[];
          rowIds: TId[];
          subtotal: number;
        }
      >();

      for (const item of levelItems) {
        const val = spec.getValue(item);
        const bucketKey = val.key;
        const amt = getSubtotal(item);
        const existing = buckets.get(bucketKey);
        if (existing) {
          existing.rows.push(item);
          existing.rowIds.push(getId(item));
          existing.subtotal += amt;
        } else {
          buckets.set(bucketKey, {
            key: bucketKey,
            label: val.label,
            sortKey: val.sortKey ?? val.label,
            hasValue: val.hasValue,
            rows: [item],
            rowIds: [getId(item)],
            subtotal: amt,
          });
        }
      }

      const sortedBuckets = Array.from(buckets.values()).sort((a, b) => {
        if (a.hasValue !== b.hasValue) return a.hasValue ? -1 : 1;
        if (spec.isDate) return b.sortKey.localeCompare(a.sortKey);
        return a.label.localeCompare(b.label, locale);
      });

      const hasNextLevel = depth < activeGroupKeys.length - 1;
      return sortedBuckets.map((bucket) => {
        const pathKey = parentPath ? `${parentPath}${PATH_SEP}${bucket.key}` : bucket.key;
        collectedPaths.push(pathKey);
        const children = hasNextLevel ? buildLevel(bucket.rows, depth + 1, pathKey) : [];
        return {
          pathKey,
          dimensionKey: dimKey,
          key: bucket.key,
          label: bucket.label,
          depth,
          rows: bucket.rows,
          rowIds: bucket.rowIds,
          subtotal: bucket.subtotal,
          children,
        };
      });
    };

    const built = buildLevel(items, 0, '');
    return { tree: built, allPathKeys: collectedPaths };
  }, [items, activeGroupKeys, dimensions, getId, getSubtotal, language]);

  const isExpanded = useCallback(
    (pathKey: string) => Boolean(expandedPaths[pathKey]),
    [expandedPaths]
  );

  const toggleGroup = useCallback((pathKey: string) => {
    setExpandedPaths((prev) => ({
      ...prev,
      [pathKey]: !prev[pathKey],
    }));
  }, []);

  const expandAll = useCallback(() => {
    const next: Record<string, boolean> = {};
    for (const pk of allPathKeys) {
      next[pk] = true;
    }
    setExpandedPaths(next);
  }, [allPathKeys]);

  const collapseAll = useCallback(() => {
    setExpandedPaths({});
  }, []);

  return {
    isGrouped: activeGroupKeys.length > 0,
    activeGroupKeys,
    tree,
    allPathKeys,
    expandedPaths,
    isExpanded,
    toggleGroup,
    expandAll,
    collapseAll,
    isLargeDataset: items.length > LARGE_GROUP_ROW_THRESHOLD,
  };
}
