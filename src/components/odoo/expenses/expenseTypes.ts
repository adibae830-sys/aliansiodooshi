import type { CompanyAccessInfo, ErpUser } from '../../../types/erp';

export type ExpensesSubMenu =
  | 'my'
  | 'my_reports'
  | 'reports'
  | 'to_approve'
  | 'to_post'
  | 'all'
  | 'categories'
  | 'config';

export type ExpenseState =
  | 'draft'
  | 'submitted'
  | 'approved'
  | 'posted'
  | 'paid'
  | 'refused';

export type ExpenseReportState =
  | 'draft'
  | 'submitted'
  | 'approved'
  | 'posted'
  | 'done'
  | 'refused';

export type ExpenseReportPaymentStatus = 'not_paid' | 'partial' | 'paid';

export type ExpensePaymentMode = 'own_account' | 'company_account';

export interface ExpensePermissions {
  isAdmin: boolean;
  canViewOwn: boolean;
  canCreate: boolean;
  canCreateReport: boolean;
  canSubmit: boolean;
  canApproveTeam: boolean;
  canApproveAll: boolean;
  canPost: boolean;
  canPay: boolean;
  canConfigure: boolean;
  canApproveAny: boolean;
  canSeeAll: boolean;
  canAccessReports: boolean;
  canAccessToApprove: boolean;
  canAccessToPost: boolean;
  canAccessAll: boolean;
}

export function getExpensePermissions(
  user?: ErpUser | null,
  activeCompany?: CompanyAccessInfo | null
): ExpensePermissions {
  const isGlobalAdmin = user?.role === 'admin' && user?.approvalStatus === 'approved';
  const isCompanyAdmin = isGlobalAdmin || activeCompany?.role === 'admin';
  const actions = new Set<string>(activeCompany?.allowedActions?.expenses || []);

  const has = (act: string) => isCompanyAdmin || actions.has(act);
  const canViewOwn = has('view_own');
  const canCreate = has('create');
  const canCreateReport = has('create_report') || canCreate;
  const canSubmit = has('submit');
  const canApproveTeam = has('approve_team');
  const canApproveAll = has('approve_all');
  const canPost = has('post');
  const canPay = has('pay');
  const canConfigure = has('configure');
  const canApproveAny = canApproveTeam || canApproveAll;
  const canSeeAll = isCompanyAdmin || canApproveAll || canPost || canPay || canConfigure;
  const canAccessReports = canApproveAny || canPost || canPay || canConfigure || isCompanyAdmin;

  return {
    isAdmin: isCompanyAdmin,
    canViewOwn,
    canCreate,
    canCreateReport,
    canSubmit,
    canApproveTeam,
    canApproveAll,
    canPost,
    canPay,
    canConfigure,
    canApproveAny,
    canSeeAll,
    canAccessReports,
    canAccessToApprove: canApproveAny,
    canAccessToPost: canPost || canPay,
    canAccessAll: canSeeAll,
  };
}

export interface ExpenseCategoryRow {
  id: number;
  companyId: number;
  name: string;
  expenseAccountId: number;
  defaultTaxId: number | null;
  isActive: boolean;
  expenseAccount?: {
    id: number;
    code: string;
    name: string;
    accountType: string;
  } | null;
  defaultTax?: {
    id: number;
    code: string;
    name: string;
    rate: string;
    priceInclude?: boolean;
  } | null;
}

