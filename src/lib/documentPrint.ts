import { getActiveCompanyHeaderId, getSelectedCompanyHeaderIds } from './api';
import type { CompanyAccessInfo, ErpUser } from '../types/erp';

export type PrintableDocumentType =
  | 'sales_order'
  | 'purchase_order'
  | 'delivery_instruction'
  | 'internal_do'
  | 'customer_do'
  | 'invoice'
  | 'payment_receipt'
  | 'shipping_label'
  | 'expense_claim'
  | 'expense_report'
  | 'repair_order';

function hasClientCompanyPermission(
  activeCompany: CompanyAccessInfo | null,
  companies: CompanyAccessInfo[],
  userRole: string | undefined,
  moduleKey: string,
  actionKey: string,
  requireCrossCompanyFinanceIfHomeShi = false
): boolean {
  if (!activeCompany) return false;
  if (userRole === 'admin' || activeCompany.role === 'admin') {
    return true;
  }
  if (!activeCompany.allowedModules.includes(moduleKey)) {
    return false;
  }
  const actions = activeCompany.allowedActions?.[moduleKey] || [];
  if (!actions.includes(actionKey)) {
    return false;
  }
  if (requireCrossCompanyFinanceIfHomeShi) {
    const homeCompany = companies.find((c) => c.isDefault) ?? companies[0];
    const isShiFinanceWorkingInTrading =
      homeCompany &&
      homeCompany.id !== activeCompany.id &&
      homeCompany.companyRole === 'manufacturer_maklon' &&
      activeCompany.companyRole === 'trading';
    if (isShiFinanceWorkingInTrading && !activeCompany.canCrossCompanyFinance) {
      return false;
    }
  }
  return true;
}

export function canViewPrintableDocument(params: {
  activeCompany: CompanyAccessInfo | null;
  companies: CompanyAccessInfo[];
  user: Pick<ErpUser, 'role'> | null;
  type: PrintableDocumentType;
  isBill?: boolean;
}): boolean {
  const { activeCompany, companies, user, type, isBill } = params;
  const role = user?.role;
  switch (type) {
    case 'sales_order':
      return (
        hasClientCompanyPermission(activeCompany, companies, role, 'sales', 'view') ||
        hasClientCompanyPermission(activeCompany, companies, role, 'invoicing', 'view')
      );
    case 'purchase_order':
      return (
        hasClientCompanyPermission(activeCompany, companies, role, 'purchase', 'view') ||
        hasClientCompanyPermission(activeCompany, companies, role, 'invoicing', 'view')
      );
    case 'delivery_instruction':
      return (
        hasClientCompanyPermission(activeCompany, companies, role, 'sales', 'view') ||
        hasClientCompanyPermission(activeCompany, companies, role, 'inventory', 'view')
      );
    case 'internal_do':
      return (
        hasClientCompanyPermission(activeCompany, companies, role, 'inventory', 'view') ||
        hasClientCompanyPermission(activeCompany, companies, role, 'sales', 'view')
      );
    case 'customer_do':
    case 'shipping_label':
      return (
        hasClientCompanyPermission(activeCompany, companies, role, 'sales', 'view') ||
        hasClientCompanyPermission(activeCompany, companies, role, 'inventory', 'view') ||
        hasClientCompanyPermission(activeCompany, companies, role, 'invoicing', 'view')
      );
    case 'invoice':
      if (isBill) {
        return (
          hasClientCompanyPermission(activeCompany, companies, role, 'invoicing', 'view', true) ||
          hasClientCompanyPermission(activeCompany, companies, role, 'purchase', 'view')
        );
      }
      return (
        hasClientCompanyPermission(activeCompany, companies, role, 'invoicing', 'view', true) ||
        hasClientCompanyPermission(activeCompany, companies, role, 'sales', 'view')
      );
    case 'payment_receipt':
      return hasClientCompanyPermission(activeCompany, companies, role, 'invoicing', 'view', true);
    case 'expense_claim':
    case 'expense_report':
      return (
        hasClientCompanyPermission(activeCompany, companies, role, 'expenses', 'view_own') ||
        hasClientCompanyPermission(activeCompany, companies, role, 'expenses', 'approve_team') ||
        hasClientCompanyPermission(activeCompany, companies, role, 'expenses', 'approve_all') ||
        hasClientCompanyPermission(activeCompany, companies, role, 'expenses', 'post') ||
        hasClientCompanyPermission(activeCompany, companies, role, 'expenses', 'pay') ||
        hasClientCompanyPermission(activeCompany, companies, role, 'expenses', 'configure')
      );
    case 'repair_order':
      return hasClientCompanyPermission(activeCompany, companies, role, 'repair', 'view');
    default:
      return false;
  }
}

