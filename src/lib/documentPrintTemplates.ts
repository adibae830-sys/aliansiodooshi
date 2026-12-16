export const VALID_TEMPLATE_DOCUMENT_TYPES = [
  'invoice',
  'vendor_bill',
  'sales_order',
  'purchase_order',
  'customer_do',
  'internal_do',
  'delivery_instruction',
  'payment_receipt',
  'shipping_label',
] as const;

export type TemplateDocumentType = (typeof VALID_TEMPLATE_DOCUMENT_TYPES)[number];

export const VALID_PAPER_SIZES = [
  'A4',
  'A5',
  'Letter',
  'Label_100x100',
] as const;
export type TemplatePaperSize = (typeof VALID_PAPER_SIZES)[number];

export const PAPER_SIZE_META: Record<
  TemplatePaperSize,
  { labelId: string; labelEn: string; widthMm: number; heightMm: number }
> = {
  A4: { labelId: 'A4 (210 × 297 mm)', labelEn: 'A4 (210 × 297 mm)', widthMm: 210, heightMm: 297 },
  A5: { labelId: 'A5 (148 × 210 mm)', labelEn: 'A5 (148 × 210 mm)', widthMm: 148, heightMm: 210 },
  Letter: {
    labelId: 'Letter (216 × 279 mm)',
    labelEn: 'Letter (8.5 × 11 in)',
    widthMm: 215.9,
    heightMm: 279.4,
  },
  Label_100x100: {
    labelId: 'Label Alamat 100mm × 100mm',
    labelEn: 'Shipping Label 100mm × 100mm',
    widthMm: 100,
    heightMm: 100,
  },
};

export const VALID_ORIENTATIONS = ['portrait', 'landscape'] as const;
export type TemplateOrientation = (typeof VALID_ORIENTATIONS)[number];

export type TextAlignOption = 'left' | 'center' | 'right';

export interface PrintTextBlockStyle {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  align: TextAlignOption;
}

export interface PrintTypographyConfig {
  titleFontSize: number;
  bodyFontSize: number;
  tableFontSize: number;
  footerFontSize: number;
  titleStyle: PrintTextBlockStyle;
  detailsStyle: PrintTextBlockStyle;
  notesStyle: PrintTextBlockStyle;
  footerStyle: PrintTextBlockStyle;
  signatureStyle: PrintTextBlockStyle;
}

export interface PrintHeaderConfig {
  showLogo: boolean;
  showLegalName: boolean;
  showAddress: boolean;
  showPhone: boolean;
  showEmail: boolean;
  showNpwp: boolean;
  showBpom: boolean;
  showQrCode: boolean;
  showExpeditionInfo: boolean;
  defaultCourierName: string;
  defaultVehiclePlate: string;
  defaultDriverName: string;
  accentColor: string;
  typography: PrintTypographyConfig;
}

export interface PrintFooterConfig {
  showBankAccount: boolean;
  showPaymentDueDate: boolean;
  bankNameOverride: string;
  bankAccountNumberOverride: string;
  bankAccountHolderOverride: string;
  showTotalKoli: boolean;
  defaultTotalKoli: number;
  koliUnitLabel: string;
  customNotes: string;
  showPageNumber: boolean;
}

export const ALL_PRINT_TABLE_COLUMN_KEYS = [
  'no',
  'sku',
  'description',
  'batchNumber',
  'expiredDate',
  'qty',
  'uom',
  'unitPrice',
  'discount',
  'tax',
  'subtotal',
  'notes',
] as const;

export type PrintTableColumnKey = (typeof ALL_PRINT_TABLE_COLUMN_KEYS)[number];

export interface PrintTableColumnConfig {
  key: PrintTableColumnKey;
  label: string;
  visible: boolean;
}

export interface PrintTableConfig {
  repeatHeaderOnEveryPage: boolean;
  columns: PrintTableColumnConfig[];
}

export interface PrintSignatureColumnConfig {
  label: string;
  visible: boolean;
}

