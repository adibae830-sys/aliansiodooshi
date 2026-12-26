import { ReactNode, useEffect, useState } from 'react';
import {
  getCachedProcessedLogoUrl,
  resolveProcessedLegacyLogo,
} from '../../lib/logoProcessor';

export type CompanyLogoSurface = 'launcher' | 'header' | 'switcher' | 'pill' | 'settings';

export interface CompanyLogoImgProps {
  src?: string | null;
  companyId?: number | string | null;
  alt: string;
  surface: CompanyLogoSurface;
  fallback?: ReactNode;
  className?: string;
  imgClassName?: string;
  /** Disable background-removal auto-processing (e.g. when already displaying a raw preview). */
  skipAutoProcess?: boolean;
  /** Use dark backing even if page is light (e.g. dark OrbitLoadingPill variant). */
  forceDarkSurface?: boolean;
}

const SURFACE_BOX_CLASSES: Record<CompanyLogoSurface, string> = {
  launcher:
    'w-[220px] h-[96px] flex items-center justify-center shrink-0 overflow-hidden dark:bg-white/95 dark:rounded-lg dark:p-2',
  header:
    'w-[140px] h-[40px] flex items-center justify-center shrink-0 overflow-hidden dark:bg-white/95 dark:rounded-lg dark:p-2',
  switcher:
    'w-6 h-6 flex items-center justify-center shrink-0 overflow-hidden rounded dark:bg-white/95 dark:p-[2px]',
  pill:
    'w-7 h-7 aspect-square rounded-full flex items-center justify-center shrink-0 overflow-hidden p-[3px] dark:bg-white/95',
  settings:
    'w-12 h-12 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-white/95 p-1 flex items-center justify-center shrink-0 overflow-hidden',
};

/**
 * Uniform company logo renderer shared across Home launcher, header, company switcher,
 * OrbitLoadingPill, and Company Settings.
 * - Fixed uniform container dimensions per surface with `object-fit: contain`.
 * - Light mode: `mix-blend-multiply` so white/cream logo backgrounds melt into the page.
 * - Dark mode: disables multiply and shows a thin rounded white backing for crisp readability.
 * - Automatically processes & caches legacy opaque logos client-side via Canvas.
 */
export function CompanyLogoImg({
  src,
  companyId,
  alt,
  surface,
  fallback = null,
  className = '',
  imgClassName = '',
  skipAutoProcess = false,
  forceDarkSurface = false,
}: CompanyLogoImgProps) {
  const cleanSrc = src?.trim() || null;
  const cacheKey = cleanSrc ? `${companyId ?? 'global'}|${cleanSrc}` : '';

  const [resolvedSrc, setResolvedSrc] = useState<string | null>(() => {
    if (!cleanSrc) return null;
    if (skipAutoProcess) return cleanSrc;
    return getCachedProcessedLogoUrl(cacheKey) || cleanSrc;
  });
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    if (!cleanSrc) {
      setResolvedSrc(null);
      return;
    }
    if (skipAutoProcess) {
      setResolvedSrc(cleanSrc);
      return;
    }
    const cached = getCachedProcessedLogoUrl(cacheKey);
    if (cached) {
      setResolvedSrc(cached);
      return;
    }
    // Render original immediately without blocking, then swap to processed PNG when ready
    setResolvedSrc(cleanSrc);
    let cancelled = false;
    void resolveProcessedLegacyLogo(cleanSrc, companyId).then((processed) => {
      if (!cancelled && processed) {
        setResolvedSrc(processed);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [cleanSrc, companyId, cacheKey, skipAutoProcess]);

  const boxBase = SURFACE_BOX_CLASSES[surface];
  const darkBackingClass = forceDarkSurface
    ? surface === 'launcher' || surface === 'header'
      ? 'bg-white/95 rounded-lg p-2'
      : 'bg-white/95'
    : '';
  const blendClass = forceDarkSurface
    ? 'mix-blend-normal'
    : 'mix-blend-multiply dark:mix-blend-normal';

  if (!resolvedSrc || failed) {
    return (
      <div className={`${boxBase} ${darkBackingClass} ${className}`}>
        {fallback}
      </div>
    );
  }

  return (
    <div className={`${boxBase} ${darkBackingClass} ${className}`}>
      <img
        src={resolvedSrc}
        alt={alt}
        onError={() => {
          if (cleanSrc && resolvedSrc !== cleanSrc) {
            setResolvedSrc(cleanSrc);
          } else {
            setFailed(true);
          }
        }}
        className={`w-full h-full object-contain ${blendClass} ${imgClassName}`}
      />
    </div>
  );
}
