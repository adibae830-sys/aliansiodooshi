import crypto from 'node:crypto';

const MAX_LOGO_BYTES = 2 * 1024 * 1024; // 2MB
const MAX_RECEIPT_BYTES = 5 * 1024 * 1024; // 5MB
export const MAX_BOM_ATTACHMENT_BYTES = 4 * 1024 * 1024; // 4MB (fits safely within Vercel ~4.5MB body limit)
const DEFAULT_LOGO_BUCKET = 'company-logos';
const DEFAULT_EXPENSE_BUCKET = 'expense-receipts';
const DEFAULT_BOM_BUCKET = 'bom-attachments';
const ALLOWED_RECEIPT_MIMES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
] as const;

const ensuredPrivateBuckets = new Set<string>();

export class StorageUploadError extends Error {
  status: number;
  code: string;

  constructor(code: string, status: number, message: string) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export interface SupabaseStorageConfig {
  supabaseUrl: string;
  serviceRoleKey: string;
  bucket: string;
}

function cleanEnv(val?: string): string {
  if (!val) return '';
  const trimmed = val.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function resolveSupabaseBaseConfig(bucket: string): SupabaseStorageConfig | null {
  const rawUrl = cleanEnv(process.env.SUPABASE_URL) || cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const serviceRoleKey =
    cleanEnv(process.env.SUPABASE_SERVICE_ROLE_KEY) || cleanEnv(process.env.SUPABASE_SECRET_KEY);

  if (!rawUrl || !serviceRoleKey) {
    return null;
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(rawUrl);
  } catch {
    return null;
  }
  if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
    return null;
  }

  return {
    supabaseUrl: parsedUrl.origin,
    serviceRoleKey,
    bucket,
  };
}

export function resolveSupabaseStorageConfig(): SupabaseStorageConfig | null {
  const bucket = cleanEnv(process.env.SUPABASE_STORAGE_BUCKET) || DEFAULT_LOGO_BUCKET;
  return resolveSupabaseBaseConfig(bucket);
}

export function getSupabaseStorageStatus(): { configured: boolean; bucket: string } {
  const cfg = resolveSupabaseStorageConfig();
  const bucket = cleanEnv(process.env.SUPABASE_STORAGE_BUCKET) || DEFAULT_LOGO_BUCKET;
  return {
    configured: Boolean(cfg),
    bucket: cfg?.bucket || bucket,
  };
}

export function resolveSupabaseExpenseStorageConfig(): SupabaseStorageConfig | null {
  const bucket = cleanEnv(process.env.SUPABASE_EXPENSE_BUCKET) || DEFAULT_EXPENSE_BUCKET;
  return resolveSupabaseBaseConfig(bucket);
}

export function getSupabaseExpenseStorageStatus(): { configured: boolean; bucket: string } {
  const cfg = resolveSupabaseExpenseStorageConfig();
  const bucket = cleanEnv(process.env.SUPABASE_EXPENSE_BUCKET) || DEFAULT_EXPENSE_BUCKET;
  return {
    configured: Boolean(cfg),
    bucket: cfg?.bucket || bucket,
  };
}

export function detectAllowedLogoImage(
  buffer: Buffer,
  declaredMime?: string
): { ext: 'png' | 'jpg' | 'webp'; mime: 'image/png' | 'image/jpeg' | 'image/webp' } {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new StorageUploadError('EMPTY_FILE', 400, 'File gambar logo tidak boleh kosong.');
  }
  if (buffer.length > MAX_LOGO_BYTES) {
    throw new StorageUploadError(
      'FILE_TOO_LARGE',
      413,
      'Ukuran file gambar melebihi batas maksimal 2MB.'
    );
  }

  // PNG magic bytes: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { ext: 'png', mime: 'image/png' };
  }

  // JPEG magic bytes: FF D8 FF
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }

  // WEBP magic bytes: RIFF....WEBP
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }

  const hint = declaredMime ? ` (${declaredMime})` : '';
  throw new StorageUploadError(
    'UNSUPPORTED_IMAGE_TYPE',
    400,
    `Format file${hint} tidak didukung. Gunakan file gambar PNG, JPG/JPEG, atau WEBP (maks 2MB).`
  );
}