export interface PrintSignatureConfig {
  enabled: boolean;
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

export const ACCENT_COLOR_PRESETS: Array<{ hex: string; name: string }> = [
  { hex: '#22c55e', name: 'Emerald' },
  { hex: '#2E7D32', name: 'SHI Green' },
  { hex: '#017E84', name: 'Trading Teal' },
  { hex: '#0F766E', name: 'Deep Teal' },
  { hex: '#1E293B', name: 'Slate Navy' },
  { hex: '#714B67', name: 'Odoo Plum' },
];

export const TEMPLATE_DOCUMENT_TYPE_META: Record<
  TemplateDocumentType,
  {
    labelId: string;
    labelEn: string;
    shortId: string;
    shortEn: string;
    descId: string;
    descEn: string;
  }
> = {
  invoice: {
    labelId: 'Invoice Penjualan & Maklon',
    labelEn: 'Sales & Maklon Invoice',
    shortId: 'Invoice Penjualan',
    shortEn: 'Sales Invoice',
    descId: 'Faktur Penjualan Trading, Invoice Jasa Maklon SHI, & Nota Kredit',
    descEn: 'Trading Sales Invoice, SHI Maklon Service Invoice & Credit Note',
  },
  vendor_bill: {
    labelId: 'Vendor Bill / Tagihan Pemasok',
    labelEn: 'Vendor Bill',
    shortId: 'Vendor Bill',
    shortEn: 'Vendor Bill',
    descId: 'Tagihan supplier dari Purchase Order Trading',
    descEn: 'Supplier bill generated from Trading Purchase Orders',
  },
  sales_order: {
    labelId: 'Sales Order / Quotation',
    labelEn: 'Sales Order / Quotation',
    shortId: 'Sales Order (SO)',
    shortEn: 'Sales Order (SO)',
    descId: 'Penawaran harga dan pesanan penjualan pelanggan atau maklon',
    descEn: 'Sales quotation and confirmed customer/maklon order',
  },
  purchase_order: {
    labelId: 'Purchase Order (PO)',
    labelEn: 'Purchase Order (PO)',
    shortId: 'Purchase Order (PO)',
    shortEn: 'Purchase Order (PO)',
    descId: 'Pesanan pembelian bahan baku, kemasan, atau produk jadi ke vendor',
    descEn: 'Supplier purchase order for raw materials, packaging, or goods',
  },
  customer_do: {
    labelId: 'Surat Jalan / Delivery (Customer DO)',
    labelEn: 'Customer Delivery Order',
    shortId: 'Surat Jalan / Delivery',
    shortEn: 'Surat Jalan / Delivery',
    descId: 'Surat Jalan Trading ke customer (harga, diskon & pajak tersembunyi default)',
    descEn: 'Trading delivery note to customer (prices/discount/tax hidden by default)',
  },
  internal_do: {
    labelId: 'Laporan Pengiriman Gudang (Internal DO)',
    labelEn: 'Internal Warehouse DO',
    shortId: 'Laporan Pengiriman Gudang',
    shortEn: 'Warehouse Issue DO',
    descId: 'Dokumen pengeluaran stok fisik gudang FG PT SHI',
    descEn: 'Physical stock issue document for PT SHI FG warehouse',
  },
  delivery_instruction: {
    labelId: 'Delivery Instruction (DI)',
    labelEn: 'Delivery Instruction',
    shortId: 'Delivery Instruction (DI)',
    shortEn: 'Delivery Instruction (DI)',
    descId: 'Instruksi rilis barang jadi dari Sales/Trading ke gudang SHI',
    descEn: 'Finished goods dispatch instruction to PT SHI warehouse',
  },
  payment_receipt: {
    labelId: 'Tanda Terima / Kwitansi Pembayaran',
    labelEn: 'Payment Receipt / Voucher',
    shortId: 'Tanda Terima / Kwitansi',
    shortEn: 'Payment Receipt',
    descId: 'Bukti tanda terima pembayaran masuk atau keluar resmi perusahaan',
    descEn: 'Official inbound or outbound payment receipt document',
  },
  shipping_label: {
    labelId: 'Label Alamat Pengiriman (100×100 mm)',
    labelEn: 'Shipping Label (100×100 mm)',
    shortId: 'Label Alamat 100×100 mm',
    shortEn: 'Shipping Label 100×100',
    descId: 'Stiker label alamat pengiriman paket/karton ukuran 100mm × 100mm',
    descEn: 'Compact 100mm × 100mm parcel/carton shipping address sticker',
  },
};

const DELIVERY_DOC_TYPES = new Set<TemplateDocumentType>([
  'customer_do',
  'internal_do',
  'delivery_instruction',
  'shipping_label',
]);

const FINANCE_BANK_DEFAULT_TYPES = new Set<TemplateDocumentType>([
  'invoice',
  'vendor_bill',
  'payment_receipt',
]);

const STANDARD_12_COLUMNS_BASE: Record<PrintTableColumnKey, { label: string }> = {
  no: { label: 'No' },
  sku: { label: 'Kode SKU' },
  description: { label: 'Nama Produk / Deskripsi' },
  batchNumber: { label: 'No. Batch' },
  expiredDate: { label: 'Exp. Date' },
  qty: { label: 'Qty' },
  uom: { label: 'Satuan' },
  unitPrice: { label: 'Harga Satuan' },
  discount: { label: 'Diskon' },
  tax: { label: 'Pajak' },
  subtotal: { label: 'Subtotal' },
  notes: { label: 'Keterangan' },
};

const DELIVERY_VISIBLE_KEYS = new Set<PrintTableColumnKey>([
  'no',
  'sku',
  'description',
  'batchNumber',
  'expiredDate',
  'qty',
  'uom',
  'notes',
]);

const COMMERCIAL_VISIBLE_KEYS = new Set<PrintTableColumnKey>([
  'no',
  'sku',
  'description',
  'qty',
  'uom',
  'unitPrice',
  'discount',
  'tax',
  'subtotal',
]);

const LEGACY_COLUMN_KEY_ALIASES: Record<string, PrintTableColumnKey> = {
  product: 'description',
  batch: 'batchNumber',
  prefBatch: 'batchNumber',
  expiry: 'expiredDate',
  qtyInstructed: 'qty',
  qtyFulfilled: 'notes',
  planned: 'qty',
  actual: 'notes',
  location: 'notes',
};

export function buildDefaultTypography(): PrintTypographyConfig {
  return {
    titleFontSize: 13,
    bodyFontSize: 8.5,
    tableFontSize: 8,
    footerFontSize: 7.5,
    titleStyle: { bold: true, italic: false, underline: false, align: 'right' },
    detailsStyle: { bold: false, italic: false, underline: false, align: 'left' },
    notesStyle: { bold: false, italic: false, underline: false, align: 'left' },
    footerStyle: { bold: false, italic: true, underline: false, align: 'left' },
    signatureStyle: { bold: true, italic: false, underline: false, align: 'center' },
  };
}

export function buildDefaultColumnsForDocType(
  documentType: TemplateDocumentType
): PrintTableColumnConfig[] {
  const isDelivery = DELIVERY_DOC_TYPES.has(documentType);
  const visibleSet = isDelivery ? DELIVERY_VISIBLE_KEYS : COMMERCIAL_VISIBLE_KEYS;
  return ALL_PRINT_TABLE_COLUMN_KEYS.map((key) => ({
    key,
    label: STANDARD_12_COLUMNS_BASE[key].label,
    visible: visibleSet.has(key),
  }));
}

const DEFAULT_SIGNATURES_BY_DOC: Record<
  TemplateDocumentType,
  { enabled: boolean; columns: PrintSignatureColumnConfig[] }
> = {
  sales_order: {
    enabled: true,
    columns: [
      { label: 'Disetujui Oleh (Sales / Manajemen)', visible: true },
      { label: 'Persetujuan Pelanggan', visible: true },
    ],
  },
  purchase_order: {
    enabled: true,
    columns: [
      { label: 'Dibuat Oleh (Purchasing)', visible: true },
      { label: 'Disetujui (Manajemen)', visible: true },
      { label: 'Konfirmasi Supplier', visible: true },
    ],
  },
  delivery_instruction: {
    enabled: true,
    columns: [
      { label: 'Diterbitkan Oleh (Sales / PPIC)', visible: true },
      { label: 'Diterima Oleh (Gudang FG SHI)', visible: true },
    ],
  },
  internal_do: {
    enabled: true,
    columns: [
      { label: 'Picker / Admin Gudang FG', visible: true },
      { label: 'Kepala Gudang SHI', visible: true },
      { label: 'Serah Terima / Ekspedisi', visible: true },
    ],
  },
  customer_do: {
    enabled: true,
    columns: [
      { label: 'Pengirim', visible: true },
      { label: 'Pengemudi / Ekspedisi', visible: true },
      { label: 'Penerima (Customer)', visible: true },
    ],
  },
  invoice: {
    enabled: true,
    columns: [
      { label: 'Hormat Kami (Finance)', visible: true },
      { label: 'Penerima / Pelanggan', visible: true },
    ],
  },
  vendor_bill: {
    enabled: true,
    columns: [
      { label: 'Dibuat Oleh (Purchasing / Admin)', visible: true },
      { label: 'Disetujui (Finance)', visible: true },
    ],
  },
  payment_receipt: {
    enabled: true,
    columns: [
      { label: 'Diterima / Dibayarkan Oleh', visible: true },
      { label: 'Kasir / Finance', visible: true },
    ],
  },
  shipping_label: {
    enabled: false,
    columns: [
      { label: 'Petugas Packing', visible: false },
      { label: 'Kurir / Ekspedisi', visible: false },
    ],
  },
};

export function isValidTemplateDocumentType(raw: string): raw is TemplateDocumentType {
  return VALID_TEMPLATE_DOCUMENT_TYPES.includes(raw as TemplateDocumentType);
}

export function isDeliveryTemplateType(documentType: TemplateDocumentType): boolean {
  return DELIVERY_DOC_TYPES.has(documentType);
}

export function buildDefaultDocumentPrintTemplate(
  companyId: number,
  documentType: TemplateDocumentType
): DocumentPrintTemplateConfig {
  const isDelivery = DELIVERY_DOC_TYPES.has(documentType);
  const isFinance = FINANCE_BANK_DEFAULT_TYPES.has(documentType);
  const isShippingLabel = documentType === 'shipping_label';
  const sigSpec = DEFAULT_SIGNATURES_BY_DOC[documentType];

  const defaultCustomNotes = isShippingLabel
    ? 'Barang mudah pecah / simpan di tempat sejuk dan kering.'
    : isDelivery
      ? 'Harap periksa kesesuaian jumlah dan nomor batch saat barang diterima.'
      : '';

  return {
    companyId,
    documentType,
    name: 'Default',
    isDefault: true,
    isActive: true,
    paperSize: isShippingLabel ? 'Label_100x100' : 'A4',
    orientation: 'portrait',
    marginTopMm: isShippingLabel ? 5 : 14,
    marginRightMm: isShippingLabel ? 5 : 14,
    marginBottomMm: isShippingLabel ? 5 : 18,
    marginLeftMm: isShippingLabel ? 5 : 14,
    headerConfig: {
      showLogo: true,
      showLegalName: true,
      showAddress: true,
      showPhone: true,
      showEmail: true,
      showNpwp: true,
      showBpom: true,
      showQrCode: true,
      showExpeditionInfo: isDelivery,
      defaultCourierName: '',
      defaultVehiclePlate: '',
      defaultDriverName: '',
      accentColor: '',
      typography: buildDefaultTypography(),
    },
    footerConfig: {
      showBankAccount: isFinance,
      showPaymentDueDate: isFinance,
      bankNameOverride: '',
      bankAccountNumberOverride: '',
      bankAccountHolderOverride: '',
      showTotalKoli: isDelivery,
      defaultTotalKoli: 0,
      koliUnitLabel: 'Koli / Karton',
      customNotes: defaultCustomNotes,
      showPageNumber: !isShippingLabel,
    },
    tableConfig: {
      repeatHeaderOnEveryPage: true,
      columns: buildDefaultColumnsForDocType(documentType),
    },
    signatureConfig: {
      enabled: sigSpec.enabled,
      columns: sigSpec.columns.map((s) => ({ ...s })),
    },
    updatedAt: null,
  };
}

function clampMarginMm(val: unknown, fallback: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(2, Math.min(40, Math.round(num)));
}

function clampFontSizePt(val: unknown, fallback: number, min: number, max: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num * 2) / 2));
}

