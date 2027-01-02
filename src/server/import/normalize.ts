// ============================================================================
// PURE IMPORT VALIDATION, NORMALIZATION & CSV PARSING HELPERS
// Zero DB / Express / ExcelJS imports so this module is fast & unit-testable.
// ============================================================================

import { validateBatchLotFormat } from '../../db/erp';

export const IMPORT_BATCH_SIZE = 500;
export const IMPORT_MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
export const IMPORT_MAX_TOTAL_ROWS = 50_000;

export type ImportEntityType = 'partners' | 'products' | 'boms';
export type ImportNumberFormat = 'id-ID' | 'en-US';

export interface ImportRowIssue {
  row: number;
  externalId: string;
  field: string;
  code: string;
  message: string;
}

export interface NormalizedPartnerImportRow {
  rowNumber: number;
  externalId: string;
  name: string;
  partnerType: 'client' | 'supplier' | 'both' | 'trading_company' | 'customer';
  phone: string | null;
  email: string | null;
  city: string | null;
  address: string | null;
  npwp: string | null;
  bpomRegPrefix: string | null;
  notes: string | null;
  isShared: boolean;
}

export interface NormalizedProductImportRow {
  rowNumber: number;
  externalId: string;
  sku: string;
  name: string;
  category: 'finished_good' | 'raw_material' | 'packaging';
  ownership: 'factory' | 'client_consigned' | 'trading_owned';
  ownerPartnerExternalId: string | null;
  uom: string;
  unitCost: number;
  salePrice: number;
  minStock: number;
  productType: 'goods' | 'service' | 'combo';
  requiresLot: boolean;
  shelfLifeDays: number | null;
  trackInventory: boolean;
  canSell: boolean;
  canPurchase: boolean;
  salesTaxRate: number;
  purchaseTaxRate: number;
  barcode: string | null;
  tags: string | null;
  internalNotes: string | null;
  isShared: boolean;
  roundedCost?: {
    from: number;
    to: number;
    largeRounding: boolean;
  } | null;
}

export interface RowValidationResult<T> {
  ok: boolean;
  data?: T;
  issues: ImportRowIssue[];
  warnings?: string[];
}

export const PARTNER_TEMPLATE_HEADERS = [
  'external_id',
  'name',
  'partner_type',
  'phone',
  'email',
  'city',
  'address',
  'npwp',
  'bpom_reg_prefix',
  'notes',
] as const;

export const PRODUCT_TEMPLATE_HEADERS = [
  'external_id',
  'sku',
  'name',
  'product_type',
  'category',
  'ownership',
  'owner_partner_external_id',
  'uom',
  'sale_price',
  'unit_cost',
  'currency',
  'min_stock',
  'requires_lot',
  'shelf_life_days',
  'can_sell',
  'can_purchase',
  'sales_tax_rate',
  'purchase_tax_rate',
  'barcode',
  'tags',
  'internal_notes',
] as const;

export const BOM_TEMPLATE_HEADERS = [
  'id',
  'product_tmpl_id',
  'product_qty',
  'product_uom_id',
  'type',
  'dosage_form',
  'bpom_status',
  'bom_line_ids/product_id',
  'bom_line_ids/product_qty',
  'bom_line_ids/product_uom_id',
] as const;

export const BOM_DOSAGE_FORM_OPTIONS = [
  'Kapsul',
  'Sirup',
  'Teh Celup',
  'Serbuk Instan',
  'Minyak Balur',
] as const;
export type BomDosageFormOption = (typeof BOM_DOSAGE_FORM_OPTIONS)[number];

export const BOM_BPOM_STATUS_OPTIONS = [
  'Draft R&D',
  'Uji Stabilitas',
  'Terdaftar',
] as const;
export type BomBpomStatusOption = (typeof BOM_BPOM_STATUS_OPTIONS)[number];
export const BOM_DEFAULT_BPOM_STATUS: BomBpomStatusOption = 'Draft R&D';
export const BOM_DEFAULT_DOSAGE_FORM: BomDosageFormOption = 'Kapsul';

// ----------------------------------------------------------------------------
// Formula injection guard (Decision #6)
// - Rejects leading =, +, -, @, tab, CR on text fields.
// - Exception ONLY for `phone`: allows /^\+\d{6,15}$/
// - Numeric columns validate numbers separately (allowing negative numbers).
// ----------------------------------------------------------------------------
const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;
const PHONE_PLUS_ALLOWED_RE = /^\+\d{6,15}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function checkTextFormulaInjection(
  raw: string,
  options?: { isPhone?: boolean }
): { ok: true } | { ok: false; reason: string } {
  if (!raw) return { ok: true };
  if (FORMULA_PREFIX_RE.test(raw)) {
    if (options?.isPhone && PHONE_PLUS_ALLOWED_RE.test(raw)) {
      return { ok: true };
    }
    if (options?.isPhone && raw.startsWith('+')) {
      return {
        ok: false,
        reason:
          'Nomor telepon berawalan "+" wajib berformat + diikuti 6-15 digit angka tanpa spasi/tanda lain.',
      };
    }
    return {
      ok: false,
      reason: 'Nilai tidak boleh diawali karakter formula (=, +, -, @, tab, atau baris baru).',
    };
  }
  return { ok: true };
}

export function cleanCellString(raw: unknown): string {
  if (raw === null || raw === undefined) return '';
  if (typeof raw === 'number' && Number.isFinite(raw)) return String(raw);
  if (typeof raw === 'boolean') return raw ? 'true' : 'false';
  return String(raw).trim();
}

export function validateForeignCurrencyRejected(raw: unknown): string | null {
  const s = cleanCellString(raw).toUpperCase();
  if (!s) return null; // Default IDR
  if (s === 'IDR' || s === 'RP' || s === 'RP.' || s === 'RUPIAH') return null;
  return `Mata uang "${s}" ditolak. Hanya IDR yang didukung saat impor.`;
}

// ----------------------------------------------------------------------------
// UoM & Product Category Normalization Dictionaries (Decision #2)
// Strict lookup: unrecognized values return null (ERROR in preview, never guessed).
// ----------------------------------------------------------------------------
export const UOM_MAP: Record<string, string> = {
  unit: 'pcs',
  units: 'pcs',
  'unit(s)': 'pcs',
  pcs: 'pcs',
  pc: 'pcs',
  piece: 'pcs',
  pieces: 'pcs',
  buah: 'pcs',
  ea: 'pcs',
  each: 'pcs',
  kg: 'kg',
  kgs: 'kg',
  kilogram: 'kg',
  kilograms: 'kg',
  kilo: 'kg',
  g: 'gram',
  gr: 'gram',
  gm: 'gram',
  gram: 'gram',
  grams: 'gram',
  mg: 'mg',
  milligram: 'mg',
  miligram: 'mg',
  l: 'liter',
  lt: 'liter',
  ltr: 'liter',
  liter: 'liter',
  litre: 'liter',
  liters: 'liter',
  litres: 'liter',
  ml: 'ml',
  milliliter: 'ml',
  mililiter: 'ml',
  box: 'box',
  boxes: 'box',
  dus: 'box',
  kotak: 'box',
  carton: 'karton',
  karton: 'karton',
  ctn: 'karton',
  bottle: 'botol',
  bottles: 'botol',
  botol: 'botol',
  btl: 'botol',
  sachet: 'sachet',
  sac: 'sachet',
  pack: 'pack',
  packs: 'pack',
  pak: 'pack',
  set: 'set',
  sets: 'set',
  roll: 'roll',
  rolls: 'roll',
  rol: 'roll',
  strip: 'strip',
  strips: 'strip',
  blister: 'blister',
  kapsul: 'kapsul',
  capsule: 'kapsul',
  capsules: 'kapsul',
  tablet: 'tablet',
  tablets: 'tablet',
  tab: 'tablet',
  jar: 'jar',
  jars: 'jar',
  pouch: 'pouch',
  drum: 'drum',
  zak: 'zak',
  sak: 'zak',
  bag: 'bag',
  bags: 'bag',
  meter: 'meter',
  meters: 'meter',
  m: 'meter',
  hour: 'jam',
  hours: 'jam',
  jam: 'jam',
  hr: 'jam',
  hrs: 'jam',
  service: 'jasa',
  jasa: 'jasa',
};

export function normalizeImportUom(raw: unknown): string | null {
  const s = cleanCellString(raw);
  if (!s) return null;
  return UOM_MAP[s.toLowerCase()] ?? null;
}

const CATEGORY_MAP: Record<string, 'finished_good' | 'raw_material' | 'packaging'> = {
  finished_good: 'finished_good',
  finished_goods: 'finished_good',
  'finished good': 'finished_good',
  'finished goods': 'finished_good',
  fg: 'finished_good',
  'barang jadi': 'finished_good',
  'produk jadi': 'finished_good',
  saleable: 'finished_good',
  raw_material: 'raw_material',
  raw_materials: 'raw_material',
  'raw material': 'raw_material',
  'raw materials': 'raw_material',
  rm: 'raw_material',
  'bahan baku': 'raw_material',
  'bahan utama': 'raw_material',
  'bahan aktif': 'raw_material',
  'bahan penolong': 'raw_material',
  ekstrak: 'raw_material',
  packaging: 'packaging',
  pkg: 'packaging',
  kemasan: 'packaging',
  'bahan kemas': 'packaging',
  'packaging material': 'packaging',
};

