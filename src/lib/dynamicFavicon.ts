import {
  invalidateProcessedLogoCache,
  resolveProcessedLegacyLogo,
} from './logoProcessor';

export interface FaviconCompanyInput {
  id?: number | string | null;
  code?: string | null;
  shortName?: string | null;
  legalName?: string | null;
  companyRole?: 'trading' | 'manufacturer_maklon' | string | null;
  logoUrl?: string | null;
  accentColor?: string | null;
}

export const STATIC_SHI_FAVICON_32 = '/favicon-32.png';
export const STATIC_SHI_FAVICON_16 = '/favicon-16.png';
export const STATIC_SHI_FAVICON_ICON_SRC = '/favicon-192.png';
const FULL_SHI_LOGO_PATH = '/assets/aistudio/Logo_SHI_png_2ef5be9e.png';

const FAVICON_SIZE = 64;
const FAVICON_PADDING_RATIO = 0.08; // ~8% breathing room inside 64x64
const DARK_LOGO_LUMINANCE_THRESHOLD = 0.38;

const DEFAULT_MAKLON_ACCENT = '#2E7D32';
const DEFAULT_TRADING_ACCENT = '#0F766E';

// In-memory cache keyed by company + source + accent + dark-backing flag
const faviconDataUrlCache = new Map<string, string>();

// Guard against out-of-order async image loads overwriting a newer company switch
let latestRequestToken = 0;

function normalizeHex(input?: string | null, fallback = DEFAULT_MAKLON_ACCENT): string {
  if (!input) return fallback;
  const trimmed = input.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed;
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return fallback;
}

function getMonogramText(code?: string | null, shortName?: string | null): string {
  const cleanedCode = (code || '').trim().replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  if (cleanedCode.length >= 1 && cleanedCode.length <= 4) {
    return cleanedCode.slice(0, 3);
  }
  const cleanName = (shortName || '')
    .replace(/^(PT\.?|CV\.?|UD\.?|TBK\.?)\s+/i, '')
    .trim();
  const words = cleanName.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return words
      .slice(0, 3)
      .map((w) => w[0])
      .join('')
      .toUpperCase();
  }
  if (cleanedCode.length > 0) return cleanedCode.slice(0, 3);
  return 'ERP';
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function computeAverageLuminance(
  ctx: CanvasRenderingContext2D,
  size: number
): number | null {
  try {
    const imgData = ctx.getImageData(0, 0, size, size).data;
    let sumLum = 0;
    let weightSum = 0;
    for (let i = 0; i < imgData.length; i += 4) {
      const a = imgData[i + 3] / 255;
      if (a < 0.2) continue;
      const r = imgData[i] / 255;
      const g = imgData[i + 1] / 255;
      const b = imgData[i + 2] / 255;
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      sumLum += lum * a;
      weightSum += a;
    }
    if (weightSum < 4) return null;
    return sumLum / weightSum;
  } catch {
    // Tainted cross-origin canvas — skip pixel inspection safely
    return null;
  }
}

function resolveFaviconAccent(company: FaviconCompanyInput | null | undefined): string {
  const fallback =
    company?.companyRole === 'trading' ? DEFAULT_TRADING_ACCENT : DEFAULT_MAKLON_ACCENT;
  return normalizeHex(company?.accentColor, fallback);
}

function resolveLogoSourceForFavicon(
  company: FaviconCompanyInput | null | undefined
): string | null {
  const raw = company?.logoUrl?.trim();
  if (raw) {
    // Use the cropped square "shi" icon mark instead of the wide 3000x1863 wordmark
    if (raw === FULL_SHI_LOGO_PATH) {
      return STATIC_SHI_FAVICON_ICON_SRC;
    }
    return raw;
  }
  const codeUpper = (company?.code || '').trim().toUpperCase();
  if (codeUpper === 'SHI') {
    return STATIC_SHI_FAVICON_ICON_SRC;
  }
  return null;
}

export function isDarkBrowserTab(): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof window.matchMedia === 'function') {
    if (window.matchMedia('(prefers-color-scheme: dark)').matches) return true;
  }
  return false;
}

