import crypto from 'node:crypto';
import { and, asc, desc, eq, gt, isNull, or, sql } from 'drizzle-orm';
import { db, pool } from './index.ts';
import { auditLogs, companies, userCompanies, userSessions, users } from './schema.ts';
import { isMultiCompanySchemaReady } from './bootstrap.ts';
import {
  invalidateSessionCacheByTokenHash,
  invalidateSessionCacheByUserId,
  invalidateUserCompaniesCache,
  sessionUserCache,
} from './cache.ts';

export const ALL_ERP_MODULES = [
  'dashboard',
  'sales',
  'invoicing',
  'purchase',
  'inventory',
  'manufacturing',
  'quality',
  'shopfloor',
  'expenses',
  'repair',
  'contacts',
  'settings',
] as const;

export type ErpModuleKey = (typeof ALL_ERP_MODULES)[number];

export interface PublicDbUser {
  id: number;
  uid: string;
  email: string;
  displayName: string | null;
  companyName: string;
  role: string;
  department: string;
  approvalStatus: 'approved' | 'pending' | 'rejected' | string;
  allowedModules: string[];
  workspaceOwnerId: number | null;
  sessionActiveCompanyId?: number | null;
  activeCompanyId?: number | null;
}

export interface RegisteredCompanyUser extends PublicDbUser {
  createdAt: Date | null;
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

export function parseAllowedModules(rawJson: string | null | undefined, role?: string): string[] {
  if (role === 'admin') {
    return [...ALL_ERP_MODULES];
  }
  if (!rawJson) return [];
  try {
    const parsed = JSON.parse(rawJson);
    if (!Array.isArray(parsed)) return [];
    const allowedSet = new Set<string>(ALL_ERP_MODULES);
    return Array.from(
      new Set(parsed.filter((item): item is string => typeof item === 'string' && allowedSet.has(item)))
    );
  } catch {
    return [];
  }
}

function toPublicUser(row: typeof users.$inferSelect): PublicDbUser {
  return {
    id: row.id,
    uid: row.uid,
    email: row.email,
    displayName: row.displayName,
    companyName: row.companyName,
    role: row.role || 'staff',
    department: row.department || 'Menunggu Penempatan',
    approvalStatus: row.approvalStatus || 'pending',
    allowedModules:
      row.approvalStatus === 'approved'
        ? parseAllowedModules(row.allowedModulesJson, row.role)
        : [],
    workspaceOwnerId: row.workspaceOwnerId ?? null,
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

async function resolveNewAccountPlacement(): Promise<{
  role: string;
  department: string;
  approvalStatus: 'approved' | 'pending';
  allowedModulesJson: string;
  workspaceOwnerId: number | null;
}> {
  const existingUsers = await db
    .select({
      id: users.id,
      role: users.role,
      approvalStatus: users.approvalStatus,
      workspaceOwnerId: users.workspaceOwnerId,
    })
    .from(users)
    .orderBy(asc(users.id))
    .limit(50);

  if (existingUsers.length === 0) {
    return {
      role: 'admin',
      department: 'Administrator',
      approvalStatus: 'approved',
      allowedModulesJson: JSON.stringify(ALL_ERP_MODULES),
      workspaceOwnerId: null,
    };
  }

  const primaryAdmin =
    existingUsers.find((u) => u.role === 'admin' && u.approvalStatus === 'approved') ||
    existingUsers[0];
  const rootWorkspaceId = primaryAdmin.workspaceOwnerId ?? primaryAdmin.id;

  return {
    role: 'staff',
    department: 'Menunggu Penempatan',
    approvalStatus: 'pending',
    allowedModulesJson: '[]',
    workspaceOwnerId: rootWorkspaceId,
  };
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

  const placement = await resolveNewAccountPlacement();

  const [created] = await db
    .insert(users)
    .values({
      uid: `local:${crypto.randomUUID()}`,
      email: cleanEmail,
      displayName: cleanName,
      passwordHash: hashPassword(password),
      role: placement.role,
      department: placement.department,
      approvalStatus: placement.approvalStatus,
      allowedModulesJson: placement.allowedModulesJson,
      workspaceOwnerId: placement.workspaceOwnerId,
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

  if (existing) {
    throw new AuthFlowError(
      'EMAIL_ALREADY_EXISTS',
      409,
      'Email Google ini sudah terdaftar di database. Silakan masuk melalui halaman Login.'
    );
  }

  const cleanName = (input.displayName || cleanEmail.split('@')[0]).trim().slice(0, 80);
  const placement = await resolveNewAccountPlacement();

  const [created] = await db
    .insert(users)
    .values({
      uid: input.uid,
      email: cleanEmail,
      displayName: cleanName,
      passwordHash: null,
      role: placement.role,
      department: placement.department,
      approvalStatus: placement.approvalStatus,
      allowedModulesJson: placement.allowedModulesJson,
      workspaceOwnerId: placement.workspaceOwnerId,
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

  let defaultCompanyId: number | null = null;
  if (isMultiCompanySchemaReady()) {
    const [uc] = await db
      .select({ companyId: userCompanies.companyId, isDefault: userCompanies.isDefault })
      .from(userCompanies)
      .where(and(eq(userCompanies.userId, userId), eq(userCompanies.isActive, true)))
      .orderBy(desc(userCompanies.isDefault), asc(userCompanies.companyId))
      .limit(1);
    defaultCompanyId = uc?.companyId ?? null;
  }

  await pool.query(
    isMultiCompanySchemaReady()
      ? `INSERT INTO user_sessions (user_id, token_hash, active_company_id, remember_device, expires_at) VALUES ($1, $2, $3, $4, $5)`
      : `INSERT INTO user_sessions (user_id, token_hash, remember_device, expires_at) VALUES ($1, $2, $3, $4)`,
    isMultiCompanySchemaReady()
      ? [userId, tokenHash, defaultCompanyId, rememberDevice, expiresAt]
      : [userId, tokenHash, rememberDevice, expiresAt]
  );

  return { token, expiresAt, maxAgeSec };
}

export async function getUserBySessionToken(token: string): Promise<PublicDbUser | null> {
  if (!token || token.length < 32) return null;
  const tokenHash = hashSessionToken(token);

  const cached = sessionUserCache.get(tokenHash);
  if (cached && cached.sessionExpiresAtMs > Date.now()) {
    const cachedUser = cached.user as PublicDbUser;
    return {
      ...cachedUser,
      allowedModules: [...cachedUser.allowedModules],
    };
  }

  const selectFields = {
    id: users.id,
    uid: users.uid,
    email: users.email,
    displayName: users.displayName,
    companyName: users.companyName,
    role: users.role,
    department: users.department,
    approvalStatus: users.approvalStatus,
    allowedModulesJson: users.allowedModulesJson,
    workspaceOwnerId: users.workspaceOwnerId,
    sessionExpiresAt: userSessions.expiresAt,
    ...(isMultiCompanySchemaReady() ? { activeCompanyId: userSessions.activeCompanyId } : {}),
  };

  const rows = await db
    .select(selectFields)
    .from(userSessions)
    .innerJoin(users, eq(userSessions.userId, users.id))
    .where(and(eq(userSessions.tokenHash, tokenHash), gt(userSessions.expiresAt, new Date())))
    .limit(1);

  if (!rows[0]) return null;
  const row = rows[0] as typeof rows[0] & { activeCompanyId?: number | null };
  const publicUser: PublicDbUser = {
    id: row.id,
    uid: row.uid,
    email: row.email,
    displayName: row.displayName,
    companyName: row.companyName,
    role: row.role || 'staff',
    department: row.department || 'Menunggu Penempatan',
    approvalStatus: row.approvalStatus || 'pending',
    allowedModules:
      row.approvalStatus === 'approved'
        ? parseAllowedModules(row.allowedModulesJson, row.role)
        : [],
    workspaceOwnerId: row.workspaceOwnerId ?? null,
    sessionActiveCompanyId: row.activeCompanyId ?? null,
  };

  const sessionExpiresAtMs = row.sessionExpiresAt
    ? new Date(row.sessionExpiresAt).getTime()
    : Date.now() + 15000;
  sessionUserCache.set(
    tokenHash,
    { user: publicUser, sessionExpiresAtMs },
    Math.min(15000, Math.max(1000, sessionExpiresAtMs - Date.now()))
  );

  return {
    ...publicUser,
    allowedModules: [...publicUser.allowedModules],
  };
}

export async function deleteSessionByToken(token: string): Promise<void> {
  if (!token) return;
  const tokenHash = hashSessionToken(token);
  invalidateSessionCacheByTokenHash(tokenHash);
  await db.delete(userSessions).where(eq(userSessions.tokenHash, tokenHash));
}

export async function listCompanyUsers(
  workspaceOwnerId: number
): Promise<RegisteredCompanyUser[]> {
  const rows = await db
    .select()
    .from(users)
    .where(
      or(
        eq(users.id, workspaceOwnerId),
        eq(users.workspaceOwnerId, workspaceOwnerId),
        isNull(users.workspaceOwnerId)
      )
    )
    .orderBy(asc(users.id));

  return rows.map((row) => ({
    ...toPublicUser(row),
    createdAt: row.createdAt ?? null,
  }));
}

export async function updateUserAccess(
  adminUser: PublicDbUser,
  targetUserId: number,
  input: {
    approvalStatus: string;
    role: string;
    department: string;
    allowedModules: string[];
  }
): Promise<RegisteredCompanyUser> {
  if (adminUser.role !== 'admin' || adminUser.approvalStatus !== 'approved') {
    throw new AuthFlowError(
      'ADMIN_REQUIRED',
      403,
      'Hanya Administrator yang dapat mengatur hak akses pengguna.'
    );
  }
  if (targetUserId === adminUser.id) {
    throw new AuthFlowError(
      'CANNOT_MODIFY_SELF',
      400,
      'Anda tidak dapat mengubah status persetujuan akun Administrator Anda sendiri.'
    );
  }

  const workspaceId = adminUser.workspaceOwnerId ?? adminUser.id;
  const [target] = await db
    .select()
    .from(users)
    .where(
      and(
        eq(users.id, targetUserId),
        or(
          eq(users.id, workspaceId),
          eq(users.workspaceOwnerId, workspaceId),
          isNull(users.workspaceOwnerId)
        )
      )
    )
    .limit(1);

  if (!target) {
    throw new AuthFlowError('USER_NOT_FOUND', 404, 'Akun pengguna tidak ditemukan.');
  }

  const validStatuses = ['approved', 'pending', 'rejected'];
  if (!validStatuses.includes(input.approvalStatus)) {
    throw new AuthFlowError('INVALID_STATUS', 400, 'Status persetujuan tidak valid.');
  }

  const validRoles = [
    'admin',
    'sales',
    'purchasing',
    'manufacturing',
    'production_leader',
    'warehouse',
    'accounting',
    'qc',
    'staff',
  ];
  if (!validRoles.includes(input.role)) {
    throw new AuthFlowError('INVALID_ROLE', 400, 'Role / jabatan tidak valid.');
  }

  const allowedSet = new Set<string>(ALL_ERP_MODULES);
  const filteredModules = Array.isArray(input.allowedModules)
    ? Array.from(
        new Set(
          input.allowedModules.filter(
            (m): m is string => typeof m === 'string' && allowedSet.has(m)
          )
        )
      )
    : [];

  const effectiveModules =
    input.approvalStatus !== 'approved'
      ? []
      : input.role === 'admin'
        ? [...ALL_ERP_MODULES]
        : filteredModules;

  if (input.approvalStatus === 'approved' && effectiveModules.length === 0) {
    throw new AuthFlowError(
      'MODULES_REQUIRED',
      400,
      'Pilih minimal satu modul sesuai job desk sebelum menyetujui akun ini.'
    );
  }

  const cleanDept =
    (input.department || '').trim().slice(0, 60) ||
    (input.approvalStatus === 'approved' ? 'Operasional' : 'Menunggu Penempatan');

  const [updated] = await db
    .update(users)
    .set({
      approvalStatus: input.approvalStatus,
      role: input.role,
      department: cleanDept,
      allowedModulesJson: JSON.stringify(effectiveModules),
      workspaceOwnerId: target.id === workspaceId ? null : workspaceId,
    })
    .where(eq(users.id, targetUserId))
    .returning();

  // Sync default SHI user_companies entry when multi-company schema is ready
  if (isMultiCompanySchemaReady()) {
    const [shiCompany] = await db
      .select({ id: companies.id })
      .from(companies)
      .where(
        and(
          eq(companies.code, 'SHI'),
          or(eq(companies.workspaceOwnerId, workspaceId), isNull(companies.workspaceOwnerId))
        )
      )
      .limit(1);

    if (shiCompany) {
      if (input.approvalStatus === 'approved') {
        const [existingUc] = await db
          .select({ id: userCompanies.id })
          .from(userCompanies)
          .where(
            and(
              eq(userCompanies.userId, targetUserId),
              eq(userCompanies.companyId, shiCompany.id)
            )
          )
          .limit(1);

        if (existingUc) {
          await db
            .update(userCompanies)
            .set({
              role: input.role,
              department: cleanDept,
              approvalLevel: input.role === 'admin' ? 9 : 1,
              allowedModulesJson: JSON.stringify(effectiveModules),
              isActive: true,
            })
            .where(eq(userCompanies.id, existingUc.id));
        } else {
          await db.insert(userCompanies).values({
            userId: targetUserId,
            companyId: shiCompany.id,
            role: input.role,
            department: cleanDept,
            approvalLevel: input.role === 'admin' ? 9 : 1,
            allowedModulesJson: JSON.stringify(effectiveModules),
            isDefault: true,
            isActive: true,
          });
        }
      } else {
        await db
          .update(userCompanies)
          .set({ isActive: false })
          .where(eq(userCompanies.userId, targetUserId));
      }
    }
  }

  if (isMultiCompanySchemaReady()) {
    try {
      await db.insert(auditLogs).values({
        companyId: adminUser.activeCompanyId ?? null,
        userId: adminUser.id,
        action:
          input.approvalStatus === 'approved'
            ? 'approve_user'
            : input.approvalStatus === 'rejected'
              ? 'reject_user'
              : 'update_user_access',
        entityType: 'user',
        entityId: targetUserId,
        summary: `Mengubah status user ${updated.email} menjadi ${input.approvalStatus} (role: ${input.role})`,
        beforeJson: JSON.stringify({
          approvalStatus: target.approvalStatus,
          role: target.role,
          department: target.department,
        }),
        afterJson: JSON.stringify({
          approvalStatus: updated.approvalStatus,
          role: updated.role,
          department: updated.department,
          allowedModules: effectiveModules,
        }),
      });
    } catch (err) {
      console.warn('Non-blocking user access audit log warning:', err);
    }
  }

  invalidateSessionCacheByUserId(targetUserId);
  invalidateUserCompaniesCache(targetUserId);

  return {
    ...toPublicUser(updated),
    createdAt: updated.createdAt ?? null,
  };
}

export async function deleteCompanyUser(adminUser: PublicDbUser, targetUserId: number) {
  if (adminUser.role !== 'admin' || adminUser.approvalStatus !== 'approved') {
    throw new AuthFlowError(
      'ADMIN_REQUIRED',
      403,
      'Hanya Administrator yang dapat menghapus akun pengguna.'
    );
  }
  const workspaceId = adminUser.workspaceOwnerId ?? adminUser.id;
  if (targetUserId === adminUser.id || targetUserId === workspaceId) {
    throw new AuthFlowError(
      'CANNOT_DELETE_ADMIN',
      400,
      'Akun Administrator utama atau akun sendiri tidak dapat dihapus.'
    );
  }

  const [deleted] = await db
    .delete(users)
    .where(
      and(
        eq(users.id, targetUserId),
        or(eq(users.workspaceOwnerId, workspaceId), isNull(users.workspaceOwnerId))
      )
    )
    .returning();

  if (!deleted) {
    throw new AuthFlowError('USER_NOT_FOUND', 404, 'Akun pengguna tidak ditemukan.');
  }

  if (isMultiCompanySchemaReady()) {
    try {
      await db.insert(auditLogs).values({
        companyId: adminUser.activeCompanyId ?? null,
        userId: adminUser.id,
        action: 'delete_user',
        entityType: 'user',
        entityId: targetUserId,
        summary: `Menghapus akun pengguna ${deleted.email} (${deleted.displayName})`,
        beforeJson: JSON.stringify({
          email: deleted.email,
          role: deleted.role,
          approvalStatus: deleted.approvalStatus,
        }),
      });
    } catch (err) {
      console.warn('Non-blocking user delete audit log warning:', err);
    }
  }

  invalidateSessionCacheByUserId(targetUserId);
  invalidateUserCompaniesCache(targetUserId);

  return toPublicUser(deleted);
}
