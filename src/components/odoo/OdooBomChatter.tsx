import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileText,
  History,
  Image as ImageIcon,
  Loader2,
  MessageSquarePlus,
  Paperclip,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { apiRequest, apiUploadBinary } from '../../lib/api';
import { useI18n } from '../../lib/i18n';

const MAX_ATTACHMENT_BYTES = 4 * 1024 * 1024; // 4 MB
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);
const ALLOWED_EXT_RE = /\.(jpe?g|png|webp|pdf)$/i;
const NOTE_MAX_LEN = 2000;

export interface BomChatterChangeEntry {
  fieldName: string;
  oldValue: string;
  newValue: string;
  summary: string;
}

export interface BomChatterFeedItem {
  id: string;
  dbId: number;
  kind: 'note' | 'attachment' | 'audit';
  action: string;
  authorName: string;
  body: string;
  fileName?: string | null;
  mimeType?: string | null;
  sizeBytes?: number | null;
  signedUrl?: string | null;
  signedUrlExpiresIn?: number | null;
  createdAt: string;
  canDelete: boolean;
  changes: BomChatterChangeEntry[];
}

interface BomChatterResponse {
  items: BomChatterFeedItem[];
  counts: { notes: number; attachments: number; logs: number };
  maxAttachmentBytes: number;
  canManageChatter: boolean;
}

interface OdooBomChatterProps {
  bomId: number;
  bomCode: string;
  getToken: () => Promise<string | null>;
  refreshNonce?: number;
  onToast?: (type: 'ok' | 'err', message: string) => void;
}

function isSafeHttpUrl(url?: string | null): url is string {
  if (!url) return false;
  return /^https?:\/\//i.test(url.trim());
}