export async function uploadCompanyLogoToSupabase(
  companyId: number,
  fileBuffer: Buffer,
  declaredMime?: string
): Promise<{ publicUrl: string; objectPath: string; bucket: string }> {
  const cfg = resolveSupabaseStorageConfig();
  if (!cfg) {
    throw new StorageUploadError(
      'STORAGE_NOT_CONFIGURED',
      503,
      'Supabase Storage belum dikonfigurasi pada server. Set environment variable SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY serta buat bucket "company-logos" di Supabase Storage.'
    );
  }

  const detected = detectAllowedLogoImage(fileBuffer, declaredMime);
  const objectPath = `company/${companyId}/logo.${detected.ext}`;
  const encodedPath = objectPath
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');

  const uploadUrl = `${cfg.supabaseUrl}/storage/v1/object/${encodeURIComponent(cfg.bucket)}/${encodedPath}`;
  const resp = await fetch(uploadUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.serviceRoleKey}`,
      apikey: cfg.serviceRoleKey,
      'Content-Type': detected.mime,
      'x-upsert': 'true',
      'cache-control': '3600',
    },
    body: new Uint8Array(fileBuffer),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    let parsedMsg = errText;
    try {
      const parsed = JSON.parse(errText) as { message?: string; error?: string };
      parsedMsg = parsed.message || parsed.error || errText;
    } catch {
      // keep raw text
    }
    const lower = (parsedMsg || '').toLowerCase();
    if (lower.includes('bucket') && lower.includes('not found')) {
      throw new StorageUploadError(
        'BUCKET_NOT_FOUND',
        503,
        `Bucket Supabase Storage "${cfg.bucket}" belum dibuat. Buat bucket public bernama "${cfg.bucket}" di Supabase Dashboard → Storage terlebih dahulu.`
      );
    }
    throw new StorageUploadError(
      'STORAGE_UPLOAD_FAILED',
      502,
      `Gagal mengunggah logo ke Supabase Storage (${resp.status}): ${parsedMsg || resp.statusText}`
    );
  }

  // Best-effort cleanup of previous logo files with different extension for this company
  const otherPaths = (['png', 'jpg', 'webp'] as const)
    .filter((ext) => ext !== detected.ext)
    .map((ext) => `company/${companyId}/logo.${ext}`);

  if (otherPaths.length > 0) {
    await fetch(`${cfg.supabaseUrl}/storage/v1/object/${encodeURIComponent(cfg.bucket)}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${cfg.serviceRoleKey}`,
        apikey: cfg.serviceRoleKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ prefixes: otherPaths }),
    }).catch(() => {});
  }

  const publicUrl = `${cfg.supabaseUrl}/storage/v1/object/public/${encodeURIComponent(cfg.bucket)}/${encodedPath}?v=${Date.now()}`;

  return {
    publicUrl,
    objectPath,
    bucket: cfg.bucket,
  };
}

export function detectAllowedReceiptFile(
  buffer: Buffer,
  declaredMime?: string
): {
  ext: 'png' | 'jpg' | 'webp' | 'pdf';
  mime: 'image/png' | 'image/jpeg' | 'image/webp' | 'application/pdf';
} {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new StorageUploadError('EMPTY_FILE', 400, 'File lampiran struk tidak boleh kosong.');
  }
  if (buffer.length > MAX_RECEIPT_BYTES) {
    throw new StorageUploadError(
      'FILE_TOO_LARGE',
      413,
      'Ukuran file lampiran melebihi batas maksimal 5MB.'
    );
  }

  // PDF magic bytes: %PDF-
  if (buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-') {
    return { ext: 'pdf', mime: 'application/pdf' };
  }

  // PNG magic bytes
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { ext: 'png', mime: 'image/png' };
  }

  // JPEG magic bytes
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }

  // WEBP magic bytes
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }

  const hint = declaredMime ? ` (${declaredMime})` : '';
  throw new StorageUploadError(
    'UNSUPPORTED_RECEIPT_TYPE',
    400,
    `Format file${hint} tidak didukung. Gunakan PDF, PNG, JPG/JPEG, atau WEBP (maks 5MB).`
  );
}

function validateExpenseObjectPath(objectPath: string): string {
  const clean = String(objectPath || '').trim();
  if (
    !clean ||
    clean.startsWith('/') ||
    clean.includes('\\') ||
    /[\u0000-\u001F\u007F]/.test(clean)
  ) {
    throw new StorageUploadError(
      'SIGNED_URL_FAILED',
      400,
      'Path lampiran struk tidak valid.'
    );
  }
  const segments = clean.split('/');
  if (
    segments[0] !== 'expenses' ||
    segments.some((seg) => !seg || seg === '.' || seg === '..')
  ) {
    throw new StorageUploadError(
      'SIGNED_URL_FAILED',
      400,
      'Path lampiran struk di luar direktori yang diizinkan.'
    );
  }
  return segments.map((seg) => encodeURIComponent(seg)).join('/');
}

/**
 * Ensures the dedicated expense receipts bucket exists and is strictly PRIVATE.
 * Automatically creates a private bucket (public: false) if it does not yet exist.
 * Refuses to store receipts in a public bucket.
 */
export async function ensurePrivateExpenseBucket(
  cfg: SupabaseStorageConfig
): Promise<void> {
  const cacheKey = `${cfg.supabaseUrl}|${cfg.bucket}`;
  if (ensuredPrivateBuckets.has(cacheKey)) {
    return;
  }

  const encodedBucket = encodeURIComponent(cfg.bucket);
  const getResp = await fetch(`${cfg.supabaseUrl}/storage/v1/bucket/${encodedBucket}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${cfg.serviceRoleKey}`,
      apikey: cfg.serviceRoleKey,
    },
  });

  if (getResp.ok) {
    const info = (await getResp.json().catch(() => null)) as { public?: boolean } | null;
    if (info && info.public === true) {
      throw new StorageUploadError(
        'BUCKET_NOT_PRIVATE',
        503,
        `Bucket Supabase Storage "${cfg.bucket}" bersifat publik. Ubah menjadi privat di Supabase Dashboard → Storage atau arahkan SUPABASE_EXPENSE_BUCKET ke bucket privat.`
      );
    }
    ensuredPrivateBuckets.add(cacheKey);
    return;
  }

  const getErrText = await getResp.text().catch(() => '');
  const isMissing =
    getResp.status === 404 ||
    getErrText.toLowerCase().includes('not found') ||
    getErrText.toLowerCase().includes('does not exist');

  if (!isMissing) {
    throw new StorageUploadError(
      'BUCKET_NOT_FOUND',
      503,
      `Bucket privat Supabase Storage "${cfg.bucket}" belum dapat diakses (${getResp.status}). Pastikan bucket privat "${cfg.bucket}" sudah dibuat di Supabase Dashboard → Storage.`
    );
  }

  const createResp = await fetch(`${cfg.supabaseUrl}/storage/v1/bucket`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.serviceRoleKey}`,
      apikey: cfg.serviceRoleKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      id: cfg.bucket,
      name: cfg.bucket,
      public: false,
      file_size_limit: MAX_RECEIPT_BYTES,
      allowed_mime_types: [...ALLOWED_RECEIPT_MIMES],
    }),
  });

  if (!createResp.ok) {
    const createErrText = await createResp.text().catch(() => '');
    // Handle benign race where another request created the bucket concurrently
    if (createResp.status === 409 || createErrText.toLowerCase().includes('already exists')) {
      const recheck = await fetch(`${cfg.supabaseUrl}/storage/v1/bucket/${encodedBucket}`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${cfg.serviceRoleKey}`,
          apikey: cfg.serviceRoleKey,
        },
      });
      if (recheck.ok) {
        const info = (await recheck.json().catch(() => null)) as { public?: boolean } | null;
        if (info && info.public === true) {
          throw new StorageUploadError(
            'BUCKET_NOT_PRIVATE',
            503,
            `Bucket Supabase Storage "${cfg.bucket}" bersifat publik. Ubah menjadi privat terlebih dahulu.`
          );
        }
        ensuredPrivateBuckets.add(cacheKey);
        return;
      }
    }
    throw new StorageUploadError(
      'BUCKET_NOT_FOUND',
      503,
      `Bucket privat Supabase Storage "${cfg.bucket}" belum dibuat dan gagal dibuat otomatis (${createResp.status}). Buat bucket privat bernama "${cfg.bucket}" di Supabase Dashboard → Storage.`
    );
  }

  ensuredPrivateBuckets.add(cacheKey);
}

export async function uploadExpenseReceiptToSupabase(
  companyId: number,
  expenseId: number,
  fileBuffer: Buffer,
  originalFileName?: string,
  declaredMime?: string
): Promise<{
  objectPath: string;
  bucket: string;
  mimeType: string;
  fileSize: number;
  fileName: string;
}> {
  const cfg = resolveSupabaseExpenseStorageConfig();
  if (!cfg) {
    throw new StorageUploadError(
      'STORAGE_NOT_CONFIGURED',
      503,
      'Supabase Storage belum dikonfigurasi pada server.'
    );
  }

  // Strictly validate receipt magic bytes & 5MB size before touching storage
  const detected = detectAllowedReceiptFile(fileBuffer, declaredMime);
  await ensurePrivateExpenseBucket(cfg);

  const safeCompanyId = Math.max(1, Math.floor(companyId));
  const safeExpenseId = Math.max(1, Math.floor(expenseId));
  const objectPath = `expenses/${safeCompanyId}/${safeExpenseId}/${crypto.randomUUID()}.${detected.ext}`;
  const encodedPath = validateExpenseObjectPath(objectPath);

  const uploadUrl = `${cfg.supabaseUrl}/storage/v1/object/${encodeURIComponent(cfg.bucket)}/${encodedPath}`;
  const resp = await fetch(uploadUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.serviceRoleKey}`,
      apikey: cfg.serviceRoleKey,
      'Content-Type': detected.mime,
      'x-upsert': 'false',
      'cache-control': 'private, max-age=0',
    },
    body: new Uint8Array(fileBuffer),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    const lower = errText.toLowerCase();
    if (lower.includes('bucket') && lower.includes('not found')) {
      ensuredPrivateBuckets.delete(`${cfg.supabaseUrl}|${cfg.bucket}`);
      throw new StorageUploadError(
        'BUCKET_NOT_FOUND',
        503,
        `Bucket privat Supabase Storage "${cfg.bucket}" belum dibuat. Buat bucket privat bernama "${cfg.bucket}" di Supabase Dashboard → Storage.`
      );
    }
    throw new StorageUploadError(
      'STORAGE_UPLOAD_FAILED',
      502,
      `Gagal mengunggah lampiran ke Supabase Storage (${resp.status}): ${errText || resp.statusText}`
    );
  }

  const cleanName = String(originalFileName || `struk.${detected.ext}`)
    .replace(/[\r\n/\\]/g, '_')
    .trim()
    .slice(0, 180) || `struk.${detected.ext}`;

  return {
    objectPath,
    bucket: cfg.bucket,
    mimeType: detected.mime,
    fileSize: fileBuffer.length,
    fileName: cleanName,
  };
}

