// ============================================================================
// PURE IMPORT VALIDATION, NORMALIZATION & CSV PARSING HELPERS
// Zero DB / Express / ExcelJS imports so this module is fast & unit-testable.
// ============================================================================

import { validateBatchLotFormat } from '../../db/erp';

export const IMPORT_BATCH_SIZE = 500;
export const IMPORT_MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
export const IMPORT_MAX_TOTAL_ROWS = 50_000;

export type ImportEntityType = 'partners' | 'products';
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
}

export interface RowValidationResult<T> {
  ok: boolean;
  data?: T;
  issues: ImportRowIssue[];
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
  raw_material: 'raw_material',
  raw_materials: 'raw_material',
  'raw material': 'raw_material',
  'raw materials': 'raw_material',
  rm: 'raw_material',
  'bahan baku': 'raw_material',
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
  const s = cleanCellString(raw).toLowerCase();
  if (!s) return null;
  if (CATEGORY_MAP[s]) return CATEGORY_MAP[s];
  // Support Odoo hierarchical complete_name like "All / Saleable / Finished Goods"
  const parts = s.split('/').map((p) => p.trim()).filter(Boolean);
  for (let i = parts.length - 1; i >= 0; i--) {
    if (CATEGORY_MAP[parts[i]]) return CATEGORY_MAP[parts[i]];
  }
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
  storable: 'goods',
  barang: 'goods',
  service: 'service',
  jasa: 'service',
  combo: 'combo',
};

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

  const headers = matrix[0].map((h) => h.trim());
  const rows: Array<Record<string, string>> = [];
  for (let r = 1; r < matrix.length; r++) {
    const rec: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      const key = headers[c];
      if (!key) continue;
      rec[key] = matrix[r][c] ?? '';
    }
    rows.push(rec);
  }
  return { headers, rows };
}

