import { Request, Response, NextFunction } from 'express';
import { AuthFlowError, getUserBySessionToken, PublicDbUser } from '../db/users.ts';
import { CompanyAccessInfo, resolveActiveCompanyContext } from '../db/companies.ts';

export const SESSION_COOKIE_NAME = 'shi_session';

export interface AuthRequest extends Request {
  dbUser?: PublicDbUser;
  workspaceUserId?: number;
  sessionToken?: string;
  activeCompanyId?: number;
  activeCompany?: CompanyAccessInfo;
  allowedCompanies?: CompanyAccessInfo[];
  allowedCompanyIds?: number[];
  selectedCompanyIds?: number[];
}

export function extractAuthToken(
  req: Request
): { token: string; source: 'bearer' | 'cookie' } | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice('Bearer '.length).trim();
    if (bearer) {
      return { token: bearer, source: 'bearer' };
    }
  }

  const cookieHeader = req.headers.cookie;
  if (cookieHeader) {
    const parts = cookieHeader.split(';');
    for (const part of parts) {
      const idx = part.indexOf('=');
      if (idx === -1) continue;
      const name = part.slice(0, idx).trim();
      if (name === SESSION_COOKIE_NAME) {
        const rawVal = part.slice(idx + 1).trim();
        try {
          const decoded = decodeURIComponent(rawVal);
          if (decoded) return { token: decoded, source: 'cookie' };
        } catch {
          if (rawVal) return { token: rawVal, source: 'cookie' };
        }
      }
    }
  }

  return null;
}

export function extractRequestedCompanyId(req: Request): number | null {
  const raw = req.headers['x-company-id'];
  if (!raw || typeof raw !== 'string') return null;
  const parsed = Number(raw.trim());
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

export function extractRequestedCompanyIds(req: Request): number[] {
  const raw = req.headers['x-company-ids'];
  if (!raw || typeof raw !== 'string') return [];
  const ids = raw
    .split(',')
    .map((part) => Number(part.trim()))
    .filter((n) => Number.isInteger(n) && n > 0);
  return Array.from(new Set(ids)).slice(0, 50);
}

export function isTrustedSameOriginRequest(req: Request): boolean {
  const customHeader = req.headers['x-requested-with'];
  if (typeof customHeader === 'string' && customHeader.toLowerCase() === 'xmlhttprequest') {
    return true;
  }

  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] || req.headers.host || '')
    .toString()
    .split(',')[0]
    .trim()
    .toLowerCase();

  if (typeof origin === 'string' && host) {
    try {
      const parsedOrigin = new URL(origin);
      return parsedOrigin.host.toLowerCase() === host;
    } catch {
      return false;
    }
  }

  return false;
}

export function setSessionCookie(res: Response, token: string, maxAgeSec: number) {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(
      token
    )}; Path=/; Max-Age=${maxAgeSec}; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

export function clearSessionCookie(res: Response) {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
  );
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
    return 'Tidak dapat terhubung ke server PostgreSQL. Periksa DATABASE_URL di Environment Variables.';
  }
  if (code === '28P01' || code === '28000') {
    return 'Autentikasi ke database PostgreSQL ditolak. Periksa username/password pada DATABASE_URL.';
  }
  return rootMsg
    ? `Kesalahan database saat memverifikasi sesi: ${rootMsg}`
    : 'Kesalahan koneksi database saat memverifikasi sesi.';
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const extracted = extractAuthToken(req);
  if (!extracted) {
    return res.status(401).json({ error: 'Unauthorized: Sesi tidak ditemukan.' });
  }

  if (
    extracted.source === 'cookie' &&
    ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase()) &&
    !isTrustedSameOriginRequest(req)
  ) {
    return res.status(403).json({ error: 'Forbidden: Validasi origin permintaan gagal.' });
  }

  try {
    const dbUser = await getUserBySessionToken(extracted.token);
    if (!dbUser) {
      return res.status(401).json({
        error: 'Unauthorized: Sesi tidak valid atau akun belum terdaftar. Silakan masuk kembali.',
      });
    }

    req.dbUser = dbUser;
    req.workspaceUserId = dbUser.workspaceOwnerId ?? dbUser.id;
    req.sessionToken = extracted.token;

    if (dbUser.approvalStatus === 'approved') {
      const requestedCompanyId = extractRequestedCompanyId(req);
      const ctx = await resolveActiveCompanyContext(
        dbUser,
        requestedCompanyId,
        dbUser.sessionActiveCompanyId ?? null
      );
      req.allowedCompanies = ctx.companies;
      req.allowedCompanyIds = ctx.allowedCompanyIds;
      if (ctx.activeCompany) {
        req.activeCompany = ctx.activeCompany;
        req.activeCompanyId = ctx.activeCompany.id;
        req.dbUser.activeCompanyId = ctx.activeCompany.id;
      }
      const allowedSet = new Set(ctx.allowedCompanyIds);
      const requestedMulti = extractRequestedCompanyIds(req).filter((id) => allowedSet.has(id));
      req.selectedCompanyIds =
        requestedMulti.length > 0
          ? requestedMulti
          : ctx.activeCompany
            ? [ctx.activeCompany.id]
            : [];
    }

    next();
  } catch (error) {
    if (error instanceof AuthFlowError) {
      return res.status(error.status).json({ code: error.code, error: error.message });
    }
    console.error('Database error in requireAuth:', error);
    return res.status(500).json({ error: formatDbAuthError(error) });
  }
};

