import dns from 'node:dns/promises';
import net from 'node:net';
import { and, desc, eq } from 'drizzle-orm';
import { db, runDbTasks } from './index.ts';
import { isMultiCompanySchemaReady } from './bootstrap.ts';
import {
  invalidateSettingsMasterCache,
  invalidateUserCompaniesCache,
  invalidateWorkspaceCompaniesCache,
  settingsMasterCache,
} from './cache.ts';
import {
  LEGACY_APP_SETTINGS_COLS,
  LEGACY_EXTERNAL_INTEGRATION_COLS,
  LEGACY_WORKSPACE_MEMBER_COLS,
  normalizeLegacyAppSettings,
  normalizeLegacyExternalIntegration,
  normalizeLegacyWorkspaceMember,
} from './legacyColumns.ts';
import {
  appSettings,
  companies,
  companySettings,
  externalIntegrations,
  users,
  workspaceMembers,
} from './schema.ts';

const ALLOWED_APPS = [
  'dashboard',
  'sales',
  'invoicing',
  'expenses',
  'purchase',
  'inventory',
  'manufacturing',
  'quality',
  'shopfloor',
  'contacts',
  'settings',
] as const;

const FORBIDDEN_ENV_VARS = new Set([
  'DATABASE_URL',
  'PGPASSWORD',
  'PGUSER',
  'PGHOST',
  'PGPORT',
  'PGDATABASE',
  'GEMINI_API_KEY',
  'GOOGLE_APPLICATION_CREDENTIALS',
  'FIREBASE_SERVICE_ACCOUNT',
  'APP_URL',
]);

function isPrivateOrReservedIp(ip: string): boolean {
  const normalized = ip.toLowerCase();
  if (normalized.startsWith('::ffff:')) {
    return isPrivateOrReservedIp(normalized.slice(7));
  }

  if (net.isIPv4(normalized)) {
    const parts = normalized.split('.').map(Number);
    if (parts.length !== 4 || parts.some((p) => Number.isNaN(p))) return true;
    const [a, b] = parts;
    if (a === 0) return true;
    if (a === 10) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a >= 224) return true;
    return false;
  }

  if (net.isIPv6(normalized)) {
    if (normalized === '::' || normalized === '::1') return true;
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true;
    if (normalized.startsWith('fe80')) return true;
    if (normalized.startsWith('ff')) return true;
    return false;
  }

  return true;
}

export async function assertSafeExternalUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Format URL endpoint eksternal tidak valid.');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('URL harus menggunakan protokol https:// atau http://.');
  }

  if (parsed.username || parsed.password) {
    throw new Error('URL tidak boleh menyertakan username/password langsung.');
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname.endsWith('.localhost') ||
    hostname === 'metadata.google.internal'
  ) {
    throw new Error('Alamat host internal/lokal tidak diizinkan untuk integrasi eksternal.');
  }

  if (net.isIP(hostname)) {
    if (isPrivateOrReservedIp(hostname)) {
      throw new Error('IP privat/lokal tidak diizinkan untuk integrasi eksternal.');
    }
    return parsed;
  }

  try {
    const records = await dns.lookup(hostname, { all: true });
    if (!records || records.length === 0) {
      throw new Error('Domain endpoint tidak dapat di-resolve.');
    }
    for (const rec of records) {
      if (isPrivateOrReservedIp(rec.address)) {
        throw new Error('Domain mengarah ke alamat jaringan internal yang dilarang.');
      }
    }
  } catch (err: unknown) {
    if (err instanceof Error && err.message.includes('jaringan internal')) {
      throw err;
    }
    throw new Error('Gagal memverifikasi DNS domain endpoint eksternal.');
  }

  return parsed;
}

function validateEnvVarName(envVarName?: string | null): string | null {
  if (!envVarName || !envVarName.trim()) return null;
  const clean = envVarName.trim().toUpperCase();
  if (!/^[A-Z][A-Z0-9_]{1,63}$/.test(clean)) {
    throw new Error(
      'Nama variabel server hanya boleh huruf kapital, angka, dan underscore (contoh: WA_GATEWAY_TOKEN).'
    );
  }
  if (FORBIDDEN_ENV_VARS.has(clean) || clean.startsWith('FIREBASE_') || clean.startsWith('PG')) {
    throw new Error('Variabel sistem internal tidak dapat dipilih untuk integrasi eksternal.');
  }
  return clean;
}

