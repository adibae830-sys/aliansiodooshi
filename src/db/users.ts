import crypto from 'node:crypto';
import { and, desc, eq, gt, sql } from 'drizzle-orm';
import { db } from './index.ts';
import { userSessions, users } from './schema.ts';

export interface PublicDbUser {
  id: number;
  uid: string;
  email: string;
  displayName: string | null;
  companyName: string;
}

export class AuthFlowError extends Error {
  status: number;
  code: string;

  constructor(code: string, status: number, message: string) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

function toPublicUser(row: typeof users.$inferSelect): PublicDbUser {
  return {
    id: row.id,
    uid: row.uid,
    email: row.email,
    displayName: row.displayName,
    companyName: row.companyName,
  };
}

export function normalizeEmail(rawEmail: string): string {
  return rawEmail.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export async function findUserByEmail(email: string) {
  const cleanEmail = normalizeEmail(email);
  const rows = await db
    .select()
    .from(users)
    .where(sql`LOWER(${users.email}) = ${cleanEmail}`)
    .orderBy(desc(users.id))
    .limit(1);
  return rows[0] ?? null;
}

export async function findUserByUidOrEmail(uid: string, email?: string) {
  if (email) {
    const byEmail = await findUserByEmail(email);
    if (byEmail) return byEmail;
  }
  const rows = await db
    .select()
    .from(users)
    .where(eq(users.uid, uid))
    .limit(1);
  return rows[0] ?? null;
}

export async function registerLocalUser(input: {
  email: string;
  password: string;
  displayName?: string;
}): Promise<PublicDbUser> {
  const cleanEmail = normalizeEmail(input.email || '');
  if (!isValidEmail(cleanEmail)) {
    throw new AuthFlowError('INVALID_EMAIL', 400, 'Format alamat email tidak valid.');
  }

  const password = input.password || '';
  if (password.length < 6) {
    throw new AuthFlowError(
      'WEAK_PASSWORD',
      400,
      'Kata sandi terlalu pendek. Gunakan minimal 6 karakter.'
    );
  }

  const cleanName = (input.displayName || '').trim().slice(0, 80);
  if (!cleanName) {
    throw new AuthFlowError('MISSING_NAME', 400, 'Nama lengkap wajib diisi untuk mendaftar.');
  }

  const existing = await findUserByEmail(cleanEmail);
  if (existing) {
    throw new AuthFlowError(
      'EMAIL_ALREADY_EXISTS',
      409,
      'Email sudah terdaftar di database. Silakan masuk melalui halaman Login.'
    );
  }

  const [created] = await db
    .insert(users)
    .values({
      uid: `local:${crypto.randomUUID()}`,
      email: cleanEmail,
      displayName: cleanName,
      passwordHash: hashPassword(password),
    })
    .returning();

  return toPublicUser(created);
}

export async function loginLocalUser(input: {
  email: string;
  password: string;
}): Promise<PublicDbUser> {
  const cleanEmail = normalizeEmail(input.email || '');
  if (!isValidEmail(cleanEmail)) {
    throw new AuthFlowError('INVALID_EMAIL', 400, 'Format alamat email tidak valid.');
  }

  const password = input.password || '';
  if (!password) {
    throw new AuthFlowError('MISSING_PASSWORD', 400, 'Kata sandi wajib diisi.');
  }

  const existing = await findUserByEmail(cleanEmail);
  if (!existing) {
    throw new AuthFlowError(
      'EMAIL_NOT_REGISTERED',
      404,
      'Email belum terdaftar di database. Silakan daftar akun terlebih dahulu.'
    );
  }

  if (!existing.passwordHash) {
    throw new AuthFlowError(
      'GOOGLE_ONLY_ACCOUNT',
      400,
      'Akun ini sebelumnya dibuat melalui Google dan belum memiliki kata sandi. Silakan masuk dengan Google.'
    );
  }

  if (!verifyPassword(password, existing.passwordHash)) {
    throw new AuthFlowError(
      'INVALID_PASSWORD',
      401,
      'Kata sandi yang Anda masukkan salah. Silakan periksa kembali.'
    );
  }

  return toPublicUser(existing);
}

export async function authenticateGoogleUser(input: {
  uid: string;
  email: string;
  displayName?: string;
  mode: 'login' | 'register';
}): Promise<PublicDbUser> {
  const cleanEmail = normalizeEmail(input.email || '');
  if (!isValidEmail(cleanEmail)) {
    throw new AuthFlowError('INVALID_EMAIL', 400, 'Email akun Google tidak valid.');
  }

  const existing = await findUserByUidOrEmail(input.uid, cleanEmail);

  if (input.mode === 'login') {
    if (!existing) {
      throw new AuthFlowError(
        'EMAIL_NOT_REGISTERED',
        404,
        'Email Google Anda belum terdaftar di database. Silakan daftar akun terlebih dahulu.'
      );
    }
    return toPublicUser(existing);
  }

  // mode === 'register'
  if (existing) {
    throw new AuthFlowError(
      'EMAIL_ALREADY_EXISTS',
      409,
      'Email Google ini sudah terdaftar di database. Silakan masuk melalui halaman Login.'
    );
  }

  const cleanName = (input.displayName || cleanEmail.split('@')[0]).trim().slice(0, 80);
  const [created] = await db
    .insert(users)
    .values({
      uid: input.uid,
      email: cleanEmail,
      displayName: cleanName,
      passwordHash: null,
    })
    .returning();

  return toPublicUser(created);
}

export async function createUserSession(
  userId: number,
  rememberDevice = true
): Promise<{ token: string; expiresAt: Date; maxAgeSec: number }> {
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashSessionToken(token);
  const maxAgeSec = rememberDevice ? 30 * 24 * 60 * 60 : 12 * 60 * 60;
  const expiresAt = new Date(Date.now() + maxAgeSec * 1000);

  await db.insert(userSessions).values({
    userId,
    tokenHash,
    rememberDevice,
    expiresAt,
  });

  return { token, expiresAt, maxAgeSec };
}

export async function getUserBySessionToken(token: string): Promise<PublicDbUser | null> {
  if (!token || token.length < 32) return null;
  const tokenHash = hashSessionToken(token);
  const rows = await db
    .select({
      id: users.id,
      uid: users.uid,
      email: users.email,
      displayName: users.displayName,
      companyName: users.companyName,
    })
    .from(userSessions)
    .innerJoin(users, eq(userSessions.userId, users.id))
    .where(and(eq(userSessions.tokenHash, tokenHash), gt(userSessions.expiresAt, new Date())))
    .limit(1);

  return rows[0] ?? null;
}

export async function deleteSessionByToken(token: string): Promise<void> {
  if (!token) return;
  const tokenHash = hashSessionToken(token);
  await db.delete(userSessions).where(eq(userSessions.tokenHash, tokenHash));
}
