import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

export interface RowSelectionState<TId extends number | string> {
  selectedIds: Set<TId>;
  count: number;
  isSelected: (id: TId) => boolean;
  toggle: (id: TId) => void;
  togglePage: () => void;
  toggleMany: (ids: readonly TId[]) => void;
  clear: () => void;
  isAllOnPage: boolean;
  isSomeOnPage: boolean;
}

function serializeResetDeps(deps: ReadonlyArray<unknown>): string {
  try {
    return JSON.stringify(deps);
  } catch {
    return deps.map((d) => String(d)).join('|');
  }
}

export function useRowSelection<TId extends number | string>(
  pageIds: readonly TId[],
  resetDeps: ReadonlyArray<unknown> = []
): RowSelectionState<TId> {
  const [selectedIds, setSelectedIds] = useState<Set<TId>>(() => new Set());
  const resetKey = serializeResetDeps(resetDeps);
  const prevResetKeyRef = useRef<string>(resetKey);

  useEffect(() => {
    if (prevResetKeyRef.current !== resetKey) {
      prevResetKeyRef.current = resetKey;
      setSelectedIds((prev) => (prev.size === 0 ? prev : new Set()));
    }
  }, [resetKey]);

  const toggle = useCallback((id: TId) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const clear = useCallback(() => {
    setSelectedIds((prev) => (prev.size === 0 ? prev : new Set()));
  }, []);

  const isSelected = useCallback((id: TId) => selectedIds.has(id), [selectedIds]);

  const pageStats = useMemo(() => {
    if (pageIds.length === 0) {
      return { isAllOnPage: false, isSomeOnPage: false };
    }
    let selectedOnPage = 0;
    for (const id of pageIds) {
      if (selectedIds.has(id)) selectedOnPage += 1;
    }
    return {
      isAllOnPage: selectedOnPage === pageIds.length,
      isSomeOnPage: selectedOnPage > 0 && selectedOnPage < pageIds.length,
    };
  }, [pageIds, selectedIds]);

  const togglePage = useCallback(() => {
    if (pageIds.length === 0) return;
    setSelectedIds((prev) => {
      const allSelected = pageIds.every((id) => prev.has(id));
      const next = new Set(prev);
      if (allSelected) {
        for (const id of pageIds) next.delete(id);
      } else {
        for (const id of pageIds) next.add(id);
      }
      return next;
    });
  }, [pageIds]);

  const toggleMany = useCallback((ids: readonly TId[]) => {
    if (ids.length === 0) return;
    setSelectedIds((prev) => {
      const allSelected = ids.every((id) => prev.has(id));
      const next = new Set(prev);
      if (allSelected) {
        for (const id of ids) next.delete(id);
      } else {
        for (const id of ids) next.add(id);
      }
      return next;
    });
  }, []);

  return {
    selectedIds,
    count: selectedIds.size,
    isSelected,
    toggle,
    togglePage,
    toggleMany,
    clear,
    isAllOnPage: pageStats.isAllOnPage,
    isSomeOnPage: pageStats.isSomeOnPage,
  };
}
