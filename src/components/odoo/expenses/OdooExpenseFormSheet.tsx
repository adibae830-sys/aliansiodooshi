import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpenCheck,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  Eye,
  FileText,
  FolderPlus,
  Image as ImageIcon,
  Loader2,
  Paperclip,
  RotateCcw,
  Save,
  Scissors,
  Send,
  Trash2,
  UploadCloud,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import type { ChartAccount, Partner, TaxConfiguration, WorkspaceMember } from '../../../types/erp';
import { formatDate, formatIDR } from '../../../lib/format';
import { useI18n } from '../../../lib/i18n';
import { SkeletonForm } from '../../ui/Skeleton';
import { OdooExpenseChatter } from './OdooExpenseChatter';
import { OdooMany2One, type LookupPartnerItem } from '../OdooMany2One';
import {
  ALLOWED_RECEIPT_MIME,
  type ExpenseAttachmentRow,
  type ExpenseCategoryRow,
  type ExpenseDetailPayload,
  type ExpenseDuplicateRow,
  type ExpenseMessageRow,
  type ExpensePaymentMode,
  type ExpensePermissions,
  type ExpenseRow,
  type ExpenseState,
  MAX_RECEIPT_FILE_BYTES,
  computeExpenseTaxPreview,
  formatReceiptSize,
  getExpenseStateBadgeClass,
  getSafeReceiptUrl,
} from './expenseTypes';

const EXPENSE_PARTNER_PARAMS = { type: 'all' } as const;

const STATUS_STEPS: Array<'draft' | 'submitted' | 'approved' | 'paid'> = [
  'draft',
  'submitted',
  'approved',
  'paid',
];

function getPipelineStepLabelKey(step: 'draft' | 'submitted' | 'approved' | 'paid'): string {
  switch (step) {
    case 'draft':
      return 'expenses.lineState.to_submit';
    case 'submitted':
      return 'expenses.state.submitted';
    case 'approved':
      return 'expenses.state.approved';
    case 'paid':
      return 'expenses.report.state.done';
  }
}

