import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Download, Globe, Loader2, Printer, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../lib/i18n';
import { translateApiError } from '../../lib/apiErrors';
import {
  getDefaultDocumentLanguage,
  isExternalDocumentType,
  savePartnerDocumentLanguage,
} from '../../lib/documentLanguage';
import {
  canViewPrintableDocument,
  fetchDocumentPdfBlob,
  PrintableDocumentType,
  triggerPdfBlobDownload,
} from '../../lib/documentPrint';
import type { PreferenceLanguage } from '../../types/erp';

interface DocumentPdfActionGroupProps {
  docType: PrintableDocumentType;
  docId: number;
  docNumber?: string;
  partnerId?: number | null;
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
  partnerId,
  isBill,
  variant = 'toolbar',
  accentColor = '#2E7D32',
  customLabel,
  hideDownloadButton = false,
}: DocumentPdfActionGroupProps) {
  const { activeCompany, companies, user, getToken } = useAuth();
  const { t, language } = useI18n();

  const isExternal = isExternalDocumentType(docType);
  const [docLang, setDocLang] = useState<PreferenceLanguage>(() =>
    getDefaultDocumentLanguage(docType, { partnerId, uiLanguage: language })
  );
  const [loadingMode, setLoadingMode] = useState<'print' | 'download' | 'reload' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [previewState, setPreviewState] = useState<{
    blobUrl: string;
    blob: Blob;
    filename: string;
    lang: PreferenceLanguage;
  } | null>(null);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => {
    setDocLang(getDefaultDocumentLanguage(docType, { partnerId, uiLanguage: language }));
  }, [docType, partnerId, language]);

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

  const handleDownload = async (langOverride?: PreferenceLanguage) => {
    const targetLang = langOverride ?? docLang;
    setErrorMsg(null);
    setLoadingMode('download');
    try {
      const { blob, filename } = await fetchDocumentPdfBlob(docType, docId, getToken, {
        download: true,
        fallbackDocNumber: docNumber,
        lang: targetLang,
      });
      triggerPdfBlobDownload(blob, filename);
    } catch (err) {
      setErrorMsg(translateApiError(err, t, t('print.errLoadPdf')));
    } finally {
      setLoadingMode(null);
    }
  };

  const handleOpenPrintPreview = async (
    langOverride?: PreferenceLanguage,
    mode: 'print' | 'reload' = 'print'
  ) => {
    const targetLang = langOverride ?? docLang;
    setErrorMsg(null);
    setLoadingMode(mode);
    try {
      const { blob, filename } = await fetchDocumentPdfBlob(docType, docId, getToken, {
        download: false,
        fallbackDocNumber: docNumber,
        lang: targetLang,
      });
      const blobUrl = URL.createObjectURL(blob);
      setPreviewState((prev) => {
        if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
        return { blobUrl, blob, filename, lang: targetLang };
      });
    } catch (err) {
      setErrorMsg(translateApiError(err, t, t('print.errPreparePdf')));
    } finally {
      setLoadingMode(null);
    }
  };

  const handleChangeDocLang = (nextLang: PreferenceLanguage, reloadPreview: boolean) => {
    setDocLang(nextLang);
    if (isExternal && partnerId && partnerId > 0) {
      savePartnerDocumentLanguage(partnerId, nextLang);
    }
    if (reloadPreview && previewState) {
      void handleOpenPrintPreview(nextLang, 'reload');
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
      ? 'px-2 py-1 text-[11px] font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 rounded inline-flex items-center gap-1 disabled:opacity-60 whitespace-nowrap'
      : 'px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 rounded inline-flex items-center gap-1.5 disabled:opacity-60 whitespace-nowrap';

  const iconCls = variant === 'compact' ? 'w-3 h-3' : 'w-3.5 h-3.5';

  return (
    <>
      <div className="inline-flex items-center gap-1.5 flex-wrap">
        {variant === 'toolbar' && isExternal && (
          <label
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded text-slate-600 dark:text-slate-300"
            title={t('print.docLangHint')}
          >
            <Globe className="w-3 h-3 shrink-0" />
            <select
              value={docLang}
              onChange={(e) =>
                handleChangeDocLang(e.target.value === 'en' ? 'en' : 'id', false)
              }
              aria-label={t('print.docLangLabel')}
              className="bg-transparent text-[11px] font-semibold text-slate-800 dark:text-slate-100 focus:outline-none cursor-pointer"
            >
              <option value="id">ID</option>
              <option value="en">EN</option>
            </select>
          </label>
        )}

        <button
          type="button"
          disabled={loadingMode !== null}
          onClick={() => void handleOpenPrintPreview()}
          title={t('print.printFormalTitle')}
          className={btnCls}
        >
          {loadingMode === 'print' ? (
            <Loader2 className={`${iconCls} animate-spin`} />
          ) : (
            <Printer className={`${iconCls} text-slate-600 dark:text-slate-300`} />
          )}
          <span>{customLabel || t('common.print')}</span>
        </button>

        {!hideDownloadButton && (
          <button
            type="button"
            disabled={loadingMode !== null}
            onClick={() => void handleDownload()}
            title={t('print.downloadFormalTitle')}
            className={btnCls}
          >
            {loadingMode === 'download' ? (
              <Loader2 className={`${iconCls} animate-spin`} />
            ) : (
              <Download className={`${iconCls} text-slate-600 dark:text-slate-300`} />
            )}
            <span>{t('print.downloadPdf')}</span>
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
            className="bg-white dark:bg-slate-900 rounded-md shadow-2xl border border-slate-200 dark:border-slate-700 w-full max-w-4xl h-[88vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 bg-slate-50 dark:bg-slate-800/70">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                  {t('print.previewTitle')}
                </h3>
                <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                  {previewState.filename}
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <label
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded text-slate-700 dark:text-slate-200"
                  title={t('print.docLangHint')}
                >
                  <Globe className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {t('print.docLangShort')}
                  </span>
                  <select
                    value={docLang}
                    disabled={loadingMode === 'reload'}
                    onChange={(e) =>
                      handleChangeDocLang(e.target.value === 'en' ? 'en' : 'id', true)
                    }
                    aria-label={t('print.docLangLabel')}
                    className="bg-transparent text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-none cursor-pointer"
                  >
                    <option value="id">{t('print.docLangId')}</option>
                    <option value="en">{t('print.docLangEn')}</option>
                  </select>
                  {loadingMode === 'reload' && (
                    <Loader2 className="w-3 h-3 animate-spin text-slate-500" />
                  )}
                </label>

                <button
                  type="button"
                  onClick={() =>
                    triggerPdfBlobDownload(previewState.blob, previewState.filename)
                  }
                  className="px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 rounded inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t('print.downloadPdf')}</span>
                </button>
                <button
                  type="button"
                  onClick={handleIframePrint}
                  className="px-3.5 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5"
                  style={{ backgroundColor: accentColor }}
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{t('print.printNow')}</span>
                </button>
                <button
                  type="button"
                  onClick={closePreview}
                  className="p-1.5 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 rounded hover:bg-slate-200/70 dark:hover:bg-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 bg-slate-200/70 dark:bg-slate-950 p-2 sm:p-3 overflow-hidden">
              <iframe
                ref={iframeRef}
                src={previewState.blobUrl}
                title={previewState.filename}
                className="w-full h-full bg-white rounded border border-slate-300 dark:border-slate-700"
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
