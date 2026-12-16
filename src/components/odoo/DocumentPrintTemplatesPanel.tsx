import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';
import {
  buildDefaultDocumentPrintTemplate,
  DocumentPrintTemplateConfig,
  TEMPLATE_DOCUMENT_TYPE_META,
  TemplateDocumentType,
  VALID_ORIENTATIONS,
  VALID_PAPER_SIZES,
  VALID_TEMPLATE_DOCUMENT_TYPES,
} from '../../lib/documentPrintTemplates';
import { formatDate, formatIDR, formatQty } from '../../lib/format';
import { useI18n } from '../../lib/i18n';
import { ErpWorkspace } from '../../types/erp';

interface DocumentPrintTemplatesPanelProps {
  data: ErpWorkspace;
  accentColor: string;
}

const SAMPLE_ROWS_BY_DOC: Record<
  TemplateDocumentType,
  {
    categoryId: string;
    categoryEn: string;
    titleId: string;
    titleEn: string;
    docNumber: string;
    partnerTitleId: string;
    partnerTitleEn: string;
    partnerName: string;
    rows: Array<Record<string, string | number>>;
  }
> = {
  invoice: {
    categoryId: 'FAKTUR PENJUALAN',
    categoryEn: 'ACCOUNTS RECEIVABLE',
    titleId: 'FAKTUR PENJUALAN',
    titleEn: 'SALES INVOICE',
    docNumber: 'TRD/INV/2026/0018',
    partnerTitleId: 'DITAGIHKAN KEPADA',
    partnerTitleEn: 'BILL TO',
    partnerName: 'PT Sehat Nusantara Sejahtera',
    rows: [
      {
        no: '1',
        description: 'Kapsul Ekstrak Temulawak 500mg (Botol 60)',
        qty: 500,
        uom: 'Botol',
        unitPrice: 48000,
        tax: '11%',
        subtotal: 24000000,
      },
      {
        no: '2',
        description: 'Madumongso Herbal Jahe Merah Sachet 15g',
        qty: 300,
        uom: 'Box',
        unitPrice: 35000,
        tax: '11%',
        subtotal: 10500000,
      },
    ],
  },
  vendor_bill: {
    categoryId: 'AKUNTANSI PEMBELIAN',
    categoryEn: 'ACCOUNTS PAYABLE',
    titleId: 'VENDOR BILL / TAGIHAN PEMASOK',
    titleEn: 'VENDOR BILL',
    docNumber: 'TRD/BILL/2026/0011',
    partnerTitleId: 'PEMASOK / VENDOR',
    partnerTitleEn: 'VENDOR / SUPPLIER',
    partnerName: 'CV Sumber Simplisia Organik',
    rows: [
      {
        no: '1',
        description: 'Ekstrak Curcuma Xanthorrhiza Standar BPOM',
        qty: 120,
        uom: 'Kg',
        unitPrice: 185000,
        tax: '11%',
        subtotal: 22200000,
      },
      {
        no: '2',
        description: 'Kapsul Kosong HPMC Vegetarian Size 0',
        qty: 50,
        uom: 'Pack',
        unitPrice: 140000,
        tax: '11%',
        subtotal: 7000000,
      },
    ],
  },
  sales_order: {
    categoryId: 'PENJUALAN PELANGGAN',
    categoryEn: 'CUSTOMER SALES',
    titleId: 'SALES ORDER',
    titleEn: 'SALES ORDER',
    docNumber: 'TRD/SO/2026/0042',
    partnerTitleId: 'PELANGGAN',
    partnerTitleEn: 'CUSTOMER',
    partnerName: 'Apotek Herbal Harmoni Indonesia',
    rows: [
      {
        no: '1',
        description: 'Serbuk Minuman Kunyit Asam Instan 200g',
        qty: 1000,
        uom: 'Pouch',
        unitPrice: 28000,
        tax: '11%',
        subtotal: 28000000,
      },
      {
        no: '2',
        description: 'Minyak Aromaterapi Sereh Wangi 60ml',
        qty: 400,
        uom: 'Botol',
        unitPrice: 32500,
        tax: '11%',
        subtotal: 13000000,
      },
    ],
  },
  customer_do: {
    categoryId: 'DOKUMEN PENGIRIMAN RESMI',
    categoryEn: 'OFFICIAL DELIVERY NOTE',
    titleId: 'SURAT JALAN',
    titleEn: 'CUSTOMER DELIVERY ORDER',
    docNumber: 'TRD/SJ/2026/0024',
    partnerTitleId: 'KEPADA / TUJUAN PENGIRIMAN',
    partnerTitleEn: 'DELIVER TO',
    partnerName: 'PT Apotek Herbal Nusantara',
    rows: [
      {
        no: '1',
        sku: 'FG-KAPS-001',
        product: 'Kapsul Ekstrak Temulawak 500mg',
        batch: 'LOT-2604-A1',
        qty: 500,
        uom: 'Botol',
        unitPrice: 48000,
        subtotal: 24000000,
      },
      {
        no: '2',
        sku: 'FG-SRB-004',
        product: 'Serbuk Jahe Merah Plus Madu',
        batch: 'LOT-2604-B2',
        qty: 300,
        uom: 'Box',
        unitPrice: 35000,
        subtotal: 10500000,
      },
    ],
  },
  internal_do: {
    categoryId: 'LOGISTIK GUDANG FISIK',
    categoryEn: 'PHYSICAL WAREHOUSE LOGISTICS',
    titleId: 'INTERNAL WAREHOUSE DO',
    titleEn: 'INTERNAL WAREHOUSE DO',
    docNumber: 'SHI/IDO/2026/0019',
    partnerTitleId: 'PEMILIK STOK & TUJUAN',
    partnerTitleEn: 'STOCK OWNER & DESTINATION',
    partnerName: 'PT Trading Herbal Indonesia (Pemilik Stok)',
    rows: [
      {
        no: '1',
        product: '[FG-KAPS-001] Kapsul Temulawak 500mg',
        batch: 'LOT-2604-A1',
        expiry: '2028-04-30',
        location: 'WH-SHI/FG-R1',
        planned: '500 Botol',
        actual: '500 Botol',
      },
      {
        no: '2',
        product: '[FG-SRB-004] Serbuk Jahe Merah Plus Madu',
        batch: 'LOT-2604-B2',
        expiry: '2028-03-15',
        location: 'WH-SHI/FG-R2',
        planned: '300 Box',
        actual: '300 Box',
      },
    ],
  },
  delivery_instruction: {
    categoryId: 'INSTRUKSI RILIS BARANG JADI',
    categoryEn: 'FINISHED GOODS DISPATCH ORDER',
    titleId: 'DELIVERY INSTRUCTION',
    titleEn: 'DELIVERY INSTRUCTION',
    docNumber: 'SHI/DI/2026/0021',
    partnerTitleId: 'TUJUAN & PENERIMA',
    partnerTitleEn: 'DESTINATION & RECIPIENT',
    partnerName: 'Gudang Pusat Distribusi Jabodetabek',
    rows: [
      {
        no: '1',
        sku: 'FG-KAPS-001',
        product: 'Kapsul Ekstrak Temulawak 500mg',
        prefBatch: 'LOT-2604-A1 (FEFO)',
        qtyInstructed: '500 Botol',
        qtyFulfilled: '500 Botol',
      },
      {
        no: '2',
        sku: 'FG-SRB-004',
        product: 'Serbuk Jahe Merah Plus Madu',
        prefBatch: 'LOT-2604-B2 (FEFO)',
        qtyInstructed: '300 Box',
        qtyFulfilled: '300 Box',
      },
    ],
  },
};

