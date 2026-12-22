import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Download,
  Plus,
  RotateCcw,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { buildCsvBlob, buildXlsxBlob, triggerBlobDownload } from '../../lib/spreadsheetExport';
import { useI18n } from '../../lib/i18n';

export interface ExportDialogField<T> {
  id: string;
  label: string;
  getter: (row: T) => string | number;
  group?: string;
  defaultSelected?: boolean;
}

export interface ExportDialogTemplate {
  id: string;
  name: string;
  fieldIds: string[];
}

export interface OdooExportDialogProps<T> {
  isOpen: boolean;
  moduleKey: string;
  moduleLabel: string;
  fields: Array<ExportDialogField<T>>;
  defaultFieldIds?: string[];
  builtinTemplates?: ExportDialogTemplate[];
  rows: T[];
  selectedRows?: T[];
  filePrefix?: string;
  sheetName?: string;
  accentColor: string;
  legacyTemplateKeys?: string[];
  onClose: () => void;
  onExported?: (message: string) => void;
}

export function getExportTemplatesStorageKey(moduleKey: string): string {
  const safeKey = moduleKey.trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_');
  return `shi_export_templates_${safeKey}_v1`;
}

function parseLegacyTemplateList(raw: string | null): ExportDialogTemplate[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const results: ExportDialogTemplate[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const id = typeof obj.id === 'string' && obj.id ? obj.id : `tpl-${results.length}-${Date.now()}`;
      const name = typeof obj.name === 'string' ? obj.name.trim() : '';
      if (!name) continue;
      if (Array.isArray(obj.fieldIds)) {
        const fieldIds = obj.fieldIds.filter((x): x is string => typeof x === 'string' && x.length > 0);
        if (fieldIds.length > 0) results.push({ id, name, fieldIds });
      } else if (Array.isArray(obj.columns)) {
        const fieldIds = obj.columns
          .map((col) =>
            col && typeof col === 'object' && typeof (col as { id?: unknown }).id === 'string'
              ? (col as { id: string }).id
              : ''
          )
          .filter(Boolean);
        if (fieldIds.length > 0) results.push({ id, name, fieldIds });
      }
    }
    return results;
  } catch {
    return [];
  }
}

export function loadAndMigrateExportTemplates(
  moduleKey: string,
  legacyTemplateKeys: string[] = [],
  storage: Pick<Storage, 'getItem' | 'setItem'> | undefined = typeof localStorage !== 'undefined'
    ? localStorage
    : undefined
): ExportDialogTemplate[] {
  if (!storage) return [];
  const targetKey = getExportTemplatesStorageKey(moduleKey);
  const current = parseLegacyTemplateList(storage.getItem(targetKey));
  if (legacyTemplateKeys.length === 0) return current;

  const seenIds = new Set(current.map((t) => t.id));
  const seenNames = new Set(current.map((t) => t.name.toLowerCase()));
  let migrated = false;
  const merged = [...current];

  for (const legacyKey of legacyTemplateKeys) {
    if (!legacyKey || legacyKey === targetKey) continue;
    const legacyList = parseLegacyTemplateList(storage.getItem(legacyKey));
    for (const tpl of legacyList) {
      if (seenIds.has(tpl.id) || seenNames.has(tpl.name.toLowerCase())) continue;
      seenIds.add(tpl.id);
      seenNames.add(tpl.name.toLowerCase());
      merged.push(tpl);
      migrated = true;
    }
  }

  if (migrated) {
    try {
      storage.setItem(targetKey, JSON.stringify(merged));
    } catch {
      // ignore storage quota errors
    }
  }

  return merged;
}

function saveTemplates(moduleKey: string, list: ExportDialogTemplate[]): void {
  try {
    localStorage.setItem(getExportTemplatesStorageKey(moduleKey), JSON.stringify(list));
  } catch {
    // ignore storage quota errors
  }
}

