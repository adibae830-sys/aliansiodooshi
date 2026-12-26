import type { CompanyAccessInfo, ErpUser } from '../../../types/erp';

export type ExpensesSubMenu =
  | 'my'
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

export type ExpensePaymentMode = 'own_account' | 'company_account';

export interface ExpensePermissions {
  isAdmin: boolean;
  canViewOwn: boolean;
  canCreate: boolean;
  canSubmit: boolean;
  canApproveTeam: boolean;
  canApproveAll: boolean;
  canPost: boolean;
  canPay: boolean;
  canConfigure: boolean;
  canApproveAny: boolean;
  canSeeAll: boolean;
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
  const canSubmit = has('submit');
  const canApproveTeam = has('approve_team');
  const canApproveAll = has('approve_all');
  const canPost = has('post');
  const canPay = has('pay');
  const canConfigure = has('configure');
  const canApproveAny = canApproveTeam || canApproveAll;
  const canSeeAll = isCompanyAdmin || canApproveAll || canPost || canPay || canConfigure;

  return {
    isAdmin: isCompanyAdmin,
    canViewOwn,
    canCreate,
    canSubmit,
    canApproveTeam,
    canApproveAll,
    canPost,
    canPay,
    canConfigure,
    canApproveAny,
    canSeeAll,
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
  } | null;
}

export interface ExpenseRow {
  id: number;
  companyId: number;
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

export interface ExpenseAttachmentRow {
  id: number;
  companyId: number;
  expenseId: number;
  fileName: string;
  mimeType: string;
  fileSize: number;
  storageBucket: string;
  storagePath: string;
  publicUrl: string;
  uploadedByUserId: number;
  createdAt: string;
}

export interface ExpenseMessageRow {
  id: number;
  expenseId: number;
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

export function getExpenseStateBadgeClass(state: ExpenseState): string {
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
      return 'bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-500/40';
    case 'refused':
      return 'bg-rose-50 text-rose-800 border-rose-300 dark:bg-rose-950/50 dark:text-rose-200 dark:border-rose-500/40';
  }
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
