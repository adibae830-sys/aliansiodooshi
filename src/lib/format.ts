import type {
  PreferenceDateFormat,
  PreferenceLanguage,
  PreferenceNumberFormat,
} from '../types/erp';

export type { PreferenceLanguage };

export interface ActiveFormattingConfig {
  language: PreferenceLanguage;
  numberFormat: PreferenceNumberFormat;
  dateFormat: PreferenceDateFormat;
}

export interface FormatNumberOptions {
  minDecimals?: number;
  maxDecimals?: number;
  minimumFractionDigits?: number;
  maximumFractionDigits?: number;
  useGrouping?: boolean;
}

export interface StateLabelEntry {
  label: string;
  labelEn?: string;
  tone: string;
}

let activeFormattingConfig: ActiveFormattingConfig = {
  language: 'id',
  numberFormat: 'id-ID',
  dateFormat: 'DD/MM/YYYY',
};

export function setActiveFormattingConfig(
  next: Partial<ActiveFormattingConfig>
): ActiveFormattingConfig {
  activeFormattingConfig = {
    language:
      next.language === 'en' || next.language === 'id'
        ? next.language
        : activeFormattingConfig.language,
    numberFormat:
      next.numberFormat === 'id-ID' ||
      next.numberFormat === 'en-US' ||
      next.numberFormat === 'space'
        ? next.numberFormat
        : activeFormattingConfig.numberFormat,
    dateFormat:
      next.dateFormat === 'DD/MM/YYYY' ||
      next.dateFormat === 'YYYY-MM-DD' ||
      next.dateFormat === 'DD MMM YYYY'
        ? next.dateFormat
        : activeFormattingConfig.dateFormat,
  };
  return { ...activeFormattingConfig };
}

export function getActiveFormattingConfig(): ActiveFormattingConfig {
  return { ...activeFormattingConfig };
}

function resolveCfg(override?: Partial<ActiveFormattingConfig>): ActiveFormattingConfig {
  if (!override) return activeFormattingConfig;
  return {
    language:
      override.language === 'en' || override.language === 'id'
        ? override.language
        : activeFormattingConfig.language,
    numberFormat:
      override.numberFormat === 'id-ID' ||
      override.numberFormat === 'en-US' ||
      override.numberFormat === 'space'
        ? override.numberFormat
        : activeFormattingConfig.numberFormat,
    dateFormat:
      override.dateFormat === 'DD/MM/YYYY' ||
      override.dateFormat === 'YYYY-MM-DD' ||
      override.dateFormat === 'DD MMM YYYY'
        ? override.dateFormat
        : activeFormattingConfig.dateFormat,
  };
}

function toFiniteNumber(val: string | number | null | undefined): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return 0;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function formatWithSeparators(
  value: number,
  thousandsSep: string,
  decimalSep: string,
  minDecimals: number,
  maxDecimals: number,
  useGrouping: boolean
): string {
  const safeMin = Math.max(0, Math.min(10, Math.floor(minDecimals)));
  const safeMax = Math.max(safeMin, Math.min(10, Math.floor(maxDecimals)));
  const negative = value < 0;
  const abs = Math.abs(value);

  const fixed = abs.toFixed(safeMax);
  const [rawInt, rawDec = ''] = fixed.split('.');

  let decPart = rawDec;
  if (safeMax > safeMin) {
    let end = decPart.length;
    while (end > safeMin && decPart[end - 1] === '0') {
      end--;
    }
    decPart = decPart.slice(0, end);
  }

  const intPart = useGrouping
    ? rawInt.replace(/\B(?=(\d{3})+(?!\d))/g, thousandsSep)
    : rawInt;

  const sign = negative && (intPart !== '0' || decPart.replace(/0/g, '') !== '') ? '-' : '';
  return decPart.length > 0 ? `${sign}${intPart}${decimalSep}${decPart}` : `${sign}${intPart}`;
}