function getLineStateLabelKey(state: ExpenseState): string {
  if (state === 'draft') return 'expenses.lineState.to_submit';
  if (state === 'paid') return 'expenses.report.state.done';
  return `expenses.state.${state}`;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export interface ExpenseFormSavePayload {
  description: string;
  categoryId: number;
  employeeUserId?: number;
  expenseDate: string;
  quantity: number;
  unitAmount: number;
  totalAmount: number;
  taxId: number | null;
  paymentMode: ExpensePaymentMode;
  vendorPartnerId: number | null;
  reference: string | null;
  notes: string | null;
}

interface OdooExpenseFormSheetProps {
  isNew: boolean;
  loading: boolean;
  busy: boolean;
  detail: ExpenseDetailPayload | null;
  categories: ExpenseCategoryRow[];
  taxes: TaxConfiguration[];
  partners: Partner[];
  accounts: ChartAccount[];
  members: WorkspaceMember[];
  currentUserId: number;
  currentAuthorName: string;
  companyName: string;
  permissions: ExpensePermissions;
  accentColor: string;
  onBack: () => void;
  onSave: (payload: ExpenseFormSavePayload, pendingFiles: File[]) => Promise<void>;
  onCreateReport: (expense: ExpenseRow) => void;
  onOpenParentReport?: (reportId: number) => void;
  onSubmit: () => Promise<void>;
  onApprove: () => Promise<void>;
  onOpenRefuse: () => void;
  onOpenDuplicateApprove: () => void;
  onOpenPost: () => void;
  onOpenPay: () => void;
  onOpenReset: () => void;
  onOpenSplit: () => void;
  onDelete: () => Promise<void>;
  onUploadFiles: (expenseId: number, files: File[]) => Promise<void>;
  onDeleteAttachment: (expenseId: number, attachment: ExpenseAttachmentRow) => Promise<void>;
  onGetAttachmentUrl: (expenseId: number, attachmentId: number) => Promise<string | null>;
  onLoadMessages: (expenseId: number) => Promise<ExpenseMessageRow[]>;
  onCreateMessage: (
    expenseId: number,
    payload: { type: 'message' | 'note' | 'activity'; body: string }
  ) => Promise<ExpenseMessageRow | null>;
  onNotifyError: (msg: string) => void;
}

export function OdooExpenseFormSheet({
  isNew,
  loading,
  busy,
  detail,
  categories,
  taxes,
  partners,
  accounts,
  members,
  currentUserId,
  currentAuthorName,
  companyName,
  permissions,
  accentColor,
  onBack,
  onSave,
  onCreateReport,
  onOpenParentReport,
  onSubmit,
  onApprove,
  onOpenRefuse,
  onOpenDuplicateApprove,
  onOpenPost,
  onOpenPay,
  onOpenReset,
  onOpenSplit,
  onDelete,
  onUploadFiles,
  onDeleteAttachment,
  onGetAttachmentUrl,
  onLoadMessages,
  onCreateMessage,
  onNotifyError,
}: OdooExpenseFormSheetProps) {
  const { t } = useI18n();
  const expense: ExpenseRow | null = detail?.expense ?? null;
  const attachments: ExpenseAttachmentRow[] = detail?.attachments ?? [];
  const duplicates: ExpenseDuplicateRow[] = detail?.duplicates ?? [];
  const journalEntry = detail?.journalEntry ?? null;
  const payment = detail?.payment ?? null;

  const state: ExpenseState = isNew ? 'draft' : expense?.state ?? 'draft';
  const isEditable = isNew || state === 'draft';

  const activeCategories = useMemo(
    () => categories.filter((c) => c.isActive || (expense && c.id === expense.categoryId)),
    [categories, expense]
  );

  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState<string>('');
  const [employeeUserId, setEmployeeUserId] = useState<string>(String(currentUserId || ''));
  const [expenseDate, setExpenseDate] = useState<string>(todayIso);
  const [enteredTotal, setEnteredTotal] = useState<string>('');
  const [taxId, setTaxId] = useState<string>('');
  const [paymentMode, setPaymentMode] = useState<ExpensePaymentMode>('own_account');
  const [vendorPartnerId, setVendorPartnerId] = useState<string>('');
  const [reference, setReference] = useState<string>('');
  const [notes, setNotes] = useState<string>('');

  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [pendingDeleteAtt, setPendingDeleteAtt] = useState<ExpenseAttachmentRow | null>(null);
  const [loadingPreviewId, setLoadingPreviewId] = useState<number | null>(null);
  const [previewState, setPreviewState] = useState<{
    att: ExpenseAttachmentRow;
    url: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setConfirmDeleteOpen(false);
    setPendingDeleteAtt(null);
    setPreviewState(null);
    setLoadingPreviewId(null);
    if (isNew) {
      setDescription('');
      const firstCat = categories.find((c) => c.isActive);
      setCategoryId(firstCat ? String(firstCat.id) : '');
      setEmployeeUserId(String(currentUserId || ''));
      setExpenseDate(todayIso());
      setEnteredTotal('');
      setTaxId(firstCat?.defaultTaxId ? String(firstCat.defaultTaxId) : '');
      setPaymentMode('own_account');
      setVendorPartnerId('');
      setReference('');
      setNotes('');
      setPendingFiles([]);
      return;
    }
    if (expense) {
      setDescription(expense.description);
      setCategoryId(String(expense.categoryId));
      setEmployeeUserId(String(expense.employeeUserId));
      setExpenseDate(expense.expenseDate);
      const txObj = taxes.find((x) => x.id === expense.taxId);
      setEnteredTotal(
        String(
          txObj?.priceInclude
            ? expense.totalAmount
            : Math.round((Number(expense.quantity) || 1) * (expense.unitAmount || 0)) || expense.totalAmount
        )
      );
      setTaxId(expense.taxId ? String(expense.taxId) : '');
      setPaymentMode(expense.paymentMode);
      setVendorPartnerId(expense.vendorPartnerId ? String(expense.vendorPartnerId) : '');
      setReference(expense.reference || '');
      setNotes(expense.notes || '');
      setPendingFiles([]);
    }
  }, [isNew, expense?.id, expense?.updatedAt, currentUserId]);

  const taxInfoMap = useMemo(() => {
    const map = new Map<string, TaxConfiguration>();
    for (const tx of taxes) map.set(String(tx.id), tx);
    return map;
  }, [taxes]);

  const accountMap = useMemo(() => {
    const map = new Map<number, ChartAccount>();
    for (const acc of accounts) map.set(acc.id, acc);
    return map;
  }, [accounts]);

  const selectedCategory = useMemo(
    () => categories.find((c) => String(c.id) === categoryId) ?? null,
    [categories, categoryId]
  );

  const derivedAccountLabel = useMemo(() => {
    if (!selectedCategory) return '-';
    if (selectedCategory.expenseAccount) {
      return `${selectedCategory.expenseAccount.code} ${selectedCategory.expenseAccount.name}`;
    }
    const acc = accountMap.get(selectedCategory.expenseAccountId);
    return acc ? `${acc.code} ${acc.name}` : `#${selectedCategory.expenseAccountId}`;
  }, [selectedCategory, accountMap]);

  const selectedTax = taxId ? taxInfoMap.get(taxId) ?? null : null;
  const isTaxInclusive = Boolean(selectedTax?.priceInclude);

  const { untaxedAmount, taxAmount, totalAmount } = useMemo(() => {
    const rawTotal = Math.round(Number(enteredTotal) || 0);
    const rate = selectedTax ? Number(selectedTax.rate) || 0 : 0;
    return computeExpenseTaxPreview(rawTotal, rate, isTaxInclusive);
  }, [enteredTotal, selectedTax, isTaxInclusive]);

  const handleCategoryChange = (nextCatId: string) => {
    setCategoryId(nextCatId);
    const cat = categories.find((c) => String(c.id) === nextCatId);
    if (cat && isEditable) {
      setTaxId(cat.defaultTaxId ? String(cat.defaultTaxId) : '');
    }
  };

  const handleSaveClick = async () => {
    const desc = description.trim();
    if (!desc) {
      onNotifyError(t('expenses.toast.validationDesc'));
      return;
    }
    const catNum = Number(categoryId);
    if (!catNum) {
      onNotifyError(t('expenses.toast.validationCat'));
      return;
    }
    const totalInput = Math.round(Number(enteredTotal) || 0);
    if (totalInput <= 0) {
      onNotifyError(t('expenses.toast.validationAmount'));
      return;
    }
    await onSave(
      {
        description: desc,
        categoryId: catNum,
        employeeUserId:
          isNew && (permissions.isAdmin || permissions.canConfigure) && Number(employeeUserId)
            ? Number(employeeUserId)
            : undefined,
        expenseDate,
        quantity: 1,
        unitAmount: totalInput,
        totalAmount: totalInput,
        taxId: taxId ? Number(taxId) : null,
        paymentMode,
        vendorPartnerId: vendorPartnerId ? Number(vendorPartnerId) : null,
        reference: reference.trim() || null,
        notes: notes.trim() || null,
      },
      pendingFiles
    );
    setPendingFiles([]);
  };

  const processIncomingFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    const valid: File[] = [];
    for (const file of files) {
      const mimeOk = ALLOWED_RECEIPT_MIME.has(file.type) || /\.(pdf|png|jpe?g|webp)$/i.test(file.name);
      if (!mimeOk) {
        onNotifyError(t('expenses.receipt.typeInvalid', { name: file.name }));
        continue;
      }
      if (file.size > MAX_RECEIPT_FILE_BYTES) {
        onNotifyError(t('expenses.receipt.tooLarge', { name: file.name }));
        continue;
      }
      valid.push(file);
    }
    if (valid.length === 0) return;

    if (isNew || !expense) {
      setPendingFiles((prev) => [...prev, ...valid]);
      return;
    }
    setUploadingFiles(true);
    try {
      await onUploadFiles(expense.id, valid);
    } finally {
      setUploadingFiles(false);
    }
  };

  const handlePreviewAttachment = async (att: ExpenseAttachmentRow) => {
    if (!expense || loadingPreviewId === att.id) return;
    setLoadingPreviewId(att.id);
    try {
      const signedUrl = await onGetAttachmentUrl(expense.id, att.id);
      const safeUrl = getSafeReceiptUrl(signedUrl);
      if (safeUrl) {
        setPreviewState({ att, url: safeUrl });
      }
    } finally {
      setLoadingPreviewId(null);
    }
  };

  const isOwnRecord = expense ? expense.employeeUserId === currentUserId : true;
  const hasReport = Boolean(expense?.reportId);
  const canCreateReportBtn =
    !isNew &&
    Boolean(expense) &&
    state === 'draft' &&
    !hasReport &&
    permissions.canCreateReport &&
    (isOwnRecord || permissions.isAdmin || permissions.canSeeAll);
  const canSubmit =
    !isNew &&
    !hasReport &&
    state === 'draft' &&
    permissions.canSubmit &&
    (isOwnRecord || permissions.isAdmin || permissions.canSeeAll);
  const canApproveBtn =
    !isNew &&
    !hasReport &&
    state === 'submitted' &&
    permissions.canApproveAny &&
    (permissions.isAdmin || !isOwnRecord);
  const canPostBtn = !isNew && !hasReport && state === 'approved' && permissions.canPost;
  const canPayBtn =
    !isNew &&
    !hasReport &&
    state === 'posted' &&
    expense?.paymentMode === 'own_account' &&
    permissions.canPay;
  const canSplitBtn =
    !isNew &&
    !hasReport &&
    (state === 'draft' || state === 'submitted') &&
    (permissions.canCreate || permissions.canApproveAny);
  const canResetBtn =
    !isNew &&
    !hasReport &&
    state !== 'draft' &&
    (state === 'refused'
      ? isOwnRecord || permissions.canApproveAny || permissions.isAdmin
      : state === 'submitted'
        ? isOwnRecord || permissions.canApproveAny || permissions.isAdmin
        : permissions.canPost || permissions.canPay || permissions.isAdmin);
  const canDeleteBtn =
    !isNew &&
    !hasReport &&
    (state === 'draft' || state === 'refused') &&
    permissions.canCreate &&
    (isOwnRecord || permissions.isAdmin || permissions.canConfigure);

  const pipelineIndex = useMemo(() => {
    if (state === 'paid' || state === 'posted') return 3;
    if (state === 'approved') return 2;
    if (state === 'submitted') return 1;
    return 0;
  }, [state]);

  if (loading && !isNew) {
    return (
      <div className="p-4 sm:p-6 max-w-6xl mx-auto w-full space-y-4">
        <SkeletonForm fields={8} />
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-48px)] w-full flex flex-col">
      {/* Sticky Odoo Form Control Bar */}
      <div className="erp-sticky-controlbar border-b border-[#2E7D32]/15 dark:border-slate-700 px-4 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="px-2.5 py-1.5 text-xs font-medium rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{t('expenses.btn.back')}</span>
          </button>

          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
            {isNew ? t('expenses.form.newTitle') : expense?.expenseNumber || '-'}
          </div>
          {!isNew && expense && (
            <span
              className={`px-2 py-0.5 text-[11px] font-semibold rounded border ${getExpenseStateBadgeClass(state)}`}
            >
              {t(getLineStateLabelKey(state))}
            </span>
          )}
          {!isNew && expense?.reportId && onOpenParentReport && (
            <button
              type="button"
              onClick={() => onOpenParentReport(expense.reportId!)}
              className="px-2 py-0.5 text-[11px] font-medium rounded border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 inline-flex items-center gap-1"
            >
              <span>{t('expenses.form.openReport', { id: expense.reportId })}</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={busy || uploadingFiles}
            onClick={() => fileInputRef.current?.click()}
            className="px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 rounded inline-flex items-center gap-1.5 disabled:opacity-60"
          >
            <Paperclip className="w-3.5 h-3.5" />
            <span>{t('expenses.btn.attachReceipt')}</span>
          </button>
          {canCreateReportBtn && expense && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onCreateReport(expense)}
              className="px-3.5 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5 disabled:opacity-60"
              style={{ backgroundColor: accentColor }}
            >
              <FolderPlus className="w-3.5 h-3.5" />
              <span>{t('expenses.report.btnCreate')}</span>
            </button>
          )}
          {isEditable && (isNew ? permissions.canCreate : permissions.canCreate && (isOwnRecord || permissions.canSeeAll)) && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSaveClick()}
              className="px-3.5 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5 disabled:opacity-60"
              style={{ backgroundColor: accentColor }}
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>{t('expenses.btn.save')}</span>
            </button>
          )}
          {canSubmit && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void onSubmit()}
              className="px-3.5 py-1.5 text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white rounded inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{t('expenses.btn.submit')}</span>
            </button>
          )}
          {canApproveBtn && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  duplicates.length > 0 ? onOpenDuplicateApprove() : void onApprove()
                }
                className="px-3.5 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{t('expenses.btn.approve')}</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={onOpenRefuse}
                className="px-3 py-1.5 text-xs font-medium border border-rose-300 dark:border-rose-500/50 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-200 hover:bg-rose-100 dark:hover:bg-rose-900/50 rounded inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>{t('expenses.btn.refuse')}</span>
              </button>
            </>
          )}
          {canPostBtn && (
            <button
              type="button"
              disabled={busy}
              onClick={onOpenPost}
              className="px-3.5 py-1.5 text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              <BookOpenCheck className="w-3.5 h-3.5" />
              <span>{t('expenses.btn.post')}</span>
            </button>
          )}
          {canPayBtn && (
            <button
              type="button"
              disabled={busy}
              onClick={onOpenPay}
              className="px-3.5 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              <Wallet className="w-3.5 h-3.5" />
              <span>{t('expenses.btn.pay')}</span>
            </button>
          )}
          {canSplitBtn && (
            <button
              type="button"
              disabled={busy}
              onClick={onOpenSplit}
              className="px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 rounded inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              <Scissors className="w-3.5 h-3.5" />
              <span>{t('expenses.btn.splitExpense')}</span>
            </button>
          )}
          {canResetBtn && (
            <button
              type="button"
              disabled={busy}
              onClick={onOpenReset}
              className="px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 rounded inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t('expenses.btn.reset')}</span>
            </button>
          )}
          {canDeleteBtn && (
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirmDeleteOpen(true)}
              className="px-2.5 py-1.5 text-xs font-medium border border-rose-200 dark:border-rose-500/40 bg-white dark:bg-slate-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded inline-flex items-center gap-1 disabled:opacity-60"
              title={t('expenses.btn.delete')}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Inline Delete Confirmation Banner */}
      {confirmDeleteOpen && expense && (
        <div className="px-4 sm:px-5 py-2.5 bg-rose-50 dark:bg-rose-950/50 border-b border-rose-200 dark:border-rose-500/40 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-900 dark:text-rose-200">
          <span>{t('expenses.toast.deleteConfirm', { number: expense.expenseNumber })}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmDeleteOpen(false)}
              className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200"
            >
              {t('common.cancel')}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setConfirmDeleteOpen(false);
                void onDelete();
              }}
              className="px-3 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white font-semibold"
            >
              {t('expenses.btn.delete')}
            </button>
          </div>
        </div>
      )}

      {/* Main Content: Sheet + Chatter */}
      <div className="p-4 sm:p-5 w-full max-w-[1440px] mx-auto grid grid-cols-1 xl:grid-cols-12 gap-4 items-start flex-1">
        <div className="xl:col-span-8 space-y-4">
          {/* Statusbar card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md shadow-sm overflow-hidden">
            {/* Odoo Pipeline Status Bar */}
            <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 flex flex-wrap items-center justify-end gap-1 text-[11px]">
              {state === 'refused' ? (
                <span className="px-3 py-1 rounded font-semibold bg-rose-600 text-white">
                  {t('expenses.state.refused')}
                </span>
              ) : (
                STATUS_STEPS.map((step, idx) => {
                  const isCurrent = idx === pipelineIndex;
                  const isPassed = idx < pipelineIndex;
                  return (
                    <div key={step} className="inline-flex items-center gap-1">
                      {idx > 0 && (
                        <ChevronRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600" />
                      )}
                      <span
                        className={`px-2.5 py-1 rounded font-medium transition-colors ${
                          isCurrent
                            ? 'text-white font-semibold shadow-xs'
                            : isPassed
                              ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                              : 'text-slate-400 dark:text-slate-500'
                        }`}
                        style={isCurrent ? { backgroundColor: accentColor } : undefined}
                      >
                        {t(getPipelineStepLabelKey(step))}
                      </span>
                    </div>
                  );
                })
              )}
            </div>

            {/* Refused Banner */}
            {state === 'refused' && expense?.refuseReason && (
              <div className="mx-5 mt-4 rounded border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 p-3 flex items-start gap-2.5 text-xs text-rose-900 dark:text-rose-200">
                <XCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                <div>
                  <div className="font-semibold">{t('expenses.form.refusedBannerTitle')}</div>
                  <p className="mt-0.5 whitespace-pre-wrap">{expense.refuseReason}</p>
                </div>
              </div>
            )}

            {/* Duplicate Detection Banner */}
            {!isNew && duplicates.length > 0 && (
              <div className="mx-5 mt-4 rounded border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 p-3 flex flex-wrap items-start justify-between gap-3 text-xs text-amber-950 dark:text-amber-100">
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                  <div className="min-w-0">
                    <div className="font-semibold">
                      {t('expenses.form.duplicateBannerTitle', { count: duplicates.length })}
                    </div>
                    <p className="text-[11px] opacity-90 mt-0.5">
                      {t('expenses.form.duplicateBannerDesc')}
                    </p>
                  </div>
                </div>
                {canApproveBtn && (
                  <button
                    type="button"
                    onClick={onOpenDuplicateApprove}
                    className="px-3 py-1 text-[11px] font-semibold bg-amber-600 hover:bg-amber-700 text-white rounded shrink-0"
                  >
                    {t('expenses.btn.confirmDuplicate')}
                  </button>
                )}
              </div>
            )}

            {/* Form Body */}
            <div className="p-5 space-y-5 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  {t('expenses.form.description')} *
                </label>
                <input
                  type="text"
                  disabled={!isEditable}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={t('expenses.form.descriptionPh')}
                  className="w-full px-3 py-2 text-sm font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded text-slate-900 dark:text-slate-100 disabled:bg-slate-50 dark:disabled:bg-slate-800/50 disabled:text-slate-600 dark:disabled:text-slate-300 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t('expenses.form.category')} *
                  </label>
                  <select
                    disabled={!isEditable}
                    value={categoryId}
                    onChange={(e) => handleCategoryChange(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded text-slate-900 dark:text-slate-100 disabled:bg-slate-50 dark:disabled:bg-slate-800/50"
                  >
                    <option value="">{t('expenses.form.categoryPh')}</option>
                    {activeCategories.map((c) => (
                      <option key={c.id} value={String(c.id)}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t('expenses.form.date')} *
                  </label>
                  <input
                    type="date"
                    disabled={!isEditable}
                    value={expenseDate}
                    onChange={(e) => setExpenseDate(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded text-slate-900 dark:text-slate-100 disabled:bg-slate-50 dark:disabled:bg-slate-800/50"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t('expenses.form.employee')}
                  </label>
                  {isNew && (permissions.isAdmin || permissions.canConfigure) && members.length > 0 ? (
                    <select
                      value={employeeUserId}
                      onChange={(e) => setEmployeeUserId(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded text-slate-900 dark:text-slate-100"
                    >
                      {members.map((m) => (
                        <option key={m.userId} value={String(m.userId)}>
                          {m.fullName || m.email}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-slate-700 dark:text-slate-200">
                      {expense?.employeeName || currentAuthorName}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t('expenses.form.approver')}
                  </label>
                  <div className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-slate-700 dark:text-slate-200">
                    {expense?.approverName || t('expenses.form.autoApprove')}
                  </div>
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t('expenses.form.paymentMode')}
                  </label>
                  <div className="flex flex-wrap gap-3 pt-1">
                    {(['own_account', 'company_account'] as const).map((pm) => (
                      <label
                        key={pm}
                        className={`inline-flex items-center gap-1.5 cursor-pointer text-slate-800 dark:text-slate-200 ${!isEditable ? 'opacity-70 cursor-not-allowed' : ''}`}
                      >
                        <input
                          type="radio"
                          disabled={!isEditable}
                          name="expensePaymentMode"
                          value={pm}
                          checked={paymentMode === pm}
                          onChange={() => setPaymentMode(pm)}
                          className="accent-emerald-600"
                        />
                        <span>{t(`expenses.mode.${pm}`)}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t('expenses.form.vendor')}
                  </label>
                  <OdooMany2One<LookupPartnerItem>
                    entity="partners"
                    source="expenses"
                    value={vendorPartnerId ? Number(vendorPartnerId) : null}
                    selectedLabel={
                      vendorPartnerId
                        ? partners.find((p) => String(p.id) === vendorPartnerId)?.name || ''
                        : ''
                    }
                    disabled={!isEditable}
                    allowClear
                    extraParams={EXPENSE_PARTNER_PARAMS}
                    placeholder={t('expenses.form.noVendor')}
                    onChange={(id) => setVendorPartnerId(id ? String(id) : '')}
                    getLabel={(p) => p.name}
                    getSublabel={(p) => p.city || p.partnerType}
                    inputClassName="w-full px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded text-xs text-slate-900 dark:text-slate-100 disabled:bg-slate-50 dark:disabled:bg-slate-800/50"
                  />
                </div>
              </div>

              {/* Direct Total + Included taxes + Account + Company */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t('expenses.form.totalAmount')} *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    disabled={!isEditable}
                    value={enteredTotal}
                    onChange={(e) => setEnteredTotal(e.target.value)}
                    placeholder="0"
                    className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded text-slate-900 dark:text-slate-100 font-mono text-sm font-semibold tabular-nums disabled:bg-slate-50 dark:disabled:bg-slate-800/50"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t('expenses.form.includedTaxes')}
                  </label>
                  <select
                    disabled={!isEditable}
                    value={taxId}
                    onChange={(e) => setTaxId(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded text-slate-900 dark:text-slate-100 disabled:bg-slate-50 dark:disabled:bg-slate-800/50"
                  >
                    <option value="">{t('expenses.form.noTax')}</option>
                    {taxes.map((tx) => (
                      <option key={tx.id} value={String(tx.id)}>
                        {tx.code} — {tx.name} ({tx.rate}%)
                        {tx.priceInclude ? ` · ${t('expenses.form.taxInclusiveBadge')}` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t('expenses.form.account')}
                  </label>
                  <div className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 font-mono text-[11px] text-slate-700 dark:text-slate-200">
                    {derivedAccountLabel}
                  </div>
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t('expenses.report.colCompany')}
                  </label>
                  <div className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-slate-700 dark:text-slate-200">
                    {companyName}
                  </div>
                </div>
              </div>

              {/* Bill Reference & Notes */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t('expenses.form.billReference')}
                  </label>
                  <input
                    type="text"
                    disabled={!isEditable}
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    placeholder={t('expenses.form.referencePh')}
                    className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded text-slate-900 dark:text-slate-100 disabled:bg-slate-50 dark:disabled:bg-slate-800/50"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t('expenses.form.notes')}
                  </label>
                  <textarea
                    rows={2}
                    disabled={!isEditable}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder={t('expenses.form.notesPh')}
                    className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded text-slate-900 dark:text-slate-100 disabled:bg-slate-50 dark:disabled:bg-slate-800/50"
                  />
                </div>
              </div>

              {/* Totals Summary */}
              <div className="flex justify-end pt-3 border-t border-slate-200 dark:border-slate-700">
                <div className="w-full sm:w-80 space-y-1.5 text-xs">
                  <div className="flex justify-between text-slate-600 dark:text-slate-400">
                    <span>{t('expenses.form.subtotal')}</span>
                    <span className="font-mono tabular-nums">{formatIDR(untaxedAmount)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600 dark:text-slate-400">
                    <span>
                      {t('expenses.form.taxAmount')}
                      {selectedTax && (
                        <span className="ml-1 text-[10px] text-slate-400">
                          ({isTaxInclusive
                            ? t('expenses.form.taxInclusiveBadge')
                            : t('expenses.form.taxExclusiveBadge')})
                        </span>
                      )}
                    </span>
                    <span className="font-mono tabular-nums">{formatIDR(taxAmount)}</span>
                  </div>
                  <div className="flex justify-between text-sm font-bold text-slate-900 dark:text-slate-100 pt-1.5 border-t border-slate-200 dark:border-slate-700">
                    <span>{t('expenses.form.totalAmount')}</span>
                    <span className="font-mono tabular-nums">{formatIDR(totalAmount)}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Drag & Drop Multi-File Receipt Upload Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md shadow-sm p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
                <Paperclip className="w-4 h-4 text-slate-500" />
                <span>
                  {t('expenses.receipt.heading', {
                    count: attachments.length + pendingFiles.length,
                  })}
                </span>
              </h3>
              {uploadingFiles && (
                <span className="text-[11px] text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>{t('common.processing')}</span>
                </span>
              )}
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                void processIncomingFiles(e.dataTransfer.files);
              }}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className={`border-2 border-dashed rounded-md p-5 text-center cursor-pointer transition-colors ${
                dragActive
                  ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30'
                  : 'border-slate-300 dark:border-slate-600 hover:border-emerald-500/70 bg-slate-50/50 dark:bg-slate-800/30'
              }`}
            >
              <UploadCloud className="w-6 h-6 mx-auto mb-1.5 text-slate-400 dark:text-slate-500" />
              <div className="font-medium text-slate-800 dark:text-slate-200">
                {t('expenses.receipt.dropTitle')}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {t('expenses.receipt.dropHint')}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files) {
                    void processIncomingFiles(e.target.files);
                  }
                  e.target.value = '';
                }}
              />
            </div>

            {pendingFiles.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] text-amber-700 dark:text-amber-300">
                  {t('expenses.receipt.pendingHint', { count: pendingFiles.length })}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {pendingFiles.map((f, idx) => (
                    <div
                      key={`${f.name}-${idx}`}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded border border-amber-200 dark:border-amber-500/40 bg-amber-50/50 dark:bg-amber-950/20"
                    >
                      <div className="min-w-0 flex items-center gap-2">
                        <FileText className="w-4 h-4 text-amber-600 shrink-0" />
                        <div className="min-w-0">
                          <div className="truncate font-medium text-slate-800 dark:text-slate-100">
                            {f.name}
                          </div>
                          <div className="text-[10px] text-slate-500">{formatReceiptSize(f.size)}</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setPendingFiles((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="text-slate-400 hover:text-rose-600 p-1"
                        aria-label={t('expenses.receipt.deleteAria', { name: f.name })}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {pendingDeleteAtt && expense && (
              <div className="rounded border border-rose-200 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-rose-900 dark:text-rose-200">
                <span>{t('expenses.receipt.deleteConfirm', { name: pendingDeleteAtt.fileName })}</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPendingDeleteAtt(null)}
                    className="px-2 py-1 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px]"
                  >
                    {t('common.cancel')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const target = pendingDeleteAtt;
                      setPendingDeleteAtt(null);
                      void onDeleteAttachment(expense.id, target);
                    }}
                    className="px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white font-semibold text-[11px]"
                  >
                    {t('expenses.btn.delete')}
                  </button>
                </div>
              </div>
            )}

            {attachments.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {attachments.map((att) => {
                  const isImage = att.mimeType.startsWith('image/');
                  const isLoadingUrl = loadingPreviewId === att.id;
                  return (
                    <div
                      key={att.id}
                      className="rounded border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 overflow-hidden flex flex-col"
                    >
                      <button
                        type="button"
                        disabled={isLoadingUrl}
                        onClick={() => void handlePreviewAttachment(att)}
                        className="h-20 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 flex flex-col items-center justify-center gap-1 transition-colors disabled:opacity-60"
                        title={t('expenses.receipt.openTitle')}
                      >
                        {isLoadingUrl ? (
                          <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
                        ) : isImage ? (
                          <ImageIcon className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <FileText className="w-6 h-6 text-slate-500 dark:text-slate-400" />
                        )}
                        <span className="text-[10px] font-medium text-slate-600 dark:text-slate-300">
                          {isLoadingUrl
                            ? t('expenses.receipt.loadingUrl')
                            : t('expenses.receipt.previewBtn')}
                        </span>
                      </button>
                      <div className="p-2 flex items-center justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <button
                            type="button"
                            disabled={isLoadingUrl}
                            onClick={() => void handlePreviewAttachment(att)}
                            title={t('expenses.receipt.openTitle')}
                            className="w-full text-left font-medium text-emerald-700 dark:text-emerald-400 hover:underline truncate flex items-center gap-1 disabled:opacity-60"
                          >
                            <span className="truncate">{att.fileName}</span>
                            <Eye className="w-3 h-3 shrink-0" />
                          </button>
                          <span className="text-[10px] text-slate-500 dark:text-slate-400">
                            {formatReceiptSize(att.fileSize)}
                          </span>
                        </div>
                        {(isOwnRecord || permissions.isAdmin || permissions.canConfigure) && (
                          <button
                            type="button"
                            onClick={() => setPendingDeleteAtt(att)}
                            aria-label={t('expenses.receipt.deleteAria', { name: att.fileName })}
                            className="p-1 rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Accounting Info Card (when posted or paid) */}
          {(journalEntry || payment) && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md shadow-sm p-5 space-y-3 text-xs">
              <h3 className="font-semibold text-slate-900 dark:text-slate-100">
                {t('expenses.form.accountingTitle')}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {journalEntry && (
                  <div className="p-3 rounded border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40">
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">
                      {t('expenses.form.journalEntry')}
                    </div>
                    <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                      {journalEntry.entryNumber}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {formatDate(journalEntry.entryDate)}
                    </div>
                  </div>
                )}
                {payment && (
                  <div className="p-3 rounded border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40">
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">
                      {t('expenses.form.paymentRef')}
                    </div>
                    <div className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 mt-0.5">
                      {payment.paymentNumber}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {formatDate(payment.paymentDate)} · {formatIDR(payment.amount)}
                      {payment.reference ? ` · ${payment.reference}` : ''}
                    </div>
                  </div>
                )}
              </div>
              {journalEntry && journalEntry.items.length > 0 && (
                <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                      <tr>
                        <th className="px-3 py-2 text-left">{t('expenses.form.account')}</th>
                        <th className="px-3 py-2 text-left">{t('expenses.form.descCol')}</th>
                        <th className="px-3 py-2 text-right">{t('expenses.form.debit')}</th>
                        <th className="px-3 py-2 text-right">{t('expenses.form.credit')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {journalEntry.items.map((item) => {
                        const acc = accountMap.get(item.accountId);
                        return (
                          <tr key={item.id}>
                            <td className="px-3 py-2 font-mono text-slate-800 dark:text-slate-200 whitespace-nowrap">
                              {acc ? `${acc.code} ${acc.name}` : `#${item.accountId}`}
                            </td>
                            <td className="px-3 py-2 text-slate-600 dark:text-slate-300">
                              {item.label}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                              {item.debit > 0 ? formatIDR(item.debit) : '-'}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                              {item.credit > 0 ? formatIDR(item.credit) : '-'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Chatter */}
        <div className="xl:col-span-4">
          <OdooExpenseChatter
            expenseId={expense?.id ?? null}
            expenseNumber={expense?.expenseNumber}
            stateKey={expense ? `${expense.state}-${expense.updatedAt}` : null}
            isNew={isNew}
            accentColor={accentColor}
            attachmentCount={attachments.length}
            currentAuthorName={currentAuthorName}
            onLoadMessages={onLoadMessages}
            onCreateMessage={onCreateMessage}
          />
        </div>
      </div>

      {/* Secure Receipt Preview Modal (short-lived signed URL) */}
      {previewState && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setPreviewState(null)}
          role="dialog"
          aria-modal="true"
          aria-label={t('expenses.receipt.previewTitle')}
        >
          <div
            className="w-full max-w-4xl max-h-[90vh] bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700 shadow-xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {previewState.att.fileName}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t('expenses.receipt.signedExpiryHint')}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewState.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1.5 text-xs font-medium rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>{t('expenses.receipt.openNewTab')}</span>
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewState(null)}
                  aria-label={t('expenses.receipt.closePreview')}
                  className="p-1.5 rounded text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 min-h-[320px] max-h-[75vh] bg-slate-100 dark:bg-slate-950 overflow-auto flex items-center justify-center p-3">
              {previewState.att.mimeType.startsWith('image/') ? (
                <img
                  src={previewState.url}
                  alt={previewState.att.fileName}
                  className="max-w-full max-h-[70vh] object-contain rounded shadow-sm"
                />
              ) : (
                <iframe
                  src={previewState.url}
                  title={previewState.att.fileName}
                  className="w-full h-[70vh] rounded bg-white border border-slate-200 dark:border-slate-700"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
