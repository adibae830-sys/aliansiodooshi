import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Download,
  Plus,
  RotateCcw,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { PurchaseOrder } from '../../types/erp';
import { buildCsvBlob, buildXlsxBlob, triggerBlobDownload } from '../../lib/spreadsheetExport';

export interface PoExportFieldDef {
  id: string;
  label: string;
}

interface SavedPoExportTemplate {
  id: string;
  name: string;
  fieldIds: string[];
}

interface OdooPurchaseExportModalProps {
  isOpen: boolean;
  orders: PurchaseOrder[];
  selectionModeLabel: string;
  accentColor: string;
  resolveValue: (po: PurchaseOrder, fieldId: string) => string | number;
  onClose: () => void;
  onExported?: (message: string) => void;
}

const STORAGE_TEMPLATES_KEY = 'shi_po_export_templates_v1';

export const PO_EXPORT_FIELDS: PoExportFieldDef[] = [
  { id: 'priority', label: 'Priority' },
  { id: 'reference', label: 'Referensi' },
  { id: 'vendor', label: 'Vendor' },
  { id: 'company', label: 'Perusahaan' },
  { id: 'buyer', label: 'Pembeli' },
  { id: 'rfqDate', label: 'Tanggal RFQ' },
  { id: 'deadline', label: 'Deadline' },
  { id: 'sourceDoc', label: 'Dokumen Sumber' },
  { id: 'total', label: 'Total' },
  { id: 'status', label: 'Status' },
  { id: 'vendorRef', label: 'Vendor Reference' },
  { id: 'vendorPhone', label: 'No. Telepon Vendor' },
  { id: 'untaxed', label: 'Untaxed' },
  { id: 'hasBackorder', label: 'Have Backorder' },
  { id: 'billingStatus', label: 'Billing Status' },
  { id: 'activity', label: 'Aktivitas / Ringkasan Item' },
  { id: 'qty', label: 'Total Qty' },
  { id: 'shippingAddress', label: 'Alamat Pengiriman' },
  { id: 'notes', label: 'Catatan' },
];

const DEFAULT_PO_EXPORT_FIELD_IDS = [
  'priority',
  'reference',
  'vendor',
  'company',
  'buyer',
  'rfqDate',
  'deadline',
  'sourceDoc',
  'total',
  'status',
];

const FIELD_BY_ID = new Map(PO_EXPORT_FIELDS.map((f) => [f.id, f]));

function loadTemplates(): SavedPoExportTemplate[] {
  try {
    const raw = localStorage.getItem(STORAGE_TEMPLATES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (t): t is SavedPoExportTemplate =>
        t &&
        typeof t.id === 'string' &&
        typeof t.name === 'string' &&
        Array.isArray(t.fieldIds)
    );
  } catch {
    return [];
  }
}

function saveTemplates(list: SavedPoExportTemplate[]): void {
  try {
    localStorage.setItem(STORAGE_TEMPLATES_KEY, JSON.stringify(list));
  } catch {
    // ignore quota errors
  }
}