export function normalizeImportProductCategory(
  raw: unknown
): 'finished_good' | 'raw_material' | 'packaging' | null {
  const s = cleanCellString(raw).toLowerCase().replace(/\s+/g, ' ');
  if (!s) return null;
  // Support Odoo hierarchical paths like "All / Bahan Baku / Bahan Kemas" (last segment first)
  const parts = s
    .split('/')
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  for (let i = parts.length - 1; i >= 0; i--) {
    if (CATEGORY_MAP[parts[i]]) return CATEGORY_MAP[parts[i]];
  }
  if (CATEGORY_MAP[s]) return CATEGORY_MAP[s];
  return null;
}

const PARTNER_TYPE_MAP: Record<string, NormalizedPartnerImportRow['partnerType']> = {
  client: 'client',
  klien: 'client',
  'klien maklon': 'client',
  supplier: 'supplier',
  vendor: 'supplier',
  pemasok: 'supplier',
  both: 'both',
  keduanya: 'both',
  'client_and_supplier': 'both',
  trading_company: 'trading_company',
  trading: 'trading_company',
  customer: 'customer',
  pelanggan: 'customer',
};

const OWNERSHIP_MAP: Record<string, NormalizedProductImportRow['ownership']> = {
  factory: 'factory',
  shi_owned: 'factory',
  pabrik: 'factory',
  shi: 'factory',
  client_consigned: 'client_consigned',
  customer_owned: 'client_consigned',
  consigned: 'client_consigned',
  titipan: 'client_consigned',
  'titipan klien': 'client_consigned',
  trading_owned: 'trading_owned',
  trading: 'trading_owned',
};

const PRODUCT_TYPE_MAP: Record<string, NormalizedProductImportRow['productType']> = {
  goods: 'goods',
  product: 'goods',
  consu: 'goods',
  consumable: 'goods',
  storable: 'goods',
  'storable product': 'goods',
  barang: 'goods',
  service: 'service',
  jasa: 'service',
  combo: 'combo',
};

export function cleanFloatNoise(num: number): number {
  if (!Number.isFinite(num)) return num;
  return Number.parseFloat(num.toPrecision(12));
}

// ----------------------------------------------------------------------------
// Number / Boolean / Date / Lot helpers
// ----------------------------------------------------------------------------
export function parseImportNumber(
  raw: unknown,
  numberFormat: ImportNumberFormat = 'en-US'
): { ok: true; value: number } | { ok: false; reason: string } {
  if (typeof raw === 'number') {
    return Number.isFinite(raw)
      ? { ok: true, value: raw }
      : { ok: false, reason: 'Angka tidak valid.' };
  }
  const s = cleanCellString(raw);
  if (!s) return { ok: true, value: 0 };
  if (/^[=@\t\r]/.test(s)) {
    return { ok: false, reason: 'Nilai numerik tidak boleh diawali karakter formula.' };
  }
  let normalized = s.replace(/\s+/g, '');
  if (numberFormat === 'id-ID') {
    // 1.250.000,50 -> 1250000.50
    normalized = normalized.replace(/\./g, '').replace(',', '.');
  } else {
    // 1,250,000.50 -> 1250000.50
    normalized = normalized.replace(/,/g, '');
  }
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) {
    return { ok: false, reason: `Format angka "${s}" tidak valid untuk format ${numberFormat}.` };
  }
  const num = Number(normalized);
  if (!Number.isFinite(num)) return { ok: false, reason: `Angka "${s}" di luar jangkauan.` };
  return { ok: true, value: num };
}

export function parseImportBoolean(
  raw: unknown,
  defaultValue: boolean
): { ok: true; value: boolean } | { ok: false; reason: string } {
  if (typeof raw === 'boolean') return { ok: true, value: raw };
  const s = cleanCellString(raw).toLowerCase();
  if (!s) return { ok: true, value: defaultValue };
  if (['true', '1', 'yes', 'y', 'ya'].includes(s)) return { ok: true, value: true };
  if (['false', '0', 'no', 'n', 'tidak'].includes(s)) return { ok: true, value: false };
  return { ok: false, reason: `Nilai boolean "${s}" tidak valid (gunakan true/false atau 1/0).` };
}

