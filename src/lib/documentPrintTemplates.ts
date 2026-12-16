export const VALID_TEMPLATE_DOCUMENT_TYPES = [
  'sales_order',
  'delivery_instruction',
  'internal_do',
  'customer_do',
  'invoice',
  'vendor_bill',
] as const;

export type TemplateDocumentType = (typeof VALID_TEMPLATE_DOCUMENT_TYPES)[number];

export const VALID_PAPER_SIZES = ['A4', 'Letter'] as const;
export type TemplatePaperSize = (typeof VALID_PAPER_SIZES)[number];

export const VALID_ORIENTATIONS = ['portrait', 'landscape'] as const;
export type TemplateOrientation = (typeof VALID_ORIENTATIONS)[number];

export interface PrintHeaderConfig {
  showLogo: boolean;
  showLegalName: boolean;
  showAddress: boolean;
  showPhone: boolean;
  showEmail: boolean;
  showNpwp: boolean;
  showBpom: boolean;
}

export interface PrintFooterConfig {
  showBankAccount: boolean;
  customNotes: string;
  showPageNumber: boolean;
}

export interface PrintTableColumnConfig {
  key: string;
  label: string;
  visible: boolean;
}

export interface PrintTableConfig {
  columns: PrintTableColumnConfig[];
}

export interface PrintSignatureColumnConfig {
  label: string;
  visible: boolean;
}

export interface PrintSignatureConfig {
  columns: PrintSignatureColumnConfig[];
}

export interface DocumentPrintTemplateConfig {
  id?: number;
  companyId: number;
  documentType: TemplateDocumentType;
  name: string;
  isDefault: boolean;
  isActive: boolean;
  paperSize: TemplatePaperSize;
  orientation: TemplateOrientation;
  marginTopMm: number;
  marginRightMm: number;
  marginBottomMm: number;
  marginLeftMm: number;
  headerConfig: PrintHeaderConfig;
  footerConfig: PrintFooterConfig;
  tableConfig: PrintTableConfig;
  signatureConfig: PrintSignatureConfig;
  updatedAt?: string | null;
}

export const TEMPLATE_DOCUMENT_TYPE_META: Record<
  TemplateDocumentType,
  { labelId: string; labelEn: string; descId: string; descEn: string }
> = {
  invoice: {
    labelId: 'Invoice / Faktur Penjualan & Maklon',
    labelEn: 'Sales & Maklon Invoice',
    descId: 'Faktur Penjualan Trading, Invoice Jasa Maklon SHI, & Nota Kredit',
    descEn: 'Trading Sales Invoice, SHI Maklon Service Invoice & Credit Note',
  },
  vendor_bill: {
    labelId: 'Vendor Bill / Tagihan Pemasok',
    labelEn: 'Vendor Bill',
    descId: 'Tagihan supplier dari Purchase Order Trading',
    descEn: 'Supplier bill generated from Trading Purchase Orders',
  },
  sales_order: {
    labelId: 'Sales Order / Quotation',
    labelEn: 'Sales Order / Quotation',
    descId: 'Penawaran harga dan pesanan penjualan pelanggan atau maklon',
    descEn: 'Sales quotation and confirmed customer/maklon order',
  },
  customer_do: {
    labelId: 'Customer Delivery Order (Surat Jalan)',
    labelEn: 'Customer Delivery Order',
    descId: 'Surat Jalan Trading ke customer (harga & total disembunyikan secara default)',
    descEn: 'Trading delivery note to customer (prices hidden by default)',
  },
  internal_do: {
    labelId: 'Internal Warehouse DO (Gudang SHI)',
    labelEn: 'Internal Warehouse DO',
    descId: 'Dokumen pengeluaran stok fisik gudang FG PT SHI',
    descEn: 'Physical stock issue document for PT SHI FG warehouse',
  },
  delivery_instruction: {
    labelId: 'Delivery Instruction (DI)',
    labelEn: 'Delivery Instruction',
    descId: 'Instruksi rilis barang jadi dari Sales/Trading ke gudang SHI',
    descEn: 'Finished goods dispatch instruction to PT SHI warehouse',
  },
};

