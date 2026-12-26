import { useEffect, useId, useMemo, useState } from 'react';
import { useI18n } from '../../lib/i18n';
import { CompanyLogoImg } from './CompanyLogoImg';

export interface OrbitLoadingCompany {
  id?: number | string | null;
  code?: string | null;
  shortName?: string | null;
  legalName?: string | null;
  companyRole?: string | null;
  logoUrl?: string | null;
  accentColor?: string | null;
}

export interface OrbitLoadingPillProps {
  /** Objek perusahaan aktif (kompatibel dengan CompanyProfile / CompanyAccessInfo). */
  company?: OrbitLoadingCompany | null;
  /** Override opsional kode perusahaan (dipakai untuk monogram fallback). */
  companyCode?: string | null;
  /** Override opsional URL logo perusahaan. */
  logoUrl?: string | null;
  /** Override opsional warna aksen hex (default emerald/teal mengikuti role perusahaan). */
  accentColor?: string | null;
  /** Teks status utama. */
  label?: string;
  /** Teks sekunder opsional (default otomatis nama perusahaan aktif bila tersedia). */
  subtitle?: string | null;
  /** Nilai progress opsional 0–100. Jika tidak diisi, menampilkan shimmer indeterminate. */
  progress?: number | null;
  /** Kontrol visibilitas komponen. */
  visible?: boolean;
  /** Varian tema permukaan kapsul glassmorphic. */
  variant?: 'auto' | 'light' | 'dark';
  /** Mode penempatan: 'fixed' untuk floating overlay di atas layar, 'inline' untuk preview. */
  positioning?: 'fixed' | 'inline';
  /** Class tambahan untuk kustomisasi container. */
  className?: string;
}

const DEFAULT_EMERALD = '#10B981';
const DEFAULT_TEAL = '#017E84';
const DEFAULT_SHI_GREEN = '#2E7D32';
const DEFAULT_SHI_LOGO = '/favicon-192.png';
const FULL_SHI_LOGO_PATH = '/assets/aistudio/Logo_SHI_png_2ef5be9e.png';

function normalizeHex(input?: string | null, fallback = DEFAULT_EMERALD): string {
  if (!input) return fallback;
  const trimmed = input.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed;
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return fallback;
}