export function DocumentPrintTemplatesPanel({
  data,
  accentColor,
}: DocumentPrintTemplatesPanelProps) {
  const { activeCompany, getToken, user } = useAuth();
  const { language } = useI18n();
  const isEn = language === 'en';

  const companyId = activeCompany?.id ?? data.activeCompany?.id ?? 0;
  const canEdit = Boolean(
    user?.role === 'admin' ||
      activeCompany?.role === 'admin' ||
      activeCompany?.allowedActions?.settings?.includes('edit') ||
      (activeCompany?.allowedModules ?? []).includes('settings')
  );

  const [selectedDocType, setSelectedDocType] =
    useState<TemplateDocumentType>('invoice');
  const [templateMap, setTemplateMap] = useState<
    Partial<Record<TemplateDocumentType, DocumentPrintTemplateConfig>>
  >({});
  const [draft, setDraft] = useState<DocumentPrintTemplateConfig>(() =>
    buildDefaultDocumentPrintTemplate(companyId, 'invoice')
  );
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const loadTemplates = useCallback(async () => {
    if (!companyId) return;
    setLoading(true);
    setStatusMsg(null);
    try {
      const res = await apiRequest<{
        companyId: number;
        templates: DocumentPrintTemplateConfig[];
      }>('/api/document-print-templates', getToken);
      const nextMap: Partial<Record<TemplateDocumentType, DocumentPrintTemplateConfig>> = {};
      for (const tpl of res.templates || []) {
        nextMap[tpl.documentType] = tpl;
      }
      setTemplateMap(nextMap);
      setDraft(
        nextMap[selectedDocType] ??
          buildDefaultDocumentPrintTemplate(companyId, selectedDocType)
      );
      setDirty(false);
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : isEn
              ? 'Failed to load print templates.'
              : 'Gagal memuat template cetak dokumen.',
      });
    } finally {
      setLoading(false);
    }
  }, [companyId, getToken, isEn, selectedDocType]);

  useEffect(() => {
    void loadTemplates();
  }, [companyId]); // reload when active company switches

  const handleSelectDocType = (nextType: TemplateDocumentType) => {
    setSelectedDocType(nextType);
    setStatusMsg(null);
    const saved = templateMap[nextType];
    setDraft(saved ? structuredClone(saved) : buildDefaultDocumentPrintTemplate(companyId, nextType));
    setDirty(false);
  };

  const updateDraft = (
    updater: (prev: DocumentPrintTemplateConfig) => DocumentPrintTemplateConfig
  ) => {
    setDraft((prev) => updater(prev));
    setDirty(true);
    setStatusMsg(null);
  };

  const handleSave = async () => {
    if (!canEdit || !companyId) return;
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await apiRequest<{
        ok: boolean;
        template: DocumentPrintTemplateConfig;
      }>(`/api/document-print-templates/${encodeURIComponent(selectedDocType)}`, getToken, {
        method: 'PUT',
        body: JSON.stringify({
          paperSize: draft.paperSize,
          orientation: draft.orientation,
          marginTopMm: draft.marginTopMm,
          marginRightMm: draft.marginRightMm,
          marginBottomMm: draft.marginBottomMm,
          marginLeftMm: draft.marginLeftMm,
          headerConfig: draft.headerConfig,
          footerConfig: draft.footerConfig,
          tableConfig: draft.tableConfig,
          signatureConfig: draft.signatureConfig,
        }),
      });
      setTemplateMap((prev) => ({
        ...prev,
        [selectedDocType]: res.template,
      }));
      setDraft(structuredClone(res.template));
      setDirty(false);
      setStatusMsg({
        type: 'success',
        text: isEn
          ? 'Print layout template saved to active company.'
          : 'Template layout cetak berhasil disimpan ke perusahaan aktif.',
      });
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : isEn
              ? 'Failed to save print template.'
              : 'Gagal menyimpan template cetak.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefault = async () => {
    if (!canEdit || !companyId) return;
    setResetting(true);
    setStatusMsg(null);
    try {
      const res = await apiRequest<{
        ok: boolean;
        template: DocumentPrintTemplateConfig;
      }>(
        `/api/document-print-templates/${encodeURIComponent(selectedDocType)}/reset`,
        getToken,
        { method: 'POST' }
      );
      setTemplateMap((prev) => ({
        ...prev,
        [selectedDocType]: res.template,
      }));
      setDraft(structuredClone(res.template));
      setDirty(false);
      setStatusMsg({
        type: 'success',
        text: isEn
          ? 'Template restored to factory default.'
          : 'Template berhasil dikembalikan ke pengaturan default.',
      });
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : isEn
              ? 'Failed to reset print template.'
              : 'Gagal mereset template cetak.',
      });
    } finally {
      setResetting(false);
    }
  };

  const activeCoProfile = useMemo(() => {
    const fromAll = (data.allCompanies || []).find((c) => c.id === companyId);
    const co = activeCompany ?? data.activeCompany;
    return {
      code: fromAll?.code || co?.code || 'ERP',
      legalName:
        fromAll?.legalName || co?.legalName || data.user.companyName || 'Perusahaan Aktif',
      shortName: fromAll?.shortName || co?.shortName || 'ERP',
      companyRole: fromAll?.companyRole || co?.companyRole || 'trading',
      address: fromAll?.address || data.appSettings.companyAddress || '',
      phone: fromAll?.phone || data.appSettings.companyPhone || '',
      email: fromAll?.email || data.appSettings.companyEmail || '',
      npwp: fromAll?.npwp || '',
      bpomFacilityCode:
        fromAll?.bpomFacilityCode || data.appSettings.bpomFacilityCode || '',
      logoUrl: fromAll?.logoUrl || co?.logoUrl || null,
    };
  }, [activeCompany, companyId, data.activeCompany, data.allCompanies, data.appSettings, data.user.companyName]);

  const activeBank = useMemo(() => {
    const banks = (data.bankAccounts || []).filter((b) => b.isActive);
    return banks[0] ?? null;
  }, [data.bankAccounts]);

  const sampleDoc = SAMPLE_ROWS_BY_DOC[selectedDocType];
  const visibleColumns = draft.tableConfig.columns.filter((c) => c.visible);
  const visibleSignatures = draft.signatureConfig.columns.filter((s) => s.visible);
  const subtotalVisible =
    draft.tableConfig.columns.find((c) => c.key === 'subtotal')?.visible ??
    selectedDocType !== 'customer_do';

  const previewAccent =
    accentColor && /^#[0-9a-fA-F]{6}$/.test(accentColor)
      ? accentColor
      : activeCoProfile.companyRole === 'trading'
        ? '#017E84'
        : '#2E7D32';

  const sampleSubtotal = sampleDoc.rows.reduce(
    (s, r) => s + Number(r.subtotal || 0),
    0
  );
  const sampleTax = Math.round(sampleSubtotal * 0.11);
  const sampleTotal = sampleSubtotal + sampleTax;
  const sampleQtySum = sampleDoc.rows.reduce((s, r) => s + Number(r.qty || 0), 0);

  return (
    <div className="space-y-5 w-full min-w-0">
      {/* Header Banner */}
      <div className="bg-white border border-slate-200 rounded p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4" style={{ color: previewAccent }} />
            <h2 className="text-sm font-bold text-slate-900">
              {isEn ? 'Document Print Layout Templates' : 'Template Layout Dokumen Cetak'}
            </h2>
            <span className="px-2 py-0.5 text-[10px] font-bold uppercase rounded bg-slate-100 text-slate-700 border border-slate-200">
              {activeCoProfile.code} · {activeCoProfile.shortName}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {isEn
              ? 'Customize paper size, margins, company letterhead fields, table columns, footer notes, and signatures per document type.'
              : 'Atur ukuran kertas, margin, komponen kop perusahaan, kolom tabel, catatan footer, dan kolom tanda tangan per jenis dokumen untuk entitas aktif.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!canEdit || loading || saving || resetting}
            onClick={() => void handleResetDefault()}
            className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            {resetting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RotateCcw className="w-3.5 h-3.5" />
            )}
            <span>{isEn ? 'Reset Default' : 'Reset Default'}</span>
          </button>
          <button
            type="button"
            disabled={!canEdit || loading || saving || resetting}
            onClick={() => void handleSave()}
            className="px-3.5 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5 disabled:opacity-50"
            style={{ backgroundColor: previewAccent }}
          >
            {saving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            <span>
              {saving
                ? isEn
                  ? 'Saving...'
                  : 'Menyimpan...'
                : isEn
                  ? 'Save Template'
                  : 'Simpan Template'}
            </span>
            {dirty && !saving && (
              <span className="w-1.5 h-1.5 rounded-full bg-amber-300 ml-0.5" />
            )}
          </button>
        </div>
      </div>

      {statusMsg && (
        <div
          className={`px-4 py-2.5 rounded border text-xs flex items-center gap-2 ${
            statusMsg.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {statusMsg.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{statusMsg.text}</span>
        </div>
      )}

      {/* 2-Column Builder + Live HTML/CSS Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN: CONFIGURATION CONTROLS */}
        <div className="xl:col-span-5 space-y-4">
          {/* Document Type Selector */}
          <div className="bg-white border border-slate-200 rounded p-4 space-y-3">
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1.5">
                {isEn ? 'Document Type' : 'Jenis Dokumen'}
              </label>
              <select
                value={selectedDocType}
                onChange={(e) =>
                  handleSelectDocType(e.target.value as TemplateDocumentType)
                }
                disabled={loading}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:border-slate-500"
              >
                {VALID_TEMPLATE_DOCUMENT_TYPES.map((dt) => (
                  <option key={dt} value={dt}>
                    {isEn
                      ? TEMPLATE_DOCUMENT_TYPE_META[dt].labelEn
                      : TEMPLATE_DOCUMENT_TYPE_META[dt].labelId}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-slate-500 mt-1">
                {isEn
                  ? TEMPLATE_DOCUMENT_TYPE_META[selectedDocType].descEn
                  : TEMPLATE_DOCUMENT_TYPE_META[selectedDocType].descId}
              </p>
            </div>

            {/* Paper Size, Orientation & Margins */}
            <div className="pt-2 border-t border-slate-100 grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {isEn ? 'Paper Size' : 'Ukuran Kertas'}
                </label>
                <select
                  value={draft.paperSize}
                  disabled={!canEdit}
                  onChange={(e) =>
                    updateDraft((p) => ({
                      ...p,
                      paperSize: e.target.value as (typeof VALID_PAPER_SIZES)[number],
                    }))
                  }
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                >
                  {VALID_PAPER_SIZES.map((ps) => (
                    <option key={ps} value={ps}>
                      {ps}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {isEn ? 'Orientation' : 'Orientasi'}
                </label>
                <select
                  value={draft.orientation}
                  disabled={!canEdit}
                  onChange={(e) =>
                    updateDraft((p) => ({
                      ...p,
                      orientation: e.target.value as (typeof VALID_ORIENTATIONS)[number],
                    }))
                  }
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded"
                >
                  <option value="portrait">Portrait</option>
                  <option value="landscape">Landscape</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2 text-xs">
              {(
                [
                  { key: 'marginTopMm', label: isEn ? 'Top (mm)' : 'Atas' },
                  { key: 'marginRightMm', label: isEn ? 'Right' : 'Kanan' },
                  { key: 'marginBottomMm', label: isEn ? 'Bottom' : 'Bawah' },
                  { key: 'marginLeftMm', label: isEn ? 'Left' : 'Kiri' },
                ] as const
              ).map((m) => (
                <div key={m.key}>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    {m.label}
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={40}
                    disabled={!canEdit}
                    value={draft[m.key]}
                    onChange={(e) => {
                      const val = Math.max(5, Math.min(40, Number(e.target.value) || 5));
                      updateDraft((p) => ({ ...p, [m.key]: val }));
                    }}
                    className="w-full px-2 py-1.5 border border-slate-300 rounded font-mono tabular-nums"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Header Visibility Toggles */}
          <div className="bg-white border border-slate-200 rounded p-4 space-y-2.5">
            <h3 className="text-xs font-bold text-slate-800">
              {isEn ? 'Company Letterhead (Header)' : 'Identitas Kop Perusahaan (Header)'}
            </h3>
            <div className="grid grid-cols-2 gap-2 text-xs">
              {(
                [
                  { key: 'showLogo', label: isEn ? 'Company Logo' : 'Logo Perusahaan' },
                  { key: 'showLegalName', label: isEn ? 'Legal Name' : 'Nama Legal' },
                  { key: 'showAddress', label: isEn ? 'Address' : 'Alamat' },
                  { key: 'showPhone', label: isEn ? 'Phone' : 'Telepon' },
                  { key: 'showEmail', label: 'Email' },
                  { key: 'showNpwp', label: 'NPWP' },
                  { key: 'showBpom', label: isEn ? 'BPOM / Facility Code' : 'Kode BPOM' },
                ] as const
              ).map((item) => (
                <label
                  key={item.key}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded border border-slate-200 hover:bg-slate-50 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={draft.headerConfig[item.key]}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        headerConfig: {
                          ...p.headerConfig,
                          [item.key]: e.target.checked,
                        },
                      }))
                    }
                    className="rounded border-slate-300"
                  />
                  <span className="text-slate-700">{item.label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Table Columns */}
          <div className="bg-white border border-slate-200 rounded p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-slate-800">
                {isEn ? 'Item Table Columns' : 'Kolom Tabel Item'}
              </h3>
              <span className="text-[11px] text-slate-500">
                {visibleColumns.length}/{draft.tableConfig.columns.length}{' '}
                {isEn ? 'visible' : 'tampil'}
              </span>
            </div>
            <div className="space-y-1.5">
              {draft.tableConfig.columns.map((col, idx) => (
                <div
                  key={col.key}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded border border-slate-200 bg-slate-50/50 text-xs"
                >
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={col.visible}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        tableConfig: {
                          columns: p.tableConfig.columns.map((c, i) =>
                            i === idx ? { ...c, visible: e.target.checked } : c
                          ),
                        },
                      }))
                    }
                    className="rounded border-slate-300"
                  />
                  <span className="w-20 font-mono text-[10px] text-slate-500 shrink-0 truncate">
                    {col.key}
                  </span>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={col.label}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        tableConfig: {
                          columns: p.tableConfig.columns.map((c, i) =>
                            i === idx ? { ...c, label: e.target.value } : c
                          ),
                        },
                      }))
                    }
                    className="flex-1 min-w-0 px-2 py-1 text-xs bg-white border border-slate-300 rounded"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Footer & Signatures */}
          <div className="bg-white border border-slate-200 rounded p-4 space-y-3 text-xs">
            <h3 className="font-bold text-slate-800">
              {isEn ? 'Footer & Signature Blocks' : 'Footer & Kolom Tanda Tangan'}
            </h3>

            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center gap-2 px-2.5 py-1.5 rounded border border-slate-200 hover:bg-slate-50 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!canEdit}
                  checked={draft.footerConfig.showBankAccount}
                  onChange={(e) =>
                    updateDraft((p) => ({
                      ...p,
                      footerConfig: {
                        ...p.footerConfig,
                        showBankAccount: e.target.checked,
                      },
                    }))
                  }
                />
                <span className="text-slate-700">
                  {isEn ? 'Bank Account Box' : 'Kotak Rekening Bank'}
                </span>
              </label>

              <label className="flex items-center gap-2 px-2.5 py-1.5 rounded border border-slate-200 hover:bg-slate-50 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!canEdit}
                  checked={draft.footerConfig.showPageNumber}
                  onChange={(e) =>
                    updateDraft((p) => ({
                      ...p,
                      footerConfig: {
                        ...p.footerConfig,
                        showPageNumber: e.target.checked,
                      },
                    }))
                  }
                />
                <span className="text-slate-700">
                  {isEn ? 'Page Numbers' : 'Nomor Halaman'}
                </span>
              </label>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                {isEn ? 'Template Footer Notes' : 'Catatan Tambahan Footer'}
              </label>
              <textarea
                rows={2}
                disabled={!canEdit}
                value={draft.footerConfig.customNotes}
                onChange={(e) =>
                  updateDraft((p) => ({
                    ...p,
                    footerConfig: {
                      ...p.footerConfig,
                      customNotes: e.target.value,
                    },
                  }))
                }
                placeholder={
                  isEn
                    ? 'Optional legal/payment/handling note shown in PDF footer...'
                    : 'Opsional: catatan pembayaran / penyerahan barang di footer PDF...'
                }
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs"
              />
            </div>

            <div className="pt-2 border-t border-slate-100 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-700">
                  {isEn ? 'Signature Columns' : 'Kolom Tanda Tangan'}
                </span>
                {canEdit && draft.signatureConfig.columns.length < 4 && (
                  <button
                    type="button"
                    onClick={() =>
                      updateDraft((p) => ({
                        ...p,
                        signatureConfig: {
                          columns: [
                            ...p.signatureConfig.columns,
                            {
                              label: isEn ? 'Approved By' : 'Disetujui Oleh',
                              visible: true,
                            },
                          ],
                        },
                      }))
                    }
                    className="px-2 py-1 text-[11px] font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded inline-flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" />
                    <span>{isEn ? 'Add' : 'Tambah'}</span>
                  </button>
                )}
              </div>

              <div className="space-y-1.5">
                {draft.signatureConfig.columns.map((sig, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      disabled={!canEdit}
                      checked={sig.visible}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          signatureConfig: {
                            columns: p.signatureConfig.columns.map((s, i) =>
                              i === idx ? { ...s, visible: e.target.checked } : s
                            ),
                          },
                        }))
                      }
                    />
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={sig.label}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          signatureConfig: {
                            columns: p.signatureConfig.columns.map((s, i) =>
                              i === idx ? { ...s, label: e.target.value } : s
                            ),
                          },
                        }))
                      }
                      className="flex-1 px-2 py-1 bg-white border border-slate-300 rounded text-xs"
                    />
                    {canEdit && draft.signatureConfig.columns.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          updateDraft((p) => ({
                            ...p,
                            signatureConfig: {
                              columns: p.signatureConfig.columns.filter((_, i) => i !== idx),
                            },
                          }))
                        }
                        className="p-1 text-slate-400 hover:text-rose-600 rounded"
                        title={isEn ? 'Remove' : 'Hapus'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: LIVE HTML/CSS PAPER PREVIEW */}
        <div className="xl:col-span-7 bg-slate-100 border border-slate-200 rounded p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3 text-xs">
            <div className="font-bold text-slate-800">
              {isEn ? 'Live Paper Layout Preview' : 'Pratinjau Layout Kertas (Live)'}
            </div>
            <div className="font-mono text-[11px] text-slate-600">
              {draft.paperSize} · {draft.orientation} · M({draft.marginTopMm}/
              {draft.marginRightMm}/{draft.marginBottomMm}/{draft.marginLeftMm} mm)
            </div>
          </div>

          <div className="overflow-x-auto pb-2">
            <div
              className="mx-auto bg-white shadow-md border border-slate-300 text-slate-900 flex flex-col justify-between transition-all"
              style={{
                width: draft.orientation === 'landscape' ? '760px' : '560px',
                minHeight:
                  draft.orientation === 'landscape'
                    ? '540px'
                    : draft.paperSize === 'Letter'
                      ? '725px'
                      : '790px',
                paddingTop: `${Math.round(draft.marginTopMm * 2.2)}px`,
                paddingRight: `${Math.round(draft.marginRightMm * 2.2)}px`,
                paddingBottom: `${Math.round(draft.marginBottomMm * 2.2)}px`,
                paddingLeft: `${Math.round(draft.marginLeftMm * 2.2)}px`,
              }}
            >
              <div>
                {/* Preview Header */}
                <div
                  className="flex items-start justify-between gap-4 pb-3 border-b-2"
                  style={{ borderColor: previewAccent }}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    {draft.headerConfig.showLogo &&
                      (activeCoProfile.logoUrl ? (
                        <img
                          src={activeCoProfile.logoUrl}
                          alt={activeCoProfile.shortName}
                          className="w-11 h-11 object-contain rounded border border-slate-200 bg-white shrink-0"
                        />
                      ) : (
                        <div
                          className="w-11 h-11 rounded flex items-center justify-center text-white font-bold text-xs shrink-0"
                          style={{ backgroundColor: previewAccent }}
                        >
                          {activeCoProfile.code.slice(0, 4)}
                        </div>
                      ))}

                    <div className="min-w-0 space-y-0.5 text-[10px] text-slate-600">
                      {draft.headerConfig.showLegalName && (
                        <div className="text-xs font-bold text-slate-900 leading-snug">
                          {activeCoProfile.legalName}
                        </div>
                      )}
                      {draft.headerConfig.showAddress && (
                        <div className="leading-snug">
                          {activeCoProfile.address || 'Jl. Kawasan Industri Herbal Kav. 8, Indonesia'}
                        </div>
                      )}
                      {(draft.headerConfig.showPhone || draft.headerConfig.showEmail) && (
                        <div>
                          {[
                            draft.headerConfig.showPhone
                              ? `Tel: ${activeCoProfile.phone || '(021) 555-0188'}`
                              : null,
                            draft.headerConfig.showEmail
                              ? activeCoProfile.email || 'admin@company.co.id'
                              : null,
                          ]
                            .filter(Boolean)
                            .join(' | ')}
                        </div>
                      )}
                      {(draft.headerConfig.showNpwp || draft.headerConfig.showBpom) && (
                        <div className="font-mono text-[9.5px]">
                          {[
                            draft.headerConfig.showNpwp
                              ? `NPWP: ${activeCoProfile.npwp || '01.234.567.8-000.000'}`
                              : null,
                            draft.headerConfig.showBpom && activeCoProfile.bpomFacilityCode
                              ? `BPOM: ${activeCoProfile.bpomFacilityCode}`
                              : null,
                          ]
                            .filter(Boolean)
                            .join(' | ')}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div
                      className="text-[9px] font-bold uppercase tracking-wider"
                      style={{ color: previewAccent }}
                    >
                      {isEn ? sampleDoc.categoryEn : sampleDoc.categoryId}
                    </div>
                    <div className="text-xs font-bold text-slate-900 mt-0.5">
                      {isEn ? sampleDoc.titleEn : sampleDoc.titleId}
                    </div>
                    <div className="text-[11px] font-mono font-bold text-slate-700 mt-0.5">
                      {sampleDoc.docNumber}
                    </div>
                  </div>
                </div>

                {/* Preview 2-Card Meta */}
                <div className="grid grid-cols-2 gap-3 mt-3 text-[10px]">
                  <div className="rounded border border-slate-200 bg-slate-50/70 p-2.5">
                    <div
                      className="text-[9px] font-bold uppercase mb-1"
                      style={{ color: previewAccent }}
                    >
                      {isEn ? sampleDoc.partnerTitleEn : sampleDoc.partnerTitleId}
                    </div>
                    <div className="font-bold text-slate-900">{sampleDoc.partnerName}</div>
                    <div className="text-slate-600 mt-0.5">
                      Jl. Raya Distribusi Nasional No. 45, Jakarta
                    </div>
                  </div>
                  <div className="rounded border border-slate-200 bg-slate-50/70 p-2.5">
                    <div
                      className="text-[9px] font-bold uppercase mb-1"
                      style={{ color: previewAccent }}
                    >
                      {isEn ? 'DOCUMENT DETAILS' : 'INFORMASI DOKUMEN'}
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">{isEn ? 'Date' : 'Tanggal'}:</span>
                      <span className="font-mono font-semibold">
                        {formatDate('2026-12-15')}
                      </span>
                    </div>
                    <div className="flex justify-between mt-0.5">
                      <span className="text-slate-500">{isEn ? 'Entity' : 'Entitas'}:</span>
                      <span className="font-mono font-semibold">{activeCoProfile.code}</span>
                    </div>
                  </div>
                </div>

                {/* Preview Items Table */}
                <div className="mt-3 border border-slate-200 rounded overflow-hidden">
                  <table className="w-full text-[10px] border-collapse">
                    <thead>
                      <tr className="bg-slate-100 border-b border-slate-300 text-slate-700">
                        {visibleColumns.map((col) => (
                          <th
                            key={col.key}
                            className={`px-2 py-1.5 font-bold ${
                              col.key === 'no'
                                ? 'text-center w-8'
                                : ['qty', 'unitPrice', 'tax', 'subtotal'].includes(col.key)
                                  ? 'text-right'
                                  : 'text-left'
                            }`}
                          >
                            {col.label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {sampleDoc.rows.map((r, rIdx) => (
                        <tr
                          key={rIdx}
                          className={rIdx % 2 === 1 ? 'bg-slate-50/60 border-t border-slate-200' : 'border-t border-slate-200'}
                        >
                          {visibleColumns.map((col) => {
                            const raw = r[col.key];
                            let display = raw !== undefined ? String(raw) : '-';
                            if (col.key === 'qty' && typeof raw === 'number') {
                              display = `${formatQty(raw)} ${String(r.uom || '')}`.trim();
                            } else if (
                              (col.key === 'unitPrice' || col.key === 'subtotal') &&
                              typeof raw === 'number'
                            ) {
                              display = formatIDR(raw);
                            } else if (col.key === 'expiry' && raw) {
                              display = formatDate(String(raw));
                            }
                            const isNum = ['qty', 'unitPrice', 'tax', 'subtotal'].includes(col.key);
                            return (
                              <td
                                key={col.key}
                                className={`px-2 py-1.5 ${
                                  col.key === 'no'
                                    ? 'text-center font-mono'
                                    : isNum
                                      ? 'text-right font-mono tabular-nums'
                                      : 'text-left'
                                }`}
                              >
                                {display}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Preview Bottom: Bank / Notes + Summary */}
                <div className="mt-3 grid grid-cols-12 gap-3 text-[10px]">
                  <div className="col-span-7 space-y-2">
                    {draft.footerConfig.showBankAccount && (
                      <div className="rounded border border-slate-200 bg-slate-50 p-2">
                        <div
                          className="text-[9px] font-bold uppercase"
                          style={{ color: previewAccent }}
                        >
                          {isEn ? 'BANK PAYMENT DETAILS' : 'INFORMASI PEMBAYARAN BANK'}
                        </div>
                        <div className="font-bold text-slate-900 mt-0.5">
                          {activeBank?.bankName || 'Bank Mandiri'}
                        </div>
                        <div className="font-mono font-semibold text-slate-800">
                          {activeBank
                            ? `${activeBank.accountNumber} (${activeBank.accountName})`
                            : `123-000-8899-001 (${activeCoProfile.legalName})`}
                        </div>
                      </div>
                    )}

                    {(draft.footerConfig.customNotes || data.appSettings.invoiceFooterNote) && (
                      <div className="text-[9.5px] italic text-slate-600 whitespace-pre-line">
                        {[
                          draft.footerConfig.customNotes?.trim() || null,
                          data.appSettings.invoiceFooterNote?.trim() || null,
                        ]
                          .filter(Boolean)
                          .join('\n')}
                      </div>
                    )}
                  </div>

                  <div className="col-span-5">
                    {(selectedDocType === 'customer_do' ||
                      selectedDocType === 'internal_do' ||
                      selectedDocType === 'delivery_instruction') && (
                      <div className="rounded border border-slate-200 bg-slate-50 p-2 space-y-1">
                        <div className="flex justify-between">
                          <span className="text-slate-600">
                            {isEn ? 'Total Line Items' : 'Total Item'}
                          </span>
                          <span className="font-mono font-semibold">{sampleDoc.rows.length}</span>
                        </div>
                        {sampleQtySum > 0 && (
                          <div className="flex justify-between font-bold border-t border-slate-200 pt-1">
                            <span>{isEn ? 'Total Qty' : 'Total Kuantitas'}</span>
                            <span className="font-mono" style={{ color: previewAccent }}>
                              {formatQty(sampleQtySum)}
                            </span>
                          </div>
                        )}
                        {selectedDocType === 'customer_do' && subtotalVisible && (
                          <div className="flex justify-between font-bold border-t border-slate-200 pt-1">
                            <span>{isEn ? 'Total Value' : 'Total Nilai'}</span>
                            <span className="font-mono">{formatIDR(sampleSubtotal)}</span>
                          </div>
                        )}
                      </div>
                    )}

                    {(selectedDocType === 'invoice' ||
                      selectedDocType === 'vendor_bill' ||
                      selectedDocType === 'sales_order') &&
                      subtotalVisible && (
                        <div className="rounded border border-slate-200 bg-slate-50 p-2 space-y-1">
                          <div className="flex justify-between">
                            <span className="text-slate-600">Subtotal</span>
                            <span className="font-mono tabular-nums">
                              {formatIDR(sampleSubtotal)}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-600">PPN 11%</span>
                            <span className="font-mono tabular-nums">{formatIDR(sampleTax)}</span>
                          </div>
                          <div className="flex justify-between font-bold border-t border-slate-200 pt-1">
                            <span>Total</span>
                            <span className="font-mono tabular-nums" style={{ color: previewAccent }}>
                              {formatIDR(sampleTotal)}
                            </span>
                          </div>
                        </div>
                      )}
                  </div>
                </div>

                {/* Preview Signatures */}
                {visibleSignatures.length > 0 && (
                  <div
                    className="mt-6 grid gap-3 text-center text-[9.5px]"
                    style={{
                      gridTemplateColumns: `repeat(${visibleSignatures.length}, minmax(0, 1fr))`,
                    }}
                  >
                    {visibleSignatures.map((sig, sIdx) => (
                      <div key={sIdx} className="px-2">
                        <div className="font-bold text-slate-700">{sig.label}</div>
                        <div className="h-9 border-b border-slate-400 mx-2" />
                        <div className="text-[8.5px] text-slate-400 mt-1">
                          {isEn ? '( Name & Date )' : '( Nama & Tanggal )'}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Preview Page Footer */}
              <div className="mt-5 pt-1.5 border-t border-slate-200 flex items-center justify-between text-[9px] text-slate-400">
                <span>
                  {activeCoProfile.legalName} · {sampleDoc.docNumber}
                </span>
                {draft.footerConfig.showPageNumber && (
                  <span>{isEn ? 'Page 1 of 1' : 'Halaman 1 dari 1'}</span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