export async function ensureDefaultAppSettings(userId: number) {
  const mcReady = isMultiCompanySchemaReady();
  const [existing] = mcReady
    ? await db.select().from(appSettings).where(eq(appSettings.userId, userId))
    : (
        await db
          .select(LEGACY_APP_SETTINGS_COLS)
          .from(appSettings)
          .where(eq(appSettings.userId, userId))
      ).map(normalizeLegacyAppSettings);

  if (existing) {
    return existing;
  }

  await db.insert(appSettings).values({ userId }).onConflictDoNothing();

  const [row] = mcReady
    ? await db.select().from(appSettings).where(eq(appSettings.userId, userId))
    : (
        await db
          .select(LEGACY_APP_SETTINGS_COLS)
          .from(appSettings)
          .where(eq(appSettings.userId, userId))
      ).map(normalizeLegacyAppSettings);

  return row;
}

export async function ensureCompanySettingsRow(companyId: number, companyRole?: string) {
  const [existing] = await db
    .select()
    .from(companySettings)
    .where(eq(companySettings.companyId, companyId))
    .limit(1);

  if (existing) return existing;

  const isTrading = companyRole === 'trading';
  await db
    .insert(companySettings)
    .values({
      companyId,
      accentColor: isTrading ? '#017E84' : '#2E7D32',
      visibleAppsJson: isTrading
        ? '["dashboard","sales","invoicing","expenses","purchase","inventory","contacts","settings"]'
        : '["dashboard","sales","invoicing","expenses","purchase","inventory","manufacturing","quality","shopfloor","contacts","settings"]',
    })
    .onConflictDoNothing();

  const [row] = await db
    .select()
    .from(companySettings)
    .where(eq(companySettings.companyId, companyId))
    .limit(1);

  return row;
}

