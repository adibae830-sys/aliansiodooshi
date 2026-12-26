export const LOGO_MAX_SIDE_PX = 1024;
export const LOGO_TRIM_PADDING_RATIO = 0.04;
export const LOGO_DEFAULT_TOLERANCE = 12;
export const LOGO_MAX_FILE_BYTES = 2 * 1024 * 1024;
export const LOGO_RECOMMENDED_MIN_PX = 256;
export const LOGO_EXTREME_ASPECT_RATIO = 5;

export interface LogoProcessOptions {
  removeBackground?: boolean;
  tolerance?: number;
  autoTrim?: boolean;
  paddingRatio?: number;
  maxSidePx?: number;
  outputFileName?: string;
}

export interface LogoInspectionResult {
  width: number;
  height: number;
  fileSizeBytes?: number;
  hasTransparency: boolean;
  isBelowMinSize: boolean;
  isNonSquare: boolean;
  isExtremeAspect: boolean;
  isOverMaxBytes: boolean;
  aspectRatio: number;
}

export interface ProcessedLogoResult {
  dataUrl: string;
  blob: Blob | null;
  file: File | null;
  width: number;
  height: number;
  originalWidth: number;
  originalHeight: number;
  originalHasTransparency: boolean;
  removedBackground: boolean;
  trimmed: boolean;
  backgroundHex: string | null;
  aspectRatio: number;
  isExtremeAspect: boolean;
}

interface RgbColor {
  r: number;
  g: number;
  b: number;
}

const legacyLogoCache = new Map<string, string>();
const legacyLogoInFlight = new Map<string, Promise<string>>();

function toHex(n: number): string {
  return Math.max(0, Math.min(255, Math.round(n)))
    .toString(16)
    .padStart(2, '0');
}

export function checkLogoMetrics(
  width: number,
  height: number,
  fileSizeBytes?: number
): Omit<LogoInspectionResult, 'hasTransparency'> {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const aspectRatio = safeW / safeH;
  return {
    width: safeW,
    height: safeH,
    fileSizeBytes,
    isBelowMinSize: safeW < LOGO_RECOMMENDED_MIN_PX || safeH < LOGO_RECOMMENDED_MIN_PX,
    isNonSquare: aspectRatio > 1.8 || aspectRatio < 0.55,
    isExtremeAspect:
      aspectRatio > LOGO_EXTREME_ASPECT_RATIO || aspectRatio < 1 / LOGO_EXTREME_ASPECT_RATIO,
    isOverMaxBytes: typeof fileSizeBytes === 'number' && fileSizeBytes > LOGO_MAX_FILE_BYTES,
    aspectRatio,
  };
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (/^https?:\/\//i.test(src) && typeof window !== 'undefined') {
      try {
        const parsed = new URL(src, window.location.href);
        if (parsed.origin !== window.location.origin) {
          img.crossOrigin = 'anonymous';
        }
      } catch {
        // ignore invalid URL parsing
      }
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('logo_load_failed'));
    img.src = src;
  });
}

