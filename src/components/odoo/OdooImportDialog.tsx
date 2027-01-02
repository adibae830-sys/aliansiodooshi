import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  History,
  Loader2,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { buildCsvBlob, triggerBlobDownload } from '../../lib/spreadsheetExport';
import { useI18n } from '../../lib/i18n';

export type OdooImportEntityType = 'partners' | 'products' | 'boms' | 'bom';

const BOM_DOSAGE_FORM_OPTIONS = [
  'Kapsul',
  'Sirup',
  'Teh Celup',
  'Serbuk Instan',
  'Minyak Balur',
] as const;

const BOM_BPOM_STATUS_OPTIONS = [
  'Draft R&D',
  'Uji Stabilitas',
  'Terdaftar',
] as const;

interface ImportIssue {
  row: number;
  externalId: string;
  field: string;
  code: string;
  message: string;
}

interface ImportPreviewRow {
  rowNumber: number;
  externalId: string;
  label: string;
  bomCode?: string;
  productLabel?: string;
  componentCount?: number;
  action: 'insert' | 'update' | 'skip' | 'error';
  matchedBy?: 'external_id' | 'sku_fallback' | null;
  note?: string;
  warnings?: string[];
  issues: ImportIssue[];
}

interface ImportBatchRecord {
  id: number;
  batchCode: string;
  entityType: string;
  externalSource: string;
  fileName: string | null;
  status: string;
  totalRows: number;
  insertedCount: number;
  updatedCount: number;
  skippedCount: number;
  failedCount: number;
  createdAt: string | null;
  rolledBackAt: string | null;
}

interface CommitSummary {
  batchCode: string;
  total: number;
  inserted: number;
  updated: number;
  skipped: number;
  failed: number;
  issues: ImportIssue[];
}

export interface OdooImportDialogProps {
  isOpen: boolean;
  entity: OdooImportEntityType;
  entityLabel: string;
  activeCompanyCode: string;
  accentColor: string;
  getToken: () => Promise<string | null>;
  onClose: () => void;
  onImportComplete: (summary: { inserted: number; updated: number; failed: number }) => void;
  onToast?: (type: 'ok' | 'err', text: string) => void;
}