export async function createExpenseReceiptSignedUrl(
  bucket: string,
  objectPath: string,
  expiresInSeconds = 300
): Promise<{ signedUrl: string; expiresIn: number }> {
  const cfg = resolveSupabaseExpenseStorageConfig();
  if (!cfg) {
    throw new StorageUploadError(
      'STORAGE_NOT_CONFIGURED',
      503,
      'Supabase Storage belum dikonfigurasi pada server.'
    );
  }

  const targetBucket = cleanEnv(bucket) || cfg.bucket;
  const encodedPath = validateExpenseObjectPath(objectPath);
  const safeExpiresIn = Math.max(60, Math.min(300, Math.floor(expiresInSeconds) || 300));

  const signEndpoint = `${cfg.supabaseUrl}/storage/v1/object/sign/${encodeURIComponent(targetBucket)}/${encodedPath}`;
  const resp = await fetch(signEndpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.serviceRoleKey}`,
      apikey: cfg.serviceRoleKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ expiresIn: safeExpiresIn }),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    const lower = errText.toLowerCase();
    if (lower.includes('bucket') && lower.includes('not found')) {
      throw new StorageUploadError(
        'BUCKET_NOT_FOUND',
        503,
        `Bucket privat Supabase Storage "${targetBucket}" tidak ditemukan.`
      );
    }
    throw new StorageUploadError(
      'SIGNED_URL_FAILED',
      502,
      `Gagal membuat tautan akses sementara struk (${resp.status}).`
    );
  }

  const data = (await resp.json().catch(() => null)) as {
    signedURL?: string;
    signedUrl?: string;
  } | null;
  const rawSigned = data?.signedURL || data?.signedUrl || '';
  if (!rawSigned) {
    throw new StorageUploadError(
      'SIGNED_URL_FAILED',
      502,
      'Supabase Storage tidak mengembalikan tautan akses sementara.'
    );
  }

  const fullSignedUrl = /^https?:\/\//i.test(rawSigned)
    ? rawSigned
    : `${cfg.supabaseUrl}/storage/v1${rawSigned.startsWith('/') ? '' : '/'}${rawSigned}`;

  return {
    signedUrl: fullSignedUrl,
    expiresIn: safeExpiresIn,
  };
}

export async function deleteExpenseReceiptFromSupabase(
  bucket: string,
  objectPath: string
): Promise<void> {
  const cfg = resolveSupabaseExpenseStorageConfig();
  if (!cfg || !objectPath) return;
  const targetBucket = cleanEnv(bucket) || cfg.bucket;
  await fetch(`${cfg.supabaseUrl}/storage/v1/object/${encodeURIComponent(targetBucket)}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${cfg.serviceRoleKey}`,
      apikey: cfg.serviceRoleKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ prefixes: [objectPath] }),
  }).catch(() => {});
}

// ============================================================================
// BoM CHATTER ATTACHMENTS (REUSES PRIVATE SUPABASE STORAGE PATTERN, MAX 4MB)
// ============================================================================

export function resolveSupabaseBomStorageConfig(): SupabaseStorageConfig | null {
  const bucket = cleanEnv(process.env.SUPABASE_BOM_BUCKET) || DEFAULT_BOM_BUCKET;
  return resolveSupabaseBaseConfig(bucket);
}

export function sanitizeAttachmentFileName(rawName: string | undefined, fallbackExt: string): string {
  const base = String(rawName || '')
    .split(/[\\/]/)
    .pop() || '';
  const cleaned = base
    .replace(/[\u0000-\u001F\u007F<>:"|?*]/g, '_')
    .replace(/\.{2,}/g, '.')
    .replace(/\s+/g, ' ')
    .trim();
  const safe = cleaned.slice(0, 140).replace(/^\.+/, '');
  return safe || `lampiran.${fallbackExt}`;
}

export function detectAllowedBomAttachmentFile(
  buffer: Buffer,
  declaredMime?: string
): {
  ext: 'png' | 'jpg' | 'webp' | 'pdf';
  mime: 'image/png' | 'image/jpeg' | 'image/webp' | 'application/pdf';
} {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new StorageUploadError('EMPTY_FILE', 400, 'File lampiran tidak boleh kosong.');
  }
  if (buffer.length > MAX_BOM_ATTACHMENT_BYTES) {
    throw new StorageUploadError(
      'FILE_TOO_LARGE',
      413,
      'Ukuran file lampiran melebihi batas maksimal 4 MB.'
    );
  }
  const detected = detectAllowedReceiptFile(buffer, declaredMime);
  return detected;
}

export function validateBomAttachmentObjectPath(objectPath: string): string {
  const clean = String(objectPath || '').trim();
  if (
    !clean ||
    clean.startsWith('/') ||
    clean.includes('\\') ||
    /[\u0000-\u001F\u007F]/.test(clean)
  ) {
    throw new StorageUploadError(
      'SIGNED_URL_FAILED',
      400,
      'Path lampiran BoM tidak valid.'
    );
  }
  const segments = clean.split('/');
  if (
    segments[0] !== 'boms' ||
    segments.some((seg) => !seg || seg === '.' || seg === '..')
  ) {
    throw new StorageUploadError(
      'SIGNED_URL_FAILED',
      400,
      'Path lampiran BoM di luar direktori yang diizinkan.'
    );
  }
  return segments.map((seg) => encodeURIComponent(seg)).join('/');
}

export async function uploadBomAttachmentToSupabase(
  companyId: number,
  bomId: number,
  fileBuffer: Buffer,
  originalFileName?: string,
  declaredMime?: string
): Promise<{
  objectPath: string;
  bucket: string;
  mimeType: string;
  fileSize: number;
  fileName: string;
}> {
  const cfg = resolveSupabaseBomStorageConfig();
  if (!cfg) {
    throw new StorageUploadError(
      'STORAGE_NOT_CONFIGURED',
      503,
      'Supabase Storage belum dikonfigurasi pada server. Set environment variable SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY.'
    );
  }

  const detected = detectAllowedBomAttachmentFile(fileBuffer, declaredMime);
  await ensurePrivateExpenseBucket(cfg);

  const safeCompanyId = Math.max(1, Math.floor(companyId));
  const safeBomId = Math.max(1, Math.floor(bomId));
  const objectPath = `boms/${safeCompanyId}/${safeBomId}/${crypto.randomUUID()}.${detected.ext}`;
  const encodedPath = validateBomAttachmentObjectPath(objectPath);

  const uploadUrl = `${cfg.supabaseUrl}/storage/v1/object/${encodeURIComponent(cfg.bucket)}/${encodedPath}`;
  const resp = await fetch(uploadUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.serviceRoleKey}`,
      apikey: cfg.serviceRoleKey,
      'Content-Type': detected.mime,
      'x-upsert': 'false',
      'cache-control': 'private, max-age=0',
    },
    body: new Uint8Array(fileBuffer),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    const lower = errText.toLowerCase();
    if (lower.includes('bucket') && lower.includes('not found')) {
      ensuredPrivateBuckets.delete(`${cfg.supabaseUrl}|${cfg.bucket}`);
      throw new StorageUploadError(
        'BUCKET_NOT_FOUND',
        503,
        `Bucket privat Supabase Storage "${cfg.bucket}" belum dibuat. Buat bucket privat bernama "${cfg.bucket}" di Supabase Dashboard → Storage.`
      );
    }
    throw new StorageUploadError(
      'STORAGE_UPLOAD_FAILED',
      502,
      `Gagal mengunggah lampiran BoM ke Supabase Storage (${resp.status}).`
    );
  }

  const cleanName = sanitizeAttachmentFileName(originalFileName, detected.ext);

  return {
    objectPath,
    bucket: cfg.bucket,
    mimeType: detected.mime,
    fileSize: fileBuffer.length,
    fileName: cleanName,
  };
}