function drawScaledToCanvas(
  img: HTMLImageElement,
  maxSidePx: number
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; width: number; height: number } {
  const natW = img.naturalWidth || img.width;
  const natH = img.naturalHeight || img.height;
  const scale = Math.min(1, maxSidePx / Math.max(natW, natH));
  const width = Math.max(1, Math.round(natW * scale));
  const height = Math.max(1, Math.round(natH * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('canvas_context_unavailable');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);
  return { canvas, ctx, width, height };
}

/**
 * Checks whether an image already uses meaningful transparency on its perimeter or body.
 */
export function hasMeaningfulTransparency(
  data: Uint8ClampedArray,
  width: number,
  height: number
): boolean {
  let transparentEdgePixels = 0;
  let totalEdgePixels = 0;

  const checkPixel = (x: number, y: number) => {
    const idx = (y * width + x) * 4;
    totalEdgePixels += 1;
    if (data[idx + 3] < 240) transparentEdgePixels += 1;
  };

  const stepX = Math.max(1, Math.floor(width / 128));
  const stepY = Math.max(1, Math.floor(height / 128));

  for (let x = 0; x < width; x += stepX) {
    checkPixel(x, 0);
    checkPixel(x, height - 1);
  }
  for (let y = 0; y < height; y += stepY) {
    checkPixel(0, y);
    checkPixel(width - 1, y);
  }

  return totalEdgePixels > 0 && transparentEdgePixels / totalEdgePixels >= 0.05;
}

/**
 * Picks the dominant opaque color among the 4 corners and perimeter samples.
 */
function detectEdgeBackgroundColor(
  data: Uint8ClampedArray,
  width: number,
  height: number
): RgbColor | null {
  const samples: RgbColor[] = [];
  const push = (x: number, y: number) => {
    const idx = (y * width + x) * 4;
    if (data[idx + 3] < 200) return;
    samples.push({ r: data[idx], g: data[idx + 1], b: data[idx + 2] });
  };

  // Sample 4 corners heavily
  const corners: Array<[number, number]> = [
    [0, 0],
    [width - 1, 0],
    [0, height - 1],
    [width - 1, height - 1],
  ];
  for (const [cx, cy] of corners) {
    push(cx, cy);
    push(cx, cy);
    push(cx, cy);
  }

  // Sample edge midpoints / strips
  const stepX = Math.max(1, Math.floor(width / 24));
  const stepY = Math.max(1, Math.floor(height / 24));
  for (let x = 0; x < width; x += stepX) {
    push(x, 0);
    push(x, height - 1);
  }
  for (let y = 0; y < height; y += stepY) {
    push(0, y);
    push(width - 1, y);
  }

  if (samples.length === 0) return null;

  // Cluster samples roughly by 8-step buckets to find dominant background color
  const clusters = new Map<string, { count: number; rSum: number; gSum: number; bSum: number }>();
  for (const s of samples) {
    const key = `${Math.round(s.r / 8)}_${Math.round(s.g / 8)}_${Math.round(s.b / 8)}`;
    const cur = clusters.get(key);
    if (cur) {
      cur.count += 1;
      cur.rSum += s.r;
      cur.gSum += s.g;
      cur.bSum += s.b;
    } else {
      clusters.set(key, { count: 1, rSum: s.r, gSum: s.g, bSum: s.b });
    }
  }

  let best: { count: number; rSum: number; gSum: number; bSum: number } | null = null;
  for (const c of clusters.values()) {
    if (!best || c.count > best.count) best = c;
  }
  if (!best) return null;

  return {
    r: Math.round(best.rSum / best.count),
    g: Math.round(best.gSum / best.count),
    b: Math.round(best.bSum / best.count),
  };
}

function colorMatchesTolerance(
  data: Uint8ClampedArray,
  pixelIdx: number,
  bg: RgbColor,
  tolerance: number
): boolean {
  const a = data[pixelIdx + 3];
  if (a === 0) return true;
  return (
    Math.abs(data[pixelIdx] - bg.r) <= tolerance &&
    Math.abs(data[pixelIdx + 1] - bg.g) <= tolerance &&
    Math.abs(data[pixelIdx + 2] - bg.b) <= tolerance
  );
}

/**
 * Iterative BFS flood-fill starting from all 4 corners and all perimeter edge pixels.
 * Removes ONLY background-colored pixels connected to the outer border,
 * leaving interior white/light details inside the logo intact.
 */
function floodFillRemoveBackground(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  bg: RgbColor,
  tolerance: number
): void {
  const total = width * height;
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const trySeed = (x: number, y: number) => {
    const pos = y * width + x;
    if (visited[pos]) return;
    const idx = pos * 4;
    if (!colorMatchesTolerance(data, idx, bg, tolerance)) return;
    visited[pos] = 1;
    queue[tail++] = pos;
  };

  // Seed 4 corners & entire perimeter
  for (let x = 0; x < width; x++) {
    trySeed(x, 0);
    if (height > 1) trySeed(x, height - 1);
  }
  for (let y = 1; y < height - 1; y++) {
    trySeed(0, y);
    if (width > 1) trySeed(width - 1, y);
  }

  while (head < tail) {
    const pos = queue[head++];
    const idx = pos * 4;
    data[idx + 3] = 0; // transparent

    const x = pos % width;
    const y = (pos - x) / width;

    if (x > 0) {
      const n = pos - 1;
      if (!visited[n] && colorMatchesTolerance(data, n * 4, bg, tolerance)) {
        visited[n] = 1;
        queue[tail++] = n;
      }
    }
    if (x < width - 1) {
      const n = pos + 1;
      if (!visited[n] && colorMatchesTolerance(data, n * 4, bg, tolerance)) {
        visited[n] = 1;
        queue[tail++] = n;
      }
    }
    if (y > 0) {
      const n = pos - width;
      if (!visited[n] && colorMatchesTolerance(data, n * 4, bg, tolerance)) {
        visited[n] = 1;
        queue[tail++] = n;
      }
    }
    if (y < height - 1) {
      const n = pos + width;
      if (!visited[n] && colorMatchesTolerance(data, n * 4, bg, tolerance)) {
        visited[n] = 1;
        queue[tail++] = n;
      }
    }
  }
}

function autoTrimCanvas(
  sourceCanvas: HTMLCanvasElement,
  paddingRatio: number,
  maxSidePx: number
): { canvas: HTMLCanvasElement; trimmed: boolean } {
  const width = sourceCanvas.width;
  const height = sourceCanvas.height;
  const ctx = sourceCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { canvas: sourceCanvas, trimmed: false };

  const data = ctx.getImageData(0, 0, width, height).data;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const a = data[(y * width + x) * 4 + 3];
      if (a > 10) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return { canvas: sourceCanvas, trimmed: false };
  }

  const contentW = maxX - minX + 1;
  const contentH = maxY - minY + 1;
  const maxContentSide = Math.max(contentW, contentH);
  const pad = Math.max(1, Math.round(maxContentSide * paddingRatio));

  const targetW = contentW + pad * 2;
  const targetH = contentH + pad * 2;
  const scale = Math.min(1, maxSidePx / Math.max(targetW, targetH));
  const outW = Math.max(1, Math.round(targetW * scale));
  const outH = Math.max(1, Math.round(targetH * scale));

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) return { canvas: sourceCanvas, trimmed: false };

  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = 'high';
  outCtx.clearRect(0, 0, outW, outH);
  outCtx.drawImage(
    sourceCanvas,
    minX,
    minY,
    contentW,
    contentH,
    Math.round(pad * scale),
    Math.round(pad * scale),
    Math.round(contentW * scale),
    Math.round(contentH * scale)
  );

  return { canvas: outCanvas, trimmed: contentW < width || contentH < height };
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), 'image/png');
    } catch {
      resolve(null);
    }
  });
}