export function formatNumber(
  value: string | number | null | undefined,
  options?: FormatNumberOptions,
  configOverride?: Partial<ActiveFormattingConfig>
): string {
  const num = toFiniteNumber(value);
  const cfg = resolveCfg(configOverride);
  const minDecimals =
    options?.minDecimals ?? options?.minimumFractionDigits ?? 0;
  const maxDecimals =
    options?.maxDecimals ?? options?.maximumFractionDigits ?? Math.max(2, minDecimals);
  const useGrouping = options?.useGrouping ?? true;

  if (cfg.numberFormat === 'en-US') {
    return formatWithSeparators(num, ',', '.', minDecimals, maxDecimals, useGrouping);
  }
  if (cfg.numberFormat === 'space') {
    return formatWithSeparators(num, ' ', '.', minDecimals, maxDecimals, useGrouping);
  }
  return formatWithSeparators(num, '.', ',', minDecimals, maxDecimals, useGrouping);
}

export function formatIDR(
  amount: string | number | null | undefined,
  configOverride?: Partial<ActiveFormattingConfig>
): string {
  const num = toFiniteNumber(amount);
  const rounded = Math.round(num);
  const negative = rounded < 0;
  const formatted = formatNumber(
    Math.abs(rounded),
    { minDecimals: 0, maxDecimals: 0 },
    configOverride
  );
  return negative ? `-Rp ${formatted}` : `Rp ${formatted}`;
}

export function getDocumentFormattingConfig(
  docLang: PreferenceLanguage
): ActiveFormattingConfig {
  return docLang === 'en'
    ? { language: 'en', numberFormat: 'en-US', dateFormat: 'DD MMM YYYY' }
    : { language: 'id', numberFormat: 'id-ID', dateFormat: 'DD MMM YYYY' };
}

export function formatDocumentCurrency(
  amount: string | number | null | undefined,
  docLang: PreferenceLanguage
): string {
  const num = toFiniteNumber(amount);
  const rounded = Math.round(num);
  const negative = rounded < 0;
  const cfg = getDocumentFormattingConfig(docLang);
  const formatted = formatNumber(
    Math.abs(rounded),
    { minDecimals: 0, maxDecimals: 0 },
    cfg
  );
  const prefix = docLang === 'en' ? 'IDR' : 'Rp';
  return negative ? `-${prefix} ${formatted}` : `${prefix} ${formatted}`;
}

export function formatQty(
  val: string | number | null | undefined,
  configOverride?: Partial<ActiveFormattingConfig>
): string {
  if (typeof val === 'number' && Number.isNaN(val)) return '0';
  if (typeof val === 'string' && val.trim() === '') return '0';
  const parsed = typeof val === 'string' ? parseFloat(val) : Number(val ?? 0);
  if (Number.isNaN(parsed) || !Number.isFinite(parsed)) return '0';
  return formatNumber(parsed, { minDecimals: 0, maxDecimals: 2 }, configOverride);
}

export function formatPercent(
  val: string | number | null | undefined,
  decimals = 1,
  configOverride?: Partial<ActiveFormattingConfig>
): string {
  const num = toFiniteNumber(val);
  const formatted = formatNumber(
    num,
    { minDecimals: decimals, maxDecimals: decimals },
    configOverride
  );
  return `${formatted}%`;
}