export function isValidIsoCalendarDate(dateStr: string): boolean {
  if (!ISO_DATE_RE.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

// Reuses the existing ERP lot format validator (Decision #9)
export function validateImportLotNumber(raw: unknown, required: boolean): string {
  return validateBatchLotFormat(cleanCellString(raw), { required, label: 'Nomor Lot' });
}

// Decision #9: products with requires_lot = true MUST provide expiry_date on opening stock
export function validateOpeningLotExpiryDate(
  raw: unknown,
  requiresLot: boolean
): { ok: true; value: string | null } | { ok: false; reason: string } {
  const s = cleanCellString(raw);
  if (!s) {
    if (requiresLot) {
      return {
        ok: false,
        reason: 'Tanggal kedaluwarsa (expiry_date) wajib diisi untuk produk dengan pelacakan lot.',
      };
    }
    return { ok: true, value: null };
  }
  if (!isValidIsoCalendarDate(s)) {
    return {
      ok: false,
      reason: `Format expiry_date "${s}" tidak valid (gunakan YYYY-MM-DD).`,
    };
  }
  return { ok: true, value: s };
}

// ----------------------------------------------------------------------------
// Pure-TS CSV Parser (RFC 4180, supports ',' or ';', strips UTF-8 BOM)
// ----------------------------------------------------------------------------
export function detectCsvDelimiter(firstLine: string): ',' | ';' {
  let commas = 0;
  let semis = 0;
  let inQuotes = false;
  for (let i = 0; i < firstLine.length; i++) {
    const ch = firstLine[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (!inQuotes) {
      if (ch === ',') commas++;
      else if (ch === ';') semis++;
    }
  }
  return semis > commas ? ';' : ',';
}

export function parseCsvText(rawText: string): {
  headers: string[];
  rows: Array<Record<string, string>>;
} {
  const text = rawText.replace(/^\uFEFF/, '');
  if (!text.trim()) return { headers: [], rows: [] };

  const firstNewline = text.search(/\r?\n/);
  const firstLine = firstNewline === -1 ? text : text.slice(0, firstNewline);
  const delimiter = detectCsvDelimiter(firstLine);

  const matrix: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      row.push(cell);
      cell = '';
      if (row.some((c) => c.trim() !== '')) matrix.push(row);
      row = [];
    } else if (ch === '\n') {
      row.push(cell);
      cell = '';
      if (row.some((c) => c.trim() !== '')) matrix.push(row);
      row = [];
    } else {
      cell += ch;
    }
  }

  row.push(cell);
  if (row.some((c) => c.trim() !== '')) matrix.push(row);

  if (matrix.length === 0) return { headers: [], rows: [] };

  const rawHeaders = matrix[0].map((h) => h.trim());
  const seenNormalizedHeaders = new Set<string>();
  const keepCol: boolean[] = rawHeaders.map((h) => {
    if (!h) return false;
    // Duplicate headers (e.g. Odoo "id","id"): keep FIRST occurrence, ignore subsequent duplicates.
    const norm = normalizeHeaderKey(h);
    if (!norm || seenNormalizedHeaders.has(norm)) return false;
    seenNormalizedHeaders.add(norm);
    return true;
  });
  const headers = rawHeaders.filter((_, idx) => keepCol[idx]);

  const rows: Array<Record<string, string>> = [];
  for (let r = 1; r < matrix.length; r++) {
    const rec: Record<string, string> = {};
    for (let c = 0; c < rawHeaders.length; c++) {
      if (!keepCol[c]) continue;
      rec[rawHeaders[c]] = matrix[r][c] ?? '';
    }
    rows.push(rec);
  }
  return { headers, rows };
}

export function normalizeHeaderKey(raw: string): string {
  return raw
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

const PARTNER_HEADER_ALIASES = {
  external_id: ['external_id', 'id', 'externalid'],
  name: ['name', 'display_name'],
  partner_type: ['partner_type', 'partnertype', 'type'],
  phone: ['phone', 'mobile'],
  email: ['email'],
  city: ['city'],
  address: ['address', 'street'],
  npwp: ['npwp', 'vat', 'tax_id'],
  bpom_reg_prefix: ['bpom_reg_prefix', 'bpomregprefix'],
  notes: ['notes', 'comment'],
} as const;

const PRODUCT_HEADER_ALIASES = {
  external_id: ['external_id', 'id', 'externalid'],
  currency: ['currency', 'currency_code', 'currency_id'],
  sku: ['sku', 'default_code', 'internal_reference'],
  name: ['name'],
  category: ['category', 'categ_id', 'product_category'],
  ownership: ['ownership'],
  owner_partner_external_id: ['owner_partner_external_id', 'owner_partner_id'],
  uom: ['uom', 'uom_id', 'unit_of_measure'],
  unit_cost: ['unit_cost', 'cost_price', 'standard_price', 'cost'],
  sale_price: ['sale_price', 'list_price', 'sales_price'],
  min_stock: ['min_stock'],
  product_type: ['product_type', 'type'],
  requires_lot: ['requires_lot', 'tracking'],
  shelf_life_days: ['shelf_life_days', 'expiry_days', 'expiration_time'],
  can_sell: ['can_sell', 'sale_ok'],
  can_purchase: ['can_purchase', 'purchase_ok'],
  tax_rate: ['tax_rate'],
  sales_tax_rate: ['sales_tax_rate'],
  purchase_tax_rate: ['purchase_tax_rate'],
  barcode: ['barcode'],
  tags: ['tags', 'product_tags'],
  internal_notes: ['internal_notes', 'description'],
  bpom_reg_number: ['bpom_reg_number'],
} as const;

const BOM_HEADER_ALIASES = {
  external_id: ['id', 'external_id', 'externalid'],
  product_ref: ['product_tmpl_id', 'product', 'product_id'],
  qty: ['product_qty', 'quantity', 'qty', 'batch_size'],
  uom: ['product_uom_id', 'unit_of_measure', 'uom', 'uom_id'],
  type: ['type', 'bom_type'],
  dosage_form: ['dosage_form', 'dosage form', 'bentuk_sediaan', 'bentuk sediaan'],
  bpom_status: ['bpom_status', 'bpom status', 'status_bpom', 'status bpom'],
  line_product_ref: [
    'bom_line_ids/product_id',
    'components/component',
    'components/product',
    'component_id',
    'component',
  ],
  line_qty: ['bom_line_ids/product_qty', 'components/quantity', 'component_qty'],
  line_uom: ['bom_line_ids/product_uom_id', 'components/unit_of_measure', 'component_uom'],
} as const;

const KNOWN_PARTNER_HEADER_KEYS = new Set<string>(
  Object.values(PARTNER_HEADER_ALIASES).flatMap((arr) => arr.map(normalizeHeaderKey))
);
const KNOWN_PRODUCT_HEADER_KEYS = new Set<string>(
  Object.values(PRODUCT_HEADER_ALIASES).flatMap((arr) => arr.map(normalizeHeaderKey))
);
const KNOWN_BOM_HEADER_KEYS = new Set<string>(
  Object.values(BOM_HEADER_ALIASES).flatMap((arr) => arr.map(normalizeHeaderKey))
);

export function findIgnoredImportHeaders(
  entity: ImportEntityType,
  rawHeaders: string[]
): string[] {
  const known =
    entity === 'partners'
      ? KNOWN_PARTNER_HEADER_KEYS
      : entity === 'products'
        ? KNOWN_PRODUCT_HEADER_KEYS
        : KNOWN_BOM_HEADER_KEYS;
  const seen = new Set<string>();
  const ignored: string[] = [];
  for (const h of rawHeaders) {
    const trimmed = String(h || '').replace(/^\uFEFF/, '').trim();
    if (!trimmed) continue;
    const norm = normalizeHeaderKey(trimmed);
    if (!known.has(norm) && !seen.has(norm)) {
      seen.add(norm);
      ignored.push(trimmed);
    }
  }
  return ignored;
}

function getField(raw: Record<string, unknown>, aliases: readonly string[]): unknown {
  for (const key of aliases) {
    if (key in raw && raw[key] !== undefined) return raw[key];
  }
  // Normalized case-insensitive / space-underscore fallback lookup
  const normMap = new Map<string, string>();
  for (const k of Object.keys(raw)) {
    const nk = normalizeHeaderKey(k);
    if (!normMap.has(nk)) normMap.set(nk, k);
  }
  for (const key of aliases) {
    const found = normMap.get(normalizeHeaderKey(key));
    if (found !== undefined) return raw[found];
  }
  return undefined;
}

// ----------------------------------------------------------------------------
// Partner Row Validator (Decision #3, #4, #6)
// ----------------------------------------------------------------------------
export function validatePartnerImportRow(
  raw: Record<string, unknown>,
  rowNumber: number,
  options?: { shareToAllCompanies?: boolean }
): RowValidationResult<NormalizedPartnerImportRow> {
  const issues: ImportRowIssue[] = [];
  const externalId = cleanCellString(getField(raw, PARTNER_HEADER_ALIASES.external_id));

  const pushIssue = (field: string, code: string, message: string) => {
    issues.push({ row: rowNumber, externalId, field, code, message });
  };

  if (!externalId) {
    pushIssue('external_id', 'EXTERNAL_ID_REQUIRED', 'external_id wajib diisi.');
  } else if (externalId.length > 120) {
    pushIssue('external_id', 'TOO_LONG', 'external_id maksimal 120 karakter.');
  } else {
    const fc = checkTextFormulaInjection(externalId);
    if (!fc.ok) pushIssue('external_id', 'FORMULA_INJECTION', fc.reason);
  }

  const name = cleanCellString(getField(raw, PARTNER_HEADER_ALIASES.name));
  if (!name) {
    pushIssue('name', 'REQUIRED', 'Nama partner wajib diisi.');
  } else if (name.length > 200) {
    pushIssue('name', 'TOO_LONG', 'Nama partner maksimal 200 karakter.');
  } else {
    const fc = checkTextFormulaInjection(name);
    if (!fc.ok) pushIssue('name', 'FORMULA_INJECTION', fc.reason);
  }

  const rawPartnerType = cleanCellString(getField(raw, PARTNER_HEADER_ALIASES.partner_type));
  let partnerType: NormalizedPartnerImportRow['partnerType'] = 'client';
  if (!rawPartnerType) {
    pushIssue(
      'partner_type',
      'REQUIRED',
      'partner_type wajib diisi (client, supplier, both, customer, trading_company).'
    );
  } else {
    const mapped = PARTNER_TYPE_MAP[rawPartnerType.toLowerCase()];
    if (!mapped) {
      pushIssue(
        'partner_type',
        'INVALID_ENUM',
        `partner_type "${rawPartnerType}" tidak valid (gunakan client/supplier/both/customer/trading_company).`
      );
    } else {
      partnerType = mapped;
    }
  }

  const phone = cleanCellString(getField(raw, PARTNER_HEADER_ALIASES.phone));
  if (phone) {
    if (phone.length > 40) {
      pushIssue('phone', 'TOO_LONG', 'Nomor telepon maksimal 40 karakter.');
    } else {
      const fc = checkTextFormulaInjection(phone, { isPhone: true });
      if (!fc.ok) pushIssue('phone', 'FORMULA_INJECTION', fc.reason);
    }
  }

  const email = cleanCellString(getField(raw, PARTNER_HEADER_ALIASES.email));
  if (email) {
    if (email.length > 160) {
      pushIssue('email', 'TOO_LONG', 'Email maksimal 160 karakter.');
    } else {
      const fc = checkTextFormulaInjection(email);
      if (!fc.ok) pushIssue('email', 'FORMULA_INJECTION', fc.reason);
      else if (!EMAIL_RE.test(email)) {
        pushIssue('email', 'INVALID_FORMAT', `Format email "${email}" tidak valid.`);
      }
    }
  }

  const checkOptionalText = (
    field: string,
    aliases: readonly string[],
    maxLen: number
  ): string | null => {
    const val = cleanCellString(getField(raw, aliases));
    if (!val) return null;
    if (val.length > maxLen) {
      pushIssue(field, 'TOO_LONG', `${field} maksimal ${maxLen} karakter.`);
      return null;
    }
    const fc = checkTextFormulaInjection(val);
    if (!fc.ok) {
      pushIssue(field, 'FORMULA_INJECTION', fc.reason);
      return null;
    }
    return val;
  };

  const city = checkOptionalText('city', PARTNER_HEADER_ALIASES.city, 100);
  const address = checkOptionalText('address', PARTNER_HEADER_ALIASES.address, 500);
  const npwp = checkOptionalText('npwp', PARTNER_HEADER_ALIASES.npwp, 60);
  const bpomRegPrefix = checkOptionalText(
    'bpom_reg_prefix',
    PARTNER_HEADER_ALIASES.bpom_reg_prefix,
    60
  );
  const notes = checkOptionalText('notes', PARTNER_HEADER_ALIASES.notes, 2000);

  if (issues.length > 0) {
    return { ok: false, issues };
  }

  return {
    ok: true,
    issues: [],
    data: {
      rowNumber,
      externalId,
      name,
      partnerType,
      phone: phone || null,
      email: email || null,
      city,
      address,
      npwp,
      bpomRegPrefix,
      notes,
      isShared: Boolean(options?.shareToAllCompanies),
    },
  };
}

// ----------------------------------------------------------------------------
// Product Row Validator (Decision #2-#6 + Step 2 & Step 2B Odoo compatibility)
// ----------------------------------------------------------------------------
export function validateProductImportRow(
  raw: Record<string, unknown>,
  rowNumber: number,
  options?: {
    numberFormat?: ImportNumberFormat;
    shareToAllCompanies?: boolean;
    allowEmptyExternalIdForSkuMatch?: boolean;
    roundUnitCost?: boolean;
  }
): RowValidationResult<NormalizedProductImportRow> {
  const issues: ImportRowIssue[] = [];
  const warnings: string[] = [];
  const numberFormat = options?.numberFormat || 'en-US';
  const roundUnitCost = Boolean(options?.roundUnitCost);
  const externalId = cleanCellString(getField(raw, PRODUCT_HEADER_ALIASES.external_id));

  const pushIssue = (field: string, code: string, message: string) => {
    issues.push({ row: rowNumber, externalId, field, code, message });
  };

  if (!externalId) {
    if (!options?.allowEmptyExternalIdForSkuMatch) {
      pushIssue('external_id', 'EXTERNAL_ID_REQUIRED', 'external_id wajib diisi.');
    }
  } else if (externalId.length > 120) {
    pushIssue('external_id', 'TOO_LONG', 'external_id maksimal 120 karakter.');
  } else {
    const fc = checkTextFormulaInjection(externalId);
    if (!fc.ok) pushIssue('external_id', 'FORMULA_INJECTION', fc.reason);
  }

  const currencyErr = validateForeignCurrencyRejected(
    getField(raw, PRODUCT_HEADER_ALIASES.currency)
  );
  if (currencyErr) {
    pushIssue('currency', 'CURRENCY_NOT_IDR', currencyErr);
  }

  const sku = cleanCellString(getField(raw, PRODUCT_HEADER_ALIASES.sku));
  if (!sku) {
    pushIssue('sku', 'REQUIRED', 'SKU (Internal Reference / default_code) wajib diisi.');
  } else if (sku.length > 80) {
    pushIssue('sku', 'TOO_LONG', 'SKU maksimal 80 karakter.');
  } else {
    const fc = checkTextFormulaInjection(sku);
    if (!fc.ok) pushIssue('sku', 'FORMULA_INJECTION', fc.reason);
  }

  const name = cleanCellString(getField(raw, PRODUCT_HEADER_ALIASES.name));
  if (!name) {
    pushIssue('name', 'REQUIRED', 'Nama produk wajib diisi.');
  } else if (name.length > 200) {
    pushIssue('name', 'TOO_LONG', 'Nama produk maksimal 200 karakter.');
  } else {
    const fc = checkTextFormulaInjection(name);
    if (!fc.ok) pushIssue('name', 'FORMULA_INJECTION', fc.reason);
  }

  const rawCategory = getField(raw, PRODUCT_HEADER_ALIASES.category);
  const category = normalizeImportProductCategory(rawCategory);
  if (!category) {
    pushIssue(
      'category',
      'INVALID_ENUM',
      `Kategori "${cleanCellString(rawCategory)}" tidak dikenali (gunakan finished_good, raw_material, atau packaging).`
    );
  }

  const rawOwnership = cleanCellString(getField(raw, PRODUCT_HEADER_ALIASES.ownership)) || 'factory';
  const ownership = OWNERSHIP_MAP[rawOwnership.toLowerCase()];
  if (!ownership) {
    pushIssue(
      'ownership',
      'INVALID_ENUM',
      `ownership "${rawOwnership}" tidak valid (gunakan factory, client_consigned, atau trading_owned).`
    );
  }

  const ownerPartnerExternalId = cleanCellString(
    getField(raw, PRODUCT_HEADER_ALIASES.owner_partner_external_id)
  );
  if (ownerPartnerExternalId) {
    const fc = checkTextFormulaInjection(ownerPartnerExternalId);
    if (!fc.ok) pushIssue('owner_partner_external_id', 'FORMULA_INJECTION', fc.reason);
  }
  if (ownership === 'client_consigned' && !ownerPartnerExternalId) {
    pushIssue(
      'owner_partner_external_id',
      'REQUIRED_FOR_CONSIGNED',
      'owner_partner_external_id wajib diisi untuk produk titipan klien (client_consigned).'
    );
  }

  const rawUom = getField(raw, PRODUCT_HEADER_ALIASES.uom);
  const rawUomStr = cleanCellString(rawUom);
  const uom = normalizeImportUom(rawUom);
  if (!rawUomStr) {
    pushIssue('uom', 'INVALID_UOM', 'uom wajib diisi sesuai kamus UoM (mis. pcs, kg, gram, liter, botol).');
  } else {
    const fc = checkTextFormulaInjection(rawUomStr);
    if (!fc.ok) {
      pushIssue('uom', 'FORMULA_INJECTION', fc.reason);
    } else if (!uom) {
      pushIssue(
        'uom',
        'INVALID_UOM',
        `uom "${rawUomStr}" tidak dikenali dalam kamus UoM (mis. pcs, kg, gram, liter, botol, box, karton).`
      );
    }
  }

  const unitCostRes = parseImportNumber(
    getField(raw, PRODUCT_HEADER_ALIASES.unit_cost),
    numberFormat
  );
  let resolvedUnitCost = 0;
  let roundedCost: NormalizedProductImportRow['roundedCost'] = null;
  if (!unitCostRes.ok) {
    pushIssue('unit_cost', 'INVALID_NUMBER', unitCostRes.reason);
  } else if (unitCostRes.value < 0) {
    pushIssue('unit_cost', 'NEGATIVE_VALUE', 'unit_cost tidak boleh negatif.');
  } else {
    const cleaned = cleanFloatNoise(unitCostRes.value);
    if (Number.isInteger(cleaned)) {
      resolvedUnitCost = cleaned;
    } else if (roundUnitCost) {
      resolvedUnitCost = Math.round(cleaned);
      const largeRounding = cleaned > 0 && cleaned < 10;
      roundedCost = { from: cleaned, to: resolvedUnitCost, largeRounding };
      warnings.push(
        largeRounding
          ? `Cost dibulatkan dari ${cleaned} menjadi ${resolvedUnitCost} (pembulatan besar).`
          : `Cost dibulatkan dari ${cleaned} menjadi ${resolvedUnitCost}.`
      );
    } else {
      pushIssue(
        'unit_cost',
        'DECIMAL_NOT_ALLOWED',
        'unit_cost/cost_price harus berupa bilangan bulat IDR (nilai desimal ditolak; centang "Bulatkan biaya ke rupiah terdekat" bila diperlukan).'
      );
    }
  }

  const salePriceRes = parseImportNumber(
    getField(raw, PRODUCT_HEADER_ALIASES.sale_price),
    numberFormat
  );
  let resolvedSalePrice = 0;
  if (!salePriceRes.ok) {
    pushIssue('sale_price', 'INVALID_NUMBER', salePriceRes.reason);
  } else if (salePriceRes.value < 0) {
    pushIssue('sale_price', 'NEGATIVE_VALUE', 'sale_price tidak boleh negatif.');
  } else {
    const cleanedSale = cleanFloatNoise(salePriceRes.value);
    if (!Number.isInteger(cleanedSale)) {
      pushIssue('sale_price', 'DECIMAL_NOT_ALLOWED', 'sale_price harus berupa bilangan bulat IDR (nilai desimal ditolak).');
    } else {
      resolvedSalePrice = cleanedSale;
    }
  }

  const minStockRes = parseImportNumber(
    getField(raw, PRODUCT_HEADER_ALIASES.min_stock),
    numberFormat
  );
  if (!minStockRes.ok) pushIssue('min_stock', 'INVALID_NUMBER', minStockRes.reason);
  else if (minStockRes.value < 0) pushIssue('min_stock', 'NEGATIVE_VALUE', 'min_stock tidak boleh negatif.');

  const rawProductType =
    cleanCellString(getField(raw, PRODUCT_HEADER_ALIASES.product_type)).replace(/\s+/g, ' ') ||
    'goods';
  const productType = PRODUCT_TYPE_MAP[rawProductType.toLowerCase()];
  if (!productType) {
    pushIssue(
      'product_type',
      'INVALID_ENUM',
      `product_type "${rawProductType}" tidak valid (gunakan Storable Product/Consumable/Goods/Service/Combo).`
    );
  }

  const rawTrackingRaw = getField(raw, PRODUCT_HEADER_ALIASES.requires_lot);
  const rawTracking = cleanCellString(rawTrackingRaw).toLowerCase().replace(/\s+/g, ' ');
  let requiresLot = productType !== 'service';
  if (
    rawTracking === 'by unique serial number' ||
    rawTracking === 'by serial number' ||
    rawTracking === 'serial number' ||
    rawTracking === 'serial'
  ) {
    pushIssue(
      'requires_lot',
      'SERIAL_NOT_SUPPORTED',
      'Tracking "By Unique Serial Number" belum didukung. Gunakan "By Lots" atau "No Tracking".'
    );
  } else if (
    rawTracking === 'by lots' ||
    rawTracking === 'by lot' ||
    rawTracking === 'lot' ||
    rawTracking === 'lots'
  ) {
    requiresLot = true;
  } else if (rawTracking === 'no tracking' || rawTracking === 'none') {
    requiresLot = false;
  } else {
    const requiresLotRes = parseImportBoolean(rawTrackingRaw, productType !== 'service');
    if (!requiresLotRes.ok) {
      pushIssue('requires_lot', 'INVALID_BOOLEAN', requiresLotRes.reason);
    } else {
      requiresLot = requiresLotRes.value;
    }
  }

  // Step 2B: shelf_life_days is OPTIONAL at product level (expiry_date remains required at opening-stock lot level).
  const rawShelfLife = getField(raw, PRODUCT_HEADER_ALIASES.shelf_life_days);
  const rawShelfLifeStr = cleanCellString(rawShelfLife);
  let shelfLifeDays: number | null = null;
  if (rawShelfLifeStr) {
    const slRes = parseImportNumber(rawShelfLife, numberFormat);
    if (!slRes.ok) {
      pushIssue('shelf_life_days', 'INVALID_SHELF_LIFE', slRes.reason);
    } else {
      const cleanedSl = cleanFloatNoise(slRes.value);
      if (!Number.isInteger(cleanedSl) || cleanedSl <= 0 || cleanedSl > 36500) {
        pushIssue(
          'shelf_life_days',
          'INVALID_SHELF_LIFE',
          'shelf_life_days harus berupa bilangan bulat positif antara 1 sampai 36500 hari.'
        );
      } else {
        shelfLifeDays = cleanedSl;
      }
    }
  }

  const canSellRes = parseImportBoolean(getField(raw, PRODUCT_HEADER_ALIASES.can_sell), true);
  if (!canSellRes.ok) pushIssue('can_sell', 'INVALID_BOOLEAN', canSellRes.reason);

  const canPurchaseRes = parseImportBoolean(
    getField(raw, PRODUCT_HEADER_ALIASES.can_purchase),
    true
  );
  if (!canPurchaseRes.ok) pushIssue('can_purchase', 'INVALID_BOOLEAN', canPurchaseRes.reason);

  const unifiedTaxRaw = getField(raw, PRODUCT_HEADER_ALIASES.tax_rate);
  const salesTaxRaw =
    cleanCellString(getField(raw, PRODUCT_HEADER_ALIASES.sales_tax_rate)) !== ''
      ? getField(raw, PRODUCT_HEADER_ALIASES.sales_tax_rate)
      : unifiedTaxRaw;
  const salesTaxRes =
    cleanCellString(salesTaxRaw) === ''
      ? ({ ok: true, value: 12 } as const)
      : parseImportNumber(salesTaxRaw, numberFormat);
  if (!salesTaxRes.ok) pushIssue('sales_tax_rate', 'INVALID_NUMBER', salesTaxRes.reason);
  else if (salesTaxRes.value < 0 || salesTaxRes.value > 100) {
    pushIssue('sales_tax_rate', 'OUT_OF_RANGE', 'sales_tax_rate harus di antara 0 dan 100.');
  } else if (Math.abs(salesTaxRes.value * 100 - Math.round(salesTaxRes.value * 100)) > 1e-6) {
    pushIssue('sales_tax_rate', 'TOO_MANY_DECIMALS', 'sales_tax_rate maksimal 2 angka desimal (NUMERIC(5,2)).');
  }

  const purchaseTaxRaw =
    cleanCellString(getField(raw, PRODUCT_HEADER_ALIASES.purchase_tax_rate)) !== ''
      ? getField(raw, PRODUCT_HEADER_ALIASES.purchase_tax_rate)
      : unifiedTaxRaw;
  const purchaseTaxRes =
    cleanCellString(purchaseTaxRaw) === ''
      ? ({ ok: true, value: 12 } as const)
      : parseImportNumber(purchaseTaxRaw, numberFormat);
  if (!purchaseTaxRes.ok) pushIssue('purchase_tax_rate', 'INVALID_NUMBER', purchaseTaxRes.reason);
  else if (purchaseTaxRes.value < 0 || purchaseTaxRes.value > 100) {
    pushIssue('purchase_tax_rate', 'OUT_OF_RANGE', 'purchase_tax_rate harus di antara 0 dan 100.');
  } else if (Math.abs(purchaseTaxRes.value * 100 - Math.round(purchaseTaxRes.value * 100)) > 1e-6) {
    pushIssue('purchase_tax_rate', 'TOO_MANY_DECIMALS', 'purchase_tax_rate maksimal 2 angka desimal (NUMERIC(5,2)).');
  }

  const checkOptionalText = (
    field: string,
    aliases: readonly string[],
    maxLen: number
  ): string | null => {
    const val = cleanCellString(getField(raw, aliases));
    if (!val) return null;
    if (val.length > maxLen) {
      pushIssue(field, 'TOO_LONG', `${field} maksimal ${maxLen} karakter.`);
      return null;
    }
    const fc = checkTextFormulaInjection(val);
    if (!fc.ok) {
      pushIssue(field, 'FORMULA_INJECTION', fc.reason);
      return null;
    }
    return val;
  };

  const barcode = checkOptionalText('barcode', PRODUCT_HEADER_ALIASES.barcode, 80);
  const tags = checkOptionalText('tags', PRODUCT_HEADER_ALIASES.tags, 300);
  const internalNotes = checkOptionalText(
    'internal_notes',
    PRODUCT_HEADER_ALIASES.internal_notes,
    2000
  );
  // Extra security check if caller passes optional non-schema columns in CSV
  checkOptionalText('bpom_reg_number', PRODUCT_HEADER_ALIASES.bpom_reg_number, 80);

  if (issues.length > 0 || !category || !ownership || !productType || !uom) {
    return { ok: false, issues, warnings };
  }

  return {
    ok: true,
    issues: [],
    warnings,
    data: {
      rowNumber,
      externalId,
      sku,
      name,
      category,
      ownership,
      ownerPartnerExternalId: ownerPartnerExternalId || null,
      uom,
      unitCost: resolvedUnitCost,
      salePrice: resolvedSalePrice,
      minStock: minStockRes.ok ? Math.round(minStockRes.value * 100) / 100 : 0,
      productType,
      requiresLot,
      shelfLifeDays,
      trackInventory: productType !== 'service' && requiresLot,
      canSell: canSellRes.ok ? canSellRes.value : true,
      canPurchase: canPurchaseRes.ok ? canPurchaseRes.value : true,
      salesTaxRate: salesTaxRes.ok ? Math.round(salesTaxRes.value * 100) / 100 : 12,
      purchaseTaxRate: purchaseTaxRes.ok ? Math.round(purchaseTaxRes.value * 100) / 100 : 12,
      barcode,
      tags,
      internalNotes,
      isShared: Boolean(options?.shareToAllCompanies),
      roundedCost,
    },
  };
}

// ----------------------------------------------------------------------------
// Rollback Dependency Check (Pure Helper — Step 2A)
// Blocks rollback when a newer non-ROLLED_BACK batch in the same company & entity
// inserted or updated any overlapping row.
// ----------------------------------------------------------------------------
export interface RollbackBatchCandidate {
  id: number;
  batchCode: string;
  entityType: string;
  companyId: number;
  status: string;
  updatedCount: number;
  insertedCount: number;
  touchedIds: number[] | null;
  touchedExternalIds?: string[] | null;
}

export interface BlockingBatchMatch {
  batchCode: string;
  reason: 'overlap_id' | 'overlap_external_id' | 'legacy_untracked_update';
  message: string;
}

export function findBlockingNewerBatch(
  target: {
    id: number;
    entityType: string;
    companyId: number;
    targetIds: number[];
    targetExternalIds?: string[];
  },
  newerCandidatesNewestFirst: RollbackBatchCandidate[]
): BlockingBatchMatch | null {
  const targetIdSet = new Set(target.targetIds);
  const targetExtSet = new Set((target.targetExternalIds || []).filter(Boolean));

  for (const cand of newerCandidatesNewestFirst) {
    if (cand.id === target.id) continue;
    if (cand.companyId !== target.companyId) continue;
    if (cand.entityType !== target.entityType) continue;
    if (String(cand.status || '').toLowerCase() === 'rolled_back') continue;

    if (Array.isArray(cand.touchedIds)) {
      if (cand.touchedIds.some((id) => targetIdSet.has(id))) {
        return {
          batchCode: cand.batchCode,
          reason: 'overlap_id',
          message: `Rollback ditolak: ada batch lebih baru yang mengubah baris yang sama. Batalkan batch ${cand.batchCode} lebih dulu.`,
        };
      }
      if (
        Array.isArray(cand.touchedExternalIds) &&
        cand.touchedExternalIds.some((ext) => ext && targetExtSet.has(ext))
      ) {
        return {
          batchCode: cand.batchCode,
          reason: 'overlap_external_id',
          message: `Rollback ditolak: ada batch lebih baru yang mengubah baris yang sama. Batalkan batch ${cand.batchCode} lebih dulu.`,
        };
      }
      continue;
    }

    if (cand.updatedCount > 0 && (targetIdSet.size > 0 || targetExtSet.size > 0)) {
      return {
        batchCode: cand.batchCode,
        reason: 'legacy_untracked_update',
        message: `Rollback ditolak: batch lebih baru tidak memiliki daftar baris terdampak lengkap. Batalkan batch ${cand.batchCode} lebih dulu.`,
      };
    }
  }

  return null;
}

export type ProductSkuLookupScope = 'all_companies' | 'active_company_or_shared';

export interface ProductSkuCandidate {
  id: number;
  sku: string;
  name: string;
  externalId?: string | null;
  companyId: number | null;
  isShared: boolean;
}

export type ProductSkuConflictEvaluation =
  | { kind: 'none' }
  | { kind: 'allow_fallback'; candidate: ProductSkuCandidate }
  | { kind: 'error'; candidate: ProductSkuCandidate; code: 'SKU_ALREADY_EXISTS'; message: string };

/**
 * Pure helper: determines which database rows must be checked for SKU collisions.
 * - When `shareToAllCompanies` is true, check across ALL companies (and shared/null).
 * - Otherwise, check active company OR shared products (`is_shared = true`).
 */
export function getProductSkuLookupScope(shareToAllCompanies: boolean): ProductSkuLookupScope {
  return shareToAllCompanies ? 'all_companies' : 'active_company_or_shared';
}

export function isSharedProductRecord(
  candidate: Pick<ProductSkuCandidate, 'companyId' | 'isShared'>
): boolean {
  return Boolean(candidate.isShared) || candidate.companyId === null;
}

/**
 * Pure helper: evaluates SKU collision rules for a single product import row.
 * - `matchExtId` is the matched row id from the active-company external_id lookup (unchanged scope).
 * - Shared products (isShared=true or companyId=null) ALWAYS return SKU_ALREADY_EXISTS error
 *   mentioning "produk bersama" and the product id, even if allowSkuFallback is true or external_id is empty.
 * - When shareToAllCompanies=true, ANY SKU collision with another product (any company or shared)
 *   returns SKU_ALREADY_EXISTS with a clear message.
 */
export function evaluateProductSkuConflict(params: {
  sku: string;
  externalId: string;
  activeCompanyId: number;
  shareToAllCompanies: boolean;
  allowSkuFallback: boolean;
  matchExtId?: number | null;
  candidates: ProductSkuCandidate[];
}): ProductSkuConflictEvaluation {
  const otherMatches = params.candidates.filter(
    (c) => !params.matchExtId || c.id !== params.matchExtId
  );
  if (otherMatches.length === 0) {
    return { kind: 'none' };
  }

  // Prefer reporting shared product collision first, then other-company collision, then same-company.
  const sharedMatch = otherMatches.find((c) => isSharedProductRecord(c));
  if (sharedMatch) {
    return {
      kind: 'error',
      candidate: sharedMatch,
      code: 'SKU_ALREADY_EXISTS',
      message: `SKU "${params.sku}" sudah dipakai produk bersama (#${sharedMatch.id}: ${sharedMatch.name}, milik semua perusahaan). Produk bersama tidak dapat ditimpa atau diduplikasi oleh impor.`,
    };
  }

  if (params.shareToAllCompanies) {
    const otherCompanyMatch = otherMatches.find((c) => c.companyId !== params.activeCompanyId);
    const conflict = otherCompanyMatch || otherMatches[0];
    if (otherCompanyMatch) {
      return {
        kind: 'error',
        candidate: conflict,
        code: 'SKU_ALREADY_EXISTS',
        message: `SKU "${params.sku}" sudah dipakai produk lain (#${conflict.id}: ${conflict.name}) di perusahaan lain (company_id #${conflict.companyId}). Saat opsi "Share across all companies" aktif, SKU harus unik di semua perusahaan.`,
      };
    }
    return {
      kind: 'error',
      candidate: conflict,
      code: 'SKU_ALREADY_EXISTS',
      message: `SKU "${params.sku}" sudah dipakai produk lain (#${conflict.id}: ${conflict.name}) di perusahaan ini. Saat opsi "Share across all companies" aktif, SKU tidak boleh bertabrakan dengan produk yang sudah ada.`,
    };
  }

  // Single-company import (shareToAllCompanies = false)
  const activeCompanyMatch = otherMatches.find((c) => c.companyId === params.activeCompanyId);
  if (!activeCompanyMatch) {
    return { kind: 'none' };
  }

  if (params.matchExtId) {
    return {
      kind: 'error',
      candidate: activeCompanyMatch,
      code: 'SKU_ALREADY_EXISTS',
      message: `SKU "${params.sku}" sudah dipakai produk lain (#${activeCompanyMatch.id}: ${activeCompanyMatch.name}) di perusahaan ini.`,
    };
  }

  if (!params.externalId) {
    return { kind: 'allow_fallback', candidate: activeCompanyMatch };
  }

  if (params.allowSkuFallback) {
    return { kind: 'allow_fallback', candidate: activeCompanyMatch };
  }

  return {
    kind: 'error',
    candidate: activeCompanyMatch,
    code: 'SKU_ALREADY_EXISTS',
    message: `SKU "${params.sku}" sudah dipakai produk lain (#${activeCompanyMatch.id}: ${activeCompanyMatch.name}) di perusahaan ini.`,
  };
}

// ----------------------------------------------------------------------------
// BoM Import Helpers (Step 3) — hierarchical row grouping, bracket SKU extract,
// pure validation, code allocation, and chunking per BoM.
// ----------------------------------------------------------------------------
export interface RawBomLineInput {
  rowNumber: number;
  componentRef: string;
  qty: string;
  uom: string;
}

export interface RawGroupedBomInput {
  rowNumber: number;
  externalId: string;
  productRef: string;
  qty: string;
  uom: string;
  type: string;
  dosageForm?: string;
  bpomStatus?: string;
  lines: RawBomLineInput[];
  orphanContinuation?: boolean;
}

export interface NormalizedBomLineImport {
  rowNumber: number;
  componentRef: string;
  componentSku: string;
  qty: number;
  uom: string;
}

export interface NormalizedBomImportRow {
  rowNumber: number;
  externalId: string;
  productRef: string;
  productSku: string;
  qty: number;
  uom: string;
  bomType: 'manufacture' | 'kit';
  dosageForm: BomDosageFormOption;
  dosageFormFromFile: boolean;
  bpomStatus: BomBpomStatusOption;
  bpomStatusFromFile: boolean;
  lines: NormalizedBomLineImport[];
  isShared: boolean;
}

export function normalizeBomOption<T extends string>(
  raw: string,
  allowed: readonly T[]
): T | null {
  const collapsed = raw.trim().replace(/\s+/g, ' ').toLowerCase();
  if (!collapsed) return null;
  for (const option of allowed) {
    if (option.toLowerCase() === collapsed) {
      return option;
    }
  }
  return null;
}

export function summarizeBomDosageForms(dosageForms: string[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const raw of dosageForms) {
    const label = raw.trim();
    if (!label) continue;
    counts[label] = (counts[label] || 0) + 1;
  }
  const ordered: Record<string, number> = {};
  for (const opt of BOM_DOSAGE_FORM_OPTIONS) {
    if (counts[opt]) {
      ordered[opt] = counts[opt];
      delete counts[opt];
    }
  }
  for (const key of Object.keys(counts).sort((a, b) => a.localeCompare(b))) {
    ordered[key] = counts[key];
  }
  return ordered;
}

const BRACKET_SKU_RE = /^\[([^\]]+)\]/;

export function extractSkuFromBracketRef(
  raw: unknown
): { ok: true; sku: string; label: string } | { ok: false; reason: string } {
  const s = cleanCellString(raw);
  if (!s) {
    return { ok: false, reason: 'referensi produk tanpa kode SKU' };
  }
  const match = BRACKET_SKU_RE.exec(s);
  const sku = match?.[1]?.trim() || '';
  if (!sku) {
    return {
      ok: false,
      reason: `referensi produk tanpa kode SKU: "${s}" (gunakan format "[SKU] Nama").`,
    };
  }
  return { ok: true, sku, label: s };
}

export function groupRawBomRows(
  rawRows: Array<Record<string, unknown>>
): RawGroupedBomInput[] {
  const grouped: RawGroupedBomInput[] = [];
  let current: RawGroupedBomInput | null = null;

  for (let i = 0; i < rawRows.length; i++) {
    const row = rawRows[i] || {};
    const rowNumber = i + 2;

    const externalId = cleanCellString(getField(row, BOM_HEADER_ALIASES.external_id));
    const productRef = cleanCellString(getField(row, BOM_HEADER_ALIASES.product_ref));
    const qty = cleanCellString(getField(row, BOM_HEADER_ALIASES.qty));
    const uom = cleanCellString(getField(row, BOM_HEADER_ALIASES.uom));
    const type = cleanCellString(getField(row, BOM_HEADER_ALIASES.type));
    const dosageForm = cleanCellString(getField(row, BOM_HEADER_ALIASES.dosage_form));
    const bpomStatus = cleanCellString(getField(row, BOM_HEADER_ALIASES.bpom_status));

    const componentRef = cleanCellString(getField(row, BOM_HEADER_ALIASES.line_product_ref));
    const lineQty = cleanCellString(getField(row, BOM_HEADER_ALIASES.line_qty));
    const lineUom = cleanCellString(getField(row, BOM_HEADER_ALIASES.line_uom));

    const hasBomHeader = Boolean(externalId || productRef || qty || uom || type);
    const hasLine = Boolean(componentRef || lineQty || lineUom);

    if (!hasBomHeader && !hasLine) {
      continue;
    }

    if (hasBomHeader) {
      current = {
        rowNumber,
        externalId,
        productRef,
        qty,
        uom,
        type,
        dosageForm: dosageForm || undefined,
        bpomStatus: bpomStatus || undefined,
        lines: [],
      };
      if (hasLine) {
        current.lines.push({ rowNumber, componentRef, qty: lineQty, uom: lineUom });
      }
      grouped.push(current);
      continue;
    }

    // Continuation row (empty BoM columns, component populated)
    if (current) {
      current.lines.push({ rowNumber, componentRef, qty: lineQty, uom: lineUom });
    } else {
      grouped.push({
        rowNumber,
        externalId: '',
        productRef: '',
        qty: '',
        uom: '',
        type: '',
        lines: [{ rowNumber, componentRef, qty: lineQty, uom: lineUom }],
        orphanContinuation: true,
      });
    }
  }

  return grouped;
}

function hasMoreDecimalsThan(num: number, maxDecimals: number): boolean {
  const factor = Math.pow(10, maxDecimals);
  return Math.abs(num * factor - Math.round(num * factor)) > 1e-6;
}

export function validateBomImportObject(
  raw: RawGroupedBomInput,
  options?: {
    numberFormat?: ImportNumberFormat;
    dosageForm?: string;
    bpomStatus?: string;
    shareToAllCompanies?: boolean;
  }
): RowValidationResult<NormalizedBomImportRow> {
  const issues: ImportRowIssue[] = [];
  const numberFormat = options?.numberFormat || 'en-US';
  const rowNumber = Number.isFinite(raw?.rowNumber) && raw.rowNumber > 0 ? Math.floor(raw.rowNumber) : 2;
  const externalId = cleanCellString(raw?.externalId);

  const pushIssue = (field: string, code: string, message: string, issueRow = rowNumber) => {
    issues.push({ row: issueRow, externalId, field, code, message });
  };

  if (raw?.orphanContinuation) {
    pushIssue(
      'product_tmpl_id',
      'ORPHAN_COMPONENT_ROW',
      'Baris komponen ditemukan sebelum ada baris header BoM di atasnya.'
    );
    return { ok: false, issues };
  }

  if (!externalId) {
    pushIssue('id', 'EXTERNAL_ID_REQUIRED', 'External ID (id) BoM wajib diisi.');
  } else if (externalId.length > 120) {
    pushIssue('id', 'TOO_LONG', 'External ID maksimal 120 karakter.');
  } else {
    const fc = checkTextFormulaInjection(externalId);
    if (!fc.ok) pushIssue('id', 'FORMULA_INJECTION', fc.reason);
  }

  const productRef = cleanCellString(raw?.productRef);
  let productSku = '';
  const prodExtract = extractSkuFromBracketRef(productRef);
  if (!prodExtract.ok) {
    pushIssue('product_tmpl_id', 'MISSING_PRODUCT_SKU', prodExtract.reason);
  } else {
    const fcRef = checkTextFormulaInjection(productRef);
    const fcSku = checkTextFormulaInjection(prodExtract.sku);
    if (!fcRef.ok) pushIssue('product_tmpl_id', 'FORMULA_INJECTION', fcRef.reason);
    else if (!fcSku.ok) pushIssue('product_tmpl_id', 'FORMULA_INJECTION', fcSku.reason);
    else productSku = prodExtract.sku;
  }

  const rawQtyStr = cleanCellString(raw?.qty);
  let qty = 0;
  if (!rawQtyStr) {
    pushIssue('product_qty', 'REQUIRED', 'Kuantitas BoM (product_qty) wajib diisi dan > 0.');
  } else {
    const qtyRes = parseImportNumber(rawQtyStr, numberFormat);
    if (!qtyRes.ok) {
      pushIssue('product_qty', 'INVALID_NUMBER', qtyRes.reason);
    } else {
      const cleaned = cleanFloatNoise(qtyRes.value);
      if (cleaned <= 0) {
        pushIssue('product_qty', 'NON_POSITIVE', 'Kuantitas BoM (product_qty) harus lebih dari 0.');
      } else if (hasMoreDecimalsThan(cleaned, 2)) {
        pushIssue(
          'product_qty',
          'TOO_MANY_DECIMALS',
          'Kuantitas BoM (product_qty) maksimal 2 angka desimal (NUMERIC(12,2)).'
        );
      } else {
        qty = Math.round(cleaned * 100) / 100;
      }
    }
  }

  const rawUomStr = cleanCellString(raw?.uom);
  const uom = normalizeImportUom(rawUomStr);
  if (!rawUomStr) {
    pushIssue('product_uom_id', 'INVALID_UOM', 'Satuan BoM (product_uom_id) wajib diisi.');
  } else {
    const fc = checkTextFormulaInjection(rawUomStr);
    if (!fc.ok) pushIssue('product_uom_id', 'FORMULA_INJECTION', fc.reason);
    else if (!uom) {
      pushIssue(
        'product_uom_id',
        'INVALID_UOM',
        `Satuan BoM "${rawUomStr}" tidak dikenali dalam kamus UoM.`
      );
    }
  }

  const rawTypeStr = cleanCellString(raw?.type).replace(/\s+/g, ' ');
  const typeNorm = rawTypeStr.toLowerCase();
  let bomType: 'manufacture' | 'kit' | null = null;
  if (!typeNorm || typeNorm === 'manufacture this product' || typeNorm === 'manufacture' || typeNorm === 'normal' || typeNorm === 'produksi') {
    bomType = 'manufacture';
  } else if (typeNorm === 'kit' || typeNorm === 'phantom') {
    bomType = 'kit';
  } else if (typeNorm === 'subcontracting' || typeNorm === 'subcontract' || typeNorm === 'subkontrak') {
    pushIssue('type', 'SUBCONTRACT_NOT_SUPPORTED', 'subkontrak belum didukung impor.');
  } else {
    pushIssue(
      'type',
      'INVALID_ENUM',
      `Tipe BoM "${rawTypeStr}" tidak valid (gunakan "Manufacture this product" atau "Kit").`
    );
  }

  const rawDosageFromFile = cleanCellString(raw?.dosageForm);
  const dosageFormFromFile = Boolean(rawDosageFromFile);
  let dosageForm: BomDosageFormOption | null = null;
  if (dosageFormFromFile) {
    const fc = checkTextFormulaInjection(rawDosageFromFile);
    if (!fc.ok) {
      pushIssue('dosage_form', 'FORMULA_INJECTION', fc.reason);
    } else {
      dosageForm = normalizeBomOption(rawDosageFromFile, BOM_DOSAGE_FORM_OPTIONS);
      if (!dosageForm) {
        pushIssue(
          'dosage_form',
          'INVALID_ENUM',
          `Bentuk sediaan "${rawDosageFromFile}" tidak valid (pilihan yang sah: ${BOM_DOSAGE_FORM_OPTIONS.join(', ')}).`
        );
      }
    }
  } else {
    const requestedDosage = cleanCellString(options?.dosageForm) || BOM_DEFAULT_DOSAGE_FORM;
    dosageForm = normalizeBomOption(requestedDosage, BOM_DOSAGE_FORM_OPTIONS);
    if (!dosageForm) {
      pushIssue(
        'dosage_form',
        'INVALID_ENUM',
        `Bentuk sediaan "${requestedDosage}" tidak valid (pilihan yang sah: ${BOM_DOSAGE_FORM_OPTIONS.join(', ')}).`
      );
    }
  }

  const rawBpomFromFile = cleanCellString(raw?.bpomStatus);
  const bpomStatusFromFile = Boolean(rawBpomFromFile);
  let bpomStatus: BomBpomStatusOption | null = null;
  if (bpomStatusFromFile) {
    const fc = checkTextFormulaInjection(rawBpomFromFile);
    if (!fc.ok) {
      pushIssue('bpom_status', 'FORMULA_INJECTION', fc.reason);
    } else {
      bpomStatus = normalizeBomOption(rawBpomFromFile, BOM_BPOM_STATUS_OPTIONS);
      if (!bpomStatus) {
        pushIssue(
          'bpom_status',
          'INVALID_ENUM',
          `Status BPOM "${rawBpomFromFile}" tidak valid (pilihan yang sah: ${BOM_BPOM_STATUS_OPTIONS.join(', ')}).`
        );
      }
    }
  } else {
    const requestedBpom = cleanCellString(options?.bpomStatus) || BOM_DEFAULT_BPOM_STATUS;
    bpomStatus = normalizeBomOption(requestedBpom, BOM_BPOM_STATUS_OPTIONS);
    if (!bpomStatus) {
      pushIssue(
        'bpom_status',
        'INVALID_ENUM',
        `Status BPOM "${requestedBpom}" tidak valid (pilihan yang sah: ${BOM_BPOM_STATUS_OPTIONS.join(', ')}).`
      );
    }
  }

  const rawLines = Array.isArray(raw?.lines) ? raw.lines : [];
  const normalizedLines: NormalizedBomLineImport[] = [];
  const seenCompSkus = new Set<string>();

  if (rawLines.length === 0) {
    pushIssue(
      'bom_line_ids/product_id',
      'NO_COMPONENTS',
      'BoM wajib memiliki minimal 1 baris komponen.'
    );
  } else {
    for (const line of rawLines) {
      const lineRow = Number.isFinite(line?.rowNumber) && line.rowNumber > 0 ? Math.floor(line.rowNumber) : rowNumber;
      const compRef = cleanCellString(line?.componentRef);
      let compSku = '';
      const compExtract = extractSkuFromBracketRef(compRef);
      if (!compExtract.ok) {
        pushIssue('bom_line_ids/product_id', 'MISSING_COMPONENT_SKU', compExtract.reason, lineRow);
      } else {
        const fcCompRef = checkTextFormulaInjection(compRef);
        const fcCompSku = checkTextFormulaInjection(compExtract.sku);
        if (!fcCompRef.ok) pushIssue('bom_line_ids/product_id', 'FORMULA_INJECTION', fcCompRef.reason, lineRow);
        else if (!fcCompSku.ok) pushIssue('bom_line_ids/product_id', 'FORMULA_INJECTION', fcCompSku.reason, lineRow);
        else {
          compSku = compExtract.sku;
          const lowerComp = compSku.toLowerCase();
          if (productSku && lowerComp === productSku.toLowerCase()) {
            pushIssue(
              'bom_line_ids/product_id',
              'SELF_COMPONENT',
              `Komponen "${compSku}" tidak boleh sama dengan produk jadi BoM.`,
              lineRow
            );
          } else if (seenCompSkus.has(lowerComp)) {
            pushIssue(
              'bom_line_ids/product_id',
              'DUPLICATE_COMPONENT',
              `Komponen SKU "${compSku}" duplikat di dalam satu BoM.`,
              lineRow
            );
          } else {
            seenCompSkus.add(lowerComp);
          }
        }
      }

      const rawLineQty = cleanCellString(line?.qty);
      let lineQtyNum = 0;
      if (!rawLineQty) {
        pushIssue(
          'bom_line_ids/product_qty',
          'REQUIRED',
          'Kuantitas komponen (bom_line_ids/product_qty) wajib diisi dan > 0.',
          lineRow
        );
      } else {
        const lqRes = parseImportNumber(rawLineQty, numberFormat);
        if (!lqRes.ok) {
          pushIssue('bom_line_ids/product_qty', 'INVALID_NUMBER', lqRes.reason, lineRow);
        } else {
          const cleaned = cleanFloatNoise(lqRes.value);
          if (cleaned <= 0) {
            pushIssue(
              'bom_line_ids/product_qty',
              'NON_POSITIVE',
              'Kuantitas komponen harus lebih dari 0.',
              lineRow
            );
          } else if (hasMoreDecimalsThan(cleaned, 3)) {
            pushIssue(
              'bom_line_ids/product_qty',
              'TOO_MANY_DECIMALS',
              'Kuantitas komponen maksimal 3 angka desimal (NUMERIC(12,3)).',
              lineRow
            );
          } else {
            lineQtyNum = Math.round(cleaned * 1000) / 1000;
          }
        }
      }

      const rawLineUom = cleanCellString(line?.uom);
      const lineUom = normalizeImportUom(rawLineUom);
      if (!rawLineUom) {
        pushIssue(
          'bom_line_ids/product_uom_id',
          'INVALID_UOM',
          'Satuan komponen (bom_line_ids/product_uom_id) wajib diisi.',
          lineRow
        );
      } else {
        const fc = checkTextFormulaInjection(rawLineUom);
        if (!fc.ok) pushIssue('bom_line_ids/product_uom_id', 'FORMULA_INJECTION', fc.reason, lineRow);
        else if (!lineUom) {
          pushIssue(
            'bom_line_ids/product_uom_id',
            'INVALID_UOM',
            `Satuan komponen "${rawLineUom}" tidak dikenali dalam kamus UoM.`,
            lineRow
          );
        }
      }

      if (compSku && lineQtyNum > 0 && lineUom) {
        normalizedLines.push({
          rowNumber: lineRow,
          componentRef: compRef,
          componentSku: compSku,
          qty: lineQtyNum,
          uom: lineUom,
        });
      }
    }
  }

  if (issues.length > 0 || !productSku || !uom || !bomType || !dosageForm || !bpomStatus) {
    return { ok: false, issues };
  }

  return {
    ok: true,
    issues: [],
    data: {
      rowNumber,
      externalId,
      productRef,
      productSku,
      qty,
      uom,
      bomType,
      dosageForm,
      dosageFormFromFile,
      bpomStatus,
      bpomStatusFromFile,
      lines: normalizedLines,
      isShared: Boolean(options?.shareToAllCompanies),
    },
  };
}

export function normalizedUomMatchesProduct(importUom: string, erpUom: string): boolean {
  const imp = normalizeImportUom(importUom) || importUom.trim().toLowerCase();
  const erp = normalizeImportUom(erpUom) || erpUom.trim().toLowerCase();
  return imp === erp;
}

export function allocateBomCode(sku: string, usedCodesLower: Set<string>): string {
  const base = `BOM-${sku.trim().toUpperCase()}`;
  if (!usedCodesLower.has(base.toLowerCase())) return base;
  let seq = 2;
  while (usedCodesLower.has(`${base}-${seq}`.toLowerCase())) {
    seq++;
  }
  return `${base}-${seq}`;
}

export function chunkImportItems<T>(items: T[], chunkSize: number = IMPORT_BATCH_SIZE): T[][] {
  const size = Math.max(1, Math.floor(chunkSize));
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

export function buildCsvTemplateString(entity: ImportEntityType): string {
  if (entity === 'partners') {
    const header = PARTNER_TEMPLATE_HEADERS.join(',');
    const example = [
      '__export__.res_partner_101_abcd1234',
      '"PT Contoh Mitra Herbal"',
      'client',
      '+6281234567890',
      'info@contohmitra.co.id',
      'Jakarta',
      '"Jl. Industri Raya No. 10"',
      '01.234.567.8-901.000',
      'TR',
      '"Contoh baris - hapus sebelum impor"',
    ].join(',');
    return `\uFEFF${header}\n${example}\n`;
  }
  if (entity === 'boms') {
    const header = BOM_TEMPLATE_HEADERS.join(',');
    const row1 = [
      '__export__.mrp_bom_9001_contoh01',
      '"[CONTOH-FG-001] Kapsul Herbal Fiktif 500mg"',
      '10.0',
      'Pcs',
      'Manufacture this product',
      '',
      '',
      '"[CONTOH-BB-001] Ekstrak Kunyit Fiktif"',
      '500.0',
      'g',
    ].join(',');
    const row2 = [
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '"[CONTOH-BK-001] Botol HDPE 100ml Fiktif"',
      '10.0',
      'Pcs',
    ].join(',');
    const row3 = [
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '"[CONTOH-BK-002] Stiker Label Fiktif"',
      '10.0',
      'Pcs',
    ].join(',');
    return `\uFEFF${header}\n${row1}\n${row2}\n${row3}\n`;
  }
  const header = PRODUCT_TEMPLATE_HEADERS.join(',');
  const example = [
    '__export__.product_template_9999_contoh01',
    'CONTOH-FG-001',
    '"CONTOH - Kapsul Herbal Fiktif 500mg"',
    'Storable Product',
    '"All / Saleable / Produk Jadi"',
    'factory',
    '',
    'Unit(s)',
    '45000.0',
    '25000',
    'IDR',
    '100',
    'By Lots',
    '',
    'true',
    'true',
    '11.00',
    '11.00',
    '8990000000001',
    'contoh,herbal',
    '"CONTOH BARIS FIKTIF - hapus atau ganti sebelum impor"',
  ].join(',');
  return `\uFEFF${header}\n${example}\n`;
}
