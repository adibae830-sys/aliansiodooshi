import { useCallback, useEffect, useState } from 'react';
import {
  CalendarClock,
  History,
  Loader2,
  Mail,
  MessageSquareText,
  Paperclip,
  Send,
  StickyNote,
  X,
} from 'lucide-react';
import { formatDate } from '../../../lib/format';
import { useI18n } from '../../../lib/i18n';
import { translateApiError } from '../../../lib/apiErrors';
import type { ExpenseMessageRow } from './expenseTypes';

interface OdooExpenseChatterProps {
  expenseId: number | null;
  expenseNumber?: string | null;
  stateKey?: string | null;
  isNew: boolean;
  accentColor: string;
  attachmentCount: number;
  currentAuthorName: string;
  onLoadMessages: (expenseId: number) => Promise<ExpenseMessageRow[]>;
  onCreateMessage: (
    expenseId: number,
    payload: { type: 'message' | 'note' | 'activity'; body: string }
  ) => Promise<ExpenseMessageRow | null>;
}

type ComposerMode = 'message' | 'note' | 'activity' | null;

function formatMsgTime(raw: string | null | undefined): string {
  if (!raw) return '';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '';
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${formatDate(d.toISOString())} ${hh}:${mm}`;
}

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'EX';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

type TranslateFn = (key: string, params?: Record<string, string | number>) => string;

function translateExpenseStateLabel(state: unknown, t: TranslateFn): string {
  const raw = typeof state === 'string' ? state : '';
  switch (raw) {
    case 'draft':
      return t('expenses.state.draft');
    case 'submitted':
      return t('expenses.state.submitted');
    case 'approved':
      return t('expenses.state.approved');
    case 'posted':
      return t('expenses.state.posted');
    case 'paid':
      return t('expenses.state.paid');
    case 'done':
      return t('expenses.report.state.done');
    case 'refused':
      return t('expenses.state.refused');
    default:
      return raw || '-';
  }
}

function translatePaymentStatusLabel(status: unknown, t: TranslateFn): string {
  const raw = typeof status === 'string' ? status : '';
  switch (raw) {
    case 'paid':
      return t('expenses.report.payStatus.paid');
    case 'partial':
      return t('expenses.report.payStatus.partial');
    case 'not_paid':
      return t('expenses.report.payStatus.not_paid');
    default:
      return raw || '-';
  }
}

function resolveExpenseTrackingText(msg: ExpenseMessageRow, t: TranslateFn): string {
  if (!msg.trackingJson) return msg.body;
  let data: Record<string, unknown> | null = null;
  try {
    const parsed = JSON.parse(msg.trackingJson);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      data = parsed as Record<string, unknown>;
    }
  } catch {
    return msg.body;
  }

  const code = typeof data?.code === 'string' ? data.code : '';
  if (!code || !data) {
    return msg.body;
  }

  switch (code) {
    case 'exp.msg.created':
      return t('exp.msg.created', {
        number: typeof data.number === 'string' ? data.number : msg.body,
      });
    case 'exp.msg.stateChanged': {
      const fromLabel = translateExpenseStateLabel(data.from, t);
      const toLabel = translateExpenseStateLabel(data.to, t);
      if (typeof data.ref === 'string' && data.ref.trim()) {
        return t('exp.msg.stateChangedRef', {
          from: fromLabel,
          to: toLabel,
          ref: data.ref,
        });
      }
      return t('exp.msg.stateChanged', { from: fromLabel, to: toLabel });
    }
    case 'exp.msg.stateChangedRef':
      return t('exp.msg.stateChangedRef', {
        from: translateExpenseStateLabel(data.from, t),
        to: translateExpenseStateLabel(data.to, t),
        ref: typeof data.ref === 'string' ? data.ref : '-',
      });
    case 'exp.msg.autoApproved':
      return t('exp.msg.autoApproved', {
        from: translateExpenseStateLabel(data.from ?? 'draft', t),
        to: translateExpenseStateLabel(data.to ?? 'approved', t),
      });
    case 'exp.msg.approvedDuplicate':
      return t('exp.msg.approvedDuplicate', {
        from: translateExpenseStateLabel(data.from ?? 'submitted', t),
        to: translateExpenseStateLabel(data.to ?? 'approved', t),
        count: Number(data.count ?? data.confirmedDuplicateCount ?? 0),
      });
    case 'exp.msg.refused':
      return t('exp.msg.refused', {
        from: translateExpenseStateLabel(data.from, t),
        to: translateExpenseStateLabel(data.to ?? 'refused', t),
        reason: typeof data.reason === 'string' ? data.reason : '-',
      });
    case 'exp.msg.resetReversed':
      return t('exp.msg.resetReversed', {
        from: translateExpenseStateLabel(data.from, t),
        to: translateExpenseStateLabel(data.to ?? 'draft', t),
      });
    case 'exp.msg.resetSibling':
      return t('exp.msg.resetSibling', {
        ref: typeof data.ref === 'string' ? data.ref : '-',
      });
    case 'exp.msg.paidDirect':
      return t('exp.msg.paidDirect', {
        from: translateExpenseStateLabel(data.from ?? 'approved', t),
        to: translateExpenseStateLabel(data.to ?? 'paid', t),
        paymentNumber: typeof data.paymentNumber === 'string' ? data.paymentNumber : '-',
        journalNumber: typeof data.journalNumber === 'string' ? data.journalNumber : '-',
      });
    case 'exp.msg.paid':
      return t('exp.msg.paid', {
        from: translateExpenseStateLabel(data.from ?? 'posted', t),
        to: translateExpenseStateLabel(data.to ?? 'paid', t),
        paymentNumber: typeof data.paymentNumber === 'string' ? data.paymentNumber : '-',
        journalNumber: typeof data.journalNumber === 'string' ? data.journalNumber : '-',
      });
    case 'exp.msg.splitChild':
      return t('exp.msg.splitChild', {
        ref: typeof data.ref === 'string' ? data.ref : '-',
      });
    case 'exp.msg.splitParent':
      return t('exp.msg.splitParent', {
        count: Number(data.count ?? 0),
        refs: typeof data.refs === 'string' ? data.refs : '-',
      });
    case 'exp.msg.attachmentUploaded':
      return t('exp.msg.attachmentUploaded', {
        fileName: typeof data.fileName === 'string' ? data.fileName : msg.body,
      });
    // Expense Report chatter messages (exp.rpt.msg.*)
    case 'exp.rpt.msg.created':
      return t('exp.rpt.msg.created', {
        number: typeof data.number === 'string' ? data.number : msg.body,
        count: Number(data.count ?? 0),
      });
    case 'exp.rpt.msg.imported':
      return t('exp.rpt.msg.imported', {
        number: typeof data.number === 'string' ? data.number : msg.body,
        source: typeof data.source === 'string' ? data.source : '-',
        externalId: typeof data.externalId === 'string' ? data.externalId : '-',
      });
    case 'exp.rpt.msg.stateChanged': {
      const fromLabel = translateExpenseStateLabel(data.from, t);
      const toLabel = translateExpenseStateLabel(data.to, t);
      if (typeof data.ref === 'string' && data.ref.trim()) {
        return t('exp.rpt.msg.stateChangedRef', {
          from: fromLabel,
          to: toLabel,
          ref: data.ref,
        });
      }
      return t('exp.rpt.msg.stateChanged', { from: fromLabel, to: toLabel });
    }
    case 'exp.rpt.msg.stateChangedRef':
      return t('exp.rpt.msg.stateChangedRef', {
        from: translateExpenseStateLabel(data.from, t),
        to: translateExpenseStateLabel(data.to, t),
        ref: typeof data.ref === 'string' ? data.ref : '-',
      });
    case 'exp.rpt.msg.autoApproved':
      return t('exp.rpt.msg.autoApproved', {
        from: translateExpenseStateLabel(data.from ?? 'draft', t),
        to: translateExpenseStateLabel(data.to ?? 'approved', t),
      });
    case 'exp.rpt.msg.approvedDuplicate':
      return t('exp.rpt.msg.approvedDuplicate', {
        from: translateExpenseStateLabel(data.from ?? 'submitted', t),
        to: translateExpenseStateLabel(data.to ?? 'approved', t),
        count: Number(data.count ?? 0),
      });
    case 'exp.rpt.msg.refused':
      return t('exp.rpt.msg.refused', {
        from: translateExpenseStateLabel(data.from, t),
        to: translateExpenseStateLabel(data.to ?? 'refused', t),
        reason: typeof data.reason === 'string' ? data.reason : '-',
      });
    case 'exp.rpt.msg.resetReversed':
      return t('exp.rpt.msg.resetReversed', {
        from: translateExpenseStateLabel(data.from, t),
        to: translateExpenseStateLabel(data.to ?? 'draft', t),
      });
    case 'exp.rpt.msg.paidDirect':
      return t('exp.rpt.msg.paidDirect', {
        from: translateExpenseStateLabel(data.from ?? 'approved', t),
        to: translateExpenseStateLabel(data.to ?? 'done', t),
        paymentNumber: typeof data.paymentNumber === 'string' ? data.paymentNumber : '-',
        journalNumber: typeof data.journalNumber === 'string' ? data.journalNumber : '-',
      });
    case 'exp.rpt.msg.paid':
      return t('exp.rpt.msg.paid', {
        paymentNumber: typeof data.paymentNumber === 'string' ? data.paymentNumber : '-',
        journalNumber: typeof data.journalNumber === 'string' ? data.journalNumber : '-',
        amount:
          typeof data.amount === 'number' || typeof data.amount === 'string'
            ? String(data.amount)
            : '-',
        paymentStatus: translatePaymentStatusLabel(data.paymentStatus, t),
      });
    default:
      return msg.body;
  }
}

/**
 * Expense chatter sidebar styled after OdooPurchaseChatter.
 * Uses GET/POST /api/expenses/:id/messages with tracking history, notes, messages, and activity logs.
 */
export function OdooExpenseChatter({
  expenseId,
  expenseNumber,
  stateKey,
  isNew,
  accentColor,
  attachmentCount,
  currentAuthorName,
  onLoadMessages,
  onCreateMessage,
}: OdooExpenseChatterProps) {
  const { t } = useI18n();
  const [messages, setMessages] = useState<ExpenseMessageRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<ComposerMode>(null);
  const [body, setBody] = useState('');

  const fetchMessages = useCallback(async () => {
    if (isNew || !expenseId) {
      setMessages([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const rows = await onLoadMessages(expenseId);
      setMessages(Array.isArray(rows) ? rows : []);
    } catch (err) {
      setError(translateApiError(err, t, t('expenses.toast.loadErr')));
    } finally {
      setLoading(false);
    }
  }, [isNew, expenseId, onLoadMessages, t]);

  useEffect(() => {
    void fetchMessages();
  }, [fetchMessages, stateKey]);

  useEffect(() => {
    setMode(null);
    setBody('');
    setError(null);
  }, [expenseId, isNew]);

  const handleSubmit = async () => {
    if (isNew || !expenseId || !mode) return;
    const clean = body.trim();
    if (!clean) return;
    setSubmitting(true);
    setError(null);
    try {
      const created = await onCreateMessage(expenseId, { type: mode, body: clean });
      if (created) {
        setMessages((prev) => [
          { ...created, authorName: created.authorName || currentAuthorName },
          ...prev,
        ]);
      } else {
        await fetchMessages();
      }
      setBody('');
      setMode(null);
    } catch (err) {
      setError(translateApiError(err, t, t('expenses.toast.loadErr')));
    } finally {
      setSubmitting(false);
    }
  };

  const toggleMode = (next: ComposerMode) => {
    setError(null);
    setMode((prev) => (prev === next ? null : next));
  };

  return (
    <aside
      aria-label={t('expenses.chatter.ariaLabel')}
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md shadow-sm flex flex-col xl:sticky xl:top-20 xl:max-h-[calc(100vh-7rem)] overflow-hidden"
    >
      <div className="px-3 py-2.5 border-b border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={isNew}
            onClick={() => toggleMode('message')}
            className="px-2.5 py-1.5 text-[11px] font-semibold rounded transition-colors inline-flex items-center gap-1 text-white disabled:opacity-50"
            style={{ backgroundColor: accentColor, opacity: isNew ? 0.5 : 0.95 }}
          >
            <Mail className="w-3 h-3" />
            <span>{t('expenses.chatter.btnMessage')}</span>
          </button>
          <button
            type="button"
            disabled={isNew}
            onClick={() => toggleMode('note')}
            className={`px-2.5 py-1.5 text-[11px] font-medium rounded border transition-colors inline-flex items-center gap-1 disabled:opacity-50 ${
              mode === 'note'
                ? 'bg-amber-50 dark:bg-amber-500/20 border-amber-400 dark:border-amber-500/50 text-amber-800 dark:text-amber-200'
                : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            <StickyNote className="w-3 h-3" />
            <span>{t('expenses.chatter.btnNote')}</span>
          </button>
          <button
            type="button"
            disabled={isNew}
            onClick={() => toggleMode('activity')}
            className={`px-2.5 py-1.5 text-[11px] font-medium rounded border transition-colors inline-flex items-center gap-1 disabled:opacity-50 ${
              mode === 'activity'
                ? 'bg-teal-50 dark:bg-teal-500/20 border-teal-400 dark:border-teal-500/50 text-teal-800 dark:text-teal-200'
                : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            <CalendarClock className="w-3 h-3" />
            <span>{t('expenses.chatter.btnActivity')}</span>
          </button>
        </div>

        <span className="px-2 py-1 text-[11px] font-medium rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 tabular-nums">
          <Paperclip className="w-3 h-3" />
          <span>{attachmentCount}</span>
        </span>
      </div>

      <div className="p-3 space-y-3 overflow-y-auto flex-1 text-xs">
        {isNew && (
          <div className="rounded border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 px-3 py-4 text-center text-slate-500 dark:text-slate-400 space-y-1">
            <MessageSquareText className="w-5 h-5 mx-auto opacity-70" />
            <p className="font-medium text-slate-700 dark:text-slate-300">
              {t('expenses.chatter.saveFirst')}
            </p>
            <p className="text-[11px]">{t('expenses.chatter.saveFirstDesc')}</p>
          </div>
        )}

        {error && (
          <div className="rounded border border-rose-200 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 px-2.5 py-2 flex items-start justify-between gap-2 text-[11px]">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              className="text-rose-500 hover:text-rose-700 shrink-0"
              aria-label={t('common.close')}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {!isNew && mode && (
          <div
            className={`rounded border p-2.5 space-y-2 ${
              mode === 'note'
                ? 'border-amber-300 dark:border-amber-500/40 bg-amber-50/50 dark:bg-amber-950/20'
                : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60'
            }`}
          >
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-200">
              <span>
                {mode === 'message'
                  ? t('expenses.chatter.titleMessage')
                  : mode === 'note'
                    ? t('expenses.chatter.titleNote')
                    : t('expenses.chatter.titleActivity')}
              </span>
              <button
                type="button"
                onClick={() => setMode(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                aria-label={t('common.close')}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <textarea
              rows={3}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder={
                mode === 'message'
                  ? t('expenses.chatter.phMessage')
                  : mode === 'note'
                    ? t('expenses.chatter.phNote')
                    : t('expenses.chatter.phActivity')
              }
              className="w-full p-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none resize-y"
            />
            <div className="flex items-center justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setMode(null)}
                className="px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-700 rounded"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                disabled={submitting || !body.trim()}
                onClick={() => void handleSubmit()}
                className="px-3 py-1 text-[11px] font-semibold text-white rounded inline-flex items-center gap-1 disabled:opacity-60"
                style={{ backgroundColor: mode === 'note' ? '#d97706' : accentColor }}
              >
                {submitting ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Send className="w-3 h-3" />
                )}
                <span>{t('expenses.chatter.btnSend')}</span>
              </button>
            </div>
          </div>
        )}

        {!isNew && loading && messages.length === 0 && (
          <div className="space-y-3 animate-pulse motion-reduce:animate-none" aria-busy="true">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex items-start gap-2.5">
                <div className="w-6 h-6 rounded-full bg-slate-200 dark:bg-slate-700 shrink-0" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-3 w-28 bg-slate-200 dark:bg-slate-700 rounded" />
                  <div className="h-3 w-full bg-slate-200/80 dark:bg-slate-700/70 rounded" />
                </div>
              </div>
            ))}
          </div>
        )}

        {!isNew && !loading && messages.length === 0 && (
          <div className="py-6 text-center text-[11px] text-slate-500 dark:text-slate-400 space-y-1">
            <History className="w-4 h-4 mx-auto opacity-60" />
            <p>{t('expenses.chatter.empty', { doc: expenseNumber || '-' })}</p>
          </div>
        )}

        {!isNew && messages.length > 0 && (
          <div className="space-y-3 pt-1">
            {messages.map((msg) => {
              const author =
                msg.authorName || msg.authorEmail || t('expenses.chatter.systemAuthor');
              const isTracking = msg.type === 'tracking';
              const isAttachment = msg.type === 'attachment';
              const isNote = msg.type === 'note';
              const isActivity = msg.type === 'activity';

              if (isTracking || isAttachment) {
                return (
                  <div key={msg.id} className="flex items-start gap-2.5 text-[11px]">
                    <div className="w-6 h-6 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 flex items-center justify-center text-[9px] font-semibold shrink-0 mt-0.5">
                      {isAttachment ? (
                        <Paperclip className="w-3 h-3" />
                      ) : (
                        getInitials(author)
                      )}
                    </div>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-baseline gap-x-1.5">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {author}
                        </span>
                        <span className="text-[10px] text-slate-400 dark:text-slate-500">
                          {formatMsgTime(msg.createdAt)}
                        </span>
                      </div>
                      <div className="text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                        <span className="inline-block w-1.5 h-1.5 rounded-full bg-teal-500 shrink-0" />
                        <span className="break-words">{resolveExpenseTrackingText(msg, t)}</span>
                      </div>
                    </div>
                  </div>
                );
              }

              return (
                <div key={msg.id} className="flex items-start gap-2.5">
                  <div
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-[9px] font-semibold shrink-0 mt-0.5 ${
                      isNote
                        ? 'bg-amber-100 dark:bg-amber-500/25 text-amber-800 dark:text-amber-200'
                        : isActivity
                          ? 'bg-emerald-100 dark:bg-emerald-500/25 text-emerald-800 dark:text-emerald-200'
                          : 'bg-teal-100 dark:bg-teal-500/25 text-teal-800 dark:text-teal-200'
                    }`}
                  >
                    {getInitials(author)}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-baseline gap-x-1.5 text-[11px]">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {author}
                      </span>
                      <span
                        className={`text-[10px] px-1.5 py-0 rounded font-medium ${
                          isNote
                            ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300'
                            : isActivity
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                              : 'bg-teal-50 text-teal-700 dark:bg-teal-500/20 dark:text-teal-300'
                        }`}
                      >
                        {isNote
                          ? t('expenses.chatter.badgeNote')
                          : isActivity
                            ? t('expenses.chatter.badgeActivity')
                            : t('expenses.chatter.badgeMessage')}
                      </span>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500">
                        {formatMsgTime(msg.createdAt)}
                      </span>
                    </div>
                    <div
                      className={`rounded px-2.5 py-2 text-[11px] whitespace-pre-wrap break-words border ${
                        isNote
                          ? 'bg-amber-50/70 dark:bg-amber-950/25 border-amber-200/80 dark:border-amber-500/30 text-slate-800 dark:text-slate-200'
                          : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {msg.body}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
}