const CHUNK_SIZE = 500;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const PREVIEW_PAGE_SIZE = 20;

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkLen = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkLen) {
    const slice = bytes.subarray(i, i + chunkLen);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function OdooImportDialog({
  isOpen,
  entity,
  entityLabel,
  activeCompanyCode,
  accentColor,
  getToken,
  onClose,
  onImportComplete,
  onToast,
}: OdooImportDialogProps) {
  const { t } = useI18n();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const apiEntity: 'partners' | 'products' | 'boms' = entity === 'bom' ? 'boms' : entity;
  const isBom = apiEntity === 'boms';

  const [tab, setTab] = useState<'import' | 'history'>('import');
  const [fileName, setFileName] = useState('');
  const [fileSha256, setFileSha256] = useState('');
  const [parsedRows, setParsedRows] = useState<Array<Record<string, unknown>>>([]);
  const [parsedHeaders, setParsedHeaders] = useState<string[]>([]);
  const [ignoredColumns, setIgnoredColumns] = useState<string[]>([]);
  const [shareToAllCompanies, setShareToAllCompanies] = useState(false);
  const [numberFormat, setNumberFormat] = useState<'en-US' | 'id-ID'>('en-US');
  const [allowSkuFallback, setAllowSkuFallback] = useState(false);
  const [confirmSkuFallback, setConfirmSkuFallback] = useState(false);
  const [roundUnitCost, setRoundUnitCost] = useState(false);
  const [bomDosageForm, setBomDosageForm] = useState<string>('Kapsul');
  const [bomBpomStatus, setBomBpomStatus] = useState<string>('Draft R&D');

  const [parsing, setParsing] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [batchCode, setBatchCode] = useState<string | null>(null);
  const [previewRows, setPreviewRows] = useState<ImportPreviewRow[]>([]);
  const [previewIssues, setPreviewIssues] = useState<ImportIssue[]>([]);
  const [previewSummary, setPreviewSummary] = useState<{
    total: number;
    willInsert: number;
    willUpdate: number;
    willSkip: number;
    failed: number;
    skuFallbackCount: number;
    roundedCostCount: number;
    largeRoundingCount: number;
    dosageFormCounts?: Record<string, number>;
  }>({
    total: 0,
    willInsert: 0,
    willUpdate: 0,
    willSkip: 0,
    failed: 0,
    skuFallbackCount: 0,
    roundedCostCount: 0,
    largeRoundingCount: 0,
    dosageFormCounts: {},
  });
  const [filterOnlyErrors, setFilterOnlyErrors] = useState(false);
  const [previewPage, setPreviewPage] = useState(1);
  const [commitResult, setCommitResult] = useState<CommitSummary | null>(null);

  const [batches, setBatches] = useState<ImportBatchRecord[]>([]);
  const [loadingBatches, setLoadingBatches] = useState(false);
  const [rollbackTarget, setRollbackTarget] = useState<string | null>(null);
  const [rollingBack, setRollingBack] = useState(false);

  const resetImportState = useCallback(() => {
    setFileName('');
    setFileSha256('');
    setParsedRows([]);
    setParsedHeaders([]);
    setIgnoredColumns([]);
    setShareToAllCompanies(false);
    setAllowSkuFallback(false);
    setConfirmSkuFallback(false);
    setRoundUnitCost(false);
    setBomDosageForm('Kapsul');
    setBomBpomStatus('Draft R&D');
    setBatchCode(null);
    setPreviewRows([]);
    setPreviewIssues([]);
    setPreviewSummary({
      total: 0,
      willInsert: 0,
      willUpdate: 0,
      willSkip: 0,
      failed: 0,
      skuFallbackCount: 0,
      roundedCostCount: 0,
      largeRoundingCount: 0,
      dosageFormCounts: {},
    });
    setFilterOnlyErrors(false);
    setPreviewPage(1);
    setCommitResult(null);
    setErrorMsg(null);
    setProgressText('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  }, []);

  const loadBatches = useCallback(async () => {
    setLoadingBatches(true);
    try {
      const res = await apiRequest<{ batches: ImportBatchRecord[] }>(
        `/api/import/${apiEntity}/batches`,
        getToken
      );
      setBatches(Array.isArray(res.batches) ? res.batches : []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('import.err.loadBatches'));
    } finally {
      setLoadingBatches(false);
    }
  }, [apiEntity, getToken, t]);

  useEffect(() => {
    if (!isOpen) return;
    setTab('import');
    resetImportState();
    setRollbackTarget(null);
  }, [isOpen, apiEntity, resetImportState]);

  useEffect(() => {
    if (isOpen && tab === 'history') {
      loadBatches();
    }
  }, [isOpen, tab, loadBatches]);

  const handleDownloadTemplate = async () => {
    try {
      const token = await getToken();
      const resp = await fetch(`/api/import/${apiEntity}/template`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!resp.ok) {
        const body = await resp.json().catch(() => ({}));
        throw new Error(body?.error || t('import.err.downloadTemplate'));
      }
      const blob = await resp.blob();
      triggerBlobDownload(blob, `${apiEntity}_template.csv`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('import.err.downloadTemplate');
      setErrorMsg(msg);
      onToast?.('err', msg);
    }
  };

  const handleDownloadIssuesCsv = (issues: ImportIssue[], prefix: string) => {
    const headers = ['row', 'external_id', 'field', 'code', 'message'];
    const dataRows = issues.map((it) => [it.row, it.externalId, it.field, it.code, it.message]);
    const blob = buildCsvBlob(headers, dataRows);
    triggerBlobDownload(blob, `${prefix}_${apiEntity}_${batchCode || 'report'}.csv`);
  };

  const runPreview = useCallback(
    async (
      rowsToPreview: Array<Record<string, unknown>>,
      opts: {
        shareToAll: boolean;
        numFmt: 'en-US' | 'id-ID';
        skuFallback: boolean;
        roundCost: boolean;
        dosageForm?: string;
        bpomStatus?: string;
        headers?: string[];
      }
    ) => {
      setPreviewing(true);
      setErrorMsg(null);
      setCommitResult(null);
      setConfirmSkuFallback(false);

      const allRows: ImportPreviewRow[] = [];
      const allIssues: ImportIssue[] = [];
      let nextBatchCode: string | undefined;
      let nextIgnoredCols: string[] = [];
      let willInsert = 0;
      let willUpdate = 0;
      let willSkip = 0;
      let failed = 0;
      let skuFallbackCount = 0;
      let roundedCostCount = 0;
      let largeRoundingCount = 0;
      const dosageFormCounts: Record<string, number> = {};

      try {
        const totalChunks = Math.ceil(rowsToPreview.length / CHUNK_SIZE);
        for (let i = 0; i < totalChunks; i++) {
          const offset = i * CHUNK_SIZE;
          const chunk = rowsToPreview.slice(offset, offset + CHUNK_SIZE);
          setProgressText(
            t('import.progress.preview', { current: i + 1, total: totalChunks })
          );
          const res = await apiRequest<{
            batchCode: string;
            ignoredColumns?: string[];
            summary: typeof previewSummary;
            rows: ImportPreviewRow[];
            issues: ImportIssue[];
          }>(`/api/import/${apiEntity}/preview`, getToken, {
            method: 'POST',
            body: JSON.stringify({
              rows: chunk,
              options: {
                batchCode: nextBatchCode,
                rowOffset: offset,
                numberFormat: opts.numFmt,
                shareToAllCompanies: opts.shareToAll,
                allowSkuFallback: apiEntity === 'products' ? opts.skuFallback : false,
                roundUnitCost: apiEntity === 'products' ? opts.roundCost : false,
                dosageForm: isBom ? opts.dosageForm || bomDosageForm : undefined,
                bpomStatus: isBom ? opts.bpomStatus || bomBpomStatus : undefined,
                headers: opts.headers,
              },
            }),
          });
          nextBatchCode = res.batchCode;
          if (i === 0 && Array.isArray(res.ignoredColumns)) {
            nextIgnoredCols = res.ignoredColumns;
          }
          willInsert += res.summary.willInsert;
          willUpdate += res.summary.willUpdate;
          willSkip += res.summary.willSkip;
          failed += res.summary.failed;
          skuFallbackCount += res.summary.skuFallbackCount;
          roundedCostCount += res.summary.roundedCostCount || 0;
          largeRoundingCount += res.summary.largeRoundingCount || 0;
          if (res.summary.dosageFormCounts) {
            for (const [k, v] of Object.entries(res.summary.dosageFormCounts)) {
              const count = Number(v || 0);
              if (count > 0) dosageFormCounts[k] = (dosageFormCounts[k] || 0) + count;
            }
          }
          allRows.push(...res.rows);
          allIssues.push(...res.issues);
        }

        setBatchCode(nextBatchCode || null);
        setIgnoredColumns(nextIgnoredCols);
        setPreviewRows(allRows);
        setPreviewIssues(allIssues);
        setPreviewSummary({
          total: rowsToPreview.length,
          willInsert,
          willUpdate,
          willSkip,
          failed,
          skuFallbackCount,
          roundedCostCount,
          largeRoundingCount,
          dosageFormCounts,
        });
        setPreviewPage(1);
      } catch (err) {
        const msg = err instanceof Error ? err.message : t('import.err.previewFailed');
        setErrorMsg(msg);
      } finally {
        setPreviewing(false);
        setProgressText('');
      }
    },
    [apiEntity, bomBpomStatus, bomDosageForm, getToken, isBom, t]
  );

  const handleFileChange = async (file: File | null) => {
    if (!file) return;
    setErrorMsg(null);
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.csv') && !lower.endsWith('.xlsx')) {
      setErrorMsg(t('import.err.fileType'));
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setErrorMsg(t('import.err.fileTooLarge'));
      return;
    }

    setParsing(true);
    try {
      const ab = await file.arrayBuffer();
      const fileBase64 = arrayBufferToBase64(ab);
      const parsed = await apiRequest<{
        fileName: string;
        fileSha256: string;
        headers?: string[];
        totalRows: number;
        rows: Array<Record<string, unknown>>;
      }>(`/api/import/${apiEntity}/parse-file`, getToken, {
        method: 'POST',
        body: JSON.stringify({ fileName: file.name, fileBase64 }),
      });

      const fileHeaders = Array.isArray(parsed.headers) ? parsed.headers : [];
      setFileName(parsed.fileName);
      setFileSha256(parsed.fileSha256);
      setParsedHeaders(fileHeaders);
      setParsedRows(parsed.rows);
      await runPreview(parsed.rows, {
        shareToAll: shareToAllCompanies,
        numFmt: numberFormat,
        skuFallback: allowSkuFallback,
        roundCost: roundUnitCost,
        dosageForm: bomDosageForm,
        bpomStatus: bomBpomStatus,
        headers: fileHeaders,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('import.err.parseFailed'));
    } finally {
      setParsing(false);
    }
  };

  const handleCommit = async () => {
    if (!batchCode || parsedRows.length === 0) return;
    if (previewSummary.skuFallbackCount > 0 && !confirmSkuFallback) {
      setErrorMsg(t('import.err.confirmSkuRequired'));
      return;
    }

    setCommitting(true);
    setErrorMsg(null);
    let inserted = 0;
    let updated = 0;
    let skipped = 0;
    let failed = 0;
    const issues: ImportIssue[] = [];

    try {
      const totalChunks = Math.ceil(parsedRows.length / CHUNK_SIZE);
      for (let i = 0; i < totalChunks; i++) {
        const offset = i * CHUNK_SIZE;
        const chunk = parsedRows.slice(offset, offset + CHUNK_SIZE);
        setProgressText(
          t('import.progress.commit', {
            current: i + 1,
            total: totalChunks,
            done: Math.min(offset + chunk.length, parsedRows.length),
            rows: parsedRows.length,
          })
        );
        const res = await apiRequest<{
          batchCode: string;
          inserted: number;
          updated: number;
          skipped: number;
          failed: number;
          issues: ImportIssue[];
        }>(`/api/import/${apiEntity}/commit`, getToken, {
          method: 'POST',
          body: JSON.stringify({
            rows: chunk,
            options: {
              batchCode,
              fileName,
              fileSha256,
              rowOffset: offset,
              numberFormat,
              shareToAllCompanies,
              allowSkuFallback: apiEntity === 'products' ? allowSkuFallback : false,
              confirmSkuFallback: apiEntity === 'products' ? confirmSkuFallback : false,
              roundUnitCost: apiEntity === 'products' ? roundUnitCost : false,
              dosageForm: isBom ? bomDosageForm : undefined,
              bpomStatus: isBom ? bomBpomStatus : undefined,
              chunkIndex: i,
              totalChunks,
            },
          }),
        });
        inserted += res.inserted;
        updated += res.updated;
        skipped += res.skipped;
        failed += res.failed;
        issues.push(...res.issues);
      }

      setCommitResult({
        batchCode,
        total: parsedRows.length,
        inserted,
        updated,
        skipped,
        failed,
        issues,
      });
      onImportComplete({ inserted, updated, failed });
      onToast?.(
        failed > 0 && inserted + updated === 0 ? 'err' : 'ok',
        t('import.toast.done', { inserted, updated, failed })
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('import.err.commitFailed');
      setErrorMsg(msg);
      onToast?.('err', msg);
    } finally {
      setCommitting(false);
      setProgressText('');
    }
  };

  const handleConfirmRollback = async () => {
    if (!rollbackTarget) return;
    setRollingBack(true);
    setErrorMsg(null);
    try {
      const res = await apiRequest<{ batchCode: string; deletedCount: number }>(
        `/api/import/${apiEntity}/batches/${encodeURIComponent(rollbackTarget)}/rollback`,
        getToken,
        { method: 'POST' }
      );
      onToast?.(
        'ok',
        t('import.toast.rolledBack', { code: res.batchCode, count: res.deletedCount })
      );
      setRollbackTarget(null);
      await loadBatches();
      onImportComplete({ inserted: 0, updated: 0, failed: 0 });
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('import.err.rollbackFailed');
      setErrorMsg(msg);
      onToast?.('err', msg);
    } finally {
      setRollingBack(false);
    }
  };

  const filteredPreviewRows = useMemo(
    () => (filterOnlyErrors ? previewRows.filter((r) => r.action === 'error') : previewRows),
    [previewRows, filterOnlyErrors]
  );
  const totalPreviewPages = Math.max(1, Math.ceil(filteredPreviewRows.length / PREVIEW_PAGE_SIZE));
  const pagedPreviewRows = filteredPreviewRows.slice(
    (previewPage - 1) * PREVIEW_PAGE_SIZE,
    previewPage * PREVIEW_PAGE_SIZE
  );

  if (!isOpen) return null;

  const isBusy = parsing || previewing || committing || rollingBack;
  const canCommit =
    Boolean(batchCode) &&
    parsedRows.length > 0 &&
    !commitResult &&
    previewSummary.willInsert + previewSummary.willUpdate > 0 &&
    (previewSummary.skuFallbackCount === 0 || confirmSkuFallback);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="w-full max-w-4xl max-h-[90vh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md shadow-2xl flex flex-col overflow-hidden text-xs">
        {/* Header */}
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="w-4 h-4 text-slate-600 dark:text-slate-300" />
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t('import.dialog.title', { entity: entityLabel })}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {t('import.dialog.subtitle', { company: activeCompanyCode })}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isBusy}
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-50"
            aria-label={t('common.close')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 border-b border-slate-200 dark:border-slate-700 flex items-center gap-4 bg-slate-50 dark:bg-slate-800/50">
          <button
            type="button"
            onClick={() => setTab('import')}
            className={`py-2 text-xs font-medium border-b-2 inline-flex items-center gap-1.5 ${
              tab === 'import'
                ? 'border-[#2E7D32] text-slate-900 dark:text-slate-100'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            {t('import.tab.upload')}
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`py-2 text-xs font-medium border-b-2 inline-flex items-center gap-1.5 ${
              tab === 'history'
                ? 'border-[#2E7D32] text-slate-900 dark:text-slate-100'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            {t('import.tab.history')}
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {errorMsg && (
            <div className="p-3 rounded border border-red-200 dark:border-red-500/40 bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="break-words">{errorMsg}</span>
            </div>
          )}

          {tab === 'import' ? (
            <>
              {/* Step 1: Template & File Upload */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40">
                <div className="space-y-0.5">
                  <div className="font-semibold text-slate-800 dark:text-slate-100">
                    {t('import.step1.title')}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {t('import.step1.hint')}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={handleDownloadTemplate}
                    className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {t('import.btn.downloadTemplate')}
                  </button>
                  <label className="px-3 py-1.5 rounded text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:opacity-90"
                    style={{ backgroundColor: accentColor }}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {fileName ? t('import.btn.changeFile') : t('import.btn.uploadFile')}
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".csv,.xlsx"
                      disabled={isBusy}
                      className="hidden"
                      onChange={(e) => handleFileChange(e.target.files?.[0] || null)}
                    />
                  </label>
                </div>
              </div>

              {/* Explicit options */}
              <div className="flex flex-wrap items-center gap-5 px-1">
                <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={shareToAllCompanies}
                    disabled={isBusy}
                    onChange={async (e) => {
                      const next = e.target.checked;
                      setShareToAllCompanies(next);
                      if (parsedRows.length > 0 && !commitResult) {
                        await runPreview(parsedRows, {
                          shareToAll: next,
                          numFmt: numberFormat,
                          skuFallback: allowSkuFallback,
                          roundCost: roundUnitCost,
                          headers: parsedHeaders,
                        });
                      }
                    }}
                    className="rounded border-slate-300"
                  />
                  <span>{t('import.opt.shareAllCompanies')}</span>
                </label>

                {apiEntity === 'products' && (
                  <>
                    <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-200">
                      <span>{t('import.opt.numberFormat')}</span>
                      <select
                        value={numberFormat}
                        disabled={isBusy}
                        onChange={async (e) => {
                          const next = e.target.value === 'id-ID' ? 'id-ID' : 'en-US';
                          setNumberFormat(next);
                          if (parsedRows.length > 0 && !commitResult) {
                            await runPreview(parsedRows, {
                              shareToAll: shareToAllCompanies,
                              numFmt: next,
                              skuFallback: allowSkuFallback,
                              roundCost: roundUnitCost,
                              headers: parsedHeaders,
                            });
                          }
                        }}
                        className="px-2 py-1 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs"
                      >
                        <option value="en-US">1,234.56 (Odoo)</option>
                        <option value="id-ID">1.234,56 (Indonesia)</option>
                      </select>
                    </label>
                    <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={allowSkuFallback}
                        disabled={isBusy}
                        onChange={async (e) => {
                          const next = e.target.checked;
                          setAllowSkuFallback(next);
                          if (parsedRows.length > 0 && !commitResult) {
                            await runPreview(parsedRows, {
                              shareToAll: shareToAllCompanies,
                              numFmt: numberFormat,
                              skuFallback: next,
                              roundCost: roundUnitCost,
                              headers: parsedHeaders,
                            });
                          }
                        }}
                        className="rounded border-slate-300"
                      />
                      <span>{t('import.opt.allowSkuFallback')}</span>
                    </label>
                    <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={roundUnitCost}
                        disabled={isBusy}
                        onChange={async (e) => {
                          const next = e.target.checked;
                          setRoundUnitCost(next);
                          if (parsedRows.length > 0 && !commitResult) {
                            await runPreview(parsedRows, {
                              shareToAll: shareToAllCompanies,
                              numFmt: numberFormat,
                              skuFallback: allowSkuFallback,
                              roundCost: next,
                              headers: parsedHeaders,
                            });
                          }
                        }}
                        className="rounded border-slate-300"
                      />
                      <span>{t('import.opt.roundUnitCost')}</span>
                    </label>
                  </>
                )}

                {isBom && (
                  <>
                    <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-200">
                      <span>{t('import.opt.numberFormat')}</span>
                      <select
                        value={numberFormat}
                        disabled={isBusy}
                        onChange={async (e) => {
                          const next = e.target.value === 'id-ID' ? 'id-ID' : 'en-US';
                          setNumberFormat(next);
                          if (parsedRows.length > 0 && !commitResult) {
                            await runPreview(parsedRows, {
                              shareToAll: shareToAllCompanies,
                              numFmt: next,
                              skuFallback: false,
                              roundCost: false,
                              dosageForm: bomDosageForm,
                              bpomStatus: bomBpomStatus,
                              headers: parsedHeaders,
                            });
                          }
                        }}
                        className="px-2 py-1 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs"
                      >
                        <option value="en-US">1,234.56 (Odoo)</option>
                        <option value="id-ID">1.234,56 (Indonesia)</option>
                      </select>
                    </label>
                    <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-200">
                      <span>{t('import.bom.dosageForm')}</span>
                      <select
                        value={bomDosageForm}
                        disabled={isBusy}
                        onChange={async (e) => {
                          const next = e.target.value;
                          setBomDosageForm(next);
                          if (parsedRows.length > 0 && !commitResult) {
                            await runPreview(parsedRows, {
                              shareToAll: shareToAllCompanies,
                              numFmt: numberFormat,
                              skuFallback: false,
                              roundCost: false,
                              dosageForm: next,
                              bpomStatus: bomBpomStatus,
                              headers: parsedHeaders,
                            });
                          }
                        }}
                        className="px-2 py-1 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs"
                      >
                        {BOM_DOSAGE_FORM_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-200">
                      <span>{t('import.bom.bpomStatus')}</span>
                      <select
                        value={bomBpomStatus}
                        disabled={isBusy}
                        onChange={async (e) => {
                          const next = e.target.value;
                          setBomBpomStatus(next);
                          if (parsedRows.length > 0 && !commitResult) {
                            await runPreview(parsedRows, {
                              shareToAll: shareToAllCompanies,
                              numFmt: numberFormat,
                              skuFallback: false,
                              roundCost: false,
                              dosageForm: bomDosageForm,
                              bpomStatus: next,
                              headers: parsedHeaders,
                            });
                          }
                        }}
                        className="px-2 py-1 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-xs"
                      >
                        {BOM_BPOM_STATUS_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </label>
                  </>
                )}
              </div>

              {isBusy && (
                <div className="p-3 rounded border border-sky-200 dark:border-sky-500/30 bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-200 flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{progressText || t('import.progress.processing')}</span>
                </div>
              )}

              {/* Commit Result Summary */}
              {commitResult && (
                <div className="p-4 rounded border border-emerald-200 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/40 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-200 font-semibold">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>
                        {t('import.result.title', { code: commitResult.batchCode })}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleDownloadIssuesCsv(
                          commitResult.issues.length > 0
                            ? commitResult.issues
                            : [
                                {
                                  row: 0,
                                  externalId: '-',
                                  field: 'summary',
                                  code: 'OK',
                                  message: `inserted=${commitResult.inserted}, updated=${commitResult.updated}, skipped=${commitResult.skipped}, failed=${commitResult.failed}`,
                                },
                              ],
                          'hasil_impor'
                        )
                      }
                      className="px-2.5 py-1 rounded border border-emerald-300 dark:border-emerald-500/50 bg-white dark:bg-slate-800 text-emerald-800 dark:text-emerald-200 font-medium inline-flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      {t('import.btn.downloadResult')}
                    </button>
                  </div>
                  <div className={`grid grid-cols-2 ${isBom || commitResult.skipped > 0 ? 'sm:grid-cols-5' : 'sm:grid-cols-4'} gap-2 text-center`}>
                    <div className="p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                      <div className="text-[11px] text-slate-500">{t('import.stat.total')}</div>
                      <div className="text-base font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                        {commitResult.total}
                      </div>
                    </div>
                    <div className="p-2 rounded bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-700/50">
                      <div className="text-[11px] text-emerald-700 dark:text-emerald-300">{t('import.stat.inserted')}</div>
                      <div className="text-base font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">
                        {commitResult.inserted}
                      </div>
                    </div>
                    <div className="p-2 rounded bg-white dark:bg-slate-900 border border-sky-200 dark:border-sky-700/50">
                      <div className="text-[11px] text-sky-700 dark:text-sky-300">{t('import.stat.updated')}</div>
                      <div className="text-base font-semibold text-sky-700 dark:text-sky-300 tabular-nums">
                        {commitResult.updated}
                      </div>
                    </div>
                    {(isBom || commitResult.skipped > 0) && (
                      <div className="p-2 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                        <div className="text-[11px] text-slate-500">{t('import.stat.skip')}</div>
                        <div className="text-base font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                          {commitResult.skipped}
                        </div>
                      </div>
                    )}
                    <div className="p-2 rounded bg-white dark:bg-slate-900 border border-red-200 dark:border-red-700/50">
                      <div className="text-[11px] text-red-700 dark:text-red-300">{t('import.stat.failed')}</div>
                      <div className="text-base font-semibold text-red-700 dark:text-red-300 tabular-nums">
                        {commitResult.failed}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Dry-run Preview */}
              {!commitResult && previewRows.length > 0 && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center">
                    <div className="p-2 rounded border border-slate-200 dark:border-slate-700">
                      <div className="text-[11px] text-slate-500">{t('import.stat.total')}</div>
                      <div className="text-sm font-semibold tabular-nums">{previewSummary.total}</div>
                    </div>
                    <div className="p-2 rounded border border-emerald-200 dark:border-emerald-700/50 bg-emerald-50/50 dark:bg-emerald-950/30">
                      <div className="text-[11px] text-emerald-700 dark:text-emerald-300">{t('import.stat.insert')}</div>
                      <div className="text-sm font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">
                        {previewSummary.willInsert}
                      </div>
                    </div>
                    <div className="p-2 rounded border border-sky-200 dark:border-sky-700/50 bg-sky-50/50 dark:bg-sky-950/30">
                      <div className="text-[11px] text-sky-700 dark:text-sky-300">{t('import.stat.update')}</div>
                      <div className="text-sm font-semibold text-sky-700 dark:text-sky-300 tabular-nums">
                        {previewSummary.willUpdate}
                      </div>
                    </div>
                    <div className="p-2 rounded border border-slate-200 dark:border-slate-700">
                      <div className="text-[11px] text-slate-500">{t('import.stat.skip')}</div>
                      <div className="text-sm font-semibold tabular-nums">{previewSummary.willSkip}</div>
                    </div>
                    <div className="p-2 rounded border border-red-200 dark:border-red-700/50 bg-red-50/50 dark:bg-red-950/30">
                      <div className="text-[11px] text-red-700 dark:text-red-300">{t('import.stat.failed')}</div>
                      <div className="text-sm font-semibold text-red-700 dark:text-red-300 tabular-nums">
                        {previewSummary.failed}
                      </div>
                    </div>
                  </div>

                  {isBom &&
                    previewSummary.dosageFormCounts &&
                    Object.keys(previewSummary.dosageFormCounts).length > 0 && (
                      <div className="px-3 py-2 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200 text-xs">
                        {t('import.bom.dosageFormSummary', {
                          summary: Object.entries(previewSummary.dosageFormCounts)
                            .map(([form, count]) => `${form} ${count}`)
                            .join(', '),
                        })}
                      </div>
                    )}

                  {ignoredColumns.length > 0 && (
                    <div className="p-2.5 rounded border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span className="break-words">
                        {t('import.warn.ignoredColumns', {
                          count: ignoredColumns.length,
                          columns: ignoredColumns.join(', '),
                        })}
                      </span>
                    </div>
                  )}

                  {previewSummary.roundedCostCount > 0 && (
                    <div className="p-2.5 rounded border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        {t('import.warn.roundedCostSummary', {
                          count: previewSummary.roundedCostCount,
                          largeCount: previewSummary.largeRoundingCount,
                        })}
                      </span>
                    </div>
                  )}

                  {previewSummary.skuFallbackCount > 0 && (
                    <label className="p-2.5 rounded border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={confirmSkuFallback}
                        onChange={(e) => setConfirmSkuFallback(e.target.checked)}
                      />
                      <span>
                        {t('import.warn.skuFallback', { count: previewSummary.skuFallbackCount })}
                      </span>
                    </label>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {fileName}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setFilterOnlyErrors((v) => !v);
                          setPreviewPage(1);
                        }}
                        className={`px-2 py-0.5 rounded border text-[11px] font-medium ${
                          filterOnlyErrors
                            ? 'border-red-400 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                            : 'border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {t('import.btn.onlyErrors', { count: previewSummary.failed })}
                      </button>
                    </div>
                    {previewIssues.length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleDownloadIssuesCsv(previewIssues, 'error_preview')}
                        className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium inline-flex items-center gap-1.5"
                      >
                        <Download className="w-3.5 h-3.5" />
                        {t('import.btn.downloadErrors')}
                      </button>
                    )}
                  </div>

                  <div className="border border-slate-200 dark:border-slate-700 rounded overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead className="bg-slate-50 dark:bg-slate-800 text-[11px] text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700">
                        <tr>
                          <th className="px-3 py-2 w-14">{t('import.col.row')}</th>
                          {isBom ? (
                            <>
                              <th className="px-3 py-2">{t('import.bom.col.code')}</th>
                              <th className="px-3 py-2">{t('import.bom.col.finishedGood')}</th>
                              <th className="px-3 py-2 w-24 text-right">{t('import.bom.col.components')}</th>
                            </>
                          ) : (
                            <>
                              <th className="px-3 py-2">{t('import.col.externalId')}</th>
                              <th className="px-3 py-2">{t('import.col.label')}</th>
                            </>
                          )}
                          <th className="px-3 py-2 w-24">{t('import.col.action')}</th>
                          <th className="px-3 py-2">{t('import.col.detail')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {pagedPreviewRows.map((row) => (
                          <tr key={`${row.rowNumber}-${row.externalId}`} className="align-top">
                            <td className="px-3 py-2 tabular-nums text-slate-500">{row.rowNumber}</td>
                            {isBom ? (
                              <>
                                <td className="px-3 py-2 font-mono text-[11px] text-slate-800 dark:text-slate-200">
                                  {row.bomCode || '-'}
                                </td>
                                <td className="px-3 py-2 font-medium text-slate-800 dark:text-slate-200">
                                  {row.productLabel || row.label}
                                </td>
                                <td className="px-3 py-2 text-right tabular-nums text-slate-700 dark:text-slate-300">
                                  {row.componentCount ?? 0}
                                </td>
                              </>
                            ) : (
                              <>
                                <td className="px-3 py-2 font-mono text-[11px]">{row.externalId || '-'}</td>
                                <td className="px-3 py-2 font-medium text-slate-800 dark:text-slate-200">
                                  {row.label}
                                </td>
                              </>
                            )}
                            <td className="px-3 py-2">
                              <span
                                className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${
                                  row.action === 'insert'
                                    ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300'
                                    : row.action === 'update'
                                      ? row.matchedBy === 'sku_fallback'
                                        ? 'bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300'
                                        : 'bg-sky-100 dark:bg-sky-900/50 text-sky-700 dark:text-sky-300'
                                      : row.action === 'error'
                                        ? 'bg-red-100 dark:bg-red-900/50 text-red-700 dark:text-red-300'
                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                {row.action}
                              </span>
                            </td>
                            <td className="px-3 py-2 text-[11px] text-slate-600 dark:text-slate-300">
                              {row.issues.length > 0 ? (
                                <ul className="space-y-0.5 text-red-700 dark:text-red-300">
                                  {row.issues.map((iss, idx) => (
                                    <li key={idx}>
                                      <span className="font-mono font-semibold">{iss.field}:</span>{' '}
                                      {iss.message}
                                    </li>
                                  ))}
                                </ul>
                              ) : (
                                <div className="space-y-0.5">
                                  <div>{row.note || '-'}</div>
                                  {row.warnings && row.warnings.length > 0 && (
                                    <ul className="space-y-0.5 text-amber-700 dark:text-amber-300">
                                      {row.warnings.map((w, idx) => (
                                        <li key={idx}>{w}</li>
                                      ))}
                                    </ul>
                                  )}
                                </div>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {totalPreviewPages > 1 && (
                    <div className="flex items-center justify-end gap-2 text-[11px]">
                      <button
                        type="button"
                        disabled={previewPage <= 1}
                        onClick={() => setPreviewPage((p) => Math.max(1, p - 1))}
                        className="px-2 py-1 border border-slate-300 dark:border-slate-600 rounded disabled:opacity-40"
                      >
                        {t('common.previous')}
                      </button>
                      <span className="tabular-nums text-slate-600 dark:text-slate-300">
                        {previewPage} / {totalPreviewPages}
                      </span>
                      <button
                        type="button"
                        disabled={previewPage >= totalPreviewPages}
                        onClick={() => setPreviewPage((p) => Math.min(totalPreviewPages, p + 1))}
                        className="px-2 py-1 border border-slate-300 dark:border-slate-600 rounded disabled:opacity-40"
                      >
                        {t('common.next')}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            /* History & Rollback Tab */
            <div className="space-y-3">
              {loadingBatches ? (
                <div className="py-8 flex items-center justify-center gap-2 text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{t('common.loading')}</span>
                </div>
              ) : batches.length === 0 ? (
                <div className="py-8 text-center text-slate-500">{t('import.history.empty')}</div>
              ) : (
                <div className="border border-slate-200 dark:border-slate-700 rounded overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-slate-50 dark:bg-slate-800 text-[11px] text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700">
                      <tr>
                        <th className="px-3 py-2">{t('import.history.col.code')}</th>
                        <th className="px-3 py-2">{t('import.history.col.file')}</th>
                        <th className="px-3 py-2">{t('import.history.col.status')}</th>
                        <th className="px-3 py-2 text-right">{t('import.history.col.counts')}</th>
                        <th className="px-3 py-2 text-right">{t('import.history.col.action')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {batches.map((b) => (
                        <tr key={b.id}>
                          <td className="px-3 py-2 font-mono text-[11px]">{b.batchCode}</td>
                          <td className="px-3 py-2">{b.fileName || '-'}</td>
                          <td className="px-3 py-2">
                            <span
                              className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${
                                b.status === 'rolled_back'
                                  ? 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                                  : b.status === 'completed'
                                    ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300'
                                    : b.status === 'failed'
                                      ? 'bg-red-100 dark:bg-red-900/50 text-red-700 dark:text-red-300'
                                      : 'bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300'
                              }`}
                            >
                              {b.status}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums text-[11px]">
                            +{b.insertedCount} / ~{b.updatedCount} / !{b.failedCount}
                          </td>
                          <td className="px-3 py-2 text-right">
                            {b.status !== 'rolled_back' ? (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setRollbackTarget(b.batchCode)}
                                className="px-2 py-1 rounded border border-red-300 dark:border-red-500/40 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 inline-flex items-center gap-1 text-[11px] font-medium disabled:opacity-50"
                              >
                                <RotateCcw className="w-3 h-3" />
                                {t('import.btn.rollback')}
                              </button>
                            ) : (
                              <span className="text-[11px] text-slate-400">-</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {rollbackTarget && (
                <div className="p-3.5 rounded border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/50 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-red-800 dark:text-red-200">
                    {t('import.rollback.confirmText', { code: rollbackTarget })}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={rollingBack}
                      onClick={() => setRollbackTarget(null)}
                      className="px-3 py-1 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                    >
                      {t('common.cancel')}
                    </button>
                    <button
                      type="button"
                      disabled={rollingBack}
                      onClick={handleConfirmRollback}
                      className="px-3 py-1 rounded bg-red-600 hover:bg-red-700 text-white font-semibold disabled:opacity-50"
                    >
                      {t('import.btn.confirmRollback')}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between gap-2">
          <div>
            {tab === 'import' && fileName && !commitResult && (
              <button
                type="button"
                disabled={isBusy}
                onClick={resetImportState}
                className="text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 font-medium disabled:opacity-50"
              >
                {t('import.btn.reset')}
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isBusy}
              onClick={onClose}
              className="px-3.5 py-1.5 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium disabled:opacity-50"
            >
              {t('common.close')}
            </button>
            {tab === 'import' && !commitResult && (
              <button
                type="button"
                disabled={!canCommit || isBusy}
                onClick={handleCommit}
                className="px-4 py-1.5 rounded text-white font-semibold disabled:opacity-50 inline-flex items-center gap-1.5"
                style={{ backgroundColor: accentColor }}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {t('import.btn.commit', {
                  count: previewSummary.willInsert + previewSummary.willUpdate,
                })}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