export async function getSettingsBundle(
  userId: number,
  preloaded?: {
    settingsRow?: typeof appSettings.$inferSelect | null;
    companySettingsRow?: typeof companySettings.$inferSelect | null;
    companyRow?: typeof companies.$inferSelect | null;
    members?: Array<typeof workspaceMembers.$inferSelect>;
    integrations?: Array<typeof externalIntegrations.$inferSelect>;
  },
  companyId?: number | null
) {
  const mcReady = isMultiCompanySchemaReady();
  const useCompanyScope = Boolean(mcReady && companyId);
  const settingsCacheKey = `${userId}:${companyId ?? 0}`;
  const canUseSettingsCache =
    !preloaded?.settingsRow && !preloaded?.companySettingsRow && !preloaded?.companyRow;
  const cachedSettingsMaster = canUseSettingsCache
    ? settingsMasterCache.get(settingsCacheKey)
    : undefined;

  const [baseSettings, compSettings, compRow, members, integrations] = await runDbTasks([
    () =>
      preloaded?.settingsRow
        ? Promise.resolve(preloaded.settingsRow)
        : cachedSettingsMaster
          ? Promise.resolve(cachedSettingsMaster.appSettings as typeof appSettings.$inferSelect)
          : ensureDefaultAppSettings(userId),
    () =>
      useCompanyScope && companyId
        ? preloaded?.companySettingsRow !== undefined
          ? Promise.resolve(preloaded.companySettingsRow)
          : cachedSettingsMaster
            ? Promise.resolve(
                (cachedSettingsMaster.companySettings as {
                  compSettings: typeof companySettings.$inferSelect | null;
                  compRow: typeof companies.$inferSelect | null;
                })?.compSettings ?? null
              )
            : ensureCompanySettingsRow(companyId, preloaded?.companyRow?.companyRole)
        : Promise.resolve(null),
    () =>
      useCompanyScope && companyId
        ? preloaded?.companyRow !== undefined
          ? Promise.resolve(preloaded.companyRow)
          : cachedSettingsMaster
            ? Promise.resolve(
                (cachedSettingsMaster.companySettings as {
                  compSettings: typeof companySettings.$inferSelect | null;
                  compRow: typeof companies.$inferSelect | null;
                })?.compRow ?? null
              )
            : db
                .select()
                .from(companies)
                .where(eq(companies.id, companyId))
                .limit(1)
                .then((r) => r[0] ?? null)
        : Promise.resolve(null),
    () =>
      preloaded?.members
        ? Promise.resolve(preloaded.members)
        : mcReady
          ? db
              .select()
              .from(workspaceMembers)
              .where(
                useCompanyScope && companyId
                  ? and(eq(workspaceMembers.userId, userId), eq(workspaceMembers.companyId, companyId))
                  : eq(workspaceMembers.userId, userId)
              )
              .orderBy(desc(workspaceMembers.id))
          : db
              .select(LEGACY_WORKSPACE_MEMBER_COLS)
              .from(workspaceMembers)
              .where(eq(workspaceMembers.userId, userId))
              .orderBy(desc(workspaceMembers.id))
              .then((rows) => rows.map(normalizeLegacyWorkspaceMember)),
    () =>
      preloaded?.integrations
        ? Promise.resolve(preloaded.integrations)
        : mcReady
          ? db
              .select()
              .from(externalIntegrations)
              .where(
                useCompanyScope && companyId
                  ? and(
                      eq(externalIntegrations.userId, userId),
                      eq(externalIntegrations.companyId, companyId)
                    )
                  : eq(externalIntegrations.userId, userId)
              )
              .orderBy(desc(externalIntegrations.id))
          : db
              .select(LEGACY_EXTERNAL_INTEGRATION_COLS)
              .from(externalIntegrations)
              .where(eq(externalIntegrations.userId, userId))
              .orderBy(desc(externalIntegrations.id))
              .then((rows) => rows.map(normalizeLegacyExternalIntegration)),
  ]);

  if (canUseSettingsCache && !cachedSettingsMaster && baseSettings) {
    settingsMasterCache.set(
      settingsCacheKey,
      {
        appSettings: baseSettings,
        companySettings: {
          compSettings: compSettings ?? null,
          compRow: compRow ?? null,
        },
      },
      20000
    );
  }

  const sanitizedIntegrations = integrations
    .filter(
      (item) =>
        item.category !== '__internal_qc__' && item.category !== '__internal_product_meta__'
    )
    .map((item) => ({
      ...item,
      envConfigured: Boolean(item.envVarName && process.env[item.envVarName]),
    }));

  let effectiveSettings = baseSettings;
  if (useCompanyScope && compSettings) {
    effectiveSettings = {
      ...baseSettings,
      companyId: companyId ?? baseSettings.companyId,
      companyPhone: compRow ? compRow.phone : baseSettings.companyPhone,
      companyEmail: compRow ? compRow.email : baseSettings.companyEmail,
      companyAddress: compRow ? compRow.address : baseSettings.companyAddress,
      bpomFacilityCode: compRow ? compRow.bpomFacilityCode : baseSettings.bpomFacilityCode,
      accentColor: compSettings.accentColor,
      uiDensity: compSettings.uiDensity,
      showSalesSummary: compSettings.showSalesSummary,
      visibleAppsJson: compSettings.visibleAppsJson,
      appLabelsJson: compSettings.appLabelsJson,
      defaultTaxRate: compSettings.defaultTaxRate,
      defaultDpPercent: compSettings.defaultDpPercent,
      defaultLeadDays: compSettings.defaultLeadDays,
      autoTriggerMto: compSettings.autoTriggerMto,
      invoiceFooterNote: compSettings.invoiceFooterNote,
    };
  }

  let normalizedSettings = effectiveSettings;
  if (
    effectiveSettings &&
    effectiveSettings.visibleAppsJson ===
      '["sales","invoicing","purchase","inventory","manufacturing","shopfloor","contacts","settings"]'
  ) {
    normalizedSettings = {
      ...effectiveSettings,
      visibleAppsJson: JSON.stringify([
        'sales',
        'invoicing',
        'expenses',
        'purchase',
        'inventory',
        'manufacturing',
        'quality',
        'shopfloor',
        'contacts',
        'settings',
      ]),
    };
  }

  return {
    appSettings: normalizedSettings,
    workspaceMembers: members,
    externalIntegrations: sanitizedIntegrations,
  };
}

