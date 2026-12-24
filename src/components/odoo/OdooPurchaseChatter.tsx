import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Circle,
  ExternalLink,
  FileText,
  History,
  Loader2,
  Mail,
  MessageSquareText,
  Paperclip,
  Send,
  StickyNote,
  X,
} from 'lucide-react';
import type { PoMessage } from '../../types/erp';
import { formatDate } from '../../lib/format';
import { useI18n } from '../../lib/i18n';
import { translateApiError } from '../../lib/apiErrors';

export interface CreatePoMessagePayload {
  type: 'message' | 'note' | 'activity' | 'attachment';
  body?: string;
  activityType?: string;
  dueDate?: string;
  summary?: string;
  fileName?: string;
  url?: string;
  mimeType?: string;
  size?: number;
}

interface OdooPurchaseChatterProps {
  poId: number | null;
  poNumber?: string | null;
  poState?: string | null;
  isNew: boolean;
  accentColor: string;
  currentAuthorName: string;
  onLoadMessages?: (poId: number) => Promise<PoMessage[]>;
  onCreateMessage?: (poId: number, payload: CreatePoMessagePayload) => Promise<PoMessage | null>;
  onToggleActivity?: (poId: number, messageId: number, done: boolean) => Promise<PoMessage | null>;
}

type ComposerMode = 'message' | 'note' | 'activity' | 'attachment' | null;

const ACTIVITY_TYPES = ['To Do', 'Call', 'Email', 'Follow Up', 'Vendor Review', 'Meeting'];

const ACTIVITY_TYPE_LABEL_KEY: Record<string, string> = {
  'To Do': 'purchase.chatter.actTypeToDo',
  Call: 'purchase.chatter.actTypeCall',
  Email: 'purchase.chatter.actTypeEmail',
  'Follow Up': 'purchase.chatter.actTypeFollowUp',
  'Vendor Review': 'purchase.chatter.actTypeVendorReview',
  Meeting: 'purchase.chatter.actTypeMeeting',
};