export async function createBomAttachmentSignedUrl(
  bucket: string,
  objectPath: string,
  expiresInSeconds = 300
): Promise<{ signedUrl: string; expiresIn: number }> {
  const cfg = resolveSupabaseBomStorageConfig();
  if (!cfg) {
    throw new StorageUploadError(
      'STORAGE_NOT_CONFIGURED',
      503,
      'Supabase Storage belum dikonfigurasi pada server.'
    );
  }

  const targetBucket = cleanEnv(bucket) || cfg.bucket;
  const encodedPath = validateBomAttachmentObjectPath(objectPath);
  const safeExpiresIn = Math.max(60, Math.min(300, Math.floor(expiresInSeconds) || 300));

  const signEndpoint = `${cfg.supabaseUrl}/storage/v1/object/sign/${encodeURIComponent(targetBucket)}/${encodedPath}`;
  const resp = await fetch(signEndpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.serviceRoleKey}`,
      apikey: cfg.serviceRoleKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ expiresIn: safeExpiresIn }),
  });

  if (!resp.ok) {
    throw new StorageUploadError(
      'SIGNED_URL_FAILED',
      502,
      `Gagal membuat tautan akses sementara lampiran BoM (${resp.status}).`
    );
  }

  const data = (await resp.json().catch(() => null)) as {
    signedURL?: string;
    signedUrl?: string;
  } | null;
  const rawSigned = data?.signedURL || data?.signedUrl || '';
  if (!rawSigned) {
    throw new StorageUploadError(
      'SIGNED_URL_FAILED',
      502,
      'Supabase Storage tidak mengembalikan tautan akses sementara.'
    );
  }

  const fullSignedUrl = /^https?:\/\//i.test(rawSigned)
    ? rawSigned
    : `${cfg.supabaseUrl}/storage/v1${rawSigned.startsWith('/') ? '' : '/'}${rawSigned}`;

  return {
    signedUrl: fullSignedUrl,
    expiresIn: safeExpiresIn,
  };
}

export async function deleteBomAttachmentFromSupabase(
  bucket: string,
  objectPath: string
): Promise<void> {
  const cfg = resolveSupabaseBomStorageConfig();
  if (!cfg || !objectPath) return;
  try {
    validateBomAttachmentObjectPath(objectPath);
  } catch {
    return;
  }
  const targetBucket = cleanEnv(bucket) || cfg.bucket;
  await fetch(`${cfg.supabaseUrl}/storage/v1/object/${encodeURIComponent(targetBucket)}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${cfg.serviceRoleKey}`,
      apikey: cfg.serviceRoleKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ prefixes: [objectPath] }),
  }).catch(() => {});
}