export async function updateUserAndSettings(
  userId: number,
  input: {
    displayName?: string;
    companyName?: string;
    companyPhone?: string;
    companyEmail?: string;
    companyAddress?: string;
    bpomFacilityCode?: string;
    accentColor?: string;
    uiDensity?: string;
    showSalesSummary?: boolean;
    visibleApps?: string[];
    appLabels?: Record<string, string>;
    defaultTaxRate?: number;
    defaultDpPercent?: number;
    defaultLeadDays?: number;
    autoTriggerMto?: boolean;
    invoiceFooterNote?: string;
  },
  companyId?: number | null
) {
  await ensureDefaultAppSettings(userId);
  const mcReady = isMultiCompanySchemaReady();
  const useCompanyScope = Boolean(mcReady && companyId);

  if (useCompanyScope && companyId) {
    await ensureCompanySettingsRow(companyId);
  }

  const result = await db.transaction(async (tx) => {
    if (input.displayName !== undefined || input.companyName !== undefined) {
      const userPatch: Partial<typeof users.$inferInsert> = {};
      if (input.displayName !== undefined) {
        const cleanName = input.displayName.trim().slice(0, 80);
        if (cleanName) userPatch.displayName = cleanName;
      }
      if (input.companyName !== undefined && !useCompanyScope) {
        const cleanCompany = input.companyName.trim().slice(0, 120);
        if (cleanCompany) userPatch.companyName = cleanCompany;
      }
      if (Object.keys(userPatch).length > 0) {
        await tx.update(users).set(userPatch).where(eq(users.id, userId));
      }
    }

    const settingsPatch: Partial<typeof appSettings.$inferInsert> = {
      updatedAt: new Date(),
    };
    const compSettingsPatch: Partial<typeof companySettings.$inferInsert> = {
      updatedAt: new Date(),
    };
    const companyProfilePatch: Partial<typeof companies.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (input.companyName !== undefined && useCompanyScope && companyId) {
      const cleanLegal = input.companyName.trim().slice(0, 140);
      if (cleanLegal) companyProfilePatch.legalName = cleanLegal;
    }
    if (input.companyPhone !== undefined) {
      const val = input.companyPhone.trim().slice(0, 40) || null;
      settingsPatch.companyPhone = val;
      companyProfilePatch.phone = val;
    }
    if (input.companyEmail !== undefined) {
      const val = input.companyEmail.trim().slice(0, 100) || null;
      settingsPatch.companyEmail = val;
      companyProfilePatch.email = val;
    }
    if (input.companyAddress !== undefined) {
      const val = input.companyAddress.trim().slice(0, 250) || null;
      settingsPatch.companyAddress = val;
      companyProfilePatch.address = val;
    }
    if (input.bpomFacilityCode !== undefined) {
      const val = input.bpomFacilityCode.trim().slice(0, 60) || null;
      settingsPatch.bpomFacilityCode = val;
      companyProfilePatch.bpomFacilityCode = val;
    }
    if (input.accentColor !== undefined) {
      if (!/^#[0-9A-Fa-f]{6}$/.test(input.accentColor)) {
        throw new Error('Format warna tema tidak valid.');
      }
      settingsPatch.accentColor = input.accentColor;
      compSettingsPatch.accentColor = input.accentColor;
    }
    if (input.uiDensity !== undefined) {
      if (input.uiDensity !== 'compact' && input.uiDensity !== 'comfortable') {
        throw new Error('Pilihan kepadatan tampilan tidak valid.');
      }
      settingsPatch.uiDensity = input.uiDensity;
      compSettingsPatch.uiDensity = input.uiDensity;
    }
    if (input.showSalesSummary !== undefined) {
      settingsPatch.showSalesSummary = Boolean(input.showSalesSummary);
      compSettingsPatch.showSalesSummary = Boolean(input.showSalesSummary);
    }
    if (Array.isArray(input.visibleApps)) {
      const filtered = input.visibleApps.filter((a): a is string =>
        (ALLOWED_APPS as readonly string[]).includes(a)
      );
      if (!filtered.includes('settings')) filtered.push('settings');
      if (!filtered.includes('dashboard') && !filtered.includes('__dashboard_off')) {
        filtered.push('__dashboard_off');
      }
      const json = JSON.stringify(Array.from(new Set(filtered)));
      settingsPatch.visibleAppsJson = json;
      compSettingsPatch.visibleAppsJson = json;
    }
    if (input.appLabels && typeof input.appLabels === 'object') {
      const cleanLabels: Record<string, string> = {};
      for (const key of ALLOWED_APPS) {
        const val = input.appLabels[key];
        if (typeof val === 'string' && val.trim()) {
          cleanLabels[key] = val.trim().slice(0, 32);
        }
      }
      const json = JSON.stringify(cleanLabels);
      settingsPatch.appLabelsJson = json;
      compSettingsPatch.appLabelsJson = json;
    }
    if (input.defaultTaxRate !== undefined) {
      const val = Math.min(30, Math.max(0, Math.round(input.defaultTaxRate)));
      settingsPatch.defaultTaxRate = val;
      compSettingsPatch.defaultTaxRate = val;
    }
    if (input.defaultDpPercent !== undefined) {
      const val = Math.min(100, Math.max(0, Math.round(input.defaultDpPercent)));
      settingsPatch.defaultDpPercent = val;
      compSettingsPatch.defaultDpPercent = val;
    }
    if (input.defaultLeadDays !== undefined) {
      const val = Math.min(180, Math.max(1, Math.round(input.defaultLeadDays)));
      settingsPatch.defaultLeadDays = val;
      compSettingsPatch.defaultLeadDays = val;
    }
    if (input.autoTriggerMto !== undefined) {
      settingsPatch.autoTriggerMto = Boolean(input.autoTriggerMto);
      compSettingsPatch.autoTriggerMto = Boolean(input.autoTriggerMto);
    }
    if (input.invoiceFooterNote !== undefined) {
      const val = input.invoiceFooterNote.trim().slice(0, 300) || null;
      settingsPatch.invoiceFooterNote = val;
      compSettingsPatch.invoiceFooterNote = val;
    }

    if (useCompanyScope && companyId) {
      if (Object.keys(companyProfilePatch).length > 1) {
        await tx
          .update(companies)
          .set(companyProfilePatch)
          .where(eq(companies.id, companyId));
      }
      const [updatedCompSettings] = await tx
        .update(companySettings)
        .set(compSettingsPatch)
        .where(eq(companySettings.companyId, companyId))
        .returning();

      const [comp] = await tx.select().from(companies).where(eq(companies.id, companyId)).limit(1);
      if (comp?.companyRole === 'manufacturer_maklon' || comp?.code === 'SHI') {
        await tx.update(appSettings).set(settingsPatch).where(eq(appSettings.userId, userId));
      }
      return updatedCompSettings;
    }

    const [updated] = mcReady
      ? await tx
          .update(appSettings)
          .set(settingsPatch)
          .where(eq(appSettings.userId, userId))
          .returning()
      : (
          await tx
            .update(appSettings)
            .set(settingsPatch)
            .where(eq(appSettings.userId, userId))
            .returning(LEGACY_APP_SETTINGS_COLS)
        ).map(normalizeLegacyAppSettings);

    return updated;
  });

  invalidateSettingsMasterCache(userId);
  invalidateWorkspaceCompaniesCache();
  invalidateUserCompaniesCache();

  return result;
}

