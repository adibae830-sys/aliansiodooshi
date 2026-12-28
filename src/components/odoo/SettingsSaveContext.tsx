import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

export interface SequenceDiffItem {
  label: string;
  before: string;
  after: string;
}

export interface SettingsSaveConfirmSpec {
  title: string;
  description: string;
  items: SequenceDiffItem[];
}

export interface SettingsSaveSection {
  id: string;
  label: string;
  subMenus: string[];
  isDirty: boolean;
  saveButtonLabel?: string;
  requiresConfirm?: () => SettingsSaveConfirmSpec | null;
  save: () => Promise<void>;
  discard: () => void;
}

export interface SettingsSaveResult {
  cancelled?: boolean;
  succeeded: Array<{ id: string; label: string }>;
  failed: Array<{ id: string; label: string; error: string }>;
}

interface PendingConfirmState {
  spec: SettingsSaveConfirmSpec;
  resolve: (proceed: boolean) => void;
}

interface SettingsSaveContextValue {
  registerSection: (section: SettingsSaveSection) => void;
  unregisterSection: (id: string) => void;
  dirtySections: Array<{
    id: string;
    label: string;
    subMenus: string[];
    saveButtonLabel?: string;
  }>;
  dirtySubMenus: Set<string>;
  dirtyCount: number;
  hasDirty: boolean;
  isSavingAll: boolean;
  saveButtonLabelOverride: string | null;
  saveAll: (onlyIds?: string[]) => Promise<SettingsSaveResult>;
  discardAll: (onlyIds?: string[]) => void;
  pendingLeaveAction: (() => void) | null;
  requestLeaveGuard: (action: () => void, scopeIds?: string[]) => void;
  clearLeaveGuard: () => void;
  confirmDialog: SettingsSaveConfirmSpec | null;
  resolveConfirmDialog: (proceed: boolean) => void;
}

const SettingsSaveContext = createContext<SettingsSaveContextValue | null>(null);

function normalizeForEqual(val: unknown): unknown {
  if (val === null || val === undefined) return val;
  if (Array.isArray(val)) return val.map(normalizeForEqual);
  if (typeof val === 'object') {
    const out: Record<string, unknown> = {};
    const keys = Object.keys(val as Record<string, unknown>).sort();
    for (const k of keys) {
      const v = (val as Record<string, unknown>)[k];
      if (v !== undefined) out[k] = normalizeForEqual(v);
    }
    return out;
  }
  return val;
}

/**
 * Key-order-independent JSON deep equality comparison for settings snapshots.
 */
export function deepEqualSettings(a: unknown, b: unknown): boolean {
  try {
    return JSON.stringify(normalizeForEqual(a)) === JSON.stringify(normalizeForEqual(b));
  } catch {
    return false;
  }
}

