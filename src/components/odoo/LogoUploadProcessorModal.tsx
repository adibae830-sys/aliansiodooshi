import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, Loader2, Sparkles, X } from 'lucide-react';
import { useI18n } from '../../lib/i18n';
import {
  LOGO_DEFAULT_TOLERANCE,
  LOGO_MAX_SIDE_PX,
  LOGO_TRIM_PADDING_RATIO,
  LogoInspectionResult,
  ProcessedLogoResult,
  processLogoImage,
} from '../../lib/logoProcessor';

export interface LogoUploadProcessorModalProps {
  file: File;
  inspection: LogoInspectionResult;
  accentColor: string;
  onCancel: () => void;
  onConfirm: (finalFile: File, warnings: string[]) => void;
}

/**
 * Interactive Before/After logo processor modal shown before uploading a company logo.
 * - Defaults "Hapus latar putih" ON for opaque images and OFF for already-transparent PNGs.
 * - Uses edge-connected flood-fill + auto-trim (4% padding) -> PNG <= 1024 px.
 * - Lets user keep the original file or save the processed result.
 */
export function LogoUploadProcessorModal({
  file,
  inspection,
  accentColor,
  onCancel,
  onConfirm,
}: LogoUploadProcessorModalProps) {
  const { t } = useI18n();
  const [removeBg, setRemoveBg] = useState(!inspection.hasTransparency);
  const [autoTrim, setAutoTrim] = useState(true);
  const [tolerance, setTolerance] = useState(LOGO_DEFAULT_TOLERANCE);
  const [result, setResult] = useState<ProcessedLogoResult | null>(null);
  const [busy, setBusy] = useState(true);
  const [procError, setProcError] = useState<string | null>(null);

  const originalPreviewUrl = useMemo(() => URL.createObjectURL(file), [file]);
  useEffect(() => {
    return () => {
      URL.revokeObjectURL(originalPreviewUrl);
    };
  }, [originalPreviewUrl]);

  useEffect(() => {
    let cancelled = false;
    setBusy(true);
    setProcError(null);
    void processLogoImage(file, {
      removeBackground: removeBg,
      tolerance,
      autoTrim,
      paddingRatio: LOGO_TRIM_PADDING_RATIO,
      maxSidePx: LOGO_MAX_SIDE_PX,
    })
      .then((res) => {
        if (!cancelled) setResult(res);
      })
      .catch(() => {
        if (!cancelled) setProcError(t('settings.companyLogo.errInvalidImage'));
      })
      .finally(() => {
        if (!cancelled) setBusy(false);
      });
    return () => {
      cancelled = true;
    };
  }, [file, removeBg, tolerance, autoTrim, t]);

  const warnings = useMemo(() => {
    const list: string[] = [];
    const w = result?.width ?? inspection.width;
    const h = result?.height ?? inspection.height;
    const ratio = w / Math.max(1, h);
    if (ratio > 5 || ratio < 0.2) {
      list.push(t('settings.companyLogo.warnExtremeAspect', { w, h }));
    } else if (ratio > 1.8 || ratio < 0.55) {
      list.push(t('settings.companyLogo.warnAspect', { w, h }));
    }
    if (inspection.isBelowMinSize) {
      list.push(
        t('settings.companyLogo.warnSmall', {
          w: inspection.width,
          h: inspection.height,
        })
      );
    }
    return list;
  }, [result, inspection, t]);

  const checkerboardStyle = {
    backgroundImage:
      'linear-gradient(45deg, #e2e8f0 25%, transparent 25%), linear-gradient(-45deg, #e2e8f0 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e2e8f0 75%), linear-gradient(-45deg, transparent 75%, #e2e8f0 75%)',
    backgroundSize: '14px 14px',
    backgroundPosition: '0 0, 0 7px, 7px -7px, -7px 0',
    backgroundColor: '#f8fafc',
  } as const;

  const processedKb = result?.blob
    ? Math.max(1, Math.round(result.blob.size / 1024))
    : Math.max(1, Math.round(file.size / 1024));
  const originalKb = Math.max(1, Math.round(file.size / 1024));

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="logo-proc-title"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl w-full max-w-2xl overflow-hidden text-xs">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
            <h3
              id="logo-proc-title"
              className="text-sm font-bold text-slate-900 dark:text-slate-100"
            >
              {t('settings.companyLogo.procTitle')}
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
            aria-label={t('common.close')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-[11.5px] text-slate-600 dark:text-slate-300 leading-relaxed">
            {t('settings.companyLogo.procSubtitle')}
          </p>

          {warnings.length > 0 && (
            <div className="bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 rounded-lg px-3 py-2 text-[11px] text-amber-900 dark:text-amber-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                {warnings.map((msg, i) => (
                  <div key={i}>{msg}</div>
                ))}
              </div>
            </div>
          )}

          {procError && (
            <div className="bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 text-[11px] text-rose-800">
              {procError}
            </div>
          )}

          {/* Before / After Preview Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                <span>{t('settings.companyLogo.procBefore')}</span>
                <span className="font-mono font-normal text-slate-500">
                  {inspection.width}×{inspection.height} px · {originalKb} KB
                </span>
              </div>
              <div
                style={checkerboardStyle}
                className="h-40 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center p-3 overflow-hidden"
              >
                <img
                  src={originalPreviewUrl}
                  alt={t('settings.companyLogo.procBefore')}
                  className="max-w-full max-h-full object-contain"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                <span>{t('settings.companyLogo.procAfter')}</span>
                <span className="font-mono font-normal text-slate-500">
                  {result ? `${result.width}×${result.height} px · ${processedKb} KB` : '...'}
                </span>
              </div>
              <div
                style={checkerboardStyle}
                className="h-40 rounded-lg border border-emerald-300 dark:border-emerald-700 flex items-center justify-center p-3 overflow-hidden relative"
              >
                {busy ? (
                  <div className="flex items-center gap-2 text-slate-600 bg-white/85 px-2.5 py-1 rounded-md shadow-2xs">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{t('settings.companyLogo.procProcessing')}</span>
                  </div>
                ) : result ? (
                  <img
                    src={result.dataUrl}
                    alt={t('settings.companyLogo.procAfter')}
                    className="max-w-full max-h-full object-contain"
                  />
                ) : null}
              </div>
            </div>
          </div>

          {/* Compact dark-background preview strip */}
          {result && (
            <div className="flex items-center justify-between gap-3 rounded-lg bg-slate-900 text-slate-200 px-3.5 py-2.5">
              <span className="text-[11px] text-slate-300">
                {t('settings.companyLogo.procDarkCheck')}
              </span>
              <div className="bg-white/95 rounded-lg p-2 w-[140px] h-[40px] flex items-center justify-center shrink-0">
                <img
                  src={result.dataUrl}
                  alt={t('settings.companyLogo.procDarkCheck')}
                  className="w-full h-full object-contain"
                />
              </div>
            </div>
          )}

          {/* Controls */}
          <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-3.5 space-y-3">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={removeBg}
                onChange={(e) => setRemoveBg(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 accent-emerald-600"
              />
              <div>
                <div className="font-semibold text-slate-800 dark:text-slate-100">
                  {t('settings.companyLogo.procRemoveBg')}
                </div>
                {inspection.hasTransparency && (
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {t('settings.companyLogo.procRemoveBgNoteTransparent')}
                  </div>
                )}
              </div>
            </label>

            {removeBg && (
              <div className="pl-6 space-y-1">
                <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
                  <span>{t('settings.companyLogo.procTolerance', { n: tolerance })}</span>
                  {result?.backgroundHex && (
                    <span className="inline-flex items-center gap-1.5 font-mono text-[10px]">
                      <span
                        className="w-3 h-3 rounded-xs border border-slate-300 inline-block"
                        style={{ backgroundColor: result.backgroundHex }}
                      />
                      {result.backgroundHex}
                    </span>
                  )}
                </div>
                <input
                  type="range"
                  min={4}
                  max={45}
                  step={1}
                  value={tolerance}
                  onChange={(e) => setTolerance(Number(e.target.value))}
                  className="w-full accent-emerald-600"
                />
              </div>
            )}

            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={autoTrim}
                onChange={(e) => setAutoTrim(e.target.checked)}
                className="rounded border-slate-300 accent-emerald-600"
              />
              <span className="font-semibold text-slate-800 dark:text-slate-100">
                {t('settings.companyLogo.procAutoTrim')}
              </span>
            </label>
          </div>
        </div>

        <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium hover:bg-slate-50"
          >
            {t('common.cancel')}
          </button>
          <button
            type="button"
            onClick={() => onConfirm(file, warnings)}
            className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-semibold hover:bg-slate-100"
          >
            {t('settings.companyLogo.procUseOriginal')}
          </button>
          <button
            type="button"
            disabled={busy || !result?.file}
            onClick={() => {
              if (result?.file) onConfirm(result.file, warnings);
            }}
            className="px-3.5 py-1.5 rounded text-white font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
            style={{ backgroundColor: accentColor }}
          >
            <Check className="w-3.5 h-3.5" />
            <span>{t('settings.companyLogo.procSaveProcessed')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