function formatBytes(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatRelativeTime(
  iso: string,
  lang: string,
  t: (k: string, vars?: Record<string, string | number>) => string
): string {
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return '—';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return t('bom.chatter.justNow');
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    return t('bom.chatter.minutesAgo', { n: diffMin });
  }
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) {
    return lang === 'en' && diffHr === 1
      ? t('bom.chatter.hourAgo', { n: diffHr })
      : t('bom.chatter.hoursAgo', { n: diffHr });
  }
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 30) {
    return lang === 'en' && diffDays === 1
      ? t('bom.chatter.dayAgo', { n: diffDays })
      : t('bom.chatter.daysAgo', { n: diffDays });
  }
  return new Date(ts).toLocaleDateString(lang === 'id' ? 'id-ID' : 'en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatDateGroupHeader(iso: string, lang: string): string {
  const dt = new Date(iso);
  if (!Number.isFinite(dt.getTime())) return '—';
  return dt.toLocaleDateString(lang === 'id' ? 'id-ID' : 'en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

function getDateKey(iso: string): string {
  const dt = new Date(iso);
  if (!Number.isFinite(dt.getTime())) return 'unknown';
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function OdooBomChatter({
  bomId,
  bomCode,
  getToken,
  refreshNonce = 0,
  onToast,
}: OdooBomChatterProps) {
  const { t, language: lang } = useI18n();
  const [items, setItems] = useState<BomChatterFeedItem[]>([]);
  const [attachmentCount, setAttachmentCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState(false);

  // Note composer
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [noteSubmitting, setNoteSubmitting] = useState(false);

  // Attachment upload & local preview
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [pendingPreviewUrl, setPendingPreviewUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  // Lightbox & delete confirm modal (no window.confirm)
  const [lightboxItem, setLightboxItem] = useState<BomChatterFeedItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BomChatterFeedItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const onToastRef = useRef(onToast);
  const tRef = useRef(t);
  useEffect(() => {
    onToastRef.current = onToast;
    tRef.current = t;
  }, [onToast, t]);

  const loadChatter = useCallback(async () => {
    if (!bomId) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await apiRequest<BomChatterResponse>(
        `/api/boms/${bomId}/chatter`,
        getToken
      );
      setItems(Array.isArray(data.items) ? data.items : []);
      setAttachmentCount(Number(data.counts?.attachments ?? 0));
    } catch (err) {
      const msg = err instanceof Error ? err.message : tRef.current('err.bomChatter.fetchFailed');
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  }, [bomId, getToken]);

  useEffect(() => {
    void loadChatter();
  }, [loadChatter, refreshNonce]);

  useEffect(() => {
    return () => {
      if (pendingPreviewUrl) {
        URL.revokeObjectURL(pendingPreviewUrl);
      }
    };
  }, [pendingPreviewUrl]);

  const clearPendingFile = () => {
    if (pendingPreviewUrl) {
      URL.revokeObjectURL(pendingPreviewUrl);
    }
    setPendingFile(null);
    setPendingPreviewUrl(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleFilePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const typeValid = ALLOWED_MIME_TYPES.has(file.type) || ALLOWED_EXT_RE.test(file.name);
    if (!typeValid) {
      const msg = t('err.bomChatter.fileTypeInvalid');
      setErrorMsg(msg);
      onToastRef.current?.('err', msg);
      e.target.value = '';
      return;
    }
    if (file.size === 0) {
      const msg = t('err.bomChatter.fileEmpty');
      setErrorMsg(msg);
      onToastRef.current?.('err', msg);
      e.target.value = '';
      return;
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
      const msg = t('err.bomChatter.fileTooLarge');
      setErrorMsg(msg);
      onToastRef.current?.('err', msg);
      e.target.value = '';
      return;
    }
    setErrorMsg(null);
    if (pendingPreviewUrl) URL.revokeObjectURL(pendingPreviewUrl);
    setPendingFile(file);
    if (file.type.startsWith('image/')) {
      setPendingPreviewUrl(URL.createObjectURL(file));
    } else {
      setPendingPreviewUrl(null);
    }
    setCollapsed(false);
  };

  const handleUploadPending = async () => {
    if (!pendingFile || uploading) return;
    setUploading(true);
    setErrorMsg(null);
    try {
      await apiUploadBinary<{ item: BomChatterFeedItem }>(
        `/api/boms/${bomId}/attachments?fileName=${encodeURIComponent(pendingFile.name)}`,
        getToken,
        pendingFile
      );
      onToastRef.current?.(
        'ok',
        t('bom.chatter.uploadSuccess', { name: pendingFile.name })
      );
      clearPendingFile();
      await loadChatter();
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('err.bomChatter.uploadFailed');
      setErrorMsg(msg);
      onToastRef.current?.('err', msg);
    } finally {
      setUploading(false);
    }
  };

  const handleSubmitNote = async () => {
    const trimmed = noteText.trim();
    if (!trimmed || noteSubmitting) return;
    if (trimmed.length > NOTE_MAX_LEN) {
      setErrorMsg(t('err.bomChatter.noteTooLong'));
      return;
    }
    setNoteSubmitting(true);
    setErrorMsg(null);
    try {
      await apiRequest<{ item: BomChatterFeedItem }>(`/api/boms/${bomId}/notes`, getToken, {
        method: 'POST',
        body: JSON.stringify({ body: trimmed }),
      });
      setNoteText('');
      setNoteOpen(false);
      onToastRef.current?.('ok', t('bom.chatter.noteSaved'));
      await loadChatter();
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('err.bomChatter.noteSaveFailed');
      setErrorMsg(msg);
      onToastRef.current?.('err', msg);
    } finally {
      setNoteSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setErrorMsg(null);
    try {
      const url =
        deleteTarget.kind === 'attachment'
          ? `/api/boms/${bomId}/attachments/${deleteTarget.dbId}`
          : `/api/boms/${bomId}/notes/${deleteTarget.dbId}`;
      await apiRequest<{ ok: boolean }>(url, getToken, { method: 'DELETE' });
      onToastRef.current?.(
        'ok',
        deleteTarget.kind === 'attachment'
          ? t('bom.chatter.attachmentDeleted')
          : t('bom.chatter.noteDeleted')
      );
      setDeleteTarget(null);
      await loadChatter();
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('err.bomChatter.deleteForbidden');
      setErrorMsg(msg);
      onToastRef.current?.('err', msg);
    } finally {
      setDeleting(false);
    }
  };

  const groupedItems = useMemo(() => {
    const groups: Array<{ dateKey: string; label: string; rows: BomChatterFeedItem[] }> = [];
    const byKey = new Map<string, BomChatterFeedItem[]>();
    for (const item of items) {
      const dk = getDateKey(item.createdAt);
      const list = byKey.get(dk);
      if (list) {
        list.push(item);
      } else {
        byKey.set(dk, [item]);
        groups.push({
          dateKey: dk,
          label: formatDateGroupHeader(item.createdAt, lang),
          rows: byKey.get(dk)!,
        });
      }
    }
    return groups;
  }, [items, lang]);

  const badgeMeta = (item: BomChatterFeedItem) => {
    if (item.kind === 'note') {
      return {
        label: t('bom.chatter.badgeNote'),
        cls: 'bg-amber-50 text-amber-800 border-amber-200',
      };
    }
    if (item.kind === 'attachment') {
      return {
        label: t('bom.chatter.badgeAttachment'),
        cls: 'bg-sky-50 text-sky-800 border-sky-200',
      };
    }
    if (item.action === 'import_data_commit') {
      return {
        label: t('bom.chatter.badgeImport'),
        cls: 'bg-indigo-50 text-indigo-800 border-indigo-200',
      };
    }
    if (item.action === 'duplicate_bom') {
      return {
        label: t('bom.chatter.badgeDuplicate'),
        cls: 'bg-purple-50 text-purple-800 border-purple-200',
      };
    }
    if (item.action === 'bulk_archive_boms' || item.action === 'bulk_unarchive_boms') {
      return {
        label: t('bom.chatter.badgeStatus'),
        cls: 'bg-slate-100 text-slate-700 border-slate-200',
      };
    }
    if (item.action === 'create_bom_version' || item.action === 'activate_bom_version') {
      return {
        label: t('bom.chatter.badgeVersion'),
        cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      };
    }
    return {
      label: t('bom.chatter.badgeAudit'),
      cls: 'bg-slate-50 text-slate-700 border-slate-200',
    };
  };

  return (
    <aside
      aria-label={t('bom.chatter.title')}
      className="bg-white border border-slate-300 rounded shadow-xs flex flex-col max-h-[calc(100vh-140px)] lg:sticky lg:top-4 print:hidden"
    >
      {/* Top action bar */}
      <div className="px-3 py-2.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setCollapsed(false);
              setNoteOpen((o) => !o);
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded border transition-colors ${
              noteOpen
                ? 'bg-[#714B67] text-white border-[#714B67]'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
            }`}
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            <span>{t('bom.chatter.logNote')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setCollapsed(false);
              fileInputRef.current?.click();
            }}
            disabled={uploading}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          >
            <Paperclip className="w-3.5 h-3.5" />
            <span>{t('bom.chatter.attach')}</span>
            <span className="ml-0.5 px-1.5 py-0.2 rounded bg-slate-200/80 text-slate-700 text-[10px] font-semibold tabular-nums">
              {attachmentCount}
            </span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
            className="hidden"
            onChange={handleFilePicked}
          />
        </div>

        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="p-1 rounded text-slate-500 hover:bg-slate-200/70 lg:hidden"
          aria-label={collapsed ? t('bom.chatter.expand') : t('bom.chatter.collapse')}
        >
          {collapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
        </button>
      </div>

      {!collapsed && (
        <div className="flex flex-col min-h-0 flex-1">
          {/* Error notice */}
          {errorMsg && (
            <div className="mx-3 mt-3 px-2.5 py-2 rounded border border-rose-200 bg-rose-50 text-rose-800 text-[11px] flex items-start justify-between gap-2">
              <div className="flex items-start gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-rose-600" />
                <span>{errorMsg}</span>
              </div>
              <button
                type="button"
                onClick={() => setErrorMsg(null)}
                className="text-rose-500 hover:text-rose-700"
                aria-label={t('common.close')}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Note composer */}
          {noteOpen && (
            <div className="p-3 border-b border-slate-200 bg-amber-50/40 space-y-2">
              <textarea
                rows={3}
                maxLength={NOTE_MAX_LEN}
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder={t('bom.chatter.notePlaceholder')}
                className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-1 focus:ring-[#714B67] focus:border-[#714B67] resize-y"
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] text-slate-500 tabular-nums">
                  {noteText.length} / {NOTE_MAX_LEN}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setNoteOpen(false);
                      setNoteText('');
                    }}
                    className="px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-200/60 rounded"
                  >
                    {t('common.cancel')}
                  </button>
                  <button
                    type="button"
                    disabled={noteSubmitting || !noteText.trim()}
                    onClick={() => void handleSubmitNote()}
                    className="inline-flex items-center gap-1 px-3 py-1 text-[11px] font-semibold bg-[#714B67] text-white rounded hover:opacity-95 disabled:opacity-50"
                  >
                    {noteSubmitting ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Send className="w-3 h-3" />
                    )}
                    <span>{t('bom.chatter.sendNote')}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Pending file preview before upload */}
          {pendingFile && (
            <div className="p-3 border-b border-slate-200 bg-sky-50/50 space-y-2">
              <div className="flex items-start gap-2.5">
                {pendingPreviewUrl ? (
                  <img
                    src={pendingPreviewUrl}
                    alt={pendingFile.name}
                    className="w-14 h-14 object-cover rounded border border-slate-200 bg-white shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded border border-slate-200 bg-white flex items-center justify-center shrink-0">
                    <FileText className="w-5 h-5 text-rose-600" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-slate-800 truncate">
                    {pendingFile.name}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {formatBytes(pendingFile.size)}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={clearPendingFile}
                  className="p-1 text-slate-400 hover:text-slate-700"
                  aria-label={t('common.cancel')}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] text-slate-500">
                  {t('bom.chatter.attachHint')}
                </span>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => void handleUploadPending()}
                  className="inline-flex items-center gap-1 px-3 py-1 text-[11px] font-semibold bg-[#017E84] text-white rounded hover:opacity-95 disabled:opacity-50"
                >
                  {uploading && <Loader2 className="w-3 h-3 animate-spin" />}
                  <span>{uploading ? t('bom.chatter.uploading') : t('bom.chatter.uploadBtn')}</span>
                </button>
              </div>
            </div>
          )}

          {/* Timeline */}
          <div className="flex-1 overflow-y-auto p-3 space-y-4">
            {loading && items.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400 flex flex-col items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{t('bom.chatter.loading')}</span>
              </div>
            ) : groupedItems.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400 space-y-1">
                <History className="w-5 h-5 mx-auto text-slate-300" />
                <p>{t('bom.chatter.empty', { code: bomCode })}</p>
              </div>
            ) : (
              groupedItems.map((group) => (
                <div key={group.dateKey} className="space-y-2.5">
                  <div className="flex items-center gap-2">
                    <div className="h-px flex-1 bg-slate-200" />
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 whitespace-nowrap">
                      {group.label}
                    </span>
                    <div className="h-px flex-1 bg-slate-200" />
                  </div>

                  {group.rows.map((item) => {
                    const meta = badgeMeta(item);
                    const isImage =
                      item.kind === 'attachment' &&
                      String(item.mimeType || '').startsWith('image/');
                    const hasSafeUrl = isSafeHttpUrl(item.signedUrl);
                    return (
                      <div
                        key={item.id}
                        className={`rounded border p-2.5 text-xs space-y-1.5 ${
                          item.kind === 'note'
                            ? 'bg-amber-50/40 border-amber-200/80'
                            : 'bg-slate-50/60 border-slate-200/80'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-semibold text-slate-800 truncate">
                                {item.authorName}
                              </span>
                              <span className="text-[10px] text-slate-400 whitespace-nowrap">
                                {formatRelativeTime(item.createdAt, lang, t)}
                              </span>
                            </div>
                            <span
                              className={`inline-block mt-1 px-1.5 py-0.5 rounded border text-[9px] font-semibold ${meta.cls}`}
                            >
                              {meta.label}
                            </span>
                          </div>
                          {item.canDelete && (item.kind === 'note' || item.kind === 'attachment') && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(item)}
                              title={t('bom.chatter.deleteBtn')}
                              aria-label={t('bom.chatter.deleteBtn')}
                              className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        {/* Body */}
                        {item.kind === 'note' && (
                          <p className="text-slate-700 whitespace-pre-wrap break-words leading-relaxed">
                            {item.body}
                          </p>
                        )}

                        {item.kind === 'attachment' && (
                          <div className="pt-0.5">
                            {isImage && hasSafeUrl ? (
                              <button
                                type="button"
                                onClick={() => setLightboxItem(item)}
                                className="group relative block rounded overflow-hidden border border-slate-200 bg-white max-w-full"
                              >
                                <img
                                  src={item.signedUrl!}
                                  alt={item.fileName || 'Attachment'}
                                  className="max-h-36 w-auto object-contain"
                                />
                                <div className="px-2 py-1 bg-slate-900/5 border-t border-slate-100 text-[10px] text-slate-600 flex items-center justify-between gap-2">
                                  <span className="truncate flex items-center gap-1">
                                    <ImageIcon className="w-3 h-3 shrink-0" />
                                    {item.fileName}
                                  </span>
                                  <span className="whitespace-nowrap">
                                    {formatBytes(item.sizeBytes)}
                                  </span>
                                </div>
                              </button>
                            ) : (
                              <div className="flex items-center gap-2.5 p-2 rounded border border-slate-200 bg-white">
                                <FileText className="w-5 h-5 text-rose-600 shrink-0" />
                                <div className="min-w-0 flex-1">
                                  <div className="text-xs font-medium text-slate-800 truncate">
                                    {item.fileName || item.body}
                                  </div>
                                  <div className="text-[10px] text-slate-500">
                                    {formatBytes(item.sizeBytes)}
                                  </div>
                                </div>
                                {hasSafeUrl && (
                                  <a
                                    href={item.signedUrl!}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-semibold text-[#017E84] border border-[#017E84]/30 rounded hover:bg-teal-50 shrink-0"
                                  >
                                    <ExternalLink className="w-3 h-3" />
                                    <span>{t('bom.chatter.openFile')}</span>
                                  </a>
                                )}
                              </div>
                            )}
                          </div>
                        )}

                        {item.kind === 'audit' && (
                          <div className="space-y-1.5">
                            <p className="text-slate-700 leading-snug break-words">{item.body}</p>
                            {item.changes.length > 0 && (
                              <ul className="space-y-1 border-t border-slate-200/70 pt-1.5">
                                {item.changes.map((ch, idx) => (
                                  <li
                                    key={`${item.id}-c-${idx}`}
                                    className="text-[11px] flex flex-wrap items-baseline gap-1 text-slate-700"
                                  >
                                    <span className="font-semibold text-slate-600">
                                      {ch.fieldName}:
                                    </span>
                                    <span className="text-slate-400 break-words">
                                      {ch.oldValue || '—'}
                                    </span>
                                    <ArrowRight className="w-3 h-3 text-slate-400 inline shrink-0" />
                                    <span className="font-medium text-slate-900 break-words">
                                      {ch.newValue || '—'}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Image lightbox */}
      {lightboxItem && isSafeHttpUrl(lightboxItem.signedUrl) && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setLightboxItem(null)}
        >
          <div
            className="relative max-w-4xl max-h-[90vh] bg-white rounded-lg shadow-2xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between gap-4">
              <span className="text-xs font-semibold text-slate-800 truncate">
                {lightboxItem.fileName || lightboxItem.body}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={lightboxItem.signedUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-[#017E84] border border-slate-300 rounded hover:bg-slate-50"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>{t('bom.chatter.openFile')}</span>
                </a>
                <button
                  type="button"
                  onClick={() => setLightboxItem(null)}
                  className="p-1 rounded text-slate-500 hover:bg-slate-100"
                  aria-label={t('common.close')}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-4 overflow-auto flex items-center justify-center bg-slate-100">
              <img
                src={lightboxItem.signedUrl}
                alt={lightboxItem.fileName || 'Attachment'}
                className="max-h-[75vh] w-auto object-contain rounded"
              />
            </div>
          </div>
        </div>
      )}

      {/* In-app delete confirmation modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => {
            if (!deleting) setDeleteTarget(null);
          }}
        >
          <div
            className="w-full max-w-sm bg-white rounded-lg shadow-2xl border border-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-200 flex items-center gap-2 text-rose-700">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <h3 className="text-sm font-semibold">{t('bom.chatter.deleteConfirmTitle')}</h3>
            </div>
            <div className="px-4 py-3 text-xs text-slate-700">
              {deleteTarget.kind === 'attachment'
                ? t('bom.chatter.deleteAttachmentConfirm', {
                    name: deleteTarget.fileName || deleteTarget.body,
                  })
                : t('bom.chatter.deleteNoteConfirm')}
            </div>
            <div className="px-4 py-2.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded text-slate-700 hover:bg-slate-100"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-rose-600 text-white rounded hover:bg-rose-700 disabled:opacity-50"
              >
                {deleting && <Loader2 className="w-3 h-3 animate-spin" />}
                <span>{t('bom.chatter.deleteBtn')}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