export async function createWorkspaceMember(
  userId: number,
  input: {
    fullName: string;
    email: string;
    role: string;
    department: string;
    allowedModules?: string[];
  },
  companyId?: number | null
) {
  const validRoles = [
    'admin',
    'sales',
    'purchasing',
    'manufacturing',
    'production_leader',
    'qc',
    'warehouse',
    'accounting',
  ];
  if (!validRoles.includes(input.role)) {
    throw new Error('Role pengguna tidak valid.');
  }
  const email = input.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Format email pengguna tidak valid.');
  }

  const modules = Array.isArray(input.allowedModules)
    ? input.allowedModules.filter((m) => (ALLOWED_APPS as readonly string[]).includes(m))
    : ['sales', 'manufacturing', 'shopfloor', 'inventory', 'purchase', 'invoicing', 'expenses', 'contacts'];

  const mcReady = isMultiCompanySchemaReady();
  const memberValues = {
    userId,
    ...(mcReady && companyId ? { companyId } : {}),
    fullName: input.fullName.trim().slice(0, 80),
    email,
    role: input.role,
    department: (input.department || 'Umum').trim().slice(0, 60),
    isActive: true,
    allowedModulesJson: JSON.stringify(modules),
  };

  const [member] = mcReady
    ? await db.insert(workspaceMembers).values(memberValues).returning()
    : (
        await db
          .insert(workspaceMembers)
          .values(memberValues)
          .returning(LEGACY_WORKSPACE_MEMBER_COLS)
      ).map(normalizeLegacyWorkspaceMember);

  return member;
}