function parseBoolean(val: unknown, fallback: boolean): boolean {
  if (typeof val === 'boolean') return val;
  return fallback;
}

function normalizeHexColor(val: unknown, fallback: string): string {
  if (typeof val !== 'string') return fallback;
  const trimmed = val.trim();
  if (!trimmed) return '';
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed;
  return fallback;
}

function normalizeTextStyle(
  raw: unknown,
  fallback: PrintTextBlockStyle
): PrintTextBlockStyle {
  const rec = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const alignRaw = rec.align;
  const align: TextAlignOption =
    alignRaw === 'left' || alignRaw === 'center' || alignRaw === 'right'
      ? alignRaw
      : fallback.align;
  return {
    bold: parseBoolean(rec.bold, fallback.bold),
    italic: parseBoolean(rec.italic, fallback.italic),
    underline: parseBoolean(rec.underline, fallback.underline),
    align,
  };
}

function normalizeTypography(
  raw: unknown,
  fallback: PrintTypographyConfig
): PrintTypographyConfig {
  const rec = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    titleFontSize: clampFontSizePt(rec.titleFontSize, fallback.titleFontSize, 9, 24),
    bodyFontSize: clampFontSizePt(rec.bodyFontSize, fallback.bodyFontSize, 6.5, 14),
    tableFontSize: clampFontSizePt(rec.tableFontSize, fallback.tableFontSize, 6, 12),
    footerFontSize: clampFontSizePt(rec.footerFontSize, fallback.footerFontSize, 6, 12),
    titleStyle: normalizeTextStyle(rec.titleStyle, fallback.titleStyle),
    detailsStyle: normalizeTextStyle(rec.detailsStyle, fallback.detailsStyle),
    notesStyle: normalizeTextStyle(rec.notesStyle, fallback.notesStyle),
    footerStyle: normalizeTextStyle(rec.footerStyle, fallback.footerStyle),
    signatureStyle: normalizeTextStyle(rec.signatureStyle, fallback.signatureStyle),
  };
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
    showQrCode: parseBoolean(rawHeader.showQrCode, def.headerConfig.showQrCode),
    showExpeditionInfo: parseBoolean(
      rawHeader.showExpeditionInfo,
      def.headerConfig.showExpeditionInfo
    ),
    defaultCourierName:
      typeof rawHeader.defaultCourierName === 'string'
        ? rawHeader.defaultCourierName.trim().slice(0, 100)
        : def.headerConfig.defaultCourierName,
    defaultVehiclePlate:
      typeof rawHeader.defaultVehiclePlate === 'string'
        ? rawHeader.defaultVehiclePlate.trim().slice(0, 40)
        : def.headerConfig.defaultVehiclePlate,
    defaultDriverName:
      typeof rawHeader.defaultDriverName === 'string'
        ? rawHeader.defaultDriverName.trim().slice(0, 100)
        : def.headerConfig.defaultDriverName,
    accentColor: normalizeHexColor(rawHeader.accentColor, def.headerConfig.accentColor),
    typography: normalizeTypography(rawHeader.typography, def.headerConfig.typography),
  };

  const rawFooter =
    raw.footerConfig && typeof raw.footerConfig === 'object'
      ? (raw.footerConfig as Record<string, unknown>)
      : {};
  const rawKoliCount = Number(rawFooter.defaultTotalKoli);
  const footerConfig: PrintFooterConfig = {
    showBankAccount: parseBoolean(rawFooter.showBankAccount, def.footerConfig.showBankAccount),
    showPaymentDueDate: parseBoolean(
      rawFooter.showPaymentDueDate,
      def.footerConfig.showPaymentDueDate
    ),
    bankNameOverride:
      typeof rawFooter.bankNameOverride === 'string'
        ? rawFooter.bankNameOverride.trim().slice(0, 80)
        : def.footerConfig.bankNameOverride,
    bankAccountNumberOverride:
      typeof rawFooter.bankAccountNumberOverride === 'string'
        ? rawFooter.bankAccountNumberOverride.trim().slice(0, 80)
        : def.footerConfig.bankAccountNumberOverride,
    bankAccountHolderOverride:
      typeof rawFooter.bankAccountHolderOverride === 'string'
        ? rawFooter.bankAccountHolderOverride.trim().slice(0, 120)
        : def.footerConfig.bankAccountHolderOverride,
    showTotalKoli: parseBoolean(rawFooter.showTotalKoli, def.footerConfig.showTotalKoli),
    defaultTotalKoli:
      Number.isFinite(rawKoliCount) && rawKoliCount >= 0
        ? Math.min(99999, Math.round(rawKoliCount))
        : def.footerConfig.defaultTotalKoli,
    koliUnitLabel:
      typeof rawFooter.koliUnitLabel === 'string' && rawFooter.koliUnitLabel.trim()
        ? rawFooter.koliUnitLabel.trim().slice(0, 40)
        : def.footerConfig.koliUnitLabel,
    customNotes:
      typeof rawFooter.customNotes === 'string'
        ? rawFooter.customNotes.slice(0, 1500)
        : def.footerConfig.customNotes,
    showPageNumber: parseBoolean(rawFooter.showPageNumber, def.footerConfig.showPageNumber),
  };

  const rawTable =
    raw.tableConfig && typeof raw.tableConfig === 'object'
      ? (raw.tableConfig as Record<string, unknown>)
      : {};
  const rawTableCols = Array.isArray(rawTable.columns) ? rawTable.columns : [];
  const tableColMap = new Map<
    PrintTableColumnKey,
    { label?: string; visible?: boolean; order?: number }
  >();
  rawTableCols.forEach((item, idx) => {
    if (item && typeof item === 'object') {
      const rec = item as Record<string, unknown>;
      const rawKey = typeof rec.key === 'string' ? rec.key.trim() : '';
      if (!rawKey) return;
      const mappedKey = (
        ALL_PRINT_TABLE_COLUMN_KEYS.includes(rawKey as PrintTableColumnKey)
          ? rawKey
          : LEGACY_COLUMN_KEY_ALIASES[rawKey]
      ) as PrintTableColumnKey | undefined;
      if (!mappedKey) return;

      // Avoid overwriting primary column key with secondary alias (e.g. qtyFulfilled -> notes)
      if (!tableColMap.has(mappedKey) || rawKey === mappedKey) {
        tableColMap.set(mappedKey, {
          label:
            typeof rec.label === 'string' && rec.label.trim()
              ? rec.label.trim().slice(0, 60)
              : undefined,
          visible: typeof rec.visible === 'boolean' ? rec.visible : undefined,
          order: idx,
        });
      }
    }
  });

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

  const anyVisibleSig = sigColumns.some((s) => s.visible);
  const sigEnabled = parseBoolean(rawSig.enabled, anyVisibleSig && def.signatureConfig.enabled);

  return {
    id: raw.id,
    companyId,
    documentType,
    name:
      typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 60) : 'Default',
    isDefault: parseBoolean(raw.isDefault, true),
    isActive: parseBoolean(raw.isActive, true),
    paperSize: VALID_PAPER_SIZES.includes(raw.paperSize as TemplatePaperSize)
      ? (raw.paperSize as TemplatePaperSize)
      : def.paperSize,
    orientation: VALID_ORIENTATIONS.includes(raw.orientation as TemplateOrientation)
      ? (raw.orientation as TemplateOrientation)
      : def.orientation,
    marginTopMm: clampMarginMm(raw.marginTopMm, def.marginTopMm),
    marginRightMm: clampMarginMm(raw.marginRightMm, def.marginRightMm),
    marginBottomMm: clampMarginMm(raw.marginBottomMm, def.marginBottomMm),
    marginLeftMm: clampMarginMm(raw.marginLeftMm, def.marginLeftMm),
    headerConfig,
    footerConfig,
    tableConfig: {
      repeatHeaderOnEveryPage: parseBoolean(
        rawTable.repeatHeaderOnEveryPage,
        def.tableConfig.repeatHeaderOnEveryPage
      ),
      columns,
    },
    signatureConfig: {
      enabled: sigEnabled,
      columns: sigColumns,
    },
    updatedAt: raw.updatedAt ? new Date(raw.updatedAt).toISOString() : null,
  };
}