export interface ExpenseRow {
  id: number;
  companyId: number;
  reportId: number | null;
  expenseNumber: string;
  description: string;
  categoryId: number;
  categoryName: string | null;
  employeeUserId: number;
  employeeName: string;
  approverUserId: number | null;
  approverName: string | null;
  expenseDate: string;
  quantity: string;
  unitAmount: number;
  taxId: number | null;
  taxAmount: number;
  totalAmount: number;
  paymentMode: ExpensePaymentMode;
  approvalState: 'draft' | 'submitted' | 'approved' | 'refused';
  refuseReason: string | null;
  reference: string | null;
  notes: string | null;
  vendorPartnerId: number | null;
  journalEntryId: number | null;
  reversalEntryId: number | null;
  paymentId: number | null;
  state: ExpenseState;
  attachmentCount?: number;
  submittedAt: string | null;
  approvedAt: string | null;
  refusedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ExpenseReportRow {
  id: number;
  companyId: number;
  reportNumber: string;
  name: string;
  employeeUserId: number;
  employeeName: string;
  accountingDate: string;
  approverUserId: number | null;
  approverName: string | null;
  approvalState: 'draft' | 'submitted' | 'approved' | 'refused';
  refuseReason: string | null;
  submittedAt: string | null;
  approvedAt: string | null;
  journalEntryId: number | null;
  reversalEntryId: number | null;
  paymentId: number | null;
  paymentMode: ExpensePaymentMode;
  lineCount: number;
  totalAmount: number;
  totalTaxAmount?: number;
  untaxedAmount?: number;
  paidAmount: number;
  remainingAmount: number;
  paymentStatus: ExpenseReportPaymentStatus;
  state: ExpenseReportState;
  createdByUserId: number;
  createdAt: string;
  updatedAt: string;
}

export interface ExpenseReportLineRow extends ExpenseRow {
  accountCode: string | null;
  accountName: string | null;
  attachmentCount: number;
  duplicateCount: number;
}

export interface ExpenseReportPaymentRow {
  id: number;
  paymentNumber: string;
  paymentDate: string;
  amount: number;
  method: string;
  state: string;
  reference?: string | null;
  notes?: string | null;
}

export interface ExpenseAttachmentRow {
  id: number;
  companyId: number;
  expenseId: number;
  fileName: string;
  mimeType: string;
  fileSize: number;
  storageBucket: string;
  storagePath: string;
  uploadedByUserId: number;
  createdAt: string;
}

export interface ExpenseMessageRow {
  id: number;
  expenseId?: number;
  reportId?: number;
  userId: number;
  type: 'message' | 'note' | 'activity' | 'tracking' | 'attachment' | string;
  body: string;
  trackingJson: string | null;
  createdAt: string;
  authorName?: string | null;
  authorEmail?: string | null;
}

export interface ExpenseDuplicateRow {
  id: number;
  expenseNumber: string;
  description: string;
  expenseDate: string;
  totalAmount: number;
  categoryId: number;
  employeeUserId: number;
  state: ExpenseState;
  matchReason?: string;
}

export interface ExpenseJournalItemRow {
  id: number;
  accountId: number;
  label: string;
  debit: number;
  credit: number;
}

export interface ExpenseJournalEntryDetail {
  id: number;
  entryNumber: string;
  entryDate: string;
  state: string;
  reference?: string | null;
  items: ExpenseJournalItemRow[];
}

export interface ExpensePaymentInfo {
  id: number;
  paymentNumber: string;
  paymentDate: string;
  amount: number;
  method: string;
  reference?: string | null;
}

export interface ExpenseDetailPayload {
  expense: ExpenseRow;
  attachments: ExpenseAttachmentRow[];
  messages: ExpenseMessageRow[];
  duplicates: ExpenseDuplicateRow[];
  journalEntry: ExpenseJournalEntryDetail | null;
  payment: ExpensePaymentInfo | null;
}

export interface ExpenseReportDetailPayload {
  report: ExpenseReportRow;
  lines: ExpenseReportLineRow[];
  payments: ExpenseReportPaymentRow[];
  journalEntry: ExpenseJournalEntryDetail | null;
  messages: ExpenseMessageRow[];
  duplicatesByLine: Record<number, ExpenseDuplicateRow[]>;
}

export interface ExpenseReportKpi {
  toReport: { count: number; totalAmount: number };
  underValidation: { count: number; totalAmount: number };
  toBeReimbursed: { count: number; totalAmount: number };
}

export interface ExpenseReportListResponse {
  items: ExpenseReportRow[];
  total: number;
  sumAmount: number;
  sumPaidAmount: number;
  statusCounts: Record<ExpenseReportState, number>;
  limit: number;
  offset: number;
}

export interface ExpenseSummary {
  byState: Record<ExpenseState, { count: number; totalAmount: number }>;
  pendingApprovalCount: number;
  toPostCount: number;
  toPayCount: number;
  myTotalAmount: number;
  totalCount: number;
  byCategory: Array<{
    categoryId: number;
    categoryName: string;
    count: number;
    totalAmount: number;
  }>;
}

export interface ExpenseApproverMember {
  userCompanyId: number;
  userId: number;
  role: string;
  department: string;
  approvalLevel: number;
  expenseApproverUserId: number | null;
  expenseApproverName: string | null;
  displayName: string;
  email: string;
}

export function getExpenseStateBadgeClass(state: ExpenseState | ExpenseReportState): string {
  switch (state) {
    case 'draft':
      return 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-600';
    case 'submitted':
      return 'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-500/40';
    case 'approved':
      return 'bg-sky-50 text-sky-800 border-sky-300 dark:bg-sky-950/50 dark:text-sky-200 dark:border-sky-500/40';
    case 'posted':
      return 'bg-indigo-50 text-indigo-800 border-indigo-300 dark:bg-indigo-950/50 dark:text-indigo-200 dark:border-indigo-500/40';
    case 'paid':
    case 'done':
      return 'bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-500/40';
    case 'refused':
      return 'bg-rose-50 text-rose-800 border-rose-300 dark:bg-rose-950/50 dark:text-rose-200 dark:border-rose-500/40';
  }
}

export function getExpenseReportStateBadgeClass(state: ExpenseReportState): string {
  return getExpenseStateBadgeClass(state);
}

export function getPaymentStatusBadgeClass(status: ExpenseReportPaymentStatus): string {
  switch (status) {
    case 'paid':
      return 'bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-500/40';
    case 'partial':
      return 'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-500/40';
    case 'not_paid':
    default:
      return 'bg-slate-100 text-slate-600 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-600';
  }
}

/**
 * Mirrors server computeLineAmounts() so UI previews match backend totals exactly.
 * Inclusive tax applies ONLY when priceInclude === true.
 */
export function computeExpenseTaxPreview(
  enteredAmount: number,
  taxRatePercent: number,
  priceInclude: boolean
): { untaxedAmount: number; taxAmount: number; totalAmount: number } {
  const gross = Math.max(0, Math.round(Number(enteredAmount) || 0));
  const rate = Number.isFinite(taxRatePercent) && taxRatePercent > 0 ? taxRatePercent : 0;
  if (priceInclude && rate > 0) {
    const totalAmount = gross;
    const untaxedAmount = Math.round(totalAmount / (1 + rate / 100));
    return { untaxedAmount, taxAmount: totalAmount - untaxedAmount, totalAmount };
  }
  const untaxedAmount = gross;
  const taxAmount = Math.round((untaxedAmount * rate) / 100);
  return { untaxedAmount, taxAmount, totalAmount: untaxedAmount + taxAmount };
}

export function getSafeReceiptUrl(url: unknown): string | null {
  if (typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed || /[\u0000-\u001F\u007F]/.test(trimmed)) return null;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function formatReceiptSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const ALLOWED_RECEIPT_MIME = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

export const MAX_RECEIPT_FILE_BYTES = 5 * 1024 * 1024;
