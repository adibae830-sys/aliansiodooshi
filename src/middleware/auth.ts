import { Request, Response, NextFunction } from 'express';
import { AuthFlowError, getUserBySessionToken, PublicDbUser } from '../db/users.ts';
import {
  CompanyAccessInfo,
  resolveActiveCompanyContext,
  writeAuditLog,
} from '../db/companies.ts';
import { rawDb, runWithCompanyDbContext } from '../db/index.ts';
import {
  appendServerTimingHeader,
  runWithPerfTracker,
} from '../server/perfTiming.ts';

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

export interface CompanyContextOptions {
  allowedCompanyRoles?: Array<'manufacturer_maklon' | 'trading'>;
}

export interface PermissionRequirement {
  module: string;
  action?: string;
  minApprovalLevel?: number;
  requireCrossCompanyFinanceIfHomeShi?: boolean;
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

function logAccessDeniedAsync(req: AuthRequest, reason: string, detail?: Record<string, unknown>) {
  if (!req.dbUser) return;
  void writeAuditLog(rawDb, {
    companyId: req.activeCompanyId ?? null,
    userId: req.dbUser.id,
    action: 'access_denied',
    entityType: 'security',
    entityId: req.activeCompanyId ?? null,
    summary: `Akses ditolak (${req.method} ${req.path}): ${reason}`,
    afterJson: JSON.stringify({
      method: req.method,
      path: req.path,
      companyCode: req.activeCompany?.code ?? null,
      companyRole: req.activeCompany?.companyRole ?? null,
      userRole: req.activeCompany?.role ?? req.dbUser.role,
      ...detail,
    }),
  });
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
      if (error.code === 'COMPANY_ACCESS_DENIED' && req.dbUser) {
        logAccessDeniedAsync(req, 'COMPANY_ACCESS_DENIED', {
          requestedCompanyId: extractRequestedCompanyId(req),
        });
      }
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

/**
 * Validates that the authenticated user has an active, authorized company context
 * (`active_company_id ∈ user_companies`) and optionally enforces the legal role of the
 * active company (`manufacturer_maklon` for SHI-only flows vs `trading` for Trading-only flows).
 */
export function requireCompanyContext(options?: CompanyContextOptions) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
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
            : 'Akun Anda masih menunggu persetujuan Administrator.',
      });
    }
    const activeCo = req.activeCompany;
    const activeCompanyId = req.activeCompanyId;
    if (!activeCo || !activeCompanyId) {
      return res.status(403).json({
        code: 'NO_COMPANY_ASSIGNED',
        error: 'Akun Anda belum memiliki perusahaan aktif pada user_companies.',
      });
    }
    if (!activeCo.isActive) {
      return res.status(403).json({
        code: 'COMPANY_INACTIVE',
        error: `Perusahaan ${activeCo.shortName} sedang berstatus nonaktif.`,
      });
    }
    if (!req.allowedCompanyIds || !req.allowedCompanyIds.includes(activeCompanyId)) {
      logAccessDeniedAsync(req, 'COMPANY_ACCESS_DENIED');
      return res.status(403).json({
        code: 'COMPANY_ACCESS_DENIED',
        error: 'Anda tidak memiliki hak akses pada perusahaan aktif ini.',
      });
    }

    if (options?.allowedCompanyRoles && options.allowedCompanyRoles.length > 0) {
      const roleMatch = options.allowedCompanyRoles.includes(
        activeCo.companyRole as 'manufacturer_maklon' | 'trading'
      );
      if (!roleMatch) {
        logAccessDeniedAsync(req, 'COMPANY_ROLE_MISMATCH', {
          requiredCompanyRoles: options.allowedCompanyRoles,
        });
        return res.status(403).json({
          code: 'COMPANY_ROLE_MISMATCH',
          error: `Operasi ini tidak tersedia pada entitas ${activeCo.shortName} (${activeCo.companyRole}). Silakan pindah ke perusahaan yang sesuai.`,
        });
      }
    }

    next();
  };
}