const DEFAULT_HEADER_CONFIG: PrintHeaderConfig = {
  showLogo: true,
  showLegalName: true,
  showAddress: true,
  showPhone: true,
  showEmail: true,
  showNpwp: true,
  showBpom: true,
};

const DEFAULT_DOC_SPECS: Record<
  TemplateDocumentType,
  {
    footerConfig: PrintFooterConfig;
    columns: PrintTableColumnConfig[];
    signatures: PrintSignatureColumnConfig[];
  }
> = {
  sales_order: {
    footerConfig: { showBankAccount: false, customNotes: '', showPageNumber: true },
    columns: [
      { key: 'no', label: 'No', visible: true },
      { key: 'description', label: 'Produk / Deskripsi', visible: true },
      { key: 'qty', label: 'Qty', visible: true },
      { key: 'unitPrice', label: 'Harga Satuan', visible: true },
      { key: 'tax', label: 'Pajak', visible: true },
      { key: 'subtotal', label: 'Subtotal', visible: true },
    ],
    signatures: [
      { label: 'Disetujui Oleh (Sales / Manajemen)', visible: true },
      { label: 'Persetujuan Pelanggan', visible: true },
    ],
  },
  delivery_instruction: {
    footerConfig: { showBankAccount: false, customNotes: '', showPageNumber: true },
    columns: [
      { key: 'no', label: 'No', visible: true },
      { key: 'sku', label: 'SKU', visible: true },
      { key: 'product', label: 'Nama Produk', visible: true },
      { key: 'prefBatch', label: 'Pref. Batch', visible: true },
      { key: 'qtyInstructed', label: 'Instruksi', visible: true },
      { key: 'qtyFulfilled', label: 'Terpenuhi', visible: true },
    ],
    signatures: [
      { label: 'Diterbitkan Oleh (Sales / PPIC)', visible: true },
      { label: 'Diterima Oleh (Gudang FG SHI)', visible: true },
    ],
  },
  internal_do: {
    footerConfig: { showBankAccount: false, customNotes: '', showPageNumber: true },
    columns: [
      { key: 'no', label: 'No', visible: true },
      { key: 'product', label: 'Produk (SKU & Nama)', visible: true },
      { key: 'batch', label: 'Batch', visible: true },
      { key: 'expiry', label: 'Exp. Date', visible: true },
      { key: 'location', label: 'Lokasi', visible: true },
      { key: 'planned', label: 'Rencana', visible: true },
      { key: 'actual', label: 'Aktual', visible: true },
    ],
    signatures: [
      { label: 'Picker / Admin Gudang FG', visible: true },
      { label: 'Kepala Gudang SHI', visible: true },
      { label: 'Serah Terima / Ekspedisi', visible: true },
    ],
  },
  customer_do: {
    footerConfig: { showBankAccount: false, customNotes: '', showPageNumber: true },
    columns: [
      { key: 'no', label: 'No', visible: true },
      { key: 'sku', label: 'SKU', visible: true },
      { key: 'product', label: 'Nama Barang / Produk', visible: true },
      { key: 'batch', label: 'No. Batch / Lot', visible: true },
      { key: 'qty', label: 'Qty Kirim', visible: true },
      { key: 'uom', label: 'Satuan', visible: true },
      { key: 'unitPrice', label: 'Harga Satuan', visible: false },
      { key: 'subtotal', label: 'Total Harga', visible: false },
    ],
    signatures: [
      { label: 'Pengirim (Trading)', visible: true },
      { label: 'Pengemudi / Ekspedisi', visible: true },
      { label: 'Penerima (Customer)', visible: true },
    ],
  },
  invoice: {
    footerConfig: { showBankAccount: true, customNotes: '', showPageNumber: true },
    columns: [
      { key: 'no', label: 'No', visible: true },
      { key: 'description', label: 'Deskripsi Item / Jasa', visible: true },
      { key: 'qty', label: 'Qty', visible: true },
      { key: 'unitPrice', label: 'Harga Satuan', visible: true },
      { key: 'tax', label: 'Pajak', visible: true },
      { key: 'subtotal', label: 'Subtotal', visible: true },
    ],
    signatures: [
      { label: 'Hormat Kami (Finance)', visible: true },
      { label: 'Penerima / Pelanggan', visible: true },
    ],
  },
  vendor_bill: {
    footerConfig: { showBankAccount: false, customNotes: '', showPageNumber: true },
    columns: [
      { key: 'no', label: 'No', visible: true },
      { key: 'description', label: 'Deskripsi Item / Jasa', visible: true },
      { key: 'qty', label: 'Qty', visible: true },
      { key: 'unitPrice', label: 'Harga Satuan', visible: true },
      { key: 'tax', label: 'Pajak', visible: true },
      { key: 'subtotal', label: 'Subtotal', visible: true },
    ],
    signatures: [
      { label: 'Dibuat Oleh (Purchasing / Admin)', visible: true },
      { label: 'Disetujui (Finance)', visible: true },
    ],
  },
};