/** Generate a 64x64 rounded-square monogram PNG data URL for a company without a valid logo. */
export function buildMonogramFaviconDataUrl(
  company: FaviconCompanyInput | null | undefined
): string | null {
  if (typeof document === 'undefined') return null;
  const monogram = getMonogramText(company?.code, company?.shortName || company?.legalName);
  const accent = resolveFaviconAccent(company);
  const cacheKey = `mono|${company?.id ?? ''}|${monogram}|${accent}`;
  const cached = faviconDataUrlCache.get(cacheKey);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = FAVICON_SIZE;
  canvas.height = FAVICON_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, FAVICON_SIZE, FAVICON_SIZE);
  drawRoundedRectPath(ctx, 2, 2, FAVICON_SIZE - 4, FAVICON_SIZE - 4, 14);
  ctx.fillStyle = accent;
  ctx.fill();

  const fontSize = monogram.length <= 1 ? 34 : monogram.length === 2 ? 28 : 21;
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 ${fontSize}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(monogram, FAVICON_SIZE / 2, FAVICON_SIZE / 2 + 1);

  try {
    const dataUrl = canvas.toDataURL('image/png');
    faviconDataUrlCache.set(cacheKey, dataUrl);
    return dataUrl;
  } catch {
    return null;
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    // Only set anonymous crossOrigin for remote URLs so same-origin/data URLs never fail CORS
    if (/^https?:\/\//i.test(src) && typeof window !== 'undefined') {
      try {
        const parsed = new URL(src, window.location.href);
        if (parsed.origin !== window.location.origin) {
          img.crossOrigin = 'anonymous';
        }
      } catch {
        // ignore URL parse issues
      }
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load favicon logo'));
    img.src = src;
  });
}

/**
 * Renders a logo URL into a 64x64 transparent PNG data URL using object-fit: contain.
 * Automatically adds a thin rounded white backing when `isDarkMode` is true and the logo is dark.
 */
export async function buildCompanyFaviconDataUrl(
  company: FaviconCompanyInput | null | undefined,
  isDarkMode: boolean
): Promise<string | null> {
  if (typeof document === 'undefined') return null;

  const src = resolveLogoSourceForFavicon(company);
  if (!src) {
    return buildMonogramFaviconDataUrl(company);
  }

  const cacheKey = `img|${company?.id ?? ''}|${src}|${resolveFaviconAccent(company)}|${
    isDarkMode ? 'dark' : 'light'
  }`;
  const cached = faviconDataUrlCache.get(cacheKey);
  if (cached) return cached;

  try {
    // Reuse processed transparent/trimmed logo so legacy white backgrounds don't spoil favicons
    const processedSrc = await resolveProcessedLegacyLogo(src, company?.id);
    const img = await loadImage(processedSrc || src);
    const natW = img.naturalWidth || img.width;
    const natH = img.naturalHeight || img.height;
    if (!natW || !natH) {
      return buildMonogramFaviconDataUrl(company);
    }

    const sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = FAVICON_SIZE;
    sampleCanvas.height = FAVICON_SIZE;
    const sampleCtx = sampleCanvas.getContext('2d');
    if (!sampleCtx) return buildMonogramFaviconDataUrl(company);

    const drawContained = (ctx: CanvasRenderingContext2D, padRatio: number) => {
      const box = FAVICON_SIZE * (1 - padRatio * 2);
      const scale = Math.min(box / natW, box / natH);
      const w = natW * scale;
      const h = natH * scale;
      const x = (FAVICON_SIZE - w) / 2;
      const y = (FAVICON_SIZE - h) / 2;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, x, y, w, h);
    };

    drawContained(sampleCtx, FAVICON_PADDING_RATIO);

    const avgLum = isDarkMode ? computeAverageLuminance(sampleCtx, FAVICON_SIZE) : null;
    const needsWhiteBacking =
      isDarkMode && (avgLum === null || avgLum < DARK_LOGO_LUMINANCE_THRESHOLD);

    let outCanvas = sampleCanvas;
    if (needsWhiteBacking) {
      outCanvas = document.createElement('canvas');
      outCanvas.width = FAVICON_SIZE;
      outCanvas.height = FAVICON_SIZE;
      const outCtx = outCanvas.getContext('2d');
      if (outCtx) {
        drawRoundedRectPath(outCtx, 2, 2, FAVICON_SIZE - 4, FAVICON_SIZE - 4, 14);
        outCtx.fillStyle = 'rgba(255, 255, 255, 0.96)';
        outCtx.fill();
        drawContained(outCtx, 0.14);
      } else {
        outCanvas = sampleCanvas;
      }
    }

    const dataUrl = outCanvas.toDataURL('image/png');
    faviconDataUrlCache.set(cacheKey, dataUrl);
    return dataUrl;
  } catch {
    return buildMonogramFaviconDataUrl(company);
  }
}

