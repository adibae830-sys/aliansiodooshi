import dns from 'node:dns/promises';
import net from 'node:net';
import { and, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  appSettings,
  externalIntegrations,
  users,
  workspaceMembers,
} from './schema.ts';

const ALLOWED_APPS = [
  'sales',
  'invoicing',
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
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a >= 224) return true; // multicast / reserved
    return false;
  }

  if (net.isIPv6(normalized)) {
    if (normalized === '::' || normalized === '::1') return true;
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // ULA
    if (normalized.startsWith('fe80')) return true; // link-local
    if (normalized.startsWith('ff')) return true; // multicast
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
  const [existing] = await db
    .select()
    .from(appSettings)
    .where(eq(appSettings.userId, userId));

  if (existing) {
    return existing;
  }

  await db
    .insert(appSettings)
    .values({ userId })
    .onConflictDoNothing();

  const [row] = await db
    .select()
    .from(appSettings)
    .where(eq(appSettings.userId, userId));

  return row;
}

export async function getSettingsBundle(
  userId: number,
  preloaded?: {
    settingsRow?: typeof appSettings.$inferSelect | null;
    members?: Array<typeof workspaceMembers.$inferSelect>;
    integrations?: Array<typeof externalIntegrations.$inferSelect>;
  }
) {
  const [settings, members, integrations] = await Promise.all([
    preloaded?.settingsRow ? Promise.resolve(preloaded.settingsRow) : ensureDefaultAppSettings(userId),
    preloaded?.members
      ? Promise.resolve(preloaded.members)
      : db
          .select()
          .from(workspaceMembers)
          .where(eq(workspaceMembers.userId, userId))
          .orderBy(desc(workspaceMembers.id)),
    preloaded?.integrations
      ? Promise.resolve(preloaded.integrations)
      : db
          .select()
          .from(externalIntegrations)
          .where(eq(externalIntegrations.userId, userId))
          .orderBy(desc(externalIntegrations.id)),
  ]);

  const sanitizedIntegrations = integrations
    .filter(
      (item) =>
        item.category !== '__internal_qc__' && item.category !== '__internal_product_meta__'
    )
    .map((item) => ({
      ...item,
      envConfigured: Boolean(item.envVarName && process.env[item.envVarName]),
    }));

  // Ensure existing workspaces that still have the 8-app legacy default get 'quality' enabled
  let normalizedSettings = settings;
  if (
    settings &&
    settings.visibleAppsJson ===
      '["sales","invoicing","purchase","inventory","manufacturing","shopfloor","contacts","settings"]'
  ) {
    normalizedSettings = {
      ...settings,
      visibleAppsJson: JSON.stringify([
        'sales',
        'invoicing',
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
  }
) {
  await ensureDefaultAppSettings(userId);

  return await db.transaction(async (tx) => {
    if (input.displayName !== undefined || input.companyName !== undefined) {
      const userPatch: Partial<typeof users.$inferInsert> = {};
      if (input.displayName !== undefined) {
        const cleanName = input.displayName.trim().slice(0, 80);
        if (cleanName) userPatch.displayName = cleanName;
      }
      if (input.companyName !== undefined) {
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

    if (input.companyPhone !== undefined) {
      settingsPatch.companyPhone = input.companyPhone.trim().slice(0, 40) || null;
    }
    if (input.companyEmail !== undefined) {
      settingsPatch.companyEmail = input.companyEmail.trim().slice(0, 100) || null;
    }
    if (input.companyAddress !== undefined) {
      settingsPatch.companyAddress = input.companyAddress.trim().slice(0, 250) || null;
    }
    if (input.bpomFacilityCode !== undefined) {
      settingsPatch.bpomFacilityCode = input.bpomFacilityCode.trim().slice(0, 60) || null;
    }
    if (input.accentColor !== undefined) {
      if (!/^#[0-9A-Fa-f]{6}$/.test(input.accentColor)) {
        throw new Error('Format warna tema tidak valid.');
      }
      settingsPatch.accentColor = input.accentColor;
    }
    if (input.uiDensity !== undefined) {
      if (input.uiDensity !== 'compact' && input.uiDensity !== 'comfortable') {
        throw new Error('Pilihan kepadatan tampilan tidak valid.');
      }
      settingsPatch.uiDensity = input.uiDensity;
    }
    if (input.showSalesSummary !== undefined) {
      settingsPatch.showSalesSummary = Boolean(input.showSalesSummary);
    }
    if (Array.isArray(input.visibleApps)) {
      const filtered = input.visibleApps.filter((a): a is string =>
        (ALLOWED_APPS as readonly string[]).includes(a)
      );
      if (!filtered.includes('settings')) filtered.push('settings');
      settingsPatch.visibleAppsJson = JSON.stringify(Array.from(new Set(filtered)));
    }
    if (input.appLabels && typeof input.appLabels === 'object') {
      const cleanLabels: Record<string, string> = {};
      for (const key of ALLOWED_APPS) {
        const val = input.appLabels[key];
        if (typeof val === 'string' && val.trim()) {
          cleanLabels[key] = val.trim().slice(0, 32);
        }
      }
      settingsPatch.appLabelsJson = JSON.stringify(cleanLabels);
    }
    if (input.defaultTaxRate !== undefined) {
      settingsPatch.defaultTaxRate = Math.min(30, Math.max(0, Math.round(input.defaultTaxRate)));
    }
    if (input.defaultDpPercent !== undefined) {
      settingsPatch.defaultDpPercent = Math.min(
        100,
        Math.max(0, Math.round(input.defaultDpPercent))
      );
    }
    if (input.defaultLeadDays !== undefined) {
      settingsPatch.defaultLeadDays = Math.min(
        180,
        Math.max(1, Math.round(input.defaultLeadDays))
      );
    }
    if (input.autoTriggerMto !== undefined) {
      settingsPatch.autoTriggerMto = Boolean(input.autoTriggerMto);
    }
    if (input.invoiceFooterNote !== undefined) {
      settingsPatch.invoiceFooterNote = input.invoiceFooterNote.trim().slice(0, 300) || null;
    }

    const [updated] = await tx
      .update(appSettings)
      .set(settingsPatch)
      .where(eq(appSettings.userId, userId))
      .returning();

    return updated;
  });
}

export async function createWorkspaceMember(
  userId: number,
  input: {
    fullName: string;
    email: string;
    role: string;
    department: string;
    allowedModules?: string[];
  }
) {
  const validRoles = ['admin', 'sales', 'manufacturing', 'warehouse', 'accounting'];
  if (!validRoles.includes(input.role)) {
    throw new Error('Role pengguna tidak valid.');
  }
  const email = input.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Format email pengguna tidak valid.');
  }

  const modules = Array.isArray(input.allowedModules)
    ? input.allowedModules.filter((m) => (ALLOWED_APPS as readonly string[]).includes(m))
    : ['sales', 'manufacturing', 'shopfloor', 'inventory', 'purchase', 'invoicing', 'contacts'];

  const [member] = await db
    .insert(workspaceMembers)
    .values({
      userId,
      fullName: input.fullName.trim().slice(0, 80),
      email,
      role: input.role,
      department: (input.department || 'Umum').trim().slice(0, 60),
      isActive: true,
      allowedModulesJson: JSON.stringify(modules),
    })
    .returning();

  return member;
}

export async function toggleWorkspaceMember(userId: number, memberId: number) {
  const [existing] = await db
    .select()
    .from(workspaceMembers)
    .where(and(eq(workspaceMembers.id, memberId), eq(workspaceMembers.userId, userId)));

  if (!existing) throw new Error('Akun pengguna tidak ditemukan.');

  const [updated] = await db
    .update(workspaceMembers)
    .set({ isActive: !existing.isActive })
    .where(and(eq(workspaceMembers.id, memberId), eq(workspaceMembers.userId, userId)))
    .returning();

  return updated;
}

export async function deleteWorkspaceMember(userId: number, memberId: number) {
  const [deleted] = await db
    .delete(workspaceMembers)
    .where(and(eq(workspaceMembers.id, memberId), eq(workspaceMembers.userId, userId)))
    .returning();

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
  }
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

  const [created] = await db
    .insert(externalIntegrations)
    .values({
      userId,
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
    })
    .returning();

  return created;
}

export async function toggleExternalIntegration(userId: number, id: number) {
  const [existing] = await db
    .select()
    .from(externalIntegrations)
    .where(and(eq(externalIntegrations.id, id), eq(externalIntegrations.userId, userId)));

  if (
    !existing ||
    existing.category === '__internal_qc__' ||
    existing.category === '__internal_product_meta__'
  ) {
    throw new Error('Integrasi API tidak ditemukan.');
  }

  const [updated] = await db
    .update(externalIntegrations)
    .set({ isActive: !existing.isActive })
    .where(and(eq(externalIntegrations.id, id), eq(externalIntegrations.userId, userId)))
    .returning();

  return updated;
}

export async function deleteExternalIntegration(userId: number, id: number) {
  const [existing] = await db
    .select()
    .from(externalIntegrations)
    .where(and(eq(externalIntegrations.id, id), eq(externalIntegrations.userId, userId)));
  if (
    !existing ||
    existing.category === '__internal_qc__' ||
    existing.category === '__internal_product_meta__'
  ) {
    throw new Error('Integrasi API tidak ditemukan.');
  }
  const [deleted] = await db
    .delete(externalIntegrations)
    .where(and(eq(externalIntegrations.id, id), eq(externalIntegrations.userId, userId)))
    .returning();

  if (!deleted) throw new Error('Integrasi API tidak ditemukan.');
  return deleted;
}

export async function testExternalIntegration(userId: number, id: number) {
  const [integration] = await db
    .select()
    .from(externalIntegrations)
    .where(and(eq(externalIntegrations.id, id), eq(externalIntegrations.userId, userId)));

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
    .where(and(eq(externalIntegrations.id, id), eq(externalIntegrations.userId, userId)));

  return { ok, statusCode, statusText };
}
