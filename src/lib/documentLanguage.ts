import type { PreferenceLanguage } from '../types/erp';

const STORAGE_KEY = 'shi_partner_doc_lang_v1';

const EXTERNAL_DOCUMENT_TYPES = new Set<string>([
  'sales_order',
  'purchase_order',
  'customer_do',
  'invoice',
  'vendor_bill',
  'payment_receipt',
  'shipping_label',
  'repair_order',
]);

export function isExternalDocumentType(docType: string): boolean {
  return EXTERNAL_DOCUMENT_TYPES.has(docType);
}

export function normalizeDocumentLanguage(
  raw: unknown,
  fallback: PreferenceLanguage = 'id'
): PreferenceLanguage {
  if (raw === 'en') return 'en';
  if (raw === 'id') return 'id';
  return fallback;
}

function readPartnerDocLangMap(): Record<string, PreferenceLanguage> {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const result: Record<string, PreferenceLanguage> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (v === 'id' || v === 'en') result[k] = v;
    }
    return result;
  } catch {
    return {};
  }
}

export function getSavedPartnerDocumentLanguage(
  partnerId?: number | null
): PreferenceLanguage | null {
  if (!partnerId || !Number.isInteger(partnerId) || partnerId <= 0) return null;
  const map = readPartnerDocLangMap();
  return map[String(partnerId)] ?? null;
}

export function savePartnerDocumentLanguage(
  partnerId: number | null | undefined,
  lang: PreferenceLanguage
): void {
  if (typeof localStorage === 'undefined') return;
  if (!partnerId || !Number.isInteger(partnerId) || partnerId <= 0) return;
  try {
    const map = readPartnerDocLangMap();
    map[String(partnerId)] = lang;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

export function getDefaultDocumentLanguage(
  docType: string,
  opts?: { partnerId?: number | null; uiLanguage?: PreferenceLanguage }
): PreferenceLanguage {
  const savedPartner = getSavedPartnerDocumentLanguage(opts?.partnerId);
  if (savedPartner) return savedPartner;
  // External partner-facing documents default to Indonesian independently of UI language.
  if (isExternalDocumentType(docType)) return 'id';
  return opts?.uiLanguage === 'en' ? 'en' : 'id';
}
