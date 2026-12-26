import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Plus,
  RotateCcw,
  Scissors,
  Trash2,
  X,
} from 'lucide-react';
import type { AccountingJournal, TaxConfiguration } from '../../../types/erp';
import { formatDate, formatIDR } from '../../../lib/format';
import { useI18n } from '../../../lib/i18n';
import type {
  ExpenseCategoryRow,
  ExpenseDuplicateRow,
  ExpenseRow,
} from './expenseTypes';

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

interface ModalShellProps {
  title: string;
  description?: string;
  onClose: () => void;
  maxWidthClass?: string;
  children: React.ReactNode;
}

function ModalShell({
  title,
  description,
  onClose,
  maxWidthClass = 'max-w-lg',
  children,
}: ModalShellProps) {
  const { t } = useI18n();
  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className={`w-full ${maxWidthClass} bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-2xl overflow-hidden flex flex-col max-h-[90vh]`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-700 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {title}
            </h2>
            {description && (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                {description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/* ---------------- Refuse Modal ---------------- */
export function RefuseExpenseModal({
  expense,
  busy,
  onClose,
  onConfirm,
}: {
  expense: ExpenseRow;
  busy: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
}) {
  const { t } = useI18n();
  const [reason, setReason] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const handleSubmit = async () => {
    const clean = reason.trim();
    if (!clean) {
      setLocalError(t('expenses.modal.refuseRequired'));
      return;
    }
    setLocalError(null);
    await onConfirm(clean);
  };

  return (
    <ModalShell
      title={t('expenses.modal.refuseTitle')}
      description={t('expenses.modal.refuseDesc', { number: expense.expenseNumber })}
      onClose={onClose}
    >
      <div className="p-5 space-y-3 text-xs">
        <div>
          <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
            {t('expenses.modal.refuseLabel')} *
          </label>
          <textarea
            rows={4}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              if (localError) setLocalError(null);
            }}
            placeholder={t('expenses.modal.refusePh')}
            className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-rose-500"
            autoFocus
          />
          {localError && (
            <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">{localError}</p>
          )}
        </div>
      </div>
      <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 flex justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          className="px-3.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 rounded hover:bg-slate-100 dark:hover:bg-slate-700"
        >
          {t('common.cancel')}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleSubmit()}
          className="px-4 py-1.5 text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white rounded inline-flex items-center gap-1.5 disabled:opacity-60"
        >
          {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          <span>{t('expenses.modal.refuseConfirm')}</span>
        </button>
      </div>
    </ModalShell>
  );
}

/* ---------------- Confirm Duplicate Modal ---------------- */
export function DuplicateConfirmModal({
  expense,
  duplicates,
  busy,
  onClose,
  onConfirm,
}: {
  expense: ExpenseRow;
  duplicates: ExpenseDuplicateRow[];
  busy: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}) {
  const { t } = useI18n();
  return (
    <ModalShell
      title={t('expenses.modal.dupTitle')}
      description={t('expenses.modal.dupDesc', { number: expense.expenseNumber })}
      onClose={onClose}
      maxWidthClass="max-w-xl"
    >
      <div className="p-5 space-y-3 overflow-y-auto text-xs">
        <div className="rounded border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 p-3 flex items-start gap-2.5 text-amber-900 dark:text-amber-200">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
          <span>{t('expenses.form.duplicateBannerDesc')}</span>
        </div>
        <div className="border border-slate-200 dark:border-slate-700 rounded overflow-hidden">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
              <tr>
                <th className="px-3 py-2 text-left">{t('expenses.col.number')}</th>
                <th className="px-3 py-2 text-left">{t('expenses.col.date')}</th>
                <th className="px-3 py-2 text-left">{t('expenses.col.description')}</th>
                <th className="px-3 py-2 text-right">{t('expenses.col.total')}</th>
                <th className="px-3 py-2 text-left">{t('expenses.col.state')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {duplicates.map((dup) => (
                <tr key={dup.id}>
                  <td className="px-3 py-2 font-mono font-medium text-slate-900 dark:text-slate-100">
                    {dup.expenseNumber}
                  </td>
                  <td className="px-3 py-2 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {formatDate(dup.expenseDate)}
                  </td>
                  <td className="px-3 py-2 text-slate-700 dark:text-slate-200 truncate max-w-[180px]">
                    {dup.description}
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {formatIDR(dup.totalAmount)}
                  </td>
                  <td className="px-3 py-2 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {t(`expenses.state.${dup.state}`)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 flex justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          className="px-3.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 rounded hover:bg-slate-100 dark:hover:bg-slate-700"
        >
          {t('common.cancel')}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void onConfirm()}
          className="px-4 py-1.5 text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white rounded inline-flex items-center gap-1.5 disabled:opacity-60"
        >
          {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          <span>{t('expenses.modal.dupConfirm')}</span>
        </button>
      </div>
    </ModalShell>
  );
}

/* ---------------- Post Modal ---------------- */
export function PostExpenseModal({
  expenses,
  journals,
  accentColor,
  busy,
  onClose,
  onConfirm,
}: {
  expenses: ExpenseRow[];
  journals: AccountingJournal[];
  accentColor: string;
  busy: boolean;
  onClose: () => void;
  onConfirm: (payload: {
    entryDate: string;
    paymentMethod: 'bank' | 'cash' | 'transfer' | 'giro';
    journalId: number | null;
  }) => Promise<void>;
}) {
  const { t } = useI18n();
  const [entryDate, setEntryDate] = useState(todayIso);
  const [paymentMethod, setPaymentMethod] = useState<'bank' | 'cash' | 'transfer' | 'giro'>('transfer');
  const [journalId, setJournalId] = useState<string>('');

  const cashBankJournals = useMemo(
    () => journals.filter((j) => j.journalType === 'bank' || j.journalType === 'cash'),
    [journals]
  );
  const hasCompanyPaid = useMemo(
    () => expenses.some((e) => e.paymentMode === 'company_account'),
    [expenses]
  );
  const totalAmount = useMemo(
    () => expenses.reduce((sum, e) => sum + e.totalAmount, 0),
    [expenses]
  );

  return (
    <ModalShell
      title={t('expenses.modal.postTitle')}
      description={t('expenses.modal.postDesc', {
        count: expenses.length,
        total: formatIDR(totalAmount),
      })}
      onClose={onClose}
    >
      <div className="p-5 space-y-4 text-xs">
        {hasCompanyPaid && (
          <div className="rounded border border-sky-200 dark:border-sky-500/40 bg-sky-50 dark:bg-sky-950/30 p-3 text-sky-900 dark:text-sky-200 text-[11px] leading-relaxed">
            {t('expenses.modal.postCompanyNote')}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('expenses.modal.entryDate')}
            </label>
            <input
              type="date"
              value={entryDate}
              onChange={(e) => setEntryDate(e.target.value)}
              className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded text-slate-900 dark:text-slate-100"
            />
          </div>
          {hasCompanyPaid && (
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t('expenses.modal.paymentMethod')}
              </label>
              <select
                value={paymentMethod}
                onChange={(e) =>
                  setPaymentMethod(e.target.value as 'bank' | 'cash' | 'transfer' | 'giro')
                }
                className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded text-slate-900 dark:text-slate-100"
              >
                <option value="transfer">{t('expenses.modal.methodTransfer')}</option>
                <option value="bank">{t('expenses.modal.methodBank')}</option>
                <option value="cash">{t('expenses.modal.methodCash')}</option>
                <option value="giro">{t('expenses.modal.methodGiro')}</option>
              </select>
            </div>
          )}
        </div>

        {hasCompanyPaid && (
          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('expenses.modal.journal')}
            </label>
            <select
              value={journalId}
              onChange={(e) => setJournalId(e.target.value)}
              className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded text-slate-900 dark:text-slate-100"
            >
              <option value="">{t('expenses.modal.journalAuto')}</option>
              {cashBankJournals.map((j) => (
                <option key={j.id} value={String(j.id)}>
                  {j.code} — {j.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
      <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 flex justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          className="px-3.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 rounded hover:bg-slate-100 dark:hover:bg-slate-700"
        >
          {t('common.cancel')}
        </button>
        <button
          type="button"
          disabled={busy || !entryDate}
          onClick={() =>
            void onConfirm({
              entryDate,
              paymentMethod,
              journalId: journalId ? Number(journalId) : null,
            })
          }
          className="px-4 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5 disabled:opacity-60"
          style={{ backgroundColor: accentColor }}
        >
          {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          <span>{t('expenses.modal.postConfirm')}</span>
        </button>
      </div>
    </ModalShell>
  );
}

/* ---------------- Pay Modal ---------------- */
export function PayExpenseModal({
  expenses,
  journals,
  accentColor,
  busy,
  onClose,
  onConfirm,
}: {
  expenses: ExpenseRow[];
  journals: AccountingJournal[];
  accentColor: string;
  busy: boolean;
  onClose: () => void;
  onConfirm: (payload: {
    paymentDate: string;
    paymentMethod: 'bank' | 'cash' | 'transfer' | 'giro';
    journalId: number | null;
    reference: string;
    notes: string;
  }) => Promise<void>;
}) {
  const { t } = useI18n();
  const [paymentDate, setPaymentDate] = useState(todayIso);
  const [paymentMethod, setPaymentMethod] = useState<'bank' | 'cash' | 'transfer' | 'giro'>('transfer');
  const [journalId, setJournalId] = useState<string>('');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');

  const cashBankJournals = useMemo(
    () => journals.filter((j) => j.journalType === 'bank' || j.journalType === 'cash'),
    [journals]
  );
  const totalAmount = useMemo(
    () => expenses.reduce((sum, e) => sum + e.totalAmount, 0),
    [expenses]
  );

  return (
    <ModalShell
      title={t('expenses.modal.payTitle')}
      description={t('expenses.modal.payDesc', {
        count: expenses.length,
        total: formatIDR(totalAmount),
      })}
      onClose={onClose}
    >
      <div className="p-5 space-y-3 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('expenses.modal.paymentDate')}
            </label>
            <input
              type="date"
              value={paymentDate}
              onChange={(e) => setPaymentDate(e.target.value)}
              className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('expenses.modal.paymentMethod')}
            </label>
            <select
              value={paymentMethod}
              onChange={(e) =>
                setPaymentMethod(e.target.value as 'bank' | 'cash' | 'transfer' | 'giro')
              }
              className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded text-slate-900 dark:text-slate-100"
            >
              <option value="transfer">{t('expenses.modal.methodTransfer')}</option>
              <option value="bank">{t('expenses.modal.methodBank')}</option>
              <option value="cash">{t('expenses.modal.methodCash')}</option>
              <option value="giro">{t('expenses.modal.methodGiro')}</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
            {t('expenses.modal.journal')}
          </label>
          <select
            value={journalId}
            onChange={(e) => setJournalId(e.target.value)}
            className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded text-slate-900 dark:text-slate-100"
          >
            <option value="">{t('expenses.modal.journalAuto')}</option>
            {cashBankJournals.map((j) => (
              <option key={j.id} value={String(j.id)}>
                {j.code} — {j.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
            {t('expenses.modal.payReference')}
          </label>
          <input
            type="text"
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder={t('expenses.modal.payReferencePh')}
            className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded text-slate-900 dark:text-slate-100"
          />
        </div>

        <div>
          <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
            {t('expenses.modal.payNotes')}
          </label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded text-slate-900 dark:text-slate-100"
          />
        </div>
      </div>
      <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 flex justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          className="px-3.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 rounded hover:bg-slate-100 dark:hover:bg-slate-700"
        >
          {t('common.cancel')}
        </button>
        <button
          type="button"
          disabled={busy || !paymentDate}
          onClick={() =>
            void onConfirm({
              paymentDate,
              paymentMethod,
              journalId: journalId ? Number(journalId) : null,
              reference: reference.trim(),
              notes: notes.trim(),
            })
          }
          className="px-4 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5 disabled:opacity-60"
          style={{ backgroundColor: accentColor }}
        >
          {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          <span>{t('expenses.modal.payConfirm')}</span>
        </button>
      </div>
    </ModalShell>
  );
}

/* ---------------- Split Modal ---------------- */
interface SplitLineDraft {
  id: string;
  description: string;
  categoryId: number;
  quantity: string;
  unitAmount: string;
  taxId: string;
}

export function SplitExpenseModal({
  expense,
  categories,
  taxes,
  accentColor,
  busy,
  onClose,
  onConfirm,
}: {
  expense: ExpenseRow;
  categories: ExpenseCategoryRow[];
  taxes: TaxConfiguration[];
  accentColor: string;
  busy: boolean;
  onClose: () => void;
  onConfirm: (
    lines: Array<{
      description: string;
      categoryId: number;
      quantity: number;
      unitAmount: number;
      taxId: number | null;
    }>
  ) => Promise<void>;
}) {
  const { t } = useI18n();
  const [lines, setLines] = useState<SplitLineDraft[]>(() => {
    const half = Math.floor(expense.unitAmount / 2);
    const rem = expense.unitAmount - half;
    const taxStr = expense.taxId ? String(expense.taxId) : '';
    return [
      {
        id: 'line-1',
        description: `${expense.description} (1/2)`,
        categoryId: expense.categoryId,
        quantity: String(Number(expense.quantity) || 1),
        unitAmount: String(half),
        taxId: taxStr,
      },
      {
        id: 'line-2',
        description: `${expense.description} (2/2)`,
        categoryId: expense.categoryId,
        quantity: String(Number(expense.quantity) || 1),
        unitAmount: String(rem),
        taxId: taxStr,
      },
    ];
  });

  useEffect(() => {
    const half = Math.floor(expense.unitAmount / 2);
    const rem = expense.unitAmount - half;
    const taxStr = expense.taxId ? String(expense.taxId) : '';
    setLines([
      {
        id: 'line-1',
        description: `${expense.description} (1/2)`,
        categoryId: expense.categoryId,
        quantity: String(Number(expense.quantity) || 1),
        unitAmount: String(half),
        taxId: taxStr,
      },
      {
        id: 'line-2',
        description: `${expense.description} (2/2)`,
        categoryId: expense.categoryId,
        quantity: String(Number(expense.quantity) || 1),
        unitAmount: String(rem),
        taxId: taxStr,
      },
    ]);
  }, [expense.id]);

  const taxRateMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const tx of taxes) map.set(String(tx.id), Number(tx.rate) || 0);
    return map;
  }, [taxes]);

  const computeLineTotal = (line: SplitLineDraft) => {
    const qty = Number(line.quantity) || 0;
    const unit = Number(line.unitAmount) || 0;
    const subtotal = Math.round(qty * unit);
    const rate = line.taxId ? taxRateMap.get(line.taxId) ?? 0 : 0;
    const taxAmt = Math.round((subtotal * rate) / 100);
    return subtotal + taxAmt;
  };

  const newTotal = useMemo(
    () => lines.reduce((sum, l) => sum + computeLineTotal(l), 0),
    [lines, taxRateMap]
  );
  const diff = expense.totalAmount - newTotal;
  const isValid = lines.length >= 2 && diff === 0 && lines.every((l) => l.description.trim() && Number(l.unitAmount) > 0 && Number(l.quantity) > 0);

  const addLine = () => {
    setLines((prev) => [
      ...prev,
      {
        id: `line-${Date.now()}-${prev.length}`,
        description: expense.description,
        categoryId: expense.categoryId,
        quantity: '1',
        unitAmount: '0',
        taxId: expense.taxId ? String(expense.taxId) : '',
      },
    ]);
  };

  return (
    <ModalShell
      title={t('expenses.modal.splitTitle')}
      description={t('expenses.modal.splitDesc', {
        number: expense.expenseNumber,
        total: formatIDR(expense.totalAmount),
      })}
      onClose={onClose}
      maxWidthClass="max-w-3xl"
    >
      <div className="p-5 space-y-3 overflow-y-auto text-xs">
        <div className="space-y-2">
          {lines.map((line, idx) => (
            <div
              key={line.id}
              className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end p-2.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40"
            >
              <div className="md:col-span-4">
                <label className="block text-[10px] font-medium text-slate-500 dark:text-slate-400 mb-0.5">
                  {t('expenses.form.description')} #{idx + 1}
                </label>
                <input
                  type="text"
                  value={line.description}
                  onChange={(e) =>
                    setLines((prev) =>
                      prev.map((x) => (x.id === line.id ? { ...x, description: e.target.value } : x))
                    )
                  }
                  className="w-full px-2 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-[10px] font-medium text-slate-500 dark:text-slate-400 mb-0.5">
                  {t('expenses.col.category')}
                </label>
                <select
                  value={String(line.categoryId)}
                  onChange={(e) =>
                    setLines((prev) =>
                      prev.map((x) =>
                        x.id === line.id ? { ...x, categoryId: Number(e.target.value) } : x
                      )
                    )
                  }
                  className="w-full px-2 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded text-slate-900 dark:text-slate-100"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-1">
                <label className="block text-[10px] font-medium text-slate-500 dark:text-slate-400 mb-0.5">
                  {t('expenses.form.quantity')}
                </label>
                <input
                  type="number"
                  min="0.01"
                  step="any"
                  value={line.quantity}
                  onChange={(e) =>
                    setLines((prev) =>
                      prev.map((x) => (x.id === line.id ? { ...x, quantity: e.target.value } : x))
                    )
                  }
                  className="w-full px-2 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded text-slate-900 dark:text-slate-100 tabular-nums"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-[10px] font-medium text-slate-500 dark:text-slate-400 mb-0.5">
                  {t('expenses.form.unitAmount')}
                </label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={line.unitAmount}
                  onChange={(e) =>
                    setLines((prev) =>
                      prev.map((x) => (x.id === line.id ? { ...x, unitAmount: e.target.value } : x))
                    )
                  }
                  className="w-full px-2 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded text-slate-900 dark:text-slate-100 tabular-nums"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-[10px] font-medium text-slate-500 dark:text-slate-400 mb-0.5">
                  {t('expenses.form.tax')}
                </label>
                <select
                  value={line.taxId}
                  onChange={(e) =>
                    setLines((prev) =>
                      prev.map((x) => (x.id === line.id ? { ...x, taxId: e.target.value } : x))
                    )
                  }
                  className="w-full px-2 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded text-slate-900 dark:text-slate-100"
                >
                  <option value="">{t('expenses.form.noTax')}</option>
                  {taxes.map((tx) => (
                    <option key={tx.id} value={String(tx.id)}>
                      {tx.code} ({tx.rate}%)
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-1 flex justify-end pb-1">
                <button
                  type="button"
                  disabled={lines.length <= 2}
                  onClick={() => setLines((prev) => prev.filter((x) => x.id !== line.id))}
                  title={t('expenses.btn.delete')}
                  className="p-1.5 rounded text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-30"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={addLine}
          className="px-3 py-1.5 text-xs font-medium border border-dashed border-slate-300 dark:border-slate-600 rounded text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{t('expenses.btn.addLine')}</span>
        </button>

        <div className="rounded border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 p-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-5">
            <div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400">
                {t('expenses.modal.splitOriginalTotal')}
              </div>
              <div className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {formatIDR(expense.totalAmount)}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400">
                {t('expenses.modal.splitNewTotal')}
              </div>
              <div className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {formatIDR(newTotal)}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400">
                {t('expenses.modal.splitDiff')}
              </div>
              <div
                className={`font-mono font-semibold tabular-nums ${
                  diff === 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {formatIDR(diff)}
              </div>
            </div>
          </div>
          <div
            className={`text-[11px] font-medium inline-flex items-center gap-1 ${
              diff === 0
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {diff === 0 ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{t('expenses.modal.splitMatched')}</span>
              </>
            ) : (
              <span>{t('expenses.modal.splitMismatch')}</span>
            )}
          </div>
        </div>
      </div>
      <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 flex justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          className="px-3.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 rounded hover:bg-slate-100 dark:hover:bg-slate-700"
        >
          {t('common.cancel')}
        </button>
        <button
          type="button"
          disabled={busy || !isValid}
          onClick={() =>
            void onConfirm(
              lines.map((l) => ({
                description: l.description.trim(),
                categoryId: l.categoryId,
                quantity: Number(l.quantity),
                unitAmount: Math.round(Number(l.unitAmount)),
                taxId: l.taxId ? Number(l.taxId) : null,
              }))
            )
          }
          className="px-4 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5 disabled:opacity-50"
          style={{ backgroundColor: accentColor }}
        >
          {busy ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Scissors className="w-3.5 h-3.5" />
          )}
          <span>{t('expenses.modal.splitConfirm')}</span>
        </button>
      </div>
    </ModalShell>
  );
}

/* ---------------- Reset Modal ---------------- */
export function ResetExpenseModal({
  expense,
  busy,
  onClose,
  onConfirm,
}: {
  expense: ExpenseRow;
  busy: boolean;
  onClose: () => void;
  onConfirm: (payload: { entryDate: string; reason: string }) => Promise<void>;
}) {
  const { t } = useI18n();
  const [entryDate, setEntryDate] = useState(todayIso);
  const [reason, setReason] = useState('');
  const isFinancial =
    expense.state === 'posted' ||
    expense.state === 'paid' ||
    Boolean(expense.journalEntryId);

  return (
    <ModalShell
      title={t('expenses.modal.resetTitle')}
      description={t('expenses.modal.resetDesc', { number: expense.expenseNumber })}
      onClose={onClose}
    >
      <div className="p-5 space-y-3 text-xs">
        {isFinancial && (
          <div className="rounded border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 p-3 flex items-start gap-2.5 text-amber-900 dark:text-amber-200 text-[11px] leading-relaxed">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <span>{t('expenses.modal.resetWarning')}</span>
          </div>
        )}
        {isFinancial && (
          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('expenses.modal.resetDate')}
            </label>
            <input
              type="date"
              value={entryDate}
              onChange={(e) => setEntryDate(e.target.value)}
              className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded text-slate-900 dark:text-slate-100"
            />
          </div>
        )}
        <div>
          <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
            {t('expenses.modal.resetReason')}
          </label>
          <textarea
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded text-slate-900 dark:text-slate-100"
          />
        </div>
      </div>
      <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 flex justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          className="px-3.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 rounded hover:bg-slate-100 dark:hover:bg-slate-700"
        >
          {t('common.cancel')}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void onConfirm({ entryDate, reason: reason.trim() })}
          className="px-4 py-1.5 text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white rounded inline-flex items-center gap-1.5 disabled:opacity-60"
        >
          {busy ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <RotateCcw className="w-3.5 h-3.5" />
          )}
          <span>{t('expenses.modal.resetConfirm')}</span>
        </button>
      </div>
    </ModalShell>
  );
}