export function parseLocalizedNumber(
  raw: string | number | null | undefined,
  numberFormatOverride?: PreferenceNumberFormat
): number {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
  if (typeof raw !== 'string') return 0;
  const trimmed = raw.trim().replace(/^Rp\s*/i, '').replace(/%$/, '').trim();
  if (!trimmed) return 0;

  const fmt = numberFormatOverride ?? activeFormattingConfig.numberFormat;
  let normalized = trimmed.replace(/\s+/g, '');

  if (fmt === 'id-ID') {
    // 1.234.567,89 -> 1234567.89
    if (normalized.includes(',')) {
      normalized = normalized.replace(/\./g, '').replace(',', '.');
    } else if (/^\d{1,3}(\.\d{3})+$/.test(normalized)) {
      normalized = normalized.replace(/\./g, '');
    }
  } else {
    // en-US / space: 1,234,567.89 -> 1234567.89
    normalized = normalized.replace(/,/g, '');
  }

  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

const SHORT_MONTHS_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

const SHORT_MONTHS_EN = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

interface ParsedCalendarParts {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
  hours?: number;
  minutes?: number;
  seconds?: number;
}

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

function parseDateParts(val: string | Date | number | null | undefined): ParsedCalendarParts | null {
  if (val == null || val === '') return null;

  if (val instanceof Date) {
    if (Number.isNaN(val.getTime())) return null;
    return {
      year: val.getFullYear(),
      month: val.getMonth() + 1,
      day: val.getDate(),
      hours: val.getHours(),
      minutes: val.getMinutes(),
      seconds: val.getSeconds(),
    };
  }

  if (typeof val === 'number') {
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return null;
    return {
      year: d.getFullYear(),
      month: d.getMonth() + 1,
      day: d.getDate(),
      hours: d.getHours(),
      minutes: d.getMinutes(),
      seconds: d.getSeconds(),
    };
  }

  const raw = String(val).trim();
  if (!raw) return null;

  // Date-only ISO string: YYYY-MM-DD (timezone-safe without UTC day-shift)
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (dateOnlyMatch) {
    return {
      year: Number(dateOnlyMatch[1]),
      month: Number(dateOnlyMatch[2]),
      day: Number(dateOnlyMatch[3]),
    };
  }

  // ISO datetime without explicit Z/offset or local SQL timestamp: YYYY-MM-DD[T ]HH:mm[:ss]
  const localDtMatch = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(raw);
  if (localDtMatch) {
    return {
      year: Number(localDtMatch[1]),
      month: Number(localDtMatch[2]),
      day: Number(localDtMatch[3]),
      hours: Number(localDtMatch[4]),
      minutes: Number(localDtMatch[5]),
      seconds: localDtMatch[6] ? Number(localDtMatch[6]) : 0,
    };
  }

  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;
  return {
    year: parsed.getFullYear(),
    month: parsed.getMonth() + 1,
    day: parsed.getDate(),
    hours: parsed.getHours(),
    minutes: parsed.getMinutes(),
    seconds: parsed.getSeconds(),
  };
}

function getShortMonthLabel(month1To12: number, language: PreferenceLanguage): string {
  const idx = Math.max(0, Math.min(11, month1To12 - 1));
  return language === 'en' ? SHORT_MONTHS_EN[idx] : SHORT_MONTHS_ID[idx];
}

export function formatDate(
  val: string | Date | number | null | undefined,
  configOverride?: Partial<ActiveFormattingConfig>
): string {
  const parts = parseDateParts(val);
  if (!parts) return '-';
  const cfg = resolveCfg(configOverride);
  const dd = pad2(parts.day);
  const mm = pad2(parts.month);
  const yyyy = String(parts.year);

  if (cfg.dateFormat === 'YYYY-MM-DD') {
    return `${yyyy}-${mm}-${dd}`;
  }
  if (cfg.dateFormat === 'DD MMM YYYY') {
    return `${dd} ${getShortMonthLabel(parts.month, cfg.language)} ${yyyy}`;
  }
  return `${dd}/${mm}/${yyyy}`;
}

export function formatShortDateLabel(
  val: string | Date | number | null | undefined,
  configOverride?: Partial<ActiveFormattingConfig>
): string {
  const parts = parseDateParts(val);
  if (!parts) return '-';
  const cfg = resolveCfg(configOverride);
  return `${pad2(parts.day)} ${getShortMonthLabel(parts.month, cfg.language)}`;
}

export function formatGroupDayLabel(
  val: string | Date | number | null | undefined,
  language?: PreferenceLanguage
): string {
  const parts = parseDateParts(val);
  if (!parts) return '';
  const lang = language ?? activeFormattingConfig.language;
  return `${pad2(parts.day)} ${getShortMonthLabel(parts.month, lang)} ${parts.year}`;
}

export function formatGroupMonthLabel(
  val: string | Date | number | null | undefined,
  language?: PreferenceLanguage
): string {
  const parts = parseDateParts(val);
  if (!parts) return '';
  const lang = language ?? activeFormattingConfig.language;
  return `${getShortMonthLabel(parts.month, lang)} ${parts.year}`;
}

export function formatDateTime(
  val: string | Date | number | null | undefined,
  configOverride?: Partial<ActiveFormattingConfig>
): string {
  const parts = parseDateParts(val);
  if (!parts) return '-';
  const dateStr = formatDate(val, configOverride);
  const hh = pad2(parts.hours ?? 0);
  const min = pad2(parts.minutes ?? 0);
  return `${dateStr} ${hh}:${min}`;
}

export function formatTime(
  val?: string | Date | number | null,
  _configOverride?: Partial<ActiveFormattingConfig>
): string {
  const target = val == null || val === '' ? new Date() : val;
  const parts = parseDateParts(target);
  if (!parts) return '-';
  return `${pad2(parts.hours ?? 0)}:${pad2(parts.minutes ?? 0)}:${pad2(parts.seconds ?? 0)}`;
}

export function getStateLabel(
  dict: Record<string, StateLabelEntry>,
  state: string | null | undefined,
  language?: PreferenceLanguage
): { label: string; tone: string } {
  const key = state || '';
  const entry = dict[key];
  if (!entry) {
    return { label: key || '-', tone: 'text-slate-600 dark:text-slate-300' };
  }
  const lang = language ?? activeFormattingConfig.language;
  return {
    label: lang === 'en' && entry.labelEn ? entry.labelEn : entry.label,
    tone: entry.tone,
  };
}

export const SO_STATE_LABEL: Record<string, StateLabelEntry> = {
  draft: { label: 'Quotation', labelEn: 'Quotation', tone: 'text-slate-600 dark:text-slate-300' },
  confirmed: { label: 'Sales Order', labelEn: 'Sales Order', tone: 'text-sky-700 dark:text-sky-300' },
  locked: { label: 'Locked', labelEn: 'Locked', tone: 'text-emerald-700 dark:text-emerald-300' },
  in_production: {
    label: 'Sedang Produksi',
    labelEn: 'In Production',
    tone: 'text-amber-700 dark:text-amber-300',
  },
  ready: { label: 'Siap Kirim', labelEn: 'Ready to Deliver', tone: 'text-emerald-700 dark:text-emerald-300' },
  delivered: { label: 'DO Tervalidasi', labelEn: 'DO Validated', tone: 'text-emerald-800 dark:text-emerald-300' },
  delivered_unlocked: {
    label: 'DO Tervalidasi',
    labelEn: 'DO Validated',
    tone: 'text-emerald-800 dark:text-emerald-300',
  },
  invoiced: { label: 'Sudah Difakturkan', labelEn: 'Invoiced', tone: 'text-slate-800 dark:text-slate-200' },
  invoiced_unlocked: { label: 'Sudah Difakturkan', labelEn: 'Invoiced', tone: 'text-slate-800 dark:text-slate-200' },
  cancelled: { label: 'Dibatalkan', labelEn: 'Cancelled', tone: 'text-slate-500 dark:text-slate-400' },
};

export const MO_STAGE_LABEL: Record<string, StateLabelEntry> = {
  draft: {
    label: 'Draft (Jadwal PPIC)',
    labelEn: 'Draft (PPIC Schedule)',
    tone: 'text-slate-600 dark:text-slate-300',
  },
  material_check: {
    label: 'Cek Ketersediaan Bahan',
    labelEn: 'Material Availability Check',
    tone: 'text-amber-700 dark:text-amber-300',
  },
  weighing_mixing: {
    label: 'Penimbangan & Ekstraksi',
    labelEn: 'Weighing & Extraction',
    tone: 'text-sky-700 dark:text-sky-300',
  },
  filling_packaging: {
    label: 'Filling & Pengemasan',
    labelEn: 'Filling & Packaging',
    tone: 'text-indigo-700 dark:text-indigo-300',
  },
  qc_passed: {
    label: 'Lolos QC / Tervalidasi Leader',
    labelEn: 'QC Passed / Leader Validated',
    tone: 'text-emerald-700 dark:text-emerald-300',
  },
  done: {
    label: 'Selesai Batch (FG Diterima)',
    labelEn: 'Batch Done (FG Received)',
    tone: 'text-emerald-800 dark:text-emerald-300',
  },
  cancelled: { label: 'Dibatalkan', labelEn: 'Cancelled', tone: 'text-slate-500 dark:text-slate-400' },
};

export const MO_MATERIAL_LABEL: Record<string, StateLabelEntry> = {
  checking: { label: 'Mengecek Stok', labelEn: 'Checking Stock', tone: 'text-slate-600 dark:text-slate-300' },
  ready: {
    label: 'Bahan Tersedia (Siap Picking)',
    labelEn: 'Materials Ready (Ready to Pick)',
    tone: 'text-emerald-700 dark:text-emerald-300',
  },
  waiting_pr: {
    label: 'Menunggu PR Shortage',
    labelEn: 'Waiting PR Shortage',
    tone: 'text-amber-700 dark:text-amber-300',
  },
  waiting_po: {
    label: 'Menunggu PO Supplier',
    labelEn: 'Waiting Supplier PO',
    tone: 'text-amber-700 dark:text-amber-300',
  },
  waiting_client_material: {
    label: 'Menunggu Bahan Klien',
    labelEn: 'Waiting Client Material',
    tone: 'text-rose-700 dark:text-rose-300',
  },
  waiting_both: {
    label: 'Menunggu PR & Bahan Klien',
    labelEn: 'Waiting PR & Client Material',
    tone: 'text-rose-700 dark:text-rose-300',
  },
  waiting_picking: {
    label: 'Menunggu Picking Gudang',
    labelEn: 'Waiting Warehouse Picking',
    tone: 'text-sky-700 dark:text-sky-300',
  },
  picked_waiting_production: {
    label: 'Sudah Dipick (Tunggu Konfirmasi Produksi)',
    labelEn: 'Picked (Awaiting Production Confirm)',
    tone: 'text-indigo-700 dark:text-indigo-300',
  },
  issued_to_production: {
    label: 'Bahan Diterima Produksi',
    labelEn: 'Materials Issued to Production',
    tone: 'text-emerald-700 dark:text-emerald-300',
  },
};

export const PR_STATUS_LABEL: Record<string, StateLabelEntry> = {
  draft: { label: 'Draft', labelEn: 'Draft', tone: 'text-slate-600 dark:text-slate-300' },
  pending_approval: {
    label: 'Menunggu Persetujuan',
    labelEn: 'Pending Approval',
    tone: 'text-amber-700 dark:text-amber-300',
  },
  approved: {
    label: 'Disetujui (Siap PO)',
    labelEn: 'Approved (Ready for PO)',
    tone: 'text-emerald-700 dark:text-emerald-300',
  },
  rejected: { label: 'Ditolak', labelEn: 'Rejected', tone: 'text-rose-700 dark:text-rose-300' },
  converted_to_po: {
    label: 'Sudah Jadi PO',
    labelEn: 'Converted to PO',
    tone: 'text-sky-700 dark:text-sky-300',
  },
  cancelled: { label: 'Dibatalkan', labelEn: 'Cancelled', tone: 'text-slate-500 dark:text-slate-400' },
};

export const PICKING_STATUS_LABEL: Record<string, StateLabelEntry> = {
  waiting_warehouse: {
    label: 'Menunggu Picking Gudang',
    labelEn: 'Waiting Warehouse Picking',
    tone: 'text-amber-700 dark:text-amber-300',
  },
  partially_picked: {
    label: 'Dipick Sebagian',
    labelEn: 'Partially Picked',
    tone: 'text-sky-700 dark:text-sky-300',
  },
  picked_by_warehouse: {
    label: 'Sudah Dipick (Tunggu Produksi)',
    labelEn: 'Picked (Awaiting Production)',
    tone: 'text-indigo-700 dark:text-indigo-300',
  },
  received_by_production: {
    label: 'Diterima Produksi',
    labelEn: 'Received by Production',
    tone: 'text-emerald-700 dark:text-emerald-300',
  },
  done: { label: 'Selesai Konsumsi', labelEn: 'Consumption Done', tone: 'text-emerald-800 dark:text-emerald-300' },
  cancelled: { label: 'Dibatalkan', labelEn: 'Cancelled', tone: 'text-slate-500 dark:text-slate-400' },
};

export const FG_TRANSFER_STATUS_LABEL: Record<string, StateLabelEntry> = {
  pending_warehouse: {
    label: 'Menunggu Terima Gudang FG',
    labelEn: 'Waiting FG Warehouse Receipt',
    tone: 'text-amber-700 dark:text-amber-300',
  },
  received: {
    label: 'Diterima di WH-SHI/FG',
    labelEn: 'Received at WH-SHI/FG',
    tone: 'text-emerald-700 dark:text-emerald-300',
  },
};

export const MATERIAL_RETURN_STATUS_LABEL: Record<string, StateLabelEntry> = {
  requested: {
    label: 'Menunggu Terima Gudang RM',
    labelEn: 'Waiting RM Warehouse Receipt',
    tone: 'text-amber-700 dark:text-amber-300',
  },
  received_by_warehouse: {
    label: 'Diterima Kembali di WH-SHI/RM',
    labelEn: 'Returned to WH-SHI/RM',
    tone: 'text-emerald-700 dark:text-emerald-300',
  },
};

export const PO_STATE_LABEL: Record<string, StateLabelEntry> = {
  rfq: { label: 'PPw', labelEn: 'RFQ', tone: 'text-teal-700 dark:text-teal-300' },
  sent: { label: 'PPw Dikirim', labelEn: 'RFQ Sent', tone: 'text-sky-700 dark:text-sky-300' },
  ordered: { label: 'Order Pembelian', labelEn: 'Purchase Order', tone: 'text-emerald-700 dark:text-emerald-300' },
  received: { label: 'Diterima', labelEn: 'Received', tone: 'text-emerald-800 dark:text-emerald-300' },
  locked: { label: 'Locked', labelEn: 'Locked', tone: 'text-slate-700 dark:text-slate-200' },
  cancelled: { label: 'Dibatalkan', labelEn: 'Cancelled', tone: 'text-slate-500 dark:text-slate-400' },
};

export const CMR_STATE_LABEL: Record<string, StateLabelEntry> = {
  waiting_client: {
    label: 'Menunggu Kiriman Klien',
    labelEn: 'Waiting Client Shipment',
    tone: 'text-rose-700 dark:text-rose-300',
  },
  qc_checking: { label: 'Pemeriksaan QC', labelEn: 'QC Inspection', tone: 'text-amber-700 dark:text-amber-300' },
  received: {
    label: 'Diterima & Masuk Lot',
    labelEn: 'Received & Logged to Lot',
    tone: 'text-emerald-700 dark:text-emerald-300',
  },
};

export const INVOICE_STATE_LABEL: Record<string, StateLabelEntry> = {
  draft: { label: 'Draft', labelEn: 'Draft', tone: 'text-slate-600 dark:text-slate-300' },
  posted: {
    label: 'Menunggu Pembayaran',
    labelEn: 'Awaiting Payment',
    tone: 'text-amber-700 dark:text-amber-300',
  },
  paid: { label: 'Lunas', labelEn: 'Paid', tone: 'text-emerald-700 dark:text-emerald-300' },
};

export const GR_STATUS_LABEL: Record<string, StateLabelEntry> = {
  draft: { label: 'Draft', labelEn: 'Draft', tone: 'text-slate-600 dark:text-slate-300' },
  quarantined: {
    label: 'Di Karantina QC',
    labelEn: 'In QC Quarantine',
    tone: 'text-amber-700 dark:text-amber-300',
  },
  qc_pending: {
    label: 'Menunggu Inspeksi QC',
    labelEn: 'Pending QC Inspection',
    tone: 'text-sky-700 dark:text-sky-300',
  },
  qc_in_progress: {
    label: 'Sedang Diperiksa QC',
    labelEn: 'QC In Progress',
    tone: 'text-indigo-700 dark:text-indigo-300',
  },
  completed: {
    label: 'Selesai Validasi Gudang',
    labelEn: 'Warehouse Validation Done',
    tone: 'text-emerald-700 dark:text-emerald-300',
  },
  rejected: {
    label: 'Ditolak (Masuk Reject)',
    labelEn: 'Rejected (Moved to Reject)',
    tone: 'text-rose-700 dark:text-rose-300',
  },
};

export const QC_INCOMING_DECISION_LABEL: Record<string, StateLabelEntry> = {
  pending: {
    label: 'Menunggu Keputusan QC',
    labelEn: 'Awaiting QC Decision',
    tone: 'text-amber-700 dark:text-amber-300',
  },
  passed_full: { label: 'Lulus 100%', labelEn: '100% Passed', tone: 'text-emerald-700 dark:text-emerald-300' },
  passed_partial: { label: 'Lulus Sebagian', labelEn: 'Partially Passed', tone: 'text-sky-700 dark:text-sky-300' },
  conditional_sort: {
    label: 'Lulus Bersyarat (Perlu Sortir)',
    labelEn: 'Conditional Pass (Sorting Required)',
    tone: 'text-indigo-700 dark:text-indigo-300',
  },
  rejected_full: { label: 'Reject 100%', labelEn: '100% Rejected', tone: 'text-rose-700 dark:text-rose-300' },
};

export const QC_WORKFLOW_STATUS_LABEL: Record<string, StateLabelEntry> = {
  pending: { label: 'Antrean QC', labelEn: 'QC Queue', tone: 'text-amber-700 dark:text-amber-300' },
  sorting_requested: {
    label: 'Menunggu Sortir Gudang',
    labelEn: 'Waiting Warehouse Sorting',
    tone: 'text-indigo-700 dark:text-indigo-300',
  },
  sorted_by_warehouse: {
    label: 'Menunggu Konfirmasi QC',
    labelEn: 'Awaiting QC Confirmation',
    tone: 'text-sky-700 dark:text-sky-300',
  },
  finalized: {
    label: 'Siap Validasi Stok Gudang',
    labelEn: 'Ready for Stock Validation',
    tone: 'text-emerald-700 dark:text-emerald-300',
  },
  stock_validated: {
    label: 'Stok Tervalidasi Gudang',
    labelEn: 'Warehouse Stock Validated',
    tone: 'text-emerald-800 dark:text-emerald-300',
  },
};

export const REJECT_SOURCE_LABEL: Record<string, StateLabelEntry> = {
  incoming: {
    label: 'Reject Incoming (Vendor)',
    labelEn: 'Incoming Reject (Vendor)',
    tone: 'text-rose-700 dark:text-rose-300',
  },
  production: {
    label: 'Reject Produksi',
    labelEn: 'Production Reject',
    tone: 'text-amber-700 dark:text-amber-300',
  },
  internal: {
    label: 'Reject Internal Gudang',
    labelEn: 'Internal Warehouse Reject',
    tone: 'text-slate-700 dark:text-slate-300',
  },
};

export const VENDOR_RETURN_STATUS_LABEL: Record<string, StateLabelEntry> = {
  waiting_purchasing: {
    label: 'Menunggu Purchasing',
    labelEn: 'Waiting Purchasing',
    tone: 'text-rose-700 dark:text-rose-300',
  },
  contacted: { label: 'Vendor Dihubungi', labelEn: 'Vendor Contacted', tone: 'text-amber-700 dark:text-amber-300' },
  waiting_pickup: {
    label: 'Menunggu Pickup Vendor',
    labelEn: 'Waiting Vendor Pickup',
    tone: 'text-sky-700 dark:text-sky-300',
  },
  partially_returned: {
    label: 'Retur Parsial',
    labelEn: 'Partially Returned',
    tone: 'text-indigo-700 dark:text-indigo-300',
  },
  completed: { label: 'Retur Selesai', labelEn: 'Return Completed', tone: 'text-emerald-700 dark:text-emerald-300' },
  cancelled: { label: 'Dibatalkan', labelEn: 'Cancelled', tone: 'text-slate-500 dark:text-slate-400' },
};
