import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpenCheck,
  CheckCircle2,
  ChevronRight,
  Loader2,
  Paperclip,
  RotateCcw,
  Save,
  Send,
  Trash2,
  Wallet,
  XCircle,
} from 'lucide-react';
import type { ChartAccount } from '../../../types/erp';
import { formatDate, formatIDR } from '../../../lib/format';
import { useI18n } from '../../../lib/i18n';
import { SkeletonForm } from '../../ui/Skeleton';
import { DocumentPdfActionGroup } from '../DocumentPdfActionGroup';
import { OdooExpenseChatter } from './OdooExpenseChatter';
import {
  type ExpenseMessageRow,
  type ExpensePermissions,
  type ExpenseReportDetailPayload,
  type ExpenseReportState,
  getExpenseReportStateBadgeClass,
  getPaymentStatusBadgeClass,
} from './expenseTypes';

const REPORT_PIPELINE_STEPS: ExpenseReportState[] = [
  'draft',
  'submitted',
  'approved',
  'posted',
  'done',
];

interface OdooExpenseReportFormSheetProps {
  loading: boolean;
  busy: boolean;
  detail: ExpenseReportDetailPayload | null;
  accounts: ChartAccount[];
  currentUserId: number;
  currentAuthorName: string;
  companyName: string;
  permissions: ExpensePermissions;
  accentColor: string;
  onBack: () => void;
  onSaveMeta: (payload: { name: string; accountingDate: string }) => Promise<void>;
  onSubmit: () => Promise<void>;
  onApprove: () => Promise<void>;
  onOpenDuplicateApprove: () => void;
  onOpenRefuse: () => void;
  onOpenPost: () => void;
  onOpenPay: () => void;
  onOpenReset: () => void;
  onDelete: () => Promise<void>;
  onOpenLineDetail: (expenseId: number) => void;
  onLoadMessages: (reportId: number) => Promise<ExpenseMessageRow[]>;
  onCreateMessage: (
    reportId: number,
    payload: { type: 'message' | 'note' | 'activity'; body: string }
  ) => Promise<ExpenseMessageRow | null>;
}