function getSafeHref(url: unknown): string | null {
  if (typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) return null;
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

function parseJsonObject(raw: string | null | undefined): Record<string, unknown> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function formatMessageTime(
  raw: string | null | undefined,
  t: (key: string, params?: Record<string, string | number>) => string
): string {
  if (!raw) return '';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  if (sameDay) return t('purchase.chatter.todayAt', { time: `${hh}:${mm}` });
  return `${formatDate(d.toISOString())} ${hh}:${mm}`;
}

function formatFileSize(bytes: unknown): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'PO';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function defaultDueIso(days = 2): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function OdooPurchaseChatter({
  poId,
  poNumber,
  poState,
  isNew,
  accentColor,
  currentAuthorName,
  onLoadMessages,
  onCreateMessage,
  onToggleActivity,
}: OdooPurchaseChatterProps) {
  const { t } = useI18n();
  const [messages, setMessages] = useState<PoMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [mode, setMode] = useState<ComposerMode>(null);
  const [showAttachments, setShowAttachments] = useState(false);

  const [textBody, setTextBody] = useState('');
  const [activityType, setActivityType] = useState('To Do');
  const [activitySummary, setActivitySummary] = useState('');
  const [activityDueDate, setActivityDueDate] = useState(() => defaultDueIso(2));
  const [attachFileName, setAttachFileName] = useState('');
  const [attachUrl, setAttachUrl] = useState('');
  const [attachNote, setAttachNote] = useState('');

  const fetchMessages = useCallback(async () => {
    if (isNew || !poId || !onLoadMessages) {
      setMessages([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const rows = await onLoadMessages(poId);
      setMessages(Array.isArray(rows) ? rows : []);
    } catch (err) {
      setError(translateApiError(err, t, t('purchase.chatter.errLoad')));
    } finally {
      setLoading(false);
    }
  }, [isNew, poId, onLoadMessages, t]);

  useEffect(() => {
    fetchMessages();
  }, [fetchMessages, poState]);

  useEffect(() => {
    setMode(null);
    setShowAttachments(false);
    setError(null);
    setTextBody('');
    setActivitySummary('');
    setAttachFileName('');
    setAttachUrl('');
    setAttachNote('');
  }, [poId, isNew]);

  const { pendingActivities, attachments, timeline } = useMemo(() => {
    const pending: PoMessage[] = [];
    const files: PoMessage[] = [];
    const feed: PoMessage[] = [];

    for (const msg of messages) {
      if (msg.type === 'attachment') {
        files.push(msg);
      } else if (msg.type === 'activity') {
        const meta = parseJsonObject(msg.trackingJson);
        if (meta.done === true) {
          feed.push(msg);
        } else {
          pending.push(msg);
        }
      } else {
        feed.push(msg);
      }
    }

    return { pendingActivities: pending, attachments: files, timeline: feed };
  }, [messages]);

  const handleSubmit = async () => {
    if (isNew || !poId || !onCreateMessage || !mode) return;
    setError(null);

    let payload: CreatePoMessagePayload | null = null;
    if (mode === 'message' || mode === 'note') {
      const clean = textBody.trim();
      if (!clean) {
        setError(
          mode === 'message'
            ? t('purchase.chatter.errEmptyMsg')
            : t('purchase.chatter.errEmptyNote')
        );
        return;
      }
      payload = { type: mode, body: clean };
    } else if (mode === 'activity') {
      const cleanSummary = activitySummary.trim();
      if (!cleanSummary) {
        setError(t('purchase.chatter.errEmptySummary'));
        return;
      }
      payload = {
        type: 'activity',
        activityType,
        summary: cleanSummary,
        body: textBody.trim() || cleanSummary,
        dueDate: activityDueDate || undefined,
      };
    } else if (mode === 'attachment') {
      const cleanName = attachFileName.trim();
      if (!cleanName) {
        setError(t('purchase.chatter.errEmptyFileName'));
        return;
      }
      const cleanUrl = attachUrl.trim();
      if (cleanUrl && !getSafeHref(cleanUrl)) {
        setError(t('purchase.chatter.errInvalidUrl'));
        return;
      }
      payload = {
        type: 'attachment',
        fileName: cleanName,
        url: cleanUrl || undefined,
        body: attachNote.trim() || cleanName,
      };
    }

    if (!payload) return;
    setSubmitting(true);
    try {
      const created = await onCreateMessage(poId, payload);
      if (created) {
        setMessages((prev) => [created, ...prev]);
        if (mode === 'attachment') {
          setShowAttachments(true);
        }
        setTextBody('');
        setActivitySummary('');
        setAttachFileName('');
        setAttachUrl('');
        setAttachNote('');
        setMode(null);
      } else {
        await fetchMessages();
      }
    } catch (err) {
      setError(translateApiError(err, t, t('purchase.chatter.errSave')));
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleDone = async (msg: PoMessage, done: boolean) => {
    if (isNew || !poId || !onToggleActivity) return;
    setTogglingId(msg.id);
    setError(null);
    try {
      const updated = await onToggleActivity(poId, msg.id, done);
      if (updated) {
        setMessages((prev) => prev.map((m) => (m.id === msg.id ? updated : m)));
      } else {
        await fetchMessages();
      }
    } catch (err) {
      setError(translateApiError(err, t, t('purchase.chatter.errToggleActivity')));
    } finally {
      setTogglingId(null);
    }
  };

  const toggleMode = (next: ComposerMode) => {
    setError(null);
    setMode((prev) => (prev === next ? null : next));
  };

  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <aside
      aria-label={t('purchase.chatter.ariaLabel')}
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md shadow-sm flex flex-col xl:sticky xl:top-20 xl:max-h-[calc(100vh-7rem)] overflow-hidden"
    >
      {/* Header Action Bar matching Odoo Chatter */}
      <div className="px-3 py-2.5 border-b border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={isNew || !onCreateMessage}
            onClick={() => toggleMode('message')}
            className="px-2.5 py-1.5 text-[11px] font-semibold rounded transition-colors inline-flex items-center gap-1 disabled:opacity-50"
            style={
              mode === 'message'
                ? { backgroundColor: accentColor, color: '#ffffff' }
                : { backgroundColor: accentColor, color: '#ffffff', opacity: isNew ? 0.5 : 0.92 }
            }
          >
            <Mail className="w-3 h-3" />
            <span>{t('purchase.chatter.btnSendMessage')}</span>
          </button>
          <button
            type="button"
            disabled={isNew || !onCreateMessage}
            onClick={() => toggleMode('note')}
            className={`px-2.5 py-1.5 text-[11px] font-medium rounded border transition-colors inline-flex items-center gap-1 disabled:opacity-50 ${
              mode === 'note'
                ? 'bg-amber-50 dark:bg-amber-500/20 border-amber-400 dark:border-amber-500/50 text-amber-800 dark:text-amber-200'
                : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            <StickyNote className="w-3 h-3" />
            <span>{t('purchase.chatter.btnLogNote')}</span>
          </button>
          <button
            type="button"
            disabled={isNew || !onCreateMessage}
            onClick={() => toggleMode('activity')}
            className={`px-2.5 py-1.5 text-[11px] font-medium rounded border transition-colors inline-flex items-center gap-1 disabled:opacity-50 ${
              mode === 'activity'
                ? 'bg-teal-50 dark:bg-teal-500/20 border-teal-400 dark:border-teal-500/50 text-teal-800 dark:text-teal-200'
                : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            <CalendarClock className="w-3 h-3" />
            <span>{t('purchase.chatter.btnActivities')}</span>
            {pendingActivities.length > 0 && (
              <span className="ml-0.5 px-1.5 py-0 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-500/25 dark:text-amber-200 tabular-nums">
                {pendingActivities.length}
              </span>
            )}
          </button>
        </div>

        <button
          type="button"
          disabled={isNew}
          onClick={() => setShowAttachments((prev) => !prev)}
          title={t('purchase.chatter.titleAttachments')}
          className={`px-2 py-1.5 text-[11px] font-medium rounded border inline-flex items-center gap-1 transition-colors disabled:opacity-50 ${
            showAttachments || mode === 'attachment'
              ? 'bg-slate-200/80 dark:bg-slate-700 border-slate-400 dark:border-slate-500 text-slate-900 dark:text-slate-100'
              : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
          }`}
        >
          <Paperclip className="w-3.5 h-3.5" />
          <span className="tabular-nums">{attachments.length}</span>
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="p-3 space-y-3 overflow-y-auto flex-1 text-xs">
        {isNew && (
          <div className="rounded border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 px-3 py-4 text-center text-slate-500 dark:text-slate-400 space-y-1">
            <MessageSquareText className="w-5 h-5 mx-auto opacity-70" />
            <p className="font-medium text-slate-700 dark:text-slate-300">
              {t('purchase.chatter.savePoFirst')}
            </p>
            <p className="text-[11px]">
              {t('purchase.chatter.savePoFirstDesc')}
            </p>
          </div>
        )}

        {error && (
          <div className="rounded border border-rose-200 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 px-2.5 py-2 flex items-start justify-between gap-2 text-[11px]">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              className="text-rose-500 hover:text-rose-700 dark:hover:text-rose-200 shrink-0"
              aria-label={t('purchase.chatter.closeError')}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Composer */}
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
                  ? t('purchase.chatter.modeMessageTitle')
                  : mode === 'note'
                    ? t('purchase.chatter.modeNoteTitle')
                    : mode === 'activity'
                      ? t('purchase.chatter.modeActivityTitle')
                      : t('purchase.chatter.modeAttachmentTitle')}
              </span>
              <button
                type="button"
                onClick={() => setMode(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                aria-label={t('purchase.chatter.closeForm')}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {mode === 'activity' && (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] font-medium text-slate-600 dark:text-slate-400 mb-0.5">
                      {t('purchase.chatter.activityType')}
                    </label>
                    <select
                      value={activityType}
                      onChange={(e) => setActivityType(e.target.value)}
                      className="w-full px-2 py-1.5 text-[11px] bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded text-slate-900 dark:text-slate-100 focus:outline-none"
                    >
                      {ACTIVITY_TYPES.map((actOpt) => (
                        <option key={actOpt} value={actOpt}>
                          {ACTIVITY_TYPE_LABEL_KEY[actOpt]
                            ? t(ACTIVITY_TYPE_LABEL_KEY[actOpt])
                            : actOpt}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-medium text-slate-600 dark:text-slate-400 mb-0.5">
                      {t('purchase.chatter.dueDate')}
                    </label>
                    <input
                      type="date"
                      value={activityDueDate}
                      onChange={(e) => setActivityDueDate(e.target.value)}
                      className="w-full px-2 py-1.5 text-[11px] bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded text-slate-900 dark:text-slate-100 focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] font-medium text-slate-600 dark:text-slate-400 mb-0.5">
                    {t('purchase.chatter.summary')}
                  </label>
                  <input
                    type="text"
                    value={activitySummary}
                    onChange={(e) => setActivitySummary(e.target.value)}
                    placeholder={t('purchase.chatter.summaryPh')}
                    className="w-full px-2 py-1.5 text-[11px] bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded text-slate-900 dark:text-slate-100 focus:outline-none"
                  />
                </div>
              </div>
            )}

            {mode === 'attachment' && (
              <div className="space-y-2">
                <div>
                  <label className="block text-[10px] font-medium text-slate-600 dark:text-slate-400 mb-0.5">
                    {t('purchase.chatter.docNameLabel')}
                  </label>
                  <input
                    type="text"
                    value={attachFileName}
                    onChange={(e) => setAttachFileName(e.target.value)}
                    placeholder={t('purchase.chatter.docNamePh')}
                    className="w-full px-2 py-1.5 text-[11px] bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded text-slate-900 dark:text-slate-100 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-medium text-slate-600 dark:text-slate-400 mb-0.5">
                    {t('purchase.chatter.attachUrlLabel')}
                  </label>
                  <input
                    type="url"
                    value={attachUrl}
                    onChange={(e) => setAttachUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-2 py-1.5 text-[11px] bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded text-slate-900 dark:text-slate-100 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-medium text-slate-600 dark:text-slate-400 mb-0.5">
                    {t('purchase.chatter.attachNoteLabel')}
                  </label>
                  <input
                    type="text"
                    value={attachNote}
                    onChange={(e) => setAttachNote(e.target.value)}
                    placeholder={t('purchase.chatter.attachNotePh')}
                    className="w-full px-2 py-1.5 text-[11px] bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded text-slate-900 dark:text-slate-100 focus:outline-none"
                  />
                </div>
              </div>
            )}

            {mode !== 'attachment' && (
              <textarea
                rows={mode === 'activity' ? 2 : 3}
                value={textBody}
                onChange={(e) => setTextBody(e.target.value)}
                placeholder={
                  mode === 'message'
                    ? t('purchase.chatter.phMessage')
                    : mode === 'note'
                      ? t('purchase.chatter.phNote')
                      : t('purchase.chatter.phActivityNote')
                }
                className="w-full p-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none resize-y"
              />
            )}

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
                disabled={submitting}
                onClick={handleSubmit}
                className="px-3 py-1 text-[11px] font-semibold text-white rounded inline-flex items-center gap-1 disabled:opacity-60"
                style={{ backgroundColor: mode === 'note' ? '#d97706' : accentColor }}
              >
                {submitting ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Send className="w-3 h-3" />
                )}
                <span>
                  {mode === 'message'
                    ? t('purchase.chatter.btnSend')
                    : mode === 'note'
                      ? t('purchase.chatter.btnLog')
                      : mode === 'activity'
                        ? t('purchase.chatter.btnSchedule')
                        : t('common.save')}
                </span>
              </button>
            </div>
          </div>
        )}

        {/* Attachments Section (expandable or when empty clicked) */}
        {!isNew && showAttachments && (
          <div className="rounded border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 p-2.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1">
                <Paperclip className="w-3 h-3" />
                <span>{t('purchase.chatter.attachmentsHeading', { n: attachments.length })}</span>
              </span>
              {onCreateMessage && (
                <button
                  type="button"
                  onClick={() => toggleMode('attachment')}
                  className="text-[11px] font-medium text-teal-700 dark:text-teal-300 hover:underline"
                >
                  {t('purchase.chatter.btnAddShort')}
                </button>
              )}
            </div>
            {attachments.length === 0 ? (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {t('purchase.chatter.noAttachments')}
              </p>
            ) : (
              <ul className="space-y-1.5">
                {attachments.map((att) => {
                  const meta = parseJsonObject(att.trackingJson);
                  const fileName = String(
                    meta.fileName || att.body || t('purchase.chatter.defaultAttachmentName')
                  );
                  const safeUrl = getSafeHref(meta.url);
                  const sizeLabel = formatFileSize(meta.size);
                  return (
                    <li
                      key={att.id}
                      className="flex items-start gap-2 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5"
                    >
                      <FileText className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0 mt-0.5" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          {safeUrl ? (
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline truncate inline-flex items-center gap-1"
                            >
                              <span className="truncate">{fileName}</span>
                              <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                            </a>
                          ) : (
                            <span className="text-[11px] font-medium text-slate-800 dark:text-slate-200 truncate">
                              {fileName}
                            </span>
                          )}
                          {sizeLabel && (
                            <span className="text-[10px] text-slate-400 shrink-0">{sizeLabel}</span>
                          )}
                        </div>
                        {att.body && att.body !== fileName && (
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                            {att.body}
                          </p>
                        )}
                        <p className="text-[10px] text-slate-400">
                          {att.authorName || att.authorEmail || currentAuthorName}
                          {att.createdAt ? ` · ${formatMessageTime(att.createdAt, t)}` : ''}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        {/* Loading Skeleton */}
        {!isNew && loading && messages.length === 0 && (
          <div className="space-y-3 animate-pulse motion-reduce:animate-none" aria-busy="true">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex items-start gap-2.5">
                <div className="w-6 h-6 rounded-full bg-slate-200 dark:bg-slate-700 shrink-0" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-3 w-32 bg-slate-200 dark:bg-slate-700 rounded" />
                  <div className="h-3 w-full bg-slate-200/80 dark:bg-slate-700/70 rounded" />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Pinned Pending Activities */}
        {!isNew && pendingActivities.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300 flex items-center gap-1">
              <CalendarClock className="w-3 h-3" />
              <span>{t('purchase.chatter.plannedActivities', { n: pendingActivities.length })}</span>
            </div>
            {pendingActivities.map((act) => {
              const meta = parseJsonObject(act.trackingJson);
              const actType = String(meta.activityType || 'To Do');
              const actTypeLabel = ACTIVITY_TYPE_LABEL_KEY[actType]
                ? t(ACTIVITY_TYPE_LABEL_KEY[actType])
                : actType;
              const summary = String(meta.summary || act.body || actTypeLabel);
              const dueDate = typeof meta.dueDate === 'string' ? meta.dueDate : '';
              const isOverdue = Boolean(dueDate && dueDate < todayIso);
              return (
                <div
                  key={act.id}
                  className="rounded border border-amber-200 dark:border-amber-500/35 bg-amber-50/60 dark:bg-amber-950/25 px-2.5 py-2 space-y-1"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-500/25 text-amber-800 dark:text-amber-200 mr-1.5">
                        {actTypeLabel}
                      </span>
                      <span className="text-[11px] font-medium text-slate-900 dark:text-slate-100">
                        {summary}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={togglingId === act.id || !onToggleActivity}
                      onClick={() => handleToggleDone(act, true)}
                      title={t('purchase.chatter.markDone')}
                      className="text-slate-500 hover:text-emerald-600 dark:text-slate-400 dark:hover:text-emerald-400 shrink-0 disabled:opacity-50"
                    >
                      {togglingId === act.id ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Circle className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                  {act.body && act.body !== summary && (
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 whitespace-pre-wrap break-words">
                      {act.body}
                    </p>
                  )}
                  <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
                    <span>{act.authorName || act.authorEmail || currentAuthorName}</span>
                    {dueDate && (
                      <span
                        className={
                          isOverdue
                            ? 'text-red-600 dark:text-rose-400 font-semibold tabular-nums'
                            : 'tabular-nums'
                        }
                      >
                        {t('purchase.chatter.duePrefix')} {formatDate(dueDate)}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Timeline (Messages, Notes, Completed Activities, Status Tracking) */}
        {!isNew && !loading && timeline.length === 0 && pendingActivities.length === 0 && (
          <div className="py-6 text-center text-[11px] text-slate-500 dark:text-slate-400 space-y-1">
            <History className="w-4 h-4 mx-auto opacity-60" />
            <p>
              {t('purchase.chatter.emptyTimeline', {
                doc: poNumber || t('purchase.chatter.thisPo'),
              })}
            </p>
          </div>
        )}

        {!isNew && timeline.length > 0 && (
          <div className="space-y-3 pt-1">
            {timeline.map((msg) => {
              const author =
                msg.authorName || msg.authorEmail || t('purchase.chatter.systemAuthor');
              const meta = parseJsonObject(msg.trackingJson);

              if (msg.type === 'tracking') {
                const oldLabel = typeof meta.oldLabel === 'string' ? meta.oldLabel : null;
                const newLabel = typeof meta.newLabel === 'string' ? meta.newLabel : null;
                const field = typeof meta.field === 'string' ? meta.field : t('common.status');
                return (
                  <div key={msg.id} className="flex items-start gap-2.5 text-[11px]">
                    <div className="w-6 h-6 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 flex items-center justify-center text-[9px] font-semibold shrink-0 mt-0.5">
                      {getInitials(author)}
                    </div>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-baseline gap-x-1.5">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {author}
                        </span>
                        <span className="text-[10px] text-slate-400 dark:text-slate-500">
                          {formatMessageTime(msg.createdAt, t)}
                        </span>
                      </div>
                      {oldLabel && newLabel ? (
                        <div className="flex flex-wrap items-center gap-1 text-slate-600 dark:text-slate-300">
                          <span className="inline-block w-1.5 h-1.5 rounded-full bg-slate-400 dark:bg-slate-500 shrink-0" />
                          <span>{oldLabel}</span>
                          <ArrowRight className="w-3 h-3 text-slate-400 shrink-0" />
                          <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                            {newLabel}
                          </span>
                          <span className="text-slate-400 dark:text-slate-500">({field})</span>
                        </div>
                      ) : (
                        <div className="text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                          <span className="inline-block w-1.5 h-1.5 rounded-full bg-teal-500 shrink-0" />
                          <span>{msg.body}</span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              }

              if (msg.type === 'activity') {
                const actType = String(meta.activityType || '');
                const actTypeLabel = actType
                  ? ACTIVITY_TYPE_LABEL_KEY[actType]
                    ? t(ACTIVITY_TYPE_LABEL_KEY[actType])
                    : actType
                  : t('purchase.chatter.defaultActivityLabel');
                const summary = String(meta.summary || msg.body);
                return (
                  <div key={msg.id} className="flex items-start gap-2.5 text-[11px]">
                    <div className="w-6 h-6 rounded-full bg-emerald-50 dark:bg-emerald-500/20 border border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0 mt-0.5">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <div className="flex flex-wrap items-baseline gap-x-1.5">
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {author}
                          </span>
                          <span className="text-[10px] text-slate-400 dark:text-slate-500">
                            {formatMessageTime(msg.createdAt, t)}
                          </span>
                        </div>
                        {onToggleActivity && (
                          <button
                            type="button"
                            disabled={togglingId === msg.id}
                            onClick={() => handleToggleDone(msg, false)}
                            className="text-[10px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                          >
                            {t('purchase.chatter.undo')}
                          </button>
                        )}
                      </div>
                      <p className="text-slate-600 dark:text-slate-300">
                        <span className="font-medium text-emerald-700 dark:text-emerald-400">
                          {t('purchase.chatter.activityDone', { type: actTypeLabel })}
                        </span>{' '}
                        <span className="line-through opacity-80">{summary}</span>
                      </p>
                    </div>
                  </div>
                );
              }

              const isNote = msg.type === 'note';
              return (
                <div key={msg.id} className="flex items-start gap-2.5">
                  <div
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-[9px] font-semibold shrink-0 mt-0.5 ${
                      isNote
                        ? 'bg-amber-100 dark:bg-amber-500/25 text-amber-800 dark:text-amber-200'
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
                            : 'bg-teal-50 text-teal-700 dark:bg-teal-500/20 dark:text-teal-300'
                        }`}
                      >
                        {isNote ? t('purchase.chatter.badgeNote') : t('purchase.chatter.badgeMessage')}
                      </span>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500">
                        {formatMessageTime(msg.createdAt, t)}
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
