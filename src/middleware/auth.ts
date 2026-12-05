import { Request, Response, NextFunction } from 'express';
import { DecodedIdToken } from 'firebase-admin/auth';
import { getAdminAuth } from '../lib/firebase-admin.ts';
import { getOrCreateUser } from '../db/users.ts';

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  dbUser?: {
    id: number;
    uid: string;
    email: string;
    displayName: string | null;
    companyName: string;
  };
}

function formatDbAuthError(error: unknown): string {
  let current: unknown = error;
  let code: string | undefined;
  let rootMsg = '';

  for (let i = 0; i < 5 && current && typeof current === 'object'; i += 1) {
    const errObj = current as { code?: string; message?: string; cause?: unknown };
    if (!code && errObj.code) {
      code = errObj.code;
    }
    if (errObj.message) {
      rootMsg = errObj.message;
    }
    current = errObj.cause;
  }

  if (code === '42P01') {
    return 'Tabel database belum dibuat (missing table). Jalankan npx drizzle-kit push --config=src/db/drizzle.config.ts ke database PostgreSQL Anda.';
  }
  if (code === 'ECONNREFUSED' || code === 'ENOTFOUND' || code === 'ETIMEDOUT') {
    return 'Tidak dapat terhubung ke server PostgreSQL. Periksa DATABASE_URL di Environment Variables Vercel.';
  }
  if (code === '28P01' || code === '28000') {
    return 'Autentikasi ke database PostgreSQL ditolak. Periksa username/password pada DATABASE_URL.';
  }
  return rootMsg
    ? `Kesalahan database saat memuat akun: ${rootMsg}`
    : 'Kesalahan koneksi database saat menyinkronkan akun.';
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Token tidak ditemukan.' });
  }

  const token = authHeader.split('Bearer ')[1];
  let decodedToken: DecodedIdToken;
  try {
    decodedToken = await getAdminAuth().verifyIdToken(token);
    req.user = decodedToken;
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    return res.status(401).json({ error: 'Unauthorized: Token tidak valid.' });
  }

  try {
    const dbUser = await getOrCreateUser(
      decodedToken.uid,
      decodedToken.email || 'user@shi-erp.local',
      decodedToken.name
    );
    req.dbUser = dbUser;
    next();
  } catch (error) {
    console.error('Database error in requireAuth/getOrCreateUser:', error);
    return res.status(500).json({ error: formatDbAuthError(error) });
  }
};