export async function toggleWorkspaceMember(
  userId: number,
  memberId: number,
  companyId?: number | null
) {
  const mcReady = isMultiCompanySchemaReady();
  const whereClause =
    mcReady && companyId
      ? and(
          eq(workspaceMembers.id, memberId),
          eq(workspaceMembers.userId, userId),
          eq(workspaceMembers.companyId, companyId)
        )
      : and(eq(workspaceMembers.id, memberId), eq(workspaceMembers.userId, userId));

  const [existing] = mcReady
    ? await db.select().from(workspaceMembers).where(whereClause)
    : (
        await db
          .select(LEGACY_WORKSPACE_MEMBER_COLS)
          .from(workspaceMembers)
          .where(whereClause)
      ).map(normalizeLegacyWorkspaceMember);

  if (!existing) throw new Error('Akun pengguna tidak ditemukan.');

  const [updated] = mcReady
    ? await db
        .update(workspaceMembers)
        .set({ isActive: !existing.isActive })
        .where(whereClause)
        .returning()
    : (
        await db
          .update(workspaceMembers)
          .set({ isActive: !existing.isActive })
          .where(whereClause)
          .returning(LEGACY_WORKSPACE_MEMBER_COLS)
      ).map(normalizeLegacyWorkspaceMember);

  return updated;
}

export async function deleteWorkspaceMember(
  userId: number,
  memberId: number,
  companyId?: number | null
) {
  const mcReady = isMultiCompanySchemaReady();
  const whereClause =
    mcReady && companyId
      ? and(
          eq(workspaceMembers.id, memberId),
          eq(workspaceMembers.userId, userId),
          eq(workspaceMembers.companyId, companyId)
        )
      : and(eq(workspaceMembers.id, memberId), eq(workspaceMembers.userId, userId));

  const [deleted] = mcReady
    ? await db.delete(workspaceMembers).where(whereClause).returning()
    : (
        await db
          .delete(workspaceMembers)
          .where(whereClause)
          .returning(LEGACY_WORKSPACE_MEMBER_COLS)
      ).map(normalizeLegacyWorkspaceMember);

  if (!deleted) throw new Error('Akun pengguna tidak ditemukan.');
  return deleted;
}