function hexToRgba(hex: string, alpha: number): string {
  const safe = normalizeHex(hex);
  const r = parseInt(safe.slice(1, 3), 16);
  const g = parseInt(safe.slice(3, 5), 16);
  const b = parseInt(safe.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function getCompanyInitials(
  code?: string | null,
  shortName?: string | null,
  legalName?: string | null
): string {
  const cleanedCode = (code || '').trim().replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  if (cleanedCode.length >= 2 && cleanedCode.length <= 3) {
    return cleanedCode.slice(0, 2);
  }

  const rawName = (shortName || legalName || code || 'ER')
    .replace(/^(PT\.?|CV\.?|UD\.?|TBK\.?)\s+/i, '')
    .trim();
  const words = rawName.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  if (words.length === 1 && words[0].length >= 2) {
    return words[0].slice(0, 2).toUpperCase();
  }
  return 'ER';
}

export function OrbitLoadingPill({
  company,
  companyCode,
  logoUrl,
  accentColor,
  label,
  subtitle,
  progress = null,
  visible = true,
  variant = 'auto',
  positioning = 'fixed',
  className = '',
}: OrbitLoadingPillProps) {
  const { t } = useI18n();
  const resolvedLabel = label ?? t('common.processing');
  const gradientId = useId().replace(/:/g, '');
  const [imgFailed, setImgFailed] = useState(false);

  const isTrading = company?.companyRole === 'trading';
  const resolvedCode = companyCode ?? company?.code ?? null;

  const isShiEntity = useMemo(() => {
    const codeUpper = (resolvedCode || '').toUpperCase();
    const nameUpper = (company?.shortName || company?.legalName || '').toUpperCase();
    return codeUpper === 'SHI' || nameUpper.includes('SENTRA HERBAL');
  }, [resolvedCode, company?.shortName, company?.legalName]);

  const resolvedAccent = useMemo(() => {
    if (accentColor) return normalizeHex(accentColor, DEFAULT_EMERALD);
    if (company?.accentColor) return normalizeHex(company.accentColor, DEFAULT_EMERALD);
    if (isTrading) return DEFAULT_TEAL;
    if (isShiEntity) return DEFAULT_SHI_GREEN;
    return DEFAULT_EMERALD;
  }, [accentColor, company?.accentColor, isTrading, isShiEntity]);

  const resolvedLogoUrl = useMemo(() => {
    const raw = logoUrl !== undefined ? logoUrl || null : company?.logoUrl || null;
    if (raw) {
      return raw === FULL_SHI_LOGO_PATH ? DEFAULT_SHI_LOGO : raw;
    }
    if (!isTrading && isShiEntity) return DEFAULT_SHI_LOGO;
    return null;
  }, [logoUrl, company?.logoUrl, isTrading, isShiEntity]);

  useEffect(() => {
    setImgFailed(false);
  }, [resolvedLogoUrl]);

  const resolvedSubtitle = useMemo(() => {
    if (subtitle !== undefined) return subtitle;
    return company?.legalName || company?.shortName || null;
  }, [subtitle, company?.legalName, company?.shortName]);

  const initials = useMemo(
    () => getCompanyInitials(resolvedCode, company?.shortName, company?.legalName),
    [resolvedCode, company?.shortName, company?.legalName]
  );

  const hasDeterminateProgress =
    typeof progress === 'number' && Number.isFinite(progress);
  const clampedProgress = hasDeterminateProgress
    ? Math.max(0, Math.min(100, progress))
    : 0;

  if (!visible) return null;

  const positionClasses =
    positioning === 'fixed'
      ? 'fixed top-3 left-1/2 -translate-x-1/2 z-50'
      : 'relative inline-flex';

  const variantClasses =
    variant === 'dark'
      ? 'bg-slate-900/88 border-white/15 text-slate-50 shadow-[0_12px_32px_rgba(2,6,23,0.45)]'
      : variant === 'light'
        ? 'bg-white/90 border-slate-200/80 text-slate-900 shadow-lg'
        : 'orbit-pill-auto shadow-lg';

  const subtitleClasses =
    variant === 'dark'
      ? 'text-slate-300/85'
      : variant === 'light'
        ? 'text-slate-500'
        : 'orbit-pill-subtitle text-slate-500';

  const trackClasses =
    variant === 'dark'
      ? 'bg-white/15'
      : variant === 'light'
        ? 'bg-slate-200/75'
        : 'orbit-pill-track bg-slate-200/75';

  const logoWellClasses =
    variant === 'dark'
      ? 'bg-slate-950/90 border-white/15'
      : variant === 'light'
        ? 'bg-white border-slate-200/80'
        : 'orbit-pill-logo-well bg-white border-slate-200/80';

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={`${positionClasses} pointer-events-none select-none max-w-[calc(100vw-24px)] ${className}`}
    >
      <div
        className={`relative overflow-hidden backdrop-blur-md border rounded-full pl-2 pr-4 py-1.5 flex items-center gap-3 min-w-[238px] sm:min-w-[268px] transition-colors duration-300 ${variantClasses}`}
        style={{
          boxShadow: `0 10px 28px -8px ${hexToRgba(resolvedAccent, 0.28)}, 0 4px 12px rgba(15, 23, 42, 0.08)`,
        }}
      >
        {/* Subtle edge accent sheen */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-6 top-0 h-[1px]"
          style={{
            background: `linear-gradient(90deg, transparent, ${hexToRgba(resolvedAccent, 0.55)}, transparent)`,
          }}
        />

        {/* Opsi 1: Dynamic Company Logo + Orbit Swoosh Pulse */}
        <div className="relative w-9 h-9 shrink-0 flex items-center justify-center">
          {/* Soft ambient pulse halo */}
          <span
            aria-hidden="true"
            className="orbit-logo-pulse absolute inset-0 rounded-full blur-[6px]"
            style={{
              background: `radial-gradient(circle, ${hexToRgba(resolvedAccent, 0.65)} 0%, transparent 72%)`,
            }}
          />

          {/* Orbiting SVG swoosh ring */}
          <svg
            aria-hidden="true"
            viewBox="0 0 40 40"
            className="absolute inset-0 w-9 h-9 overflow-visible"
            fill="none"
          >
            <defs>
              <linearGradient
                id={`orbit-grad-${gradientId}`}
                x1="0%"
                y1="0%"
                x2="100%"
                y2="100%"
              >
                <stop offset="0%" stopColor={resolvedAccent} stopOpacity="0.05" />
                <stop offset="55%" stopColor={resolvedAccent} stopOpacity="0.7" />
                <stop offset="100%" stopColor={resolvedAccent} stopOpacity="1" />
              </linearGradient>
            </defs>

            {/* Static faint orbit track */}
            <circle
              cx="20"
              cy="20"
              r="18"
              stroke={resolvedAccent}
              strokeOpacity="0.18"
              strokeWidth="1.5"
            />

            {/* Rotating glowing swoosh arc */}
            <g className="orbit-swoosh-spin">
              <circle
                cx="20"
                cy="20"
                r="18"
                stroke={`url(#orbit-grad-${gradientId})`}
                strokeWidth="2.25"
                strokeLinecap="round"
                className="orbit-swoosh-dash"
              />
              {/* Leading orbital dot */}
              <circle cx="20" cy="2" r="2" fill={resolvedAccent} />
            </g>
          </svg>

          {/* Compact crisp company logo or monogram fallback */}
          {resolvedLogoUrl && !imgFailed ? (
            <CompanyLogoImg
              src={resolvedLogoUrl}
              companyId={company?.id ?? resolvedCode}
              alt={
                company?.shortName ||
                company?.legalName ||
                resolvedCode ||
                t('common.companyLogoAlt')
              }
              surface="pill"
              forceDarkSurface={variant === 'dark'}
              className={`relative border shadow-xs ${
                variant === 'dark'
                  ? 'border-white/20'
                  : 'border-slate-200/80 bg-white'
              }`}
              fallback={
                <span
                  className="w-full h-full flex items-center justify-center text-[10px] font-bold tracking-tight rounded-full"
                  style={{
                    backgroundColor: hexToRgba(resolvedAccent, 0.14),
                    color: resolvedAccent,
                  }}
                >
                  {initials}
                </span>
              }
            />
          ) : (
            <div
              className={`relative w-7 h-7 aspect-square rounded-full border flex items-center justify-center overflow-hidden shadow-xs ${logoWellClasses}`}
            >
              <span
                className="w-full h-full flex items-center justify-center text-[10px] font-bold tracking-tight"
                style={{
                  backgroundColor: hexToRgba(resolvedAccent, 0.14),
                  color: resolvedAccent,
                }}
              >
                {initials}
              </span>
            </div>
          )}
        </div>

        {/* Text content & thin horizontal progress bar */}
        <div className="min-w-0 flex-1 flex flex-col justify-center">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-semibold leading-tight tracking-[-0.01em] truncate">
              {resolvedLabel}
            </span>
            {hasDeterminateProgress && (
              <span
                className="text-[10px] font-mono font-semibold tabular-nums shrink-0"
                style={{ color: resolvedAccent }}
              >
                {Math.round(clampedProgress)}%
              </span>
            )}
          </div>

          {resolvedSubtitle && (
            <span
              className={`text-[10.5px] leading-tight truncate mt-0.5 ${subtitleClasses}`}
            >
              {resolvedSubtitle}
            </span>
          )}

          {/* Thin progress bar */}
          <div
            className={`mt-1.5 h-[2.5px] w-full rounded-full overflow-hidden relative ${trackClasses}`}
            aria-hidden="true"
          >
            {hasDeterminateProgress ? (
              <div
                className="h-full rounded-full transition-[width] duration-300 ease-out"
                style={{
                  width: `${clampedProgress}%`,
                  background: `linear-gradient(90deg, ${hexToRgba(resolvedAccent, 0.72)}, ${resolvedAccent})`,
                }}
              />
            ) : (
              <div
                className="orbit-progress-indeterminate absolute inset-y-0 left-0 w-[44%] rounded-full"
                style={{
                  background: `linear-gradient(90deg, transparent, ${hexToRgba(resolvedAccent, 0.85)}, ${resolvedAccent}, transparent)`,
                }}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