function toPngFileName(originalName?: string): string {
  const base = (originalName || 'company-logo')
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${base || 'company-logo'}.png`;
}

/**
 * Inspects a logo File for transparency, dimensions, extreme aspect ratio, and size warnings.
 */
export async function inspectLogoFile(file: File): Promise<LogoInspectionResult> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadHtmlImage(objectUrl);
    const natW = img.naturalWidth || img.width;
    const natH = img.naturalHeight || img.height;
    if (!natW || !natH) throw new Error('invalid_image');

    const { ctx, width, height } = drawScaledToCanvas(img, 256);
    const data = ctx.getImageData(0, 0, width, height).data;
    const hasTransparency = hasMeaningfulTransparency(data, width, height);
    return {
      ...checkLogoMetrics(natW, natH, file.size),
      hasTransparency,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Processes a logo File or URL on Canvas:
 * 1) Optional edge-connected flood-fill background removal (never removes interior whites).
 * 2) Optional auto-trim around non-transparent content + 4% padding.
 * 3) Exports transparent PNG with longest side <= 1024px.
 */
export async function processLogoImage(
  source: File | string,
  options: LogoProcessOptions = {}
): Promise<ProcessedLogoResult> {
  const isFile = typeof source !== 'string';
  const srcUrl = isFile ? URL.createObjectURL(source) : source;
  const maxSidePx = options.maxSidePx ?? LOGO_MAX_SIDE_PX;
  const paddingRatio = options.paddingRatio ?? LOGO_TRIM_PADDING_RATIO;
  const tolerance = Math.max(0, Math.min(80, Math.round(options.tolerance ?? LOGO_DEFAULT_TOLERANCE)));

  try {
    const img = await loadHtmlImage(srcUrl);
    const originalWidth = img.naturalWidth || img.width;
    const originalHeight = img.naturalHeight || img.height;
    if (!originalWidth || !originalHeight) throw new Error('invalid_image');

    const { canvas, ctx, width, height } = drawScaledToCanvas(img, maxSidePx);
    const imgData = ctx.getImageData(0, 0, width, height);
    const originalHasTransparency = hasMeaningfulTransparency(imgData.data, width, height);

    const shouldRemoveBg =
      options.removeBackground !== undefined
        ? options.removeBackground
        : !originalHasTransparency;

    let removedBackground = false;
    let backgroundHex: string | null = null;

    if (shouldRemoveBg) {
      const bg = detectEdgeBackgroundColor(imgData.data, width, height);
      if (bg) {
        backgroundHex = `#${toHex(bg.r)}${toHex(bg.g)}${toHex(bg.b)}`;
        floodFillRemoveBackground(imgData.data, width, height, bg, tolerance);
        ctx.putImageData(imgData, 0, 0);
        removedBackground = true;
      }
    }

    const shouldTrim = options.autoTrim !== false;
    const trimResult = shouldTrim
      ? autoTrimCanvas(canvas, paddingRatio, maxSidePx)
      : { canvas, trimmed: false };

    const outCanvas = trimResult.canvas;
    const dataUrl = outCanvas.toDataURL('image/png');
    const blob = isFile ? await canvasToBlob(outCanvas) : null;
    const fileName = toPngFileName(
      options.outputFileName || (isFile ? source.name : 'company-logo')
    );
    const file =
      blob && typeof File !== 'undefined'
        ? new File([blob], fileName, { type: 'image/png' })
        : null;

    const aspectRatio = outCanvas.width / Math.max(1, outCanvas.height);

    return {
      dataUrl,
      blob,
      file,
      width: outCanvas.width,
      height: outCanvas.height,
      originalWidth,
      originalHeight,
      originalHasTransparency,
      removedBackground,
      trimmed: trimResult.trimmed,
      backgroundHex,
      aspectRatio,
      isExtremeAspect:
        aspectRatio > LOGO_EXTREME_ASPECT_RATIO || aspectRatio < 1 / LOGO_EXTREME_ASPECT_RATIO,
    };
  } finally {
    if (isFile) {
      URL.revokeObjectURL(srcUrl);
    }
  }
}