export async function createExternalIntegration(
  userId: number,
  input: {
    name: string;
    category: string;
    baseUrl: string;
    httpMethod: string;
    authType: string;
    envVarName?: string;
    customHeaderName?: string;
    customHeaderValue?: string;
    triggerEvent: string;
  },
  companyId?: number | null
) {
  const safeUrl = await assertSafeExternalUrl(input.baseUrl);
  const validCategories = ['webhook', 'whatsapp', 'bpom', 'payment', 'shipping', 'custom_api'];
  const validMethods = ['GET', 'POST', 'PUT'];
  const validAuth = ['none', 'bearer_env', 'header_env'];
  const validTriggers = ['manual', 'so.confirmed', 'mo.done', 'cmr.received', 'invoice.posted'];

  if (!validCategories.includes(input.category)) throw new Error('Kategori integrasi tidak valid.');
  if (!validMethods.includes(input.httpMethod)) throw new Error('Metode HTTP tidak valid.');
  if (!validAuth.includes(input.authType)) throw new Error('Tipe autentikasi tidak valid.');
  if (!validTriggers.includes(input.triggerEvent)) throw new Error('Event pemicu tidak valid.');

  const envVarName =
    input.authType === 'none' ? null : validateEnvVarName(input.envVarName);

  if (input.authType !== 'none' && !envVarName) {
    throw new Error('Masukkan nama variabel secret server (contoh: WA_GATEWAY_TOKEN).');
  }

  let customHeaderName = input.customHeaderName?.trim().slice(0, 64) || null;
  if (
    customHeaderName &&
    ['host', 'cookie', 'content-length'].includes(customHeaderName.toLowerCase())
  ) {
    throw new Error('Nama header tersebut tidak diizinkan.');
  }
  if (input.authType === 'header_env' && !customHeaderName) {
    customHeaderName = 'X-Api-Key';
  }

  const mcReady = isMultiCompanySchemaReady();
  const integrationValues = {
    userId,
    ...(mcReady && companyId ? { companyId } : {}),
    name: input.name.trim().slice(0, 80),
    category: input.category,
    baseUrl: safeUrl.toString(),
    httpMethod: input.httpMethod,
    authType: input.authType,
    envVarName,
    customHeaderName,
    customHeaderValue:
      input.authType === 'header_env'
        ? null
        : input.customHeaderValue?.trim().slice(0, 120) || null,
    triggerEvent: input.triggerEvent,
    isActive: true,
    lastTestStatus: 'Belum diuji',
  };

  const [created] = mcReady
    ? await db.insert(externalIntegrations).values(integrationValues).returning()
    : (
        await db
          .insert(externalIntegrations)
          .values(integrationValues)
          .returning(LEGACY_EXTERNAL_INTEGRATION_COLS)
      ).map(normalizeLegacyExternalIntegration);

  return created;
}

export async function toggleExternalIntegration(
  userId: number,
  id: number,
  companyId?: number | null
) {
  const mcReady = isMultiCompanySchemaReady();
  const whereClause =
    mcReady && companyId
      ? and(
          eq(externalIntegrations.id, id),
          eq(externalIntegrations.userId, userId),
          eq(externalIntegrations.companyId, companyId)
        )
      : and(eq(externalIntegrations.id, id), eq(externalIntegrations.userId, userId));

  const [existing] = mcReady
    ? await db.select().from(externalIntegrations).where(whereClause)
    : (
        await db
          .select(LEGACY_EXTERNAL_INTEGRATION_COLS)
          .from(externalIntegrations)
          .where(whereClause)
      ).map(normalizeLegacyExternalIntegration);

  if (
    !existing ||
    existing.category === '__internal_qc__' ||
    existing.category === '__internal_product_meta__'
  ) {
    throw new Error('Integrasi API tidak ditemukan.');
  }

  const [updated] = mcReady
    ? await db
        .update(externalIntegrations)
        .set({ isActive: !existing.isActive })
        .where(whereClause)
        .returning()
    : (
        await db
          .update(externalIntegrations)
          .set({ isActive: !existing.isActive })
          .where(whereClause)
          .returning(LEGACY_EXTERNAL_INTEGRATION_COLS)
      ).map(normalizeLegacyExternalIntegration);

  return updated;
}

