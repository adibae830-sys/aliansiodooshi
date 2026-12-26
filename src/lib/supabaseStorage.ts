import crypto from 'node:crypto';

const MAX_LOGO_BYTES = 2 * 1024 * 1024; // 2MB
const MAX_RECEIPT_BYTES = 5 * 1024 * 1024; // 5MB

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

export function resolveSupabaseStorageConfig(): SupabaseStorageConfig | null {
  const rawUrl = cleanEnv(process.env.SUPABASE_URL) || cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const serviceRoleKey =
    cleanEnv(process.env.SUPABASE_SERVICE_ROLE_KEY) || cleanEnv(process.env.SUPABASE_SECRET_KEY);
  const bucket = cleanEnv(process.env.SUPABASE_STORAGE_BUCKET) || 'company-logos';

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

export function getSupabaseStorageStatus(): { configured: boolean; bucket: string } {
  const cfg = resolveSupabaseStorageConfig();
  const bucket = cleanEnv(process.env.SUPABASE_STORAGE_BUCKET) || 'company-logos';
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

export async function uploadExpenseReceiptToSupabase(
  companyId: number,
  expenseId: number,
  fileBuffer: Buffer,
  originalFileName?: string,
  declaredMime?: string
): Promise<{
  publicUrl: string;
  objectPath: string;
  bucket: string;
  mimeType: string;
  fileSize: number;
  fileName: string;
}> {
  const cfg = resolveSupabaseStorageConfig();
  if (!cfg) {
    throw new StorageUploadError(
      'STORAGE_NOT_CONFIGURED',
      503,
      'Supabase Storage belum dikonfigurasi pada server.'
    );
  }

  const detected = detectAllowedReceiptFile(fileBuffer, declaredMime);
  const safeCompanyId = Math.max(1, Math.floor(companyId));
  const safeExpenseId = Math.max(1, Math.floor(expenseId));
  const objectPath = `expenses/${safeCompanyId}/${safeExpenseId}/${crypto.randomUUID()}.${detected.ext}`;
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
      'x-upsert': 'false',
      'cache-control': '3600',
    },
    body: new Uint8Array(fileBuffer),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new StorageUploadError(
      'STORAGE_UPLOAD_FAILED',
      502,
      `Gagal mengunggah lampiran ke Supabase Storage (${resp.status}): ${errText || resp.statusText}`
    );
  }

  const publicUrl = `${cfg.supabaseUrl}/storage/v1/object/public/${encodeURIComponent(cfg.bucket)}/${encodedPath}`;
  const cleanName = String(originalFileName || `struk.${detected.ext}`)
    .replace(/[\r\n/\\]/g, '_')
    .trim()
    .slice(0, 180) || `struk.${detected.ext}`;

  return {
    publicUrl,
    objectPath,
    bucket: cfg.bucket,
    mimeType: detected.mime,
    fileSize: fileBuffer.length,
    fileName: cleanName,
  };
}

export async function deleteExpenseReceiptFromSupabase(
  bucket: string,
  objectPath: string
): Promise<void> {
  const cfg = resolveSupabaseStorageConfig();
  if (!cfg || !objectPath) return;
  const targetBucket = bucket || cfg.bucket;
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