export function SettingsSaveProvider({
  children,
  onAfterSaveAll,
}: {
  children: ReactNode;
  onAfterSaveAll?: (result: SettingsSaveResult) => void;
}) {
  const sectionsRef = useRef<Map<string, SettingsSaveSection>>(new Map());
  const onAfterSaveAllRef = useRef(onAfterSaveAll);
  onAfterSaveAllRef.current = onAfterSaveAll;

  const [snapshotList, setSnapshotList] = useState<
    Array<{
      id: string;
      label: string;
      subMenus: string[];
      isDirty: boolean;
      saveButtonLabel?: string;
    }>
  >([]);
  const [isSavingAll, setIsSavingAll] = useState(false);
  const [pendingLeaveAction, setPendingLeaveAction] = useState<(() => void) | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmState | null>(null);

  const syncSnapshot = useCallback(() => {
    const next = Array.from(sectionsRef.current.values()).map((s) => ({
      id: s.id,
      label: s.label,
      subMenus: s.subMenus,
      isDirty: s.isDirty,
      saveButtonLabel: s.saveButtonLabel,
    }));
    setSnapshotList((prev) => {
      if (prev.length === next.length) {
        let same = true;
        for (let i = 0; i < prev.length; i += 1) {
          if (
            prev[i].id !== next[i].id ||
            prev[i].label !== next[i].label ||
            prev[i].isDirty !== next[i].isDirty ||
            prev[i].saveButtonLabel !== next[i].saveButtonLabel ||
            prev[i].subMenus.join(',') !== next[i].subMenus.join(',')
          ) {
            same = false;
            break;
          }
        }
        if (same) return prev;
      }
      return next;
    });
  }, []);

  const registerSection = useCallback(
    (section: SettingsSaveSection) => {
      sectionsRef.current.set(section.id, section);
      syncSnapshot();
    },
    [syncSnapshot]
  );

  const unregisterSection = useCallback(
    (id: string) => {
      if (sectionsRef.current.delete(id)) {
        syncSnapshot();
      }
    },
    [syncSnapshot]
  );

  const dirtySections = useMemo(
    () => snapshotList.filter((s) => s.isDirty),
    [snapshotList]
  );

  const dirtySubMenus = useMemo(() => {
    const set = new Set<string>();
    for (const s of dirtySections) {
      for (const m of s.subMenus) set.add(m);
    }
    return set;
  }, [dirtySections]);

  const dirtyCount = dirtySections.length;
  const hasDirty = dirtyCount > 0;

  const saveButtonLabelOverride = useMemo(() => {
    const accessSec = dirtySections.find((s) => s.id === 'accessMatrix');
    return accessSec?.saveButtonLabel || null;
  }, [dirtySections]);

  // Browser close / reload guard when any settings section is dirty
  useEffect(() => {
    if (!hasDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [hasDirty]);

  const askConfirm = useCallback((spec: SettingsSaveConfirmSpec): Promise<boolean> => {
    return new Promise<boolean>((resolve) => {
      setPendingConfirm({ spec, resolve });
    });
  }, []);

  const resolveConfirmDialog = useCallback((proceed: boolean) => {
    setPendingConfirm((prev) => {
      if (prev) prev.resolve(proceed);
      return null;
    });
  }, []);

  const saveAll = useCallback(
    async (onlyIds?: string[]): Promise<SettingsSaveResult> => {
      const idFilter = onlyIds ? new Set(onlyIds) : null;
      const targets = Array.from(sectionsRef.current.values()).filter(
        (s) => s.isDirty && (!idFilter || idFilter.has(s.id))
      );
      if (targets.length === 0) {
        return { succeeded: [], failed: [] };
      }

      // Check confirmation dialogs sequentially before writing anything
      for (const sec of targets) {
        if (sec.requiresConfirm) {
          const spec = sec.requiresConfirm();
          if (spec && spec.items.length > 0) {
            const ok = await askConfirm(spec);
            if (!ok) {
              return { cancelled: true, succeeded: [], failed: [] };
            }
          }
        }
      }

      setIsSavingAll(true);
      const succeeded: Array<{ id: string; label: string }> = [];
      const failed: Array<{ id: string; label: string; error: string }> = [];

      try {
        for (const sec of targets) {
          try {
            await sec.save();
            succeeded.push({ id: sec.id, label: sec.label });
          } catch (err: unknown) {
            const msg =
              err instanceof Error && err.message
                ? err.message
                : String(err || 'Unknown error');
            failed.push({ id: sec.id, label: sec.label, error: msg });
          }
        }
      } finally {
        setIsSavingAll(false);
        syncSnapshot();
      }

      const result: SettingsSaveResult = { succeeded, failed };
      onAfterSaveAllRef.current?.(result);
      return result;
    },
    [askConfirm, syncSnapshot]
  );

  const discardAll = useCallback(
    (onlyIds?: string[]) => {
      const idFilter = onlyIds ? new Set(onlyIds) : null;
      for (const sec of sectionsRef.current.values()) {
        if (sec.isDirty && (!idFilter || idFilter.has(sec.id))) {
          sec.discard();
        }
      }
      syncSnapshot();
    },
    [syncSnapshot]
  );

  const requestLeaveGuard = useCallback(
    (action: () => void, scopeIds?: string[]) => {
      const idFilter = scopeIds ? new Set(scopeIds) : null;
      const anyDirty = Array.from(sectionsRef.current.values()).some(
        (s) => s.isDirty && (!idFilter || idFilter.has(s.id))
      );
      if (!anyDirty) {
        action();
        return;
      }
      setPendingLeaveAction(() => action);
    },
    []
  );

  const clearLeaveGuard = useCallback(() => {
    setPendingLeaveAction(null);
  }, []);

  const value = useMemo<SettingsSaveContextValue>(
    () => ({
      registerSection,
      unregisterSection,
      dirtySections,
      dirtySubMenus,
      dirtyCount,
      hasDirty,
      isSavingAll,
      saveButtonLabelOverride,
      saveAll,
      discardAll,
      pendingLeaveAction,
      requestLeaveGuard,
      clearLeaveGuard,
      confirmDialog: pendingConfirm?.spec ?? null,
      resolveConfirmDialog,
    }),
    [
      registerSection,
      unregisterSection,
      dirtySections,
      dirtySubMenus,
      dirtyCount,
      hasDirty,
      isSavingAll,
      saveButtonLabelOverride,
      saveAll,
      discardAll,
      pendingLeaveAction,
      requestLeaveGuard,
      clearLeaveGuard,
      pendingConfirm,
      resolveConfirmDialog,
    ]
  );

  return (
    <SettingsSaveContext.Provider value={value}>
      {children}
    </SettingsSaveContext.Provider>
  );
}

export function useSettingsSave(): SettingsSaveContextValue | null {
  return useContext(SettingsSaveContext);
}

/**
 * Registers a settings section with the nearest SettingsSaveProvider.
 * Handlers are kept fresh via refs so saving always reads the latest draft state.
 */
export function useRegisterSettingsSection(section: SettingsSaveSection | null) {
  const ctx = useContext(SettingsSaveContext);
  const sectionRef = useRef<SettingsSaveSection | null>(section);
  sectionRef.current = section;

  const id = section?.id ?? null;
  const label = section?.label ?? '';
  const isDirty = section?.isDirty ?? false;
  const saveButtonLabel = section?.saveButtonLabel;
  const subMenusKey = section ? section.subMenus.join(',') : '';

  useEffect(() => {
    if (!ctx || !id || !sectionRef.current) return;
    ctx.registerSection({
      id,
      label,
      subMenus: subMenusKey ? subMenusKey.split(',') : [],
      isDirty,
      saveButtonLabel,
      requiresConfirm: () => sectionRef.current?.requiresConfirm?.() ?? null,
      save: () => sectionRef.current!.save(),
      discard: () => sectionRef.current!.discard(),
    });
  }, [ctx, id, label, subMenusKey, isDirty, saveButtonLabel]);

  useEffect(() => {
    if (!ctx || !id) return;
    return () => {
      ctx.unregisterSection(id);
    };
  }, [ctx, id]);
}