export function isValidTemplateDocumentType(raw: string): raw is TemplateDocumentType {
  return VALID_TEMPLATE_DOCUMENT_TYPES.includes(raw as TemplateDocumentType);
}

export function buildDefaultDocumentPrintTemplate(
  companyId: number,
  documentType: TemplateDocumentType
): DocumentPrintTemplateConfig {
  const spec = DEFAULT_DOC_SPECS[documentType];
  return {
    companyId,
    documentType,
    name: 'Default',
    isDefault: true,
    isActive: true,
    paperSize: 'A4',
    orientation: 'portrait',
    marginTopMm: 14,
    marginRightMm: 14,
    marginBottomMm: 18,
    marginLeftMm: 14,
    headerConfig: { ...DEFAULT_HEADER_CONFIG },
    footerConfig: { ...spec.footerConfig },
    tableConfig: {
      columns: spec.columns.map((c) => ({ ...c })),
    },
    signatureConfig: {
      columns: spec.signatures.map((s) => ({ ...s })),
    },
    updatedAt: null,
  };
}

function clampMarginMm(val: unknown, fallback: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(5, Math.min(40, Math.round(num)));
}

function parseBoolean(val: unknown, fallback: boolean): boolean {
  if (typeof val === 'boolean') return val;
  return fallback;
}