/**
 * Returns the cached processed URL for a legacy/existing logo if already computed.
 */
export function getCachedProcessedLogoUrl(
  cacheKey: string
): string | undefined {
  return legacyLogoCache.get(cacheKey);
}

/**
 * Processes an already-saved logo URL on demand (only when it lacks transparency)
 * and caches the resulting transparent PNG data URL in memory per company.
 * Falls back safely to the original URL if CORS prevents reading pixels.
 */
export function resolveProcessedLegacyLogo(
  logoUrl: string,
  companyId?: number | string | null
): Promise<string> {
  if (!logoUrl) return Promise.resolve('');
  // Pre-cropped square SHI static icons are already transparent & trimmed
  if (
    logoUrl.startsWith('/favicon-') ||
    logoUrl === '/apple-touch-icon.png' ||
    logoUrl.startsWith('data:image/png;base64,')
  ) {
    return Promise.resolve(logoUrl);
  }

  const cacheKey = `${companyId ?? 'global'}|${logoUrl}`;
  const cached = legacyLogoCache.get(cacheKey);
  if (cached) return Promise.resolve(cached);

  const pending = legacyLogoInFlight.get(cacheKey);
  if (pending) return pending;

  const task = processLogoImage(logoUrl, {
    autoTrim: true,
    paddingRatio: LOGO_TRIM_PADDING_RATIO,
    tolerance: LOGO_DEFAULT_TOLERANCE,
    maxSidePx: LOGO_MAX_SIDE_PX,
  })
    .then((result) => {
      // Keep original URL only if nothing changed at all to save memory
      const finalUrl =
        result.removedBackground || result.trimmed ? result.dataUrl : logoUrl;
      legacyLogoCache.set(cacheKey, finalUrl);
      return finalUrl;
    })
    .catch(() => {
      // CORS-tainted or unloadable image: cache original URL so we don't retry in a loop
      legacyLogoCache.set(cacheKey, logoUrl);
      return logoUrl;
    })
    .finally(() => {
      legacyLogoInFlight.delete(cacheKey);
    });

  legacyLogoInFlight.set(cacheKey, task);
  return task;
}

export function invalidateProcessedLogoCache(companyId?: number | string | null) {
  if (companyId === undefined || companyId === null) {
    legacyLogoCache.clear();
    return;
  }
  const prefix = `${companyId}|`;
  for (const key of Array.from(legacyLogoCache.keys())) {
    if (key.startsWith(prefix)) {
      legacyLogoCache.delete(key);
    }
  }
}