export function OdooExpenseReportFormSheet({
  loading,
  busy,
  detail,
  accounts,
  currentUserId,
  currentAuthorName,
  companyName,
  permissions,
  accentColor,
  onBack,
  onSaveMeta,
  onSubmit,
  onApprove,
  onOpenDuplicateApprove,
  onOpenRefuse,
  onOpenPost,
  onOpenPay,
  onOpenReset,
  onDelete,
  onOpenLineDetail,
  onLoadMessages,
  onCreateMessage,
}: OdooExpenseReportFormSheetProps) {
  const { t } = useI18n();
  const report = detail?.report ?? null;
  const lines = detail?.lines ?? [];
  const payments = detail?.payments ?? [];
  const journalEntry = detail?.journalEntry ?? null;
  const duplicatesByLine = detail?.duplicatesByLine ?? {};

  const [name, setName] = useState('');
  const [accountingDate, setAccountingDate] = useState('');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  useEffect(() => {
    setConfirmDeleteOpen(false);
    if (report) {
      setName(report.name);
      setAccountingDate(report.accountingDate || '');
    }
  }, [report?.id, report?.updatedAt]);

  const accountMap = useMemo(() => {
    const map = new Map<number, ChartAccount>();
    for (const acc of accounts) map.set(acc.id, acc);
    return map;
  }, [accounts]);

  const totalDuplicateCount = useMemo(
    () => Object.values(duplicatesByLine).reduce((sum, list) => sum + list.length, 0),
    [duplicatesByLine]
  );

  if (loading || !report) {
    return (
      <div className="p-4 sm:p-6 max-w-6xl mx-auto w-full space-y-4">
        <SkeletonForm fields={8} />
      </div>
    );
  }

  const state = report.state;
  const isOwnRecord = report.employeeUserId === currentUserId;
  const isEditable =
    state === 'draft' &&
    (isOwnRecord || permissions.isAdmin || permissions.canSeeAll);
  const canSubmit =
    state === 'draft' &&
    permissions.canSubmit &&
    lines.length > 0 &&
    (isOwnRecord || permissions.isAdmin || permissions.canSeeAll);
  const canApproveBtn =
    state === 'submitted' &&
    permissions.canApproveAny &&
    (permissions.isAdmin || !isOwnRecord);
  const canPostBtn = state === 'approved' && permissions.canPost;
  const canPayBtn =
    state === 'posted' &&
    report.paymentMode === 'own_account' &&
    report.remainingAmount > 0 &&
    permissions.canPay;
  const canResetBtn =
    state !== 'draft' &&
    (state === 'refused' || state === 'submitted'
      ? isOwnRecord || permissions.canApproveAny || permissions.isAdmin
      : permissions.canPost || permissions.canPay || permissions.isAdmin);
  const canDeleteBtn =
    (state === 'draft' || state === 'refused') &&
    (permissions.canCreate || permissions.canCreateReport) &&
    (isOwnRecord || permissions.isAdmin || permissions.canConfigure);

  const totalAttachments = lines.reduce((s, l) => s + (l.attachmentCount ?? 0), 0);
  const untaxedAmount =
    report.untaxedAmount ?? report.totalAmount - (report.totalTaxAmount ?? 0);
  const totalTaxAmount = report.totalTaxAmount ?? 0;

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

          <div className="text-sm font-semibold font-mono text-slate-900 dark:text-slate-100 truncate">
            {report.reportNumber}
          </div>
          <span
            className={`px-2 py-0.5 text-[11px] font-semibold rounded border ${getExpenseReportStateBadgeClass(state)}`}
          >
            {t(`expenses.report.state.${state}`)}
          </span>
          {(state === 'posted' || state === 'done') && (
            <span
              className={`px-2 py-0.5 text-[11px] font-semibold rounded border ${getPaymentStatusBadgeClass(report.paymentStatus)}`}
            >
              {t(`expenses.report.payStatus.${report.paymentStatus}`)}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <DocumentPdfActionGroup
            docType="expense_report"
            docId={report.id}
            docNumber={report.reportNumber}
            variant="toolbar"
            accentColor={accentColor}
          />
          {isEditable && (
            <button
              type="button"
              disabled={busy || !name.trim()}
              onClick={() => void onSaveMeta({ name: name.trim(), accountingDate })}
              className="px-3.5 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5 disabled:opacity-60"
              style={{ backgroundColor: accentColor }}
            >
              {busy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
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
                  totalDuplicateCount > 0 ? onOpenDuplicateApprove() : void onApprove()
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
              <span>{t('expenses.report.btnPost')}</span>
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
              <span>{t('expenses.report.btnRegisterPayment')}</span>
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
      {confirmDeleteOpen && (
        <div className="px-4 sm:px-5 py-2.5 bg-rose-50 dark:bg-rose-950/50 border-b border-rose-200 dark:border-rose-500/40 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-900 dark:text-rose-200">
          <span>{t('expenses.report.deleteConfirm', { number: report.reportNumber })}</span>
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

      {/* Main Content: Report Sheet + Chatter */}
      <div className="p-4 sm:p-5 w-full max-w-[1440px] mx-auto grid grid-cols-1 xl:grid-cols-12 gap-4 items-start flex-1">
        <div className="xl:col-span-8 space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md shadow-sm overflow-hidden">
            {/* Pipeline Status Bar */}
            <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 flex flex-wrap items-center justify-end gap-1 text-[11px]">
              {state === 'refused' ? (
                <span className="px-3 py-1 rounded font-semibold bg-rose-600 text-white">
                  {t('expenses.report.state.refused')}
                </span>
              ) : (
                REPORT_PIPELINE_STEPS.map((step, idx) => {
                  const activeIdx = REPORT_PIPELINE_STEPS.indexOf(state);
                  const isCurrent = step === state;
                  const isPassed = idx < activeIdx;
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
                        {t(`expenses.report.state.${step}`)}
                      </span>
                    </div>
                  );
                })
              )}
            </div>

            {/* Refused Banner */}
            {state === 'refused' && report.refuseReason && (
              <div className="mx-5 mt-4 rounded border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 p-3 flex items-start gap-2.5 text-xs text-rose-900 dark:text-rose-200">
                <XCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                <div>
                  <div className="font-semibold">{t('expenses.form.refusedBannerTitle')}</div>
                  <p className="mt-0.5 whitespace-pre-wrap">{report.refuseReason}</p>
                </div>
              </div>
            )}

            {/* Duplicate Banner */}
            {totalDuplicateCount > 0 && (
              <div className="mx-5 mt-4 rounded border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 p-3 flex flex-wrap items-start justify-between gap-3 text-xs text-amber-950 dark:text-amber-100">
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                  <div className="min-w-0">
                    <div className="font-semibold">
                      {t('expenses.form.duplicateBannerTitle', { count: totalDuplicateCount })}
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

            {/* Report Header Fields */}
            <div className="p-5 space-y-4 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  {t('expenses.report.fieldName')} *
                </label>
                <input
                  type="text"
                  disabled={!isEditable}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded text-slate-900 dark:text-slate-100 disabled:bg-slate-50 dark:disabled:bg-slate-800/50 disabled:text-slate-600 dark:disabled:text-slate-300"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t('expenses.form.employee')}
                  </label>
                  <div className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-slate-700 dark:text-slate-200">
                    {report.employeeName}
                  </div>
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t('expenses.report.fieldAccountingDate')}
                  </label>
                  <input
                    type="date"
                    disabled={!isEditable}
                    value={accountingDate}
                    onChange={(e) => setAccountingDate(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded text-slate-900 dark:text-slate-100 disabled:bg-slate-50 dark:disabled:bg-slate-800/50"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t('expenses.form.approver')}
                  </label>
                  <div className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-slate-700 dark:text-slate-200">
                    {report.approverName || t('expenses.form.autoApprove')}
                  </div>
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t('expenses.form.paymentMode')}
                  </label>
                  <div className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-slate-700 dark:text-slate-200">
                    {t(`expenses.mode.${report.paymentMode}`)}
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

                {report.approvedAt && (
                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      {t('expenses.export.approvedAt')}
                    </label>
                    <div className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-slate-700 dark:text-slate-200">
                      {formatDate(report.approvedAt)}
                    </div>
                  </div>
                )}
              </div>

              {/* Embedded Expense Lines */}
              <div className="pt-2 space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-slate-900 dark:text-slate-100">
                    {t('expenses.report.linesHeading', { count: lines.length })}
                  </h3>
                </div>
                <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                      <tr>
                        <th className="px-3 py-2 text-left whitespace-nowrap">{t('expenses.col.date')}</th>
                        <th className="px-3 py-2 text-left min-w-[160px]">{t('expenses.col.description')}</th>
                        <th className="px-3 py-2 text-left whitespace-nowrap">{t('expenses.col.category')}</th>
                        <th className="px-3 py-2 text-left whitespace-nowrap">{t('expenses.form.account')}</th>
                        <th className="px-3 py-2 text-center whitespace-nowrap">{t('expenses.col.receipts')}</th>
                        <th className="px-3 py-2 text-right whitespace-nowrap">{t('expenses.export.taxAmount')}</th>
                        <th className="px-3 py-2 text-right whitespace-nowrap">{t('expenses.col.total')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {lines.map((line) => (
                        <tr
                          key={line.id}
                          onClick={() => onOpenLineDetail(line.id)}
                          className="cursor-pointer hover:bg-[#2E7D32]/5 dark:hover:bg-slate-800/70 transition-colors"
                        >
                          <td className="px-3 py-2 whitespace-nowrap text-slate-600 dark:text-slate-300 tabular-nums">
                            {formatDate(line.expenseDate)}
                          </td>
                          <td className="px-3 py-2 text-slate-900 dark:text-slate-100">
                            <div className="flex items-center gap-1.5">
                              <span className="font-medium truncate max-w-[240px]">
                                {line.description}
                              </span>
                              {line.duplicateCount > 0 && (
                                <span
                                  title={t('expenses.form.duplicateBannerTitle', {
                                    count: line.duplicateCount,
                                  })}
                                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200"
                                >
                                  <AlertTriangle className="w-3 h-3" />
                                  {line.duplicateCount}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap text-slate-700 dark:text-slate-300">
                            {line.categoryName || '-'}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap font-mono text-[11px] text-slate-600 dark:text-slate-300">
                            {line.accountCode ? `${line.accountCode} ${line.accountName || ''}` : '-'}
                          </td>
                          <td className="px-3 py-2 text-center whitespace-nowrap">
                            {line.attachmentCount > 0 ? (
                              <span className="inline-flex items-center gap-0.5 text-emerald-700 dark:text-emerald-400 font-medium tabular-nums">
                                <Paperclip className="w-3 h-3" />
                                {line.attachmentCount}
                              </span>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            {formatIDR(line.taxAmount)}
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                            {formatIDR(line.totalAmount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Totals & Reimbursement Balance Summary */}
              <div className="flex justify-end pt-3 border-t border-slate-200 dark:border-slate-700">
                <div className="w-full sm:w-80 space-y-1.5 text-xs">
                  <div className="flex justify-between text-slate-600 dark:text-slate-400">
                    <span>{t('expenses.form.subtotal')}</span>
                    <span className="font-mono tabular-nums">{formatIDR(untaxedAmount)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600 dark:text-slate-400">
                    <span>{t('expenses.form.taxAmount')}</span>
                    <span className="font-mono tabular-nums">{formatIDR(totalTaxAmount)}</span>
                  </div>
                  <div className="flex justify-between text-sm font-bold text-slate-900 dark:text-slate-100 pt-1.5 border-t border-slate-200 dark:border-slate-700">
                    <span>{t('expenses.report.colTotal')}</span>
                    <span className="font-mono tabular-nums">{formatIDR(report.totalAmount)}</span>
                  </div>
                  {(state === 'posted' || state === 'done' || report.paidAmount > 0) && (
                    <>
                      <div className="flex justify-between text-emerald-700 dark:text-emerald-400 pt-1">
                        <span>{t('expenses.report.paidAmount')}</span>
                        <span className="font-mono tabular-nums">
                          {formatIDR(report.paidAmount)}
                        </span>
                      </div>
                      <div className="flex justify-between font-semibold text-slate-800 dark:text-slate-200">
                        <span>{t('expenses.report.remainingAmount')}</span>
                        <span className="font-mono tabular-nums">
                          {formatIDR(report.remainingAmount)}
                        </span>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Payments & Journal Entry Card */}
          {(journalEntry || payments.length > 0) && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md shadow-sm p-5 space-y-4 text-xs">
              <h3 className="font-semibold text-slate-900 dark:text-slate-100">
                {t('expenses.form.accountingTitle')}
              </h3>

              {journalEntry && (
                <div className="space-y-2">
                  <div className="p-3 rounded border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        {t('expenses.form.journalEntry')}
                      </div>
                      <div className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {journalEntry.entryNumber}
                      </div>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {formatDate(journalEntry.entryDate)}
                    </div>
                  </div>
                  {journalEntry.items.length > 0 && (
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

              {payments.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    {t('expenses.report.paymentHistoryHeading', { count: payments.length })}
                  </div>
                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                        <tr>
                          <th className="px-3 py-2 text-left">{t('expenses.form.paymentRef')}</th>
                          <th className="px-3 py-2 text-left">{t('expenses.col.date')}</th>
                          <th className="px-3 py-2 text-left">{t('expenses.modal.paymentMethod')}</th>
                          <th className="px-3 py-2 text-left">{t('expenses.export.reference')}</th>
                          <th className="px-3 py-2 text-right">{t('expenses.report.payAmount')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {payments.map((p) => (
                          <tr key={p.id}>
                            <td className="px-3 py-2 font-mono font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                              {p.paymentNumber}
                            </td>
                            <td className="px-3 py-2 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                              {formatDate(p.paymentDate)}
                            </td>
                            <td className="px-3 py-2 text-slate-700 dark:text-slate-300 uppercase">
                              {p.method}
                            </td>
                            <td className="px-3 py-2 text-slate-600 dark:text-slate-300">
                              {p.reference || '-'}
                            </td>
                            <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                              {formatIDR(p.amount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Report Chatter (exp.rpt.msg.*) */}
        <div className="xl:col-span-4">
          <OdooExpenseChatter
            expenseId={report.id}
            expenseNumber={report.reportNumber}
            stateKey={`${report.state}-${report.paymentStatus}-${report.updatedAt}`}
            isNew={false}
            accentColor={accentColor}
            attachmentCount={totalAttachments}
            currentAuthorName={currentAuthorName}
            onLoadMessages={onLoadMessages}
            onCreateMessage={onCreateMessage}
          />
        </div>
      </div>
    </div>
  );
}