function parseFilenameFromContentDisposition(header: string | null): string | null {
  if (!header) return null;
  const match = /filename="?([^";]+)"?/i.exec(header);
  return match?.[1]?.trim() || null;
}

export async function fetchDocumentPdfBlob(
  type: PrintableDocumentType,
  id: number,
  getToken: () => Promise<string | null>,
  options?: { download?: boolean; fallbackDocNumber?: string; lang?: 'id' | 'en' }
): Promise<{ blob: Blob; filename: string }> {
  const token = await getToken();
  const activeId = getActiveCompanyHeaderId();
  const selectedIds = getSelectedCompanyHeaderIds();

  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
    ...(activeId ? { 'X-Company-Id': String(activeId) } : {}),
    ...(selectedIds.length > 0 ? { 'X-Company-Ids': selectedIds.join(',') } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  const dl = options?.download ? '1' : '0';
  const langParam = options?.lang ? `&lang=${encodeURIComponent(options.lang)}` : '';
  const res = await fetch(
    `/api/documents/${encodeURIComponent(type)}/${id}/pdf?download=${dl}${langParam}`,
    {
      method: 'GET',
      credentials: 'include',
      headers,
    }
  );

  if (!res.ok) {
    const errPayload = await res.json().catch(() => ({}));
    throw new Error(
      errPayload?.error || `Gagal memuat PDF dokumen (${res.status}).`
    );
  }

  const blob = await res.blob();
  const fallbackBase = (options?.fallbackDocNumber || `${type}-${id}`)
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/-+/g, '-');
  const filename =
    parseFilenameFromContentDisposition(res.headers.get('Content-Disposition')) ||
    `${fallbackBase}.pdf`;

  return { blob, filename };
}

export async function fetchTemplateTestPdfBlob(
  documentType: string,
  getToken: () => Promise<string | null>,
  draftPayload?: Record<string, unknown>,
  docLang?: 'id' | 'en'
): Promise<{ blob: Blob; filename: string }> {
  const token = await getToken();
  const activeId = getActiveCompanyHeaderId();
  const selectedIds = getSelectedCompanyHeaderIds();

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
    ...(activeId ? { 'X-Company-Id': String(activeId) } : {}),
    ...(selectedIds.length > 0 ? { 'X-Company-Ids': selectedIds.join(',') } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  const langParam = docLang ? `?lang=${encodeURIComponent(docLang)}` : '';
  const res = await fetch(
    `/api/document-print-templates/${encodeURIComponent(documentType)}/test-pdf${langParam}`,
    {
      method: 'POST',
      credentials: 'include',
      headers,
      body: JSON.stringify({
        ...(draftPayload ?? {}),
        ...(docLang ? { docLang } : {}),
      }),
    }
  );

  if (!res.ok) {
    const errPayload = await res.json().catch(() => ({}));
    throw new Error(errPayload?.error || `Gagal membuat test PDF (${res.status}).`);
  }

  const blob = await res.blob();
  const filename =
    parseFilenameFromContentDisposition(res.headers.get('Content-Disposition')) ||
    `TEST-${documentType}.pdf`;
  return { blob, filename };
}

export async function fetchCombinedExpensePdfBlob(
  expenseIds: number[],
  mode: 'per_claim' | 'by_journal',
  getToken: () => Promise<string | null>,
  options?: { download?: boolean; lang?: 'id' | 'en' }
): Promise<{ blob: Blob; filename: string; docLang: 'id' | 'en'; count: number }> {
  const token = await getToken();
  const activeId = getActiveCompanyHeaderId();
  const selectedIds = getSelectedCompanyHeaderIds();

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
    ...(activeId ? { 'X-Company-Id': String(activeId) } : {}),
    ...(selectedIds.length > 0 ? { 'X-Company-Ids': selectedIds.join(',') } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  const res = await fetch('/api/expenses/print-combined', {
    method: 'POST',
    credentials: 'include',
    headers,
    body: JSON.stringify({
      expenseIds,
      mode,
      ...(options?.lang ? { docLang: options.lang } : {}),
    }),
  });

  if (!res.ok) {
    const errPayload = await res.json().catch(() => ({}));
    throw new Error(
      errPayload?.error || `Gagal memuat PDF bukti klaim biaya (${res.status}).`
    );
  }

  const blob = await res.blob();
  const filename =
    parseFilenameFromContentDisposition(res.headers.get('Content-Disposition')) ||
    `Bukti_Klaim_Biaya_${new Date().toISOString().slice(0, 10)}.pdf`;
  const docLang = res.headers.get('X-Document-Language') === 'en' ? 'en' : 'id';
  const count = Number(res.headers.get('X-Document-Count') || expenseIds.length) || expenseIds.length;

  return { blob, filename, docLang, count };
}

export function triggerPdfBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