function isCrossCompanyFinanceBlocked(req: AuthRequest): boolean {
  const user = req.dbUser;
  const activeCo = req.activeCompany;
  if (!user || !activeCo) return true;
  if (user.role === 'admin' || activeCo.role === 'admin') return false;

  const homeCompany =
    req.allowedCompanies?.find((c) => c.isDefault) ?? req.allowedCompanies?.[0];
  const isShiFinanceWorkingInTrading =
    homeCompany &&
    homeCompany.id !== activeCo.id &&
    homeCompany.companyRole === 'manufacturer_maklon' &&
    activeCo.companyRole === 'trading';

  if (isShiFinanceWorkingInTrading && !activeCo.canCrossCompanyFinance) {
    return true;
  }
  return false;
}

function checkSinglePermission(
  req: AuthRequest,
  perm: PermissionRequirement
): { ok: true } | { ok: false; code: string; message: string } {
  const user = req.dbUser;
  const activeCo = req.activeCompany;
  if (!user || !activeCo) {
    return {
      ok: false,
      code: 'NO_COMPANY_ASSIGNED',
      message: 'Konteks perusahaan aktif tidak ditemukan.',
    };
  }
  if (activeCo.role === 'admin' || user.role === 'admin') {
    return { ok: true };
  }
  if (!activeCo.allowedModules.includes(perm.module)) {
    return {
      ok: false,
      code: 'COMPANY_MODULE_FORBIDDEN',
      message: `Akses modul ${perm.module} tidak tersedia untuk Anda di ${activeCo.shortName}.`,
    };
  }
  if (perm.action) {
    const actions = activeCo.allowedActions?.[perm.module] || [];
    if (!actions.includes(perm.action)) {
      return {
        ok: false,
        code: 'ACTION_FORBIDDEN',
        message: `Peran Anda di ${activeCo.shortName} tidak diizinkan menjalankan aksi "${perm.action}" pada modul ${perm.module}.`,
      };
    }
  }
  if (perm.minApprovalLevel && activeCo.approvalLevel < perm.minApprovalLevel) {
    return {
      ok: false,
      code: 'APPROVAL_LEVEL_REQUIRED',
      message: `Aksi ini memerlukan level persetujuan minimal ${perm.minApprovalLevel} pada perusahaan ${activeCo.shortName}.`,
    };
  }
  if (perm.requireCrossCompanyFinanceIfHomeShi && isCrossCompanyFinanceBlocked(req)) {
    return {
      ok: false,
      code: 'CROSS_COMPANY_FINANCE_FORBIDDEN',
      message: `Finance SHI memerlukan izin eksplisit "Akuntansi Lintas Perusahaan" (can_cross_company_finance) pada Company Context ${activeCo.shortName}.`,
    };
  }
  return { ok: true };
}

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
        logAccessDeniedAsync(req, 'COMPANY_MODULE_FORBIDDEN', { allowedModules });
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
  minApprovalLevel = 0,
  options?: { requireCrossCompanyFinanceIfHomeShi?: boolean }
) {
  return requireAnyPermission([
    {
      module: moduleKey,
      action: actionKey,
      minApprovalLevel,
      requireCrossCompanyFinanceIfHomeShi: options?.requireCrossCompanyFinanceIfHomeShi,
    },
  ]);
}

export function requireAnyPermission(requirements: PermissionRequirement[]) {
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

    let firstFailure: { code: string; message: string } | null = null;
    for (const perm of requirements) {
      const result = checkSinglePermission(req, perm);
      if (result.ok) {
        return next();
      }
      if (!firstFailure) {
        firstFailure = result;
      }
    }

    logAccessDeniedAsync(req, firstFailure?.code || 'PERMISSION_DENIED', {
      requirements,
    });
    return res.status(403).json({
      code: firstFailure?.code || 'PERMISSION_DENIED',
      error:
        firstFailure?.message ||
        `Anda tidak memiliki izin aksi yang diperlukan pada ${activeCo.shortName}.`,
    });
  };
}

export function hasCompanyPermission(
  req: AuthRequest,
  perm: PermissionRequirement
): boolean {
  return checkSinglePermission(req, perm).ok;
}

/**
 * Wraps an async Express route handler inside a single PostgreSQL transaction
 * initialized with `set_config('app.current_user_id', ...)`, `set_config('app.active_company_id', ...)`,
 * `set_config('app.allowed_company_ids', ...)`, and `set_config('app.selected_company_ids', ...)`
 * via AsyncLocalStorage (`getDb()` / `db` Proxy).
 *
 * Response transmission is deferred until the PostgreSQL transaction commits cleanly.
 */