export function normalizeDocumentPrintTemplate(
  companyId: number,
  documentType: TemplateDocumentType,
  raw?: Partial<{
    id: number;
    name: string;
    isDefault: boolean;
    isActive: boolean;
    paperSize: string;
    orientation: string;
    marginTopMm: number;
    marginRightMm: number;
    marginBottomMm: number;
    marginLeftMm: number;
    headerConfig: unknown;
    footerConfig: unknown;
    tableConfig: unknown;
    signatureConfig: unknown;
    updatedAt: Date | string | null;
  }> | null
): DocumentPrintTemplateConfig {
  const def = buildDefaultDocumentPrintTemplate(companyId, documentType);
  if (!raw) return def;

  const rawHeader =
    raw.headerConfig && typeof raw.headerConfig === 'object'
      ? (raw.headerConfig as Record<string, unknown>)
      : {};
  const headerConfig: PrintHeaderConfig = {
    showLogo: parseBoolean(rawHeader.showLogo, def.headerConfig.showLogo),
    showLegalName: parseBoolean(rawHeader.showLegalName, def.headerConfig.showLegalName),
    showAddress: parseBoolean(rawHeader.showAddress, def.headerConfig.showAddress),
    showPhone: parseBoolean(rawHeader.showPhone, def.headerConfig.showPhone),
    showEmail: parseBoolean(rawHeader.showEmail, def.headerConfig.showEmail),
    showNpwp: parseBoolean(rawHeader.showNpwp, def.headerConfig.showNpwp),
    showBpom: parseBoolean(rawHeader.showBpom, def.headerConfig.showBpom),
  };

  const rawFooter =
    raw.footerConfig && typeof raw.footerConfig === 'object'
      ? (raw.footerConfig as Record<string, unknown>)
      : {};
  const footerConfig: PrintFooterConfig = {
    showBankAccount: parseBoolean(rawFooter.showBankAccount, def.footerConfig.showBankAccount),
    customNotes:
      typeof rawFooter.customNotes === 'string'
        ? rawFooter.customNotes.slice(0, 1000)
        : def.footerConfig.customNotes,
    showPageNumber: parseBoolean(rawFooter.showPageNumber, def.footerConfig.showPageNumber),
  };

  const rawTable =
    raw.tableConfig && typeof raw.tableConfig === 'object'
      ? (raw.tableConfig as Record<string, unknown>)
      : {};
  const rawTableCols = Array.isArray(rawTable.columns) ? rawTable.columns : [];
  const tableColMap = new Map<string, { label?: string; visible?: boolean }>();
  for (const item of rawTableCols) {
    if (item && typeof item === 'object') {
      const rec = item as Record<string, unknown>;
      if (typeof rec.key === 'string' && rec.key.trim()) {
        tableColMap.set(rec.key.trim(), {
          label: typeof rec.label === 'string' && rec.label.trim() ? rec.label.trim().slice(0, 60) : undefined,
          visible: typeof rec.visible === 'boolean' ? rec.visible : undefined,
        });
      }
    }
  }
  const columns: PrintTableColumnConfig[] = def.tableConfig.columns.map((defCol) => {
    const override = tableColMap.get(defCol.key);
    return {
      key: defCol.key,
      label: override?.label ?? defCol.label,
      visible: override?.visible ?? defCol.visible,
    };
  });

  const rawSig =
    raw.signatureConfig && typeof raw.signatureConfig === 'object'
      ? (raw.signatureConfig as Record<string, unknown>)
      : {};
  const rawSigCols = Array.isArray(rawSig.columns) ? rawSig.columns : null;
  let sigColumns: PrintSignatureColumnConfig[];
  if (rawSigCols && rawSigCols.length > 0) {
    sigColumns = rawSigCols
      .slice(0, 4)
      .map((item, idx) => {
        const rec = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
        const fallbackLabel = def.signatureConfig.columns[idx]?.label || `Pihak ${idx + 1}`;
        return {
          label:
            typeof rec.label === 'string' && rec.label.trim()
              ? rec.label.trim().slice(0, 60)
              : fallbackLabel,
          visible: parseBoolean(rec.visible, true),
        };
      });
  } else {
    sigColumns = def.signatureConfig.columns.map((s) => ({ ...s }));
  }

  return {
    id: raw.id,
    companyId,
    documentType,
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 60) : 'Default',
    isDefault: parseBoolean(raw.isDefault, true),
    isActive: parseBoolean(raw.isActive, true),
    paperSize: VALID_PAPER_SIZES.includes(raw.paperSize as TemplatePaperSize)
      ? (raw.paperSize as TemplatePaperSize)
      : 'A4',
    orientation: VALID_ORIENTATIONS.includes(raw.orientation as TemplateOrientation)
      ? (raw.orientation as TemplateOrientation)
      : 'portrait',
    marginTopMm: clampMarginMm(raw.marginTopMm, def.marginTopMm),
    marginRightMm: clampMarginMm(raw.marginRightMm, def.marginRightMm),
    marginBottomMm: clampMarginMm(raw.marginBottomMm, def.marginBottomMm),
    marginLeftMm: clampMarginMm(raw.marginLeftMm, def.marginLeftMm),
    headerConfig,
    footerConfig,
    tableConfig: { columns },
    signatureConfig: { columns: sigColumns },
    updatedAt: raw.updatedAt ? new Date(raw.updatedAt).toISOString() : null,
  };
}