function setDocumentFaviconLinks(href32: string, href16: string) {
  if (typeof document === 'undefined') return;
  const head = document.head || document.getElementsByTagName('head')[0];
  if (!head) return;

  const existing = Array.from(
    head.querySelectorAll<HTMLLinkElement>('link[rel="icon"], link[rel="shortcut icon"]')
  );

  if (existing.length === 0) {
    const link = document.createElement('link');
    link.rel = 'icon';
    link.type = 'image/png';
    link.sizes = '32x32';
    link.href = href32;
    head.appendChild(link);
    return;
  }

  for (const el of existing) {
    const sz = el.getAttribute('sizes') || '';
    const nextHref = sz.includes('16x16') ? href16 : href32;
    if (el.getAttribute('href') !== nextHref) {
      el.setAttribute('href', nextHref);
    }
    el.setAttribute('type', 'image/png');
  }
}

export function resetFaviconToDefault() {
  latestRequestToken += 1;
  setDocumentFaviconLinks(STATIC_SHI_FAVICON_32, STATIC_SHI_FAVICON_16);
}

/**
 * Non-blocking update of `<link rel="icon">` to match the active company.
 * Uses cached PNG data URLs per company and falls back to a rounded monogram.
 */
export function applyCompanyFaviconAsync(
  company: FaviconCompanyInput | null | undefined,
  isDarkTab: boolean
) {
  if (typeof document === 'undefined') return;
  if (!company) {
    resetFaviconToDefault();
    return;
  }

  const token = ++latestRequestToken;
  void buildCompanyFaviconDataUrl(company, isDarkTab).then((dataUrl) => {
    if (token !== latestRequestToken || !dataUrl) return;
    setDocumentFaviconLinks(dataUrl, dataUrl);
  });
}

/**
 * Formats browser tab title:
 * - Logged out / login screen: "ERP"
 * - Logged in on home: "<Company Short Name> - ERP"
 * - Logged in on module: "<Module> | <Company Short Name> - ERP"
 */
export function buildErpTabTitle(opts: {
  isLoggedIn: boolean;
  companyShortName?: string | null;
  moduleLabel?: string | null;
}): string {
  if (!opts.isLoggedIn) return 'ERP';
  const company = (opts.companyShortName || '').trim();
  const base = company ? `${company} - ERP` : 'ERP';
  const mod = (opts.moduleLabel || '').trim();
  if (!mod) return base;
  return `${mod} | ${base}`;
}

export function setErpTabTitle(opts: {
  isLoggedIn: boolean;
  companyShortName?: string | null;
  moduleLabel?: string | null;
}) {
  if (typeof document === 'undefined') return;
  const next = buildErpTabTitle(opts);
  if (document.title !== next) {
    document.title = next;
  }
}

export function invalidateCompanyFaviconCache(companyId?: number | string | null) {
  invalidateProcessedLogoCache(companyId);
  if (companyId === undefined || companyId === null) {
    faviconDataUrlCache.clear();
    return;
  }
  const needle = `|${companyId}|`;
  for (const key of Array.from(faviconDataUrlCache.keys())) {
    if (key.includes(needle)) {
      faviconDataUrlCache.delete(key);
    }
  }
}