export async function deleteExternalIntegration(
  userId: number,
  id: number,
  companyId?: number | null
) {
  const mcReady = isMultiCompanySchemaReady();
  const whereClause =
    mcReady && companyId
      ? and(
          eq(externalIntegrations.id, id),
          eq(externalIntegrations.userId, userId),
          eq(externalIntegrations.companyId, companyId)
        )
      : and(eq(externalIntegrations.id, id), eq(externalIntegrations.userId, userId));

  const [existing] = mcReady
    ? await db.select().from(externalIntegrations).where(whereClause)
    : (
        await db
          .select(LEGACY_EXTERNAL_INTEGRATION_COLS)
          .from(externalIntegrations)
          .where(whereClause)
      ).map(normalizeLegacyExternalIntegration);
  if (
    !existing ||
    existing.category === '__internal_qc__' ||
    existing.category === '__internal_product_meta__'
  ) {
    throw new Error('Integrasi API tidak ditemukan.');
  }
  const [deleted] = mcReady
    ? await db.delete(externalIntegrations).where(whereClause).returning()
    : (
        await db
          .delete(externalIntegrations)
          .where(whereClause)
          .returning(LEGACY_EXTERNAL_INTEGRATION_COLS)
      ).map(normalizeLegacyExternalIntegration);

  if (!deleted) throw new Error('Integrasi API tidak ditemukan.');
  return deleted;
}

export async function testExternalIntegration(
  userId: number,
  id: number,
  companyId?: number | null
) {
  const mcReady = isMultiCompanySchemaReady();
  const whereClause =
    mcReady && companyId
      ? and(
          eq(externalIntegrations.id, id),
          eq(externalIntegrations.userId, userId),
          eq(externalIntegrations.companyId, companyId)
        )
      : and(eq(externalIntegrations.id, id), eq(externalIntegrations.userId, userId));

  const [integration] = mcReady
    ? await db.select().from(externalIntegrations).where(whereClause)
    : (
        await db
          .select(LEGACY_EXTERNAL_INTEGRATION_COLS)
          .from(externalIntegrations)
          .where(whereClause)
      ).map(normalizeLegacyExternalIntegration);

  if (
    !integration ||
    integration.category === '__internal_qc__' ||
    integration.category === '__internal_product_meta__'
  ) {
    throw new Error('Integrasi API tidak ditemukan.');
  }

  const safeUrl = await assertSafeExternalUrl(integration.baseUrl);
  const headers: Record<string, string> = {
    'User-Agent': 'HerbaMaklon-ERP-Webhook/1.0',
    Accept: 'application/json, text/plain, */*',
  };

  if (integration.customHeaderName && integration.customHeaderValue) {
    headers[integration.customHeaderName] = integration.customHeaderValue;
  }

  if (integration.authType !== 'none' && integration.envVarName) {
    const safeVar = validateEnvVarName(integration.envVarName);
    const tokenVal = safeVar ? process.env[safeVar] : undefined;
    if (!tokenVal) {
      const statusMsg = `Secret server "${integration.envVarName}" belum diatur`;
      await db
        .update(externalIntegrations)
        .set({ lastTestStatus: statusMsg, lastTestedAt: new Date() })
        .where(eq(externalIntegrations.id, id));
      return {
        ok: false,
        statusCode: 0,
        statusText: statusMsg,
      };
    }

    if (integration.authType === 'bearer_env') {
      headers.Authorization = `Bearer ${tokenVal}`;
    } else if (integration.authType === 'header_env' && integration.customHeaderName) {
      headers[integration.customHeaderName] = tokenVal;
    }
  }

  let statusCode = 0;
  let statusText = '';
  let ok = false;

  try {
    const init: RequestInit = {
      method: integration.httpMethod,
      headers,
      redirect: 'manual',
      signal: AbortSignal.timeout(5000),
    };

    if (integration.httpMethod !== 'GET') {
      headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify({
        event: 'herbamaklon.ping',
        integrationName: integration.name,
        triggerEvent: integration.triggerEvent,
        timestamp: new Date().toISOString(),
      });
    }

    const res = await fetch(safeUrl.toString(), init);
    statusCode = res.status;
    ok = res.status >= 200 && res.status < 400;
    statusText = `HTTP ${res.status} ${res.statusText || (ok ? 'OK' : 'Error')}`.trim();
  } catch (err: unknown) {
    statusText =
      err instanceof Error ? `Gagal terhubung: ${err.message.slice(0, 60)}` : 'Koneksi gagal';
  }

  await db
    .update(externalIntegrations)
    .set({
      lastTestStatus: statusText,
      lastTestedAt: new Date(),
    })
    .where(whereClause);

  return { ok, statusCode, statusText };
}