export function OdooPurchaseExportModal({
  isOpen,
  orders,
  selectionModeLabel,
  accentColor,
  resolveValue,
  onClose,
  onExported,
}: OdooPurchaseExportModalProps) {
  const [format, setFormat] = useState<'xlsx' | 'csv'>('xlsx');
  const [fieldSearch, setFieldSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>(DEFAULT_PO_EXPORT_FIELD_IDS);
  const [templates, setTemplates] = useState<SavedPoExportTemplate[]>(() => loadTemplates());
  const [activeTemplateId, setActiveTemplateId] = useState('');
  const [showSaveForm, setShowSaveForm] = useState(false);
  const [templateName, setTemplateName] = useState('');

  const availableFields = useMemo(() => {
    const q = fieldSearch.trim().toLowerCase();
    return PO_EXPORT_FIELDS.filter((f) => {
      if (selectedIds.includes(f.id)) return false;
      if (!q) return true;
      return f.label.toLowerCase().includes(q) || f.id.toLowerCase().includes(q);
    });
  }, [fieldSearch, selectedIds]);

  const selectedFields = useMemo(
    () =>
      selectedIds
        .map((id) => FIELD_BY_ID.get(id))
        .filter((f): f is PoExportFieldDef => Boolean(f)),
    [selectedIds]
  );

  if (!isOpen) return null;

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
      setSelectedIds(DEFAULT_PO_EXPORT_FIELD_IDS);
      return;
    }
    const tpl = templates.find((t) => t.id === tplId);
    if (!tpl) return;
    const valid = tpl.fieldIds.filter((id) => FIELD_BY_ID.has(id));
    if (valid.length > 0) setSelectedIds(valid);
  };

  const handleSaveTemplate = () => {
    const clean = templateName.trim();
    if (!clean || selectedIds.length === 0) return;
    const id = `tpl-${Date.now()}`;
    const next = [...templates, { id, name: clean, fieldIds: [...selectedIds] }];
    setTemplates(next);
    saveTemplates(next);
    setActiveTemplateId(id);
    setTemplateName('');
    setShowSaveForm(false);
  };

  const handleDeleteTemplate = (tplId: string) => {
    const next = templates.filter((t) => t.id !== tplId);
    setTemplates(next);
    saveTemplates(next);
    if (activeTemplateId === tplId) setActiveTemplateId('');
  };

  const handleExport = () => {
    if (selectedFields.length === 0 || orders.length === 0) return;
    const headers = selectedFields.map((f) => f.label);
    const rows = orders.map((po) =>
      selectedFields.map((f) => resolveValue(po, f.id))
    );
    const stamp = new Date().toISOString().slice(0, 10);
    const ext = format === 'csv' ? 'csv' : 'xlsx';
    const filename = `purchase_orders_${stamp}.${ext}`;
    const blob =
      format === 'csv'
        ? buildCsvBlob(headers, rows)
        : buildXlsxBlob(headers, rows, 'Purchase Orders');
    triggerBlobDownload(blob, filename);
    onExported?.(
      `Berhasil mengekspor ${orders.length} PO (${selectedFields.length} kolom) ke ${filename}.`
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
              Ekspor Data Purchase Order
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {selectionModeLabel} ({orders.length} baris)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Tutup dialog ekspor"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Format & Template Bar */}
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-3">
            <span className="font-semibold text-slate-700 dark:text-slate-300">Format:</span>
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-800 dark:text-slate-200">
              <input
                type="radio"
                name="po-export-format"
                value="xlsx"
                checked={format === 'xlsx'}
                onChange={() => setFormat('xlsx')}
              />
              <span>Excel (.xlsx)</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-800 dark:text-slate-200">
              <input
                type="radio"
                name="po-export-format"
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
              <option value="">Template kolom...</option>
              <option value="__default__">Default (10 kolom)</option>
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.fieldIds.length})
                </option>
              ))}
            </select>
            {activeTemplateId && activeTemplateId !== '__default__' && (
              <button
                type="button"
                onClick={() => handleDeleteTemplate(activeTemplateId)}
                title="Hapus template terpilih"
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
              <span>Simpan Template</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedIds(DEFAULT_PO_EXPORT_FIELD_IDS);
                setActiveTemplateId('__default__');
              }}
              className="px-2.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 rounded inline-flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        {showSaveForm && (
          <div className="px-5 py-2.5 border-b border-slate-200 dark:border-slate-700 bg-emerald-50/50 dark:bg-emerald-950/20 flex items-center gap-2 text-xs">
            <input
              type="text"
              value={templateName}
              onChange={(e) => setTemplateName(e.target.value)}
              placeholder="Nama template kolom (contoh: Laporan Mingguan Purchasing)"
              className="flex-1 px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded text-slate-900 dark:text-slate-100"
            />
            <button
              type="button"
              disabled={!templateName.trim() || selectedIds.length === 0}
              onClick={handleSaveTemplate}
              className="px-3 py-1.5 rounded text-white font-semibold disabled:opacity-50"
              style={{ backgroundColor: accentColor }}
            >
              Simpan
            </button>
            <button
              type="button"
              onClick={() => setShowSaveForm(false)}
              className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300"
            >
              Batal
            </button>
          </div>
        )}

        {/* Dual Pane: Available (Left) vs Selected (Right) */}
        <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4 overflow-hidden flex-1 min-h-[280px]">
          {/* Left: Available fields */}
          <div className="border border-slate-200 dark:border-slate-700 rounded-md flex flex-col overflow-hidden bg-slate-50/40 dark:bg-slate-800/30">
            <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Field Tersedia ({availableFields.length})
              </span>
              <div className="relative w-44">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={fieldSearch}
                  onChange={(e) => setFieldSearch(e.target.value)}
                  placeholder="Cari field..."
                  className="w-full pl-7 pr-2 py-1 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded text-slate-900 dark:text-slate-100 focus:outline-none"
                />
              </div>
            </div>
            <ul className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {availableFields.length === 0 ? (
                <li className="px-3 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  Semua field sudah dipilih atau tidak cocok dengan pencarian.
                </li>
              ) : (
                availableFields.map((f) => (
                  <li key={f.id}>
                    <button
                      type="button"
                      onClick={() => addField(f.id)}
                      className="w-full px-3 py-2 flex items-center justify-between text-xs text-left text-slate-800 dark:text-slate-200 hover:bg-emerald-50/70 dark:hover:bg-slate-800 transition-colors"
                    >
                      <span>{f.label}</span>
                      <Plus className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                    </button>
                  </li>
                ))
              )}
            </ul>
          </div>

          {/* Right: Selected fields (reorderable) */}
          <div className="border border-slate-200 dark:border-slate-700 rounded-md flex flex-col overflow-hidden bg-white dark:bg-slate-900">
            <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Field Terpilih ({selectedFields.length})
              </span>
              <span className="text-[10px] text-slate-500 dark:text-slate-400">
                Gunakan panah untuk urutkan
              </span>
            </div>
            <ul className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {selectedFields.length === 0 ? (
                <li className="px-3 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  Pilih minimal satu kolom dari daftar sebelah kiri.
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
                        title="Naikkan"
                        className="p-1 rounded text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-700 disabled:opacity-30"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === selectedFields.length - 1}
                        onClick={() => moveField(idx, 1)}
                        title="Turunkan"
                        className="p-1 rounded text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-700 disabled:opacity-30"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeField(f.id)}
                        title="Hapus kolom"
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
            Batal
          </button>
          <button
            type="button"
            disabled={selectedFields.length === 0 || orders.length === 0}
            onClick={handleExport}
            className="px-4 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5 disabled:opacity-50"
            style={{ backgroundColor: accentColor }}
          >
            <Download className="w-3.5 h-3.5" />
            <span>Ekspor ({orders.length})</span>
          </button>
        </div>
      </div>
    </div>
  );
}