function getField(raw: Record<string, unknown>, aliases: string[]): unknown {
  for (const key of aliases) {
    if (key in raw && raw[key] !== undefined) return raw[key];
  }
  // Case-insensitive fallback lookup
  const lowerMap = new Map<string, string>();
  for (const k of Object.keys(raw)) {
    lowerMap.set(k.trim().toLowerCase(), k);
  }
  for (const key of aliases) {
    const found = lowerMap.get(key.toLowerCase());
    if (found) return raw[found];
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
  const externalId = cleanCellString(getField(raw, ['external_id', 'id', 'externalId']));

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

  const name = cleanCellString(getField(raw, ['name', 'display_name']));
  if (!name) {
    pushIssue('name', 'REQUIRED', 'Nama partner wajib diisi.');
  } else if (name.length > 200) {
    pushIssue('name', 'TOO_LONG', 'Nama partner maksimal 200 karakter.');
  } else {
    const fc = checkTextFormulaInjection(name);
    if (!fc.ok) pushIssue('name', 'FORMULA_INJECTION', fc.reason);
  }

  const rawPartnerType = cleanCellString(getField(raw, ['partner_type', 'partnerType', 'type']));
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

  const phone = cleanCellString(getField(raw, ['phone', 'mobile']));
  if (phone) {
    if (phone.length > 40) {
      pushIssue('phone', 'TOO_LONG', 'Nomor telepon maksimal 40 karakter.');
    } else {
      const fc = checkTextFormulaInjection(phone, { isPhone: true });
      if (!fc.ok) pushIssue('phone', 'FORMULA_INJECTION', fc.reason);
    }
  }

  const email = cleanCellString(getField(raw, ['email']));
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
    aliases: string[],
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

  const city = checkOptionalText('city', ['city'], 100);
  const address = checkOptionalText('address', ['address', 'street'], 500);
  const npwp = checkOptionalText('npwp', ['npwp', 'vat'], 60);
  const bpomRegPrefix = checkOptionalText('bpom_reg_prefix', ['bpom_reg_prefix', 'bpomRegPrefix'], 60);
  const notes = checkOptionalText('notes', ['notes', 'comment'], 2000);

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
// Product Row Validator (Decision #2, #3, #4, #5, #6 + Step 2 strict rules)
// ----------------------------------------------------------------------------
export function validateProductImportRow(
  raw: Record<string, unknown>,
  rowNumber: number,
  options?: {
    numberFormat?: ImportNumberFormat;
    shareToAllCompanies?: boolean;
    allowEmptyExternalIdForSkuMatch?: boolean;
  }
): RowValidationResult<NormalizedProductImportRow> {
  const issues: ImportRowIssue[] = [];
  const numberFormat = options?.numberFormat || 'en-US';
  const externalId = cleanCellString(getField(raw, ['external_id', 'id', 'externalId']));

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
    getField(raw, ['currency', 'currency_code', 'currency_id'])
  );
  if (currencyErr) {
    pushIssue('currency', 'CURRENCY_NOT_IDR', currencyErr);
  }

  const sku = cleanCellString(getField(raw, ['sku', 'default_code']));
  if (!sku) {
    pushIssue('sku', 'REQUIRED', 'SKU (default_code) wajib diisi.');
  } else if (sku.length > 80) {
    pushIssue('sku', 'TOO_LONG', 'SKU maksimal 80 karakter.');
  } else {
    const fc = checkTextFormulaInjection(sku);
    if (!fc.ok) pushIssue('sku', 'FORMULA_INJECTION', fc.reason);
  }

  const name = cleanCellString(getField(raw, ['name']));
  if (!name) {
    pushIssue('name', 'REQUIRED', 'Nama produk wajib diisi.');
  } else if (name.length > 200) {
    pushIssue('name', 'TOO_LONG', 'Nama produk maksimal 200 karakter.');
  } else {
    const fc = checkTextFormulaInjection(name);
    if (!fc.ok) pushIssue('name', 'FORMULA_INJECTION', fc.reason);
  }

  const rawCategory = getField(raw, ['category', 'categ_id']);
  const category = normalizeImportProductCategory(rawCategory);
  if (!category) {
    pushIssue(
      'category',
      'INVALID_ENUM',
      `Kategori "${cleanCellString(rawCategory)}" tidak dikenali (gunakan finished_good, raw_material, atau packaging).`
    );
  }

  const rawOwnership = cleanCellString(getField(raw, ['ownership'])) || 'factory';
  const ownership = OWNERSHIP_MAP[rawOwnership.toLowerCase()];
  if (!ownership) {
    pushIssue(
      'ownership',
      'INVALID_ENUM',
      `ownership "${rawOwnership}" tidak valid (gunakan factory, client_consigned, atau trading_owned).`
    );
  }

  const ownerPartnerExternalId = cleanCellString(
    getField(raw, ['owner_partner_external_id', 'owner_partner_id'])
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

  const rawUom = getField(raw, ['uom', 'uom_id']);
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
    getField(raw, ['unit_cost', 'cost_price', 'standard_price']),
    numberFormat
  );
  if (!unitCostRes.ok) pushIssue('unit_cost', 'INVALID_NUMBER', unitCostRes.reason);
  else if (unitCostRes.value < 0) pushIssue('unit_cost', 'NEGATIVE_VALUE', 'unit_cost tidak boleh negatif.');
  else if (!Number.isInteger(unitCostRes.value)) {
    pushIssue('unit_cost', 'DECIMAL_NOT_ALLOWED', 'unit_cost/cost_price harus berupa bilangan bulat IDR (nilai desimal ditolak).');
  }

  const salePriceRes = parseImportNumber(getField(raw, ['sale_price', 'list_price']), numberFormat);
  if (!salePriceRes.ok) pushIssue('sale_price', 'INVALID_NUMBER', salePriceRes.reason);
  else if (salePriceRes.value < 0) pushIssue('sale_price', 'NEGATIVE_VALUE', 'sale_price tidak boleh negatif.');
  else if (!Number.isInteger(salePriceRes.value)) {
    pushIssue('sale_price', 'DECIMAL_NOT_ALLOWED', 'sale_price harus berupa bilangan bulat IDR (nilai desimal ditolak).');
  }

  const minStockRes = parseImportNumber(getField(raw, ['min_stock']), numberFormat);
  if (!minStockRes.ok) pushIssue('min_stock', 'INVALID_NUMBER', minStockRes.reason);
  else if (minStockRes.value < 0) pushIssue('min_stock', 'NEGATIVE_VALUE', 'min_stock tidak boleh negatif.');

  const rawProductType = cleanCellString(getField(raw, ['product_type', 'type'])) || 'goods';
  const productType = PRODUCT_TYPE_MAP[rawProductType.toLowerCase()];
  if (!productType) {
    pushIssue(
      'product_type',
      'INVALID_ENUM',
      `product_type "${rawProductType}" tidak valid (gunakan goods/service/combo).`
    );
  }

  const requiresLotRes = parseImportBoolean(
    getField(raw, ['requires_lot', 'tracking']),
    productType !== 'service'
  );
  // Support Odoo tracking strings 'lot'/'serial'/'none'
  let requiresLot = productType !== 'service';
  const rawTracking = cleanCellString(getField(raw, ['requires_lot', 'tracking'])).toLowerCase();
  if (rawTracking === 'lot' || rawTracking === 'serial') {
    requiresLot = true;
  } else if (rawTracking === 'none') {
    requiresLot = false;
  } else if (!requiresLotRes.ok) {
    pushIssue('requires_lot', 'INVALID_BOOLEAN', requiresLotRes.reason);
  } else {
    requiresLot = requiresLotRes.value;
  }

  const rawShelfLife = getField(raw, ['shelf_life_days', 'expiry_days', 'expiration_time']);
  const rawShelfLifeStr = cleanCellString(rawShelfLife);
  let shelfLifeDays: number | null = null;
  if (!rawShelfLifeStr) {
    if (requiresLot) {
      pushIssue(
        'shelf_life_days',
        'SHELF_LIFE_REQUIRED',
        'Produk dengan requires_lot=true wajib mengisi shelf_life_days (bilangan bulat positif hari).'
      );
    }
  } else {
    const slRes = parseImportNumber(rawShelfLife, numberFormat);
    if (!slRes.ok) {
      pushIssue('shelf_life_days', 'INVALID_SHELF_LIFE', slRes.reason);
    } else if (!Number.isInteger(slRes.value) || slRes.value <= 0 || slRes.value > 36500) {
      pushIssue(
        'shelf_life_days',
        'INVALID_SHELF_LIFE',
        'shelf_life_days harus berupa bilangan bulat positif antara 1 sampai 36500 hari.'
      );
    } else {
      shelfLifeDays = slRes.value;
    }
  }

  const canSellRes = parseImportBoolean(getField(raw, ['can_sell', 'sale_ok']), true);
  if (!canSellRes.ok) pushIssue('can_sell', 'INVALID_BOOLEAN', canSellRes.reason);

  const canPurchaseRes = parseImportBoolean(getField(raw, ['can_purchase', 'purchase_ok']), true);
  if (!canPurchaseRes.ok) pushIssue('can_purchase', 'INVALID_BOOLEAN', canPurchaseRes.reason);

  const unifiedTaxRaw = getField(raw, ['tax_rate']);
  const salesTaxRaw =
    cleanCellString(getField(raw, ['sales_tax_rate'])) !== ''
      ? getField(raw, ['sales_tax_rate'])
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
    cleanCellString(getField(raw, ['purchase_tax_rate'])) !== ''
      ? getField(raw, ['purchase_tax_rate'])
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

  const checkOptionalText = (field: string, aliases: string[], maxLen: number): string | null => {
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

  const barcode = checkOptionalText('barcode', ['barcode'], 80);
  const tags = checkOptionalText('tags', ['tags'], 300);
  const internalNotes = checkOptionalText('internal_notes', ['internal_notes', 'description'], 2000);
  // Extra security check if caller passes optional non-schema columns in CSV
  checkOptionalText('bpom_reg_number', ['bpom_reg_number'], 80);

  if (issues.length > 0 || !category || !ownership || !productType || !uom) {
    return { ok: false, issues };
  }

  return {
    ok: true,
    issues: [],
    data: {
      rowNumber,
      externalId,
      sku,
      name,
      category,
      ownership,
      ownerPartnerExternalId: ownerPartnerExternalId || null,
      uom,
      unitCost: unitCostRes.ok ? unitCostRes.value : 0,
      salePrice: salePriceRes.ok ? salePriceRes.value : 0,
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

export function buildCsvTemplateString(entity: ImportEntityType): string {
  if (entity === 'partners') {
    const header = PARTNER_TEMPLATE_HEADERS.join(',');
    const example = [
      'odoo_partner_101',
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
  const header = PRODUCT_TEMPLATE_HEADERS.join(',');
  const example = [
    'odoo_prod_contoh_001',
    'CONTOH-FG-001',
    '"CONTOH - Kapsul Herbal Fiktif 500mg"',
    'goods',
    'finished_good',
    'factory',
    '',
    'botol',
    '45000',
    '25000',
    'IDR',
    '100',
    'true',
    '730',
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