export function OdooExportDialog<T>({
  isOpen,
  moduleKey,
  moduleLabel,
  fields,
  defaultFieldIds,
  builtinTemplates = [],
  rows,
  selectedRows = [],
  filePrefix,
  sheetName,
  accentColor,
  legacyTemplateKeys = [],
  onClose,
  onExported,
}: OdooExportDialogProps<T>) {
  const { t } = useI18n();
  const fieldById = useMemo(() => new Map(fields.map((f) => [f.id, f])), [fields]);

  const resolvedDefaultIds = useMemo(() => {
    if (defaultFieldIds && defaultFieldIds.length > 0) {
      const valid = defaultFieldIds.filter((id) => fieldById.has(id));
      if (valid.length > 0) return valid;
    }
    const flagged = fields.filter((f) => f.defaultSelected).map((f) => f.id);
    if (flagged.length > 0) return flagged;
    return fields.slice(0, Math.min(10, fields.length)).map((f) => f.id);
  }, [defaultFieldIds, fieldById, fields]);

  const [format, setFormat] = useState<'xlsx' | 'csv'>('xlsx');
  const [fieldSearch, setFieldSearch] = useState('');
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [selectedIds, setSelectedIds] = useState<string[]>(resolvedDefaultIds);
  const [customTemplates, setCustomTemplates] = useState<ExportDialogTemplate[]>(() =>
    loadAndMigrateExportTemplates(moduleKey, legacyTemplateKeys)
  );
  const [activeTemplateId, setActiveTemplateId] = useState('');
  const [showSaveForm, setShowSaveForm] = useState(false);
  const [templateName, setTemplateName] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setCustomTemplates(loadAndMigrateExportTemplates(moduleKey, legacyTemplateKeys));
  }, [isOpen, moduleKey, legacyTemplateKeys.join('|')]);

  useEffect(() => {
    setSelectedIds((prev) => {
      const valid = prev.filter((id) => fieldById.has(id));
      return valid.length > 0 ? valid : resolvedDefaultIds;
    });
  }, [fieldById, resolvedDefaultIds]);

  const exportRows = selectedRows.length > 0 ? selectedRows : rows;
  const isUsingSelected = selectedRows.length > 0;

  const selectionModeLabel = isUsingSelected
    ? t('export.modeSelected', { count: selectedRows.length })
    : t('export.modeFiltered', { count: rows.length });

  const selectedFields = useMemo(
    () =>
      selectedIds
        .map((id) => fieldById.get(id))
        .filter((f): f is ExportDialogField<T> => Boolean(f)),
    [fieldById, selectedIds]
  );

  const groupedAvailable = useMemo(() => {
    const q = fieldSearch.trim().toLowerCase();
    const available = fields.filter((f) => {
      if (selectedIds.includes(f.id)) return false;
      if (!q) return true;
      return (
        f.label.toLowerCase().includes(q) ||
        f.id.toLowerCase().includes(q) ||
        (f.group && f.group.toLowerCase().includes(q))
      );
    });

    const hasAnyGroup = fields.some((f) => Boolean(f.group));
    if (!hasAnyGroup) {
      return { isGrouped: false as const, flat: available, groups: [] as Array<{ name: string; items: Array<ExportDialogField<T>> }> };
    }

    const groupMap = new Map<string, Array<ExportDialogField<T>>>();
    for (const f of available) {
      const g = f.group || t('common.general');
      const list = groupMap.get(g) ?? [];
      list.push(f);
      groupMap.set(g, list);
    }
    return {
      isGrouped: true as const,
      flat: available,
      groups: Array.from(groupMap.entries()).map(([name, items]) => ({ name, items })),
    };
  }, [fieldSearch, fields, selectedIds, t]);

  if (!isOpen) return null;

  const allTemplates = [
    ...builtinTemplates.map((t) => ({ ...t, builtin: true })),
    ...customTemplates.map((t) => ({ ...t, builtin: false })),
  ];

  const isCustomTemplateSelected = customTemplates.some((t) => t.id === activeTemplateId);

  const addField = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  };

  const removeField = (id: string) => {
    setSelectedIds((prev) => prev.filter((item) => item !== id));
  };

  const moveField = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= selectedIds.length) return;
    setSelectedIds((prev) => {
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const handleApplyTemplate = (tplId: string) => {
    setActiveTemplateId(tplId);
    if (!tplId) return;
    if (tplId === '__default__') {
      setSelectedIds(resolvedDefaultIds);
      return;
    }
    const tpl = allTemplates.find((t) => t.id === tplId);
    if (!tpl) return;
    const valid = tpl.fieldIds.filter((id) => fieldById.has(id));
    if (valid.length > 0) setSelectedIds(valid);
  };

  const handleSaveTemplate = () => {
    const clean = templateName.trim();
    if (!clean || selectedIds.length === 0) return;
    const id = `tpl-${Date.now()}`;
    const next = [...customTemplates, { id, name: clean, fieldIds: [...selectedIds] }];
    setCustomTemplates(next);
    saveTemplates(moduleKey, next);
    setActiveTemplateId(id);
    setTemplateName('');
    setShowSaveForm(false);
  };

  const handleDeleteTemplate = (tplId: string) => {
    const next = customTemplates.filter((t) => t.id !== tplId);
    setCustomTemplates(next);
    saveTemplates(moduleKey, next);
    if (activeTemplateId === tplId) setActiveTemplateId('');
  };

  const handleExport = () => {
    if (selectedFields.length === 0 || exportRows.length === 0) return;
    const headers = selectedFields.map((f) => f.label);
    const matrix = exportRows.map((row) =>
      selectedFields.map((f) => f.getter(row))
    );
    const stamp = new Date().toISOString().slice(0, 10);
    const ext = format === 'csv' ? 'csv' : 'xlsx';
    const prefix = (filePrefix || moduleKey).trim().replace(/[^a-z0-9_-]+/gi, '_').toLowerCase();
    const filename = `${prefix}_${stamp}.${ext}`;
    const blob =
      format === 'csv'
        ? buildCsvBlob(headers, matrix)
        : buildXlsxBlob(headers, matrix, sheetName || moduleLabel);
    triggerBlobDownload(blob, filename);
    onExported?.(
      t('export.successToast', {
        rows: exportRows.length,
        module: moduleLabel,
        cols: selectedFields.length,
        file: filename,
      })
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {t('export.title', { module: moduleLabel })}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {selectionModeLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label={t('export.closeAria')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Format & Template Bar */}
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-3">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              {t('export.formatLabel')}
            </span>
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-800 dark:text-slate-200">
              <input
                type="radio"
                name={`export-format-${moduleKey}`}
                value="xlsx"
                checked={format === 'xlsx'}
                onChange={() => setFormat('xlsx')}
              />
              <span>Excel (.xlsx)</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-800 dark:text-slate-200">
              <input
                type="radio"
                name={`export-format-${moduleKey}`}
                value="csv"
                checked={format === 'csv'}
                onChange={() => setFormat('csv')}
              />
              <span>CSV (.csv)</span>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={activeTemplateId}
              onChange={(e) => handleApplyTemplate(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded text-slate-800 dark:text-slate-200"
            >
              <option value="">{t('export.templatePlaceholder')}</option>
              <option value="__default__">
                {t('export.defaultTemplateOption', { count: resolvedDefaultIds.length })}
              </option>
              {allTemplates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.fieldIds.length})
                </option>
              ))}
            </select>
            {isCustomTemplateSelected && (
              <button
                type="button"
                onClick={() => handleDeleteTemplate(activeTemplateId)}
                title={t('export.deleteTemplateTitle')}
                className="p-1.5 rounded border border-rose-200 dark:border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowSaveForm((p) => !p)}
              className="px-2.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 rounded inline-flex items-center gap-1"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{t('export.saveTemplateBtn')}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedIds(resolvedDefaultIds);
                setActiveTemplateId('__default__');
              }}
              className="px-2.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 rounded inline-flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t('common.reset')}</span>
            </button>
          </div>
        </div>

        {showSaveForm && (
          <div className="px-5 py-2.5 border-b border-slate-200 dark:border-slate-700 bg-teal-50/50 dark:bg-teal-950/20 flex items-center gap-2 text-xs">
            <input
              type="text"
              value={templateName}
              onChange={(e) => setTemplateName(e.target.value)}
              placeholder={t('export.templateNamePlaceholder', { module: moduleLabel })}
              className="flex-1 px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded text-slate-900 dark:text-slate-100"
            />
            <button
              type="button"
              disabled={!templateName.trim() || selectedIds.length === 0}
              onClick={handleSaveTemplate}
              className="px-3 py-1.5 rounded text-white font-semibold disabled:opacity-50"
              style={{ backgroundColor: accentColor }}
            >
              {t('common.save')}
            </button>
            <button
              type="button"
              onClick={() => setShowSaveForm(false)}
              className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300"
            >
              {t('common.cancel')}
            </button>
          </div>
        )}

        {/* Dual Pane: Available (Left) vs Selected (Right) */}
        <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4 overflow-hidden flex-1 min-h-[280px]">
          {/* Left: Available fields */}
          <div className="border border-slate-200 dark:border-slate-700 rounded-md flex flex-col overflow-hidden bg-slate-50/40 dark:bg-slate-800/30">
            <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                {t('export.availableFields', { count: groupedAvailable.flat.length })}
              </span>
              <div className="relative w-44">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={fieldSearch}
                  onChange={(e) => setFieldSearch(e.target.value)}
                  placeholder={t('export.searchFieldPlaceholder')}
                  className="w-full pl-7 pr-2 py-1 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded text-slate-900 dark:text-slate-100 focus:outline-none"
                />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {groupedAvailable.flat.length === 0 ? (
                <div className="px-3 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  {t('export.noMatchingFields')}
                </div>
              ) : groupedAvailable.isGrouped ? (
                groupedAvailable.groups.map((grp) => {
                  const isOpenGrp = Boolean(fieldSearch.trim()) || (expandedGroups[grp.name] ?? true);
                  return (
                    <div key={grp.name}>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedGroups((prev) => ({
                            ...prev,
                            [grp.name]: !(prev[grp.name] ?? true),
                          }))
                        }
                        className="w-full px-3 py-1.5 flex items-center justify-between text-[11px] font-semibold bg-slate-100/80 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/70"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          {isOpenGrp ? (
                            <ChevronDown className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5" />
                          )}
                          {grp.name}
                        </span>
                        <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                          {grp.items.length}
                        </span>
                      </button>
                      {isOpenGrp && (
                        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                          {grp.items.map((f) => (
                            <li key={f.id}>
                              <button
                                type="button"
                                onClick={() => addField(f.id)}
                                className="w-full pl-6 pr-3 py-1.5 flex items-center justify-between text-xs text-left text-slate-800 dark:text-slate-200 hover:bg-teal-50/70 dark:hover:bg-slate-800 transition-colors"
                              >
                                <span>{f.label}</span>
                                <Plus className="w-3.5 h-3.5 text-[#017E84] dark:text-teal-400 shrink-0" />
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {groupedAvailable.flat.map((f) => (
                    <li key={f.id}>
                      <button
                        type="button"
                        onClick={() => addField(f.id)}
                        className="w-full px-3 py-2 flex items-center justify-between text-xs text-left text-slate-800 dark:text-slate-200 hover:bg-teal-50/70 dark:hover:bg-slate-800 transition-colors"
                      >
                        <span>{f.label}</span>
                        <Plus className="w-3.5 h-3.5 text-[#017E84] dark:text-teal-400 shrink-0" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Right: Selected fields (reorderable) */}
          <div className="border border-slate-200 dark:border-slate-700 rounded-md flex flex-col overflow-hidden bg-white dark:bg-slate-900">
            <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                {t('export.selectedFields', { count: selectedFields.length })}
              </span>
              <span className="text-[10px] text-slate-500 dark:text-slate-400">
                {t('export.reorderHint')}
              </span>
            </div>
            <ul className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {selectedFields.length === 0 ? (
                <li className="px-3 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  {t('export.selectAtLeastOne')}
                </li>
              ) : (
                selectedFields.map((f, idx) => (
                  <li
                    key={f.id}
                    className="px-3 py-1.5 flex items-center justify-between gap-2 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/60"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-[10px] font-mono tabular-nums text-slate-400 w-5 text-right shrink-0">
                        {idx + 1}
                      </span>
                      <span className="truncate font-medium text-slate-800 dark:text-slate-100">
                        {f.label}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveField(idx, -1)}
                        title={t('export.moveUp')}
                        className="p-1 rounded text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-700 disabled:opacity-30"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === selectedFields.length - 1}
                        onClick={() => moveField(idx, 1)}
                        title={t('export.moveDown')}
                        className="p-1 rounded text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-700 disabled:opacity-30"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeField(f.id)}
                        title={t('export.removeCol')}
                        className="p-1 rounded text-rose-500 hover:text-rose-700 dark:text-rose-400 dark:hover:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                ))
              )}
            </ul>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 rounded"
          >
            {t('common.cancel')}
          </button>
          <button
            type="button"
            disabled={selectedFields.length === 0 || exportRows.length === 0}
            onClick={handleExport}
            className="px-4 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5 disabled:opacity-50"
            style={{ backgroundColor: accentColor }}
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t('export.exportBtn', { count: exportRows.length })}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