export function withCompanyContext(
  handler: (req: AuthRequest, res: Response) => Promise<unknown>
) {
  return async (req: AuthRequest, res: Response) => {
    const user = req.dbUser;
    const activeCompanyId = req.activeCompanyId;
    if (!user || !activeCompanyId) {
      return res.status(403).json({
        code: 'COMPANY_CONTEXT_REQUIRED',
        error: 'Konteks perusahaan aktif tidak valid.',
      });
    }

    let pendingStatus = 200;
    let deferredJson: { hasPayload: boolean; payload: unknown } = {
      hasPayload: false,
      payload: undefined,
    };
    let deferredSend: { hasPayload: boolean; payload: unknown } = {
      hasPayload: false,
      payload: undefined,
    };

    const origStatus = res.status.bind(res);
    const origJson = res.json.bind(res);
    const origSend = res.send.bind(res);

    const bufferedRes = Object.create(res) as Response;
    bufferedRes.status = ((code: number) => {
      pendingStatus = code;
      return bufferedRes;
    }) as Response['status'];
    bufferedRes.json = ((body: unknown) => {
      deferredJson = { hasPayload: true, payload: body };
      return bufferedRes;
    }) as Response['json'];
    bufferedRes.send = ((body?: unknown) => {
      deferredSend = { hasPayload: true, payload: body };
      return bufferedRes;
    }) as Response['send'];

    const requestStart = performance.now();
    let trackerEntries: Array<{ name: string; durMs: number; desc?: string }> = [];

    try {
      const { tracker } = await runWithPerfTracker(async () => {
        await runWithCompanyDbContext(
          {
            userId: user.id,
            activeCompanyId,
            allowedCompanyIds: req.allowedCompanyIds ?? [activeCompanyId],
            selectedCompanyIds: req.selectedCompanyIds ?? [activeCompanyId],
          },
          async () => {
            await handler(req, bufferedRes);
          }
        );
      });
      const totalMs = Math.round((performance.now() - requestStart) * 10) / 10;
      tracker.record('total', totalMs);
      trackerEntries = tracker.entries;

      const isWorkspaceGet =
        req.method === 'GET' &&
        (req.path === '/api/workspace' || (req.originalUrl || '').startsWith('/api/workspace'));
      if (isWorkspaceGet && totalMs > 800) {
        const modulesParam =
          typeof req.query?.modules === 'string' && req.query.modules.trim()
            ? req.query.modules.trim()
            : 'all';
        const slowest = [...trackerEntries]
          .filter(
            (e) =>
              e.name !== 'total' &&
              e.name !== 'tx_query' &&
              e.name !== 'workspace_total' &&
              e.name !== 'workspace_wave1' &&
              e.name !== 'workspace_wave2'
          )
          .sort((a, b) => b.durMs - a.durMs)
          .slice(0, 5)
          .map((e) => `${e.name}=${e.durMs.toFixed(1)}ms`)
          .join(', ');
        console.warn(
          `[perf] GET /api/workspace modules=${modulesParam} total=${totalMs.toFixed(1)}ms queries=${trackerEntries.length} top=[${slowest}]`
        );
      }
    } catch (error) {
      const totalMs = Math.round((performance.now() - requestStart) * 10) / 10;
      trackerEntries = [...trackerEntries, { name: 'total', durMs: totalMs }];
      const msg = error instanceof Error ? error.message : 'Terjadi kesalahan server.';
      if (!res.headersSent) {
        appendServerTimingHeader(res, trackerEntries);
        return origStatus(pendingStatus >= 400 ? pendingStatus : 500).json({ error: msg });
      }
      return;
    }

    if (res.headersSent) return;
    appendServerTimingHeader(res, trackerEntries);
    if (deferredJson.hasPayload) {
      return origStatus(pendingStatus).json(deferredJson.payload);
    }
    if (deferredSend.hasPayload) {
      return origStatus(pendingStatus).send(deferredSend.payload);
    }
    return origStatus(pendingStatus).end();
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
    logAccessDeniedAsync(req, 'ADMIN_REQUIRED');
    return res.status(403).json({
      code: 'ADMIN_REQUIRED',
      error: 'Akses ditolak: Hanya Administrator yang dapat melakukan tindakan ini.',
    });
  }
  next();
};