export const requireApproved = (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const user = req.dbUser;
  if (!user) {
    return res.status(401).json({ error: 'Unauthorized: Sesi tidak ditemukan.' });
  }
  if (user.approvalStatus !== 'approved') {
    return res.status(403).json({
      code: 'ACCOUNT_PENDING_APPROVAL',
      error:
        user.approvalStatus === 'rejected'
          ? 'Akses akun Anda telah dinonaktifkan oleh Administrator.'
          : 'Akun Anda masih menunggu persetujuan Administrator untuk membuka akses modul.',
    });
  }
  if (!req.activeCompany) {
    return res.status(403).json({
      code: 'NO_COMPANY_ASSIGNED',
      error: 'Akun Anda belum memiliki akses perusahaan aktif (user_companies). Hubungi Administrator.',
    });
  }
  next();
};

export function requireModule(...allowedModules: string[]) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    const user = req.dbUser;
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized: Sesi tidak ditemukan.' });
    }
    if (user.approvalStatus !== 'approved') {
      return res.status(403).json({
        code: 'ACCOUNT_PENDING_APPROVAL',
        error: 'Akun Anda belum disetujui Administrator.',
      });
    }

    const activeCo = req.activeCompany;
    if (activeCo) {
      if (activeCo.role === 'admin' || user.role === 'admin') {
        return next();
      }
      const companyMods = new Set(activeCo.allowedModules || []);
      const hasAccess = allowedModules.some((m) => companyMods.has(m));
      if (!hasAccess) {
        return res.status(403).json({
          code: 'COMPANY_MODULE_FORBIDDEN',
          error: `Anda tidak memiliki hak akses modul ini di perusahaan ${activeCo.shortName}.`,
        });
      }
      return next();
    }

    if (user.role === 'admin') {
      return next();
    }
    const userModules = new Set(user.allowedModules || []);
    const hasAccess = allowedModules.some((m) => userModules.has(m));
    if (!hasAccess) {
      return res.status(403).json({
        code: 'MODULE_FORBIDDEN',
        error: 'Anda tidak memiliki hak akses modul sesuai job desk untuk melakukan aksi ini.',
      });
    }
    next();
  };
}

export function requirePermission(
  moduleKey: string,
  actionKey?: string,
  minApprovalLevel = 0
) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    const user = req.dbUser;
    const activeCo = req.activeCompany;
    if (!user || !activeCo) {
      return res.status(401).json({ error: 'Unauthorized: Konteks perusahaan aktif tidak ditemukan.' });
    }
    if (user.approvalStatus !== 'approved') {
      return res.status(403).json({
        code: 'ACCOUNT_PENDING_APPROVAL',
        error: 'Akun Anda belum disetujui Administrator.',
      });
    }
    if (activeCo.role === 'admin' || user.role === 'admin') {
      return next();
    }
    if (!activeCo.allowedModules.includes(moduleKey)) {
      return res.status(403).json({
        code: 'COMPANY_MODULE_FORBIDDEN',
        error: `Akses modul ${moduleKey} tidak tersedia untuk Anda di ${activeCo.shortName}.`,
      });
    }
    if (actionKey) {
      const actions = activeCo.allowedActions?.[moduleKey] || [];
      if (!actions.includes(actionKey)) {
        return res.status(403).json({
          code: 'ACTION_FORBIDDEN',
          error: `Peran Anda di ${activeCo.shortName} tidak diizinkan menjalankan aksi "${actionKey}".`,
        });
      }
    }
    if (activeCo.approvalLevel < minApprovalLevel) {
      return res.status(403).json({
        code: 'APPROVAL_LEVEL_REQUIRED',
        error: `Aksi ini memerlukan level persetujuan minimal ${minApprovalLevel} pada perusahaan ${activeCo.shortName}.`,
      });
    }
    next();
  };
}

export const requireAdmin = (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const user = req.dbUser;
  if (!user) {
    return res.status(401).json({ error: 'Unauthorized: Sesi tidak ditemukan.' });
  }
  if (user.approvalStatus !== 'approved' || user.role !== 'admin') {
    return res.status(403).json({
      code: 'ADMIN_REQUIRED',
      error: 'Akses ditolak: Hanya Administrator yang dapat melakukan tindakan ini.',
    });
  }
  next();
};
