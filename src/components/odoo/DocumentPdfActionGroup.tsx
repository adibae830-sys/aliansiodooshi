import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Download, Loader2, Printer, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../lib/i18n';
import { translateApiError } from '../../lib/apiErrors';
import {
  canViewPrintableDocument,
  fetchDocumentPdfBlob,
  PrintableDocumentType,
  triggerPdfBlobDownload,
} from '../../lib/documentPrint';

interface DocumentPdfActionGroupProps {
  docType: PrintableDocumentType;
  docId: number;
  docNumber?: string;
  isBill?: boolean;
  variant?: 'toolbar' | 'compact';
  accentColor?: string;
  customLabel?: string;
  hideDownloadButton?: boolean;
}

export function DocumentPdfActionGroup({
  docType,
  docId,
  docNumber,
  isBill,
  variant = 'toolbar',
  accentColor = '#2E7D32',
  customLabel,
  hideDownloadButton = false,
}: DocumentPdfActionGroupProps) {
  const { activeCompany, companies, user, getToken } = useAuth();
  const { t, language } = useI18n();
  const isEn = language === 'en';

  const [loadingMode, setLoadingMode] = useState<'print' | 'download' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [previewState, setPreviewState] = useState<{
    blobUrl: string;
    blob: Blob;
    filename: string;
  } | null>(null);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const canView = canViewPrintableDocument({
    activeCompany,
    companies,
    user,
    type: docType,
    isBill,
  });

  useEffect(() => {
    return () => {
      if (previewState?.blobUrl) {
        URL.revokeObjectURL(previewState.blobUrl);
      }
    };
  }, [previewState]);

  if (!canView || !Number.isInteger(docId) || docId <= 0) {
    return null;
  }

  const closePreview = () => {
    setPreviewState((prev) => {
      if (prev?.blobUrl) {
        URL.revokeObjectURL(prev.blobUrl);
      }
      return null;
    });
  };

  const handleDownload = async () => {
    setErrorMsg(null);
    setLoadingMode('download');
    try {
      const { blob, filename } = await fetchDocumentPdfBlob(docType, docId, getToken, {
        download: true,
        fallbackDocNumber: docNumber,
      });
      triggerPdfBlobDownload(blob, filename);
    } catch (err) {
      setErrorMsg(
        translateApiError(
          err,
          t,
          isEn ? 'Failed to download PDF.' : 'Gagal mengunduh PDF.'
        )
      );
    } finally {
      setLoadingMode(null);
    }
  };

  const handleOpenPrintPreview = async () => {
    setErrorMsg(null);
    setLoadingMode('print');
    try {
      const { blob, filename } = await fetchDocumentPdfBlob(docType, docId, getToken, {
        download: false,
        fallbackDocNumber: docNumber,
      });
      const blobUrl = URL.createObjectURL(blob);
      setPreviewState((prev) => {
        if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
        return { blobUrl, blob, filename };
      });
    } catch (err) {
      setErrorMsg(
        translateApiError(
          err,
          t,
          isEn ? 'Failed to prepare print PDF.' : 'Gagal menyiapkan dokumen PDF.'
        )
      );
    } finally {
      setLoadingMode(null);
    }
  };

  const handleIframePrint = () => {
    try {
      const win = iframeRef.current?.contentWindow;
      if (win) {
        win.focus();
        win.print();
      }
    } catch {
      if (previewState) {
        triggerPdfBlobDownload(previewState.blob, previewState.filename);
      }
    }
  };

  const btnCls =
    variant === 'compact'
      ? 'px-2 py-1 text-[11px] font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded inline-flex items-center gap-1 disabled:opacity-60 whitespace-nowrap'
      : 'px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded inline-flex items-center gap-1.5 disabled:opacity-60 whitespace-nowrap';

  const iconCls = variant === 'compact' ? 'w-3 h-3' : 'w-3.5 h-3.5';

  return (
    <>
      <div className="inline-flex items-center gap-1.5 flex-wrap">
        <button
          type="button"
          disabled={loadingMode !== null}
          onClick={() => void handleOpenPrintPreview()}
          title={isEn ? 'Print Formal Document' : 'Cetak Dokumen Formal'}
          className={btnCls}
        >
          {loadingMode === 'print' ? (
            <Loader2 className={`${iconCls} animate-spin`} />
          ) : (
            <Printer className={`${iconCls} text-slate-600`} />
          )}
          <span>{customLabel || (isEn ? 'Print' : 'Cetak')}</span>
        </button>

        {!hideDownloadButton && (
          <button
            type="button"
            disabled={loadingMode !== null}
            onClick={() => void handleDownload()}
            title={isEn ? 'Download Formal PDF' : 'Unduh PDF Formal'}
            className={btnCls}
          >
            {loadingMode === 'download' ? (
              <Loader2 className={`${iconCls} animate-spin`} />
            ) : (
              <Download className={`${iconCls} text-slate-600`} />
            )}
            <span>{isEn ? 'Download PDF' : 'Unduh PDF'}</span>
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-rose-200 bg-rose-50 text-rose-700 text-[11px]">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="ml-1 text-rose-500 hover:text-rose-800"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {previewState && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-3 sm:p-5"
          onClick={closePreview}
        >
          <div
            className="bg-white rounded-md shadow-2xl border border-slate-200 w-full max-w-4xl h-[88vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 truncate">
                  {isEn ? 'Print Preview (Formal Document)' : 'Pratinjau Cetak Dokumen'}
                </h3>
                <p className="text-[11px] font-mono text-slate-500 truncate">
                  {previewState.filename}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    triggerPdfBlobDownload(previewState.blob, previewState.filename)
                  }
                  className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 rounded inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Download PDF' : 'Unduh PDF'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleIframePrint}
                  className="px-3.5 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5"
                  style={{ backgroundColor: accentColor }}
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Print Now' : 'Cetak Sekarang'}</span>
                </button>
                <button
                  type="button"
                  onClick={closePreview}
                  className="p-1.5 text-slate-500 hover:text-slate-800 rounded hover:bg-slate-200/70"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 bg-slate-200/70 p-2 sm:p-3 overflow-hidden">
              <iframe
                ref={iframeRef}
                src={previewState.blobUrl}
                title={previewState.filename}
                className="w-full h-full bg-white rounded border border-slate-300"
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
