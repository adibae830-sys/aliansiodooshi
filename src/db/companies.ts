import { and, asc, eq, isNull, ne, or, sql } from 'drizzle-orm';
import { db, pool } from './index.ts';
import {
  auditLogs,
  companies,
  companySequences,
  companySettings,
  userCompanies,
  userSessions,
  users,
} from './schema.ts';
import {
  ensureMultiCompanyBaselineData,
  invalidateCompanyBaselineCache,
  isMultiCompanySchemaReady,
} from './bootstrap.ts';
import { ALL_ERP_MODULES, AuthFlowError, hashSessionToken, parseAllowedModules, PublicDbUser } from './users.ts';
import {
  invalidateAllCompanyContextCaches,
  invalidateSessionCacheByTokenHash,
  invalidateSessionCacheByUserId,
  invalidateUserCompaniesCache,
  userCompaniesCache,
  workspaceCompaniesCache,
} from './cache.ts';
import { ensureCompanyAccountingDefaults } from './coa.ts';

export interface CompanyAccessInfo {
  id: number;
  code: string;
  legalName: string;
  shortName: string;
  companyRole: 'manufacturer_maklon' | 'trading' | string;
  npwp: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  bpomFacilityCode: string | null;
  logoUrl: string | null;
  isActive: boolean;
  role: string;
  department: string;
  approvalLevel: number;
  allowedModules: string[];
  allowedActions: Record<string, string[]>;
  canCrossCompanyFinance: boolean;
  isDefault: boolean;
}

export interface CompanyMatrixRow {
  id: number;
  userId: number;
  companyId: number;
  companyCode: string;
  companyShortName: string;
  role: string;
  department: string;
  approvalLevel: number;
  allowedModules: string[];
  allowedActions: Record<string, string[]>;
  canCrossCompanyFinance: boolean;
  isDefault: boolean;
  isActive: boolean;
}

function parseAllowedActions(raw: string | null | undefined): Record<string, string[]> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (Array.isArray(v)) {
        out[k] = v.filter((item): item is string => typeof item === 'string');
      }
    }
    return out;
  } catch {
    return {};
  }
}

export const MODULE_ACTION_CATALOG: Record<
  string,
  Array<{ key: string; label: string }>
> = {
  dashboard: [
    { key: 'view', label: 'Lihat Dashboard' },
  ],
  sales: [
    { key: 'view', label: 'Lihat SO & Penawaran' },
    { key: 'create', label: 'Buat SO / Duplikat' },
    { key: 'edit', label: 'Edit SO Draft' },
    { key: 'confirm', label: 'Konfirmasi SO' },
    { key: 'lock_unlock', label: 'Kunci / Buka Kunci SO' },
    { key: 'create_di', label: 'Buat Delivery Instruction' },
    { key: 'create_do', label: 'Buat Surat Jalan' },
    { key: 'validate_do', label: 'Validasi Customer DO' },
    { key: 'create_draft_invoice', label: 'Buat Draft Faktur' },
    { key: 'cancel', label: 'Batalkan / Hapus Draft SO' },
  ],
  purchase: [
    { key: 'view', label: 'Lihat PR & PO' },
    { key: 'create_pr', label: 'Buat Purchase Request' },
    { key: 'approve_pr', label: 'Approve Purchase Request' },
    { key: 'consolidate_pr', label: 'Konsolidasi PR ke PO' },
    { key: 'create_po', label: 'Buat RFQ / PO Vendor' },
    { key: 'edit_po', label: 'Edit Draft PO' },
    { key: 'confirm_po', label: 'Konfirmasi Order PO' },
    { key: 'receive', label: 'Terima Barang PO (Gudang)' },
    { key: 'manage_return', label: 'Kelola Retur Vendor' },
    { key: 'cancel', label: 'Batalkan PO' },
  ],
  inventory: [
    { key: 'view', label: 'Lihat Stok & Lot' },
    { key: 'receive', label: 'Terima Barang / Bahan Klien' },
    { key: 'qc_quarantine_move', label: 'Pindah Status Karantina QC' },
    { key: 'pick_component', label: 'Picking Komponen MO' },
    { key: 'receive_fg', label: 'Terima Hasil Jadi (FG)' },
    { key: 'validate_do', label: 'Validasi Internal DO Gudang' },
    { key: 'adjust_stock', label: 'Penyesuaian / Opname Stok' },
  ],
  manufacturing: [
    { key: 'view', label: 'Lihat Manufacturing Order' },
    { key: 'create_mo', label: 'Buat MO & Formula BoM' },
    { key: 'produce', label: 'Jalankan Produksi / Stage' },
    { key: 'complete_output', label: 'Catat Output Aktual' },
    { key: 'validate_mo', label: 'Validasi Selesai MO (Leader)' },
    { key: 'cancel_mo', label: 'Batalkan MO' },
  ],
  quality: [
    { key: 'view', label: 'Lihat QC & CPOBAB' },
    { key: 'inspect_incoming', label: 'Inspeksi Bahan Datang' },
    { key: 'inspect_ipc', label: 'Inspeksi IPC Produksi' },
    { key: 'decide', label: 'Putuskan Release / Reject Lot' },
    { key: 'manage_alerts', label: 'Kelola Quality Alert' },
    { key: 'manage_config', label: 'Kelola Control Point & Konfigurasi' },
  ],
  shopfloor: [
    { key: 'view', label: 'Lihat Shop Floor' },
    { key: 'produce', label: 'Input Progres Operator' },
  ],
  expenses: [
    { key: 'view_own', label: 'Lihat Biaya Saya' },
    { key: 'create', label: 'Buat Klaim Biaya' },
    { key: 'create_report', label: 'Buat Laporan Biaya' },
    { key: 'submit', label: 'Ajukan Biaya' },
    { key: 'approve_team', label: 'Setujui Biaya Tim' },
    { key: 'approve_all', label: 'Setujui Semua Biaya' },
    { key: 'post', label: 'Posting Jurnal Biaya' },
    { key: 'pay', label: 'Bayar / Reimburse Biaya' },
    { key: 'configure', label: 'Konfigurasi & Kategori Biaya' },
  ],
  repair: [
    { key: 'view', label: 'Lihat Repair Order' },
    { key: 'create', label: 'Buat Repair Order' },
    { key: 'confirm', label: 'Konfirmasi Repair Order' },
    { key: 'start', label: 'Mulai Perbaikan (Start)' },
    { key: 'end', label: 'Selesaikan Perbaikan (End)' },
    { key: 'cancel', label: 'Batalkan Repair Order' },
    { key: 'create_quotation', label: 'Buat Quotation dari RO' },
    { key: 'configure', label: 'Konfigurasi Pengaturan Repair' },
  ],
  invoicing: [
    { key: 'view', label: 'Lihat Invoice, Bill & Jurnal' },
    { key: 'create_draft', label: 'Buat Draft Invoice / Bill' },
    { key: 'post_invoice', label: 'Post Invoice / Vendor Bill' },
    { key: 'register_payment', label: 'Catat Pembayaran / Lunas' },
    { key: 'manage_coa', label: 'Kelola Bagan Akun (COA)' },
    { key: 'close_period', label: 'Tutup Periode Fiskal' },
  ],
  contacts: [
    { key: 'view', label: 'Lihat Mitra & Kontak' },
    { key: 'create', label: 'Tambah Mitra Baru' },
    { key: 'edit', label: 'Edit Data Mitra' },
  ],
  settings: [
    { key: 'view', label: 'Lihat Pengaturan' },
    { key: 'edit', label: 'Ubah Konfigurasi Perusahaan' },
    { key: 'manage_companies', label: 'Kelola Badan Hukum' },
    { key: 'manage_users', label: 'Kelola User & Matriks Akses' },
    { key: 'import_data', label: 'Impor & Batalkan Batch Data' },
  ],
};

export function defaultModulesForRoleByCompany(role: string, companyRole?: string): string[] {
  const isTrading = companyRole === 'trading';
  let mods: string[];
  switch (role) {
    case 'admin':
      mods = [...ALL_ERP_MODULES];
      break;
    case 'sales':
      mods = ['sales', 'contacts', 'inventory', 'invoicing', 'expenses', 'repair'];
      break;
    case 'purchasing':
      mods = ['purchase', 'inventory', 'contacts', 'expenses'];
      break;
    case 'manufacturing':
      mods = ['manufacturing', 'shopfloor', 'quality', 'inventory', 'purchase', 'expenses', 'repair'];
      break;
    case 'production_leader':
      mods = ['manufacturing', 'shopfloor', 'quality', 'inventory', 'purchase', 'expenses', 'repair'];
      break;
    case 'warehouse':
      mods = ['inventory', 'purchase', 'contacts', 'expenses', 'repair'];
      break;
    case 'qc':
      mods = ['quality', 'inventory', 'manufacturing', 'expenses', 'repair'];
      break;
    case 'accounting':
      mods = ['invoicing', 'contacts', 'sales', 'purchase', 'expenses', 'repair'];
      break;
    default:
      mods = ['sales', 'inventory', 'contacts', 'expenses', 'repair'];
      break;
  }
  return isTrading
    ? mods.filter((m) => !['manufacturing', 'quality', 'shopfloor'].includes(m))
    : mods;
}

export function defaultActionsForRole(
  role: string,
  companyRole?: string
): Record<string, string[]> {
  const isTrading = companyRole === 'trading';
  switch (role) {
    case 'admin':
      return {
        sales: [
          'view',
          'create',
          'edit',
          'confirm',
          'lock_unlock',
          'create_di',
          'create_do',
          'validate_do',
          'create_draft_invoice',
          'cancel',
        ],
        purchase: [
          'view',
          'create_pr',
          'approve_pr',
          'consolidate_pr',
          'create_po',
          'edit_po',
          'confirm_po',
          'receive',
          'manage_return',
          'cancel',
        ],
        inventory: isTrading
          ? ['view']
          : [
              'view',
              'receive',
              'qc_quarantine_move',
              'pick_component',
              'receive_fg',
              'validate_do',
              'adjust_stock',
            ],
        ...(isTrading
          ? {}
          : {
              manufacturing: [
                'view',
                'create_mo',
                'produce',
                'complete_output',
                'validate_mo',
                'cancel_mo',
              ],
              quality: [
                'view',
                'inspect_incoming',
                'inspect_ipc',
                'decide',
                'manage_alerts',
                'manage_config',
              ],
              shopfloor: ['view', 'produce'],
            }),
        invoicing: [
          'view',
          'create_draft',
          'post_invoice',
          'register_payment',
          'manage_coa',
          'close_period',
        ],
        expenses: [
          'view_own',
          'create',
          'create_report',
          'submit',
          'approve_team',
          'approve_all',
          'post',
          'pay',
          'configure',
        ],
        repair: isTrading
          ? ['view', 'create', 'cancel', 'create_quotation', 'configure']
          : [
              'view',
              'create',
              'confirm',
              'start',
              'end',
              'cancel',
              'create_quotation',
              'configure',
            ],
        contacts: ['view', 'create', 'edit'],
        settings: ['view', 'edit', 'manage_companies', 'manage_users', 'import_data'],
      };
    case 'sales':
      return {
        sales: isTrading
          ? [
              'view',
              'create',
              'edit',
              'confirm',
              'lock_unlock',
              'create_di',
              'create_do',
              'validate_do',
              'create_draft_invoice',
              'cancel',
            ]
          : [
              'view',
              'create',
              'edit',
              'confirm',
              'lock_unlock',
              'create_di',
              'create_draft_invoice',
              'cancel',
            ],
        contacts: ['view', 'create', 'edit'],
        inventory: ['view'],
        invoicing: ['view'],
        expenses: ['view_own', 'create', 'create_report', 'submit'],
        repair: ['view', 'create'],
      };
    case 'purchasing':
      return {
        purchase: [
          'view',
          'create_pr',
          'approve_pr',
          'consolidate_pr',
          'create_po',
          'edit_po',
          'confirm_po',
          'manage_return',
          'cancel',
        ],
        inventory: ['view'],
        contacts: ['view', 'create', 'edit'],
        expenses: ['view_own', 'create', 'create_report', 'submit'],
      };
    case 'warehouse':
      return isTrading
        ? {
            inventory: ['view'],
            purchase: ['view'],
            contacts: ['view'],
            expenses: ['view_own', 'create', 'create_report', 'submit'],
            repair: ['view', 'create'],
          }
        : {
            inventory: [
              'view',
              'receive',
              'qc_quarantine_move',
              'pick_component',
              'receive_fg',
              'validate_do',
              'adjust_stock',
            ],
            purchase: ['view', 'create_pr', 'consolidate_pr', 'create_po', 'receive'],
            contacts: ['view'],
            expenses: ['view_own', 'create', 'create_report', 'submit'],
            repair: ['view', 'confirm', 'start'],
          };
    case 'manufacturing':
      return isTrading
        ? {
            expenses: ['view_own', 'create', 'create_report', 'submit'],
          }
        : {
            manufacturing: ['view', 'create_mo', 'produce', 'complete_output'],
            quality: ['view', 'inspect_ipc'],
            shopfloor: ['view', 'produce'],
            purchase: ['view', 'create_pr'],
            inventory: ['view', 'pick_component'],
            expenses: ['view_own', 'create', 'create_report', 'submit'],
            repair: ['view', 'confirm', 'start'],
          };
    case 'production_leader':
      return isTrading
        ? {
            expenses: ['view_own', 'create', 'create_report', 'submit', 'approve_team'],
          }
        : {
            manufacturing: [
              'view',
              'create_mo',
              'produce',
              'complete_output',
              'validate_mo',
              'cancel_mo',
            ],
            quality: ['view', 'inspect_ipc'],
            shopfloor: ['view', 'produce'],
            purchase: ['view', 'create_pr'],
            inventory: ['view', 'pick_component', 'receive_fg'],
            expenses: ['view_own', 'create', 'create_report', 'submit', 'approve_team'],
            repair: ['view', 'end', 'cancel', 'configure'],
          };
    case 'qc':
      return isTrading
        ? {
            expenses: ['view_own', 'create', 'create_report', 'submit'],
          }
        : {
            quality: [
              'view',
              'inspect_incoming',
              'inspect_ipc',
              'decide',
              'manage_alerts',
              'manage_config',
            ],
            inventory: ['view', 'qc_quarantine_move'],
            manufacturing: ['view'],
            expenses: ['view_own', 'create', 'create_report', 'submit'],
            repair: ['view'],
          };
    case 'accounting':
      return {
        invoicing: [
          'view',
          'create_draft',
          'post_invoice',
          'register_payment',
          'manage_coa',
          'close_period',
        ],
        expenses: ['view_own', 'create', 'create_report', 'submit', 'approve_all', 'post', 'pay'],
        repair: ['view', 'create_quotation'],
        contacts: ['view', 'create', 'edit'],
        sales: ['view'],
        purchase: ['view'],
      };
    default:
      return {
        sales: ['view'],
        inventory: ['view'],
        contacts: ['view'],
        expenses: ['view_own', 'create', 'create_report', 'submit'],
        repair: ['view', 'create'],
      };
  }
}

export async function listUserCompaniesForUser(
  user: PublicDbUser
): Promise<CompanyAccessInfo[]> {
  if (!isMultiCompanySchemaReady()) {
    return [
      {
        id: 1,
        code: 'SHI',
        legalName: user.companyName || 'PT Sentra Herbal Internasional',
        shortName: 'PT SHI',
        companyRole: 'manufacturer_maklon',
        npwp: null,
        phone: null,
        email: null,
        address: null,
        bpomFacilityCode: 'CPOBAB-ID-2026',
        logoUrl: '/assets/aistudio/Logo_SHI_png_2ef5be9e.png',
        isActive: true,
        role: user.role,
        department: user.department,
        approvalLevel: user.role === 'admin' ? 9 : 1,
        allowedModules: user.allowedModules,
        allowedActions: defaultActionsForRole(user.role),
        canCrossCompanyFinance: user.role === 'admin',
        isDefault: true,
      },
    ];
  }

  const workspaceOwnerId = user.workspaceOwnerId ?? user.id;
  const cacheKey = `${user.id}:${workspaceOwnerId}`;
  const cached = userCompaniesCache.get(cacheKey);
  if (cached) {
    return (cached as CompanyAccessInfo[]).map((c) => ({ ...c }));
  }

  const fetchUserCompanies = () =>
    db
      .select({
        company: companies,
        access: userCompanies,
      })
      .from(userCompanies)
      .innerJoin(companies, eq(userCompanies.companyId, companies.id))
      .where(
        and(
          eq(userCompanies.userId, user.id),
          eq(userCompanies.isActive, true),
          eq(companies.isActive, true)
        )
      )
      .orderBy(asc(companies.id));

  let rows = await fetchUserCompanies();
  if (rows.length === 0) {
    await ensureMultiCompanyBaselineData(workspaceOwnerId);
    rows = await fetchUserCompanies();
  }

  const mapped = rows.map(({ company, access }) => {
    const parsedActions = parseAllowedActions(access.allowedActionsJson);
    const effectiveActions =
      Object.keys(parsedActions).length > 0
        ? parsedActions
        : defaultActionsForRole(access.role, company.companyRole);

    const parsedMods = parseAllowedModules(access.allowedModulesJson, access.role);
    const safeModules =
      company.companyRole === 'trading'
        ? parsedMods.filter((m) => !['manufacturing', 'quality', 'shopfloor'].includes(m))
        : parsedMods;

    return {
      id: company.id,
      code: company.code,
      legalName: company.legalName,
      shortName: company.shortName,
      companyRole: company.companyRole,
      npwp: company.npwp ?? null,
      phone: company.phone ?? null,
      email: company.email ?? null,
      address: company.address ?? null,
      bpomFacilityCode: company.bpomFacilityCode ?? null,
      logoUrl: company.logoUrl ?? null,
      isActive: company.isActive,
      role: access.role,
      department: access.department,
      approvalLevel: access.approvalLevel,
      allowedModules: safeModules,
      allowedActions: effectiveActions,
      canCrossCompanyFinance: access.canCrossCompanyFinance,
      isDefault: access.isDefault,
    };
  });

  userCompaniesCache.set(cacheKey, mapped, 20000);
  return mapped.map((c) => ({ ...c }));
}

export async function resolveActiveCompanyContext(
  user: PublicDbUser,
  requestedCompanyId?: number | null,
  sessionActiveCompanyId?: number | null,
  preloadedCompanies?: CompanyAccessInfo[]
): Promise<{
  companies: CompanyAccessInfo[];
  activeCompany: CompanyAccessInfo | null;
  allowedCompanyIds: number[];
}> {
  const userCompanyList =
    preloadedCompanies && preloadedCompanies.length > 0
      ? preloadedCompanies
      : await listUserCompaniesForUser(user);
  const allowedCompanyIds = userCompanyList.map((c) => c.id);

  if (requestedCompanyId !== undefined && requestedCompanyId !== null) {
    const matched = userCompanyList.find((c) => c.id === requestedCompanyId);
    if (!matched) {
      throw new AuthFlowError(
        'COMPANY_ACCESS_DENIED',
        403,
        'Anda tidak memiliki akses ke perusahaan yang dipilih pada akun ini.'
      );
    }
    return {
      companies: userCompanyList,
      activeCompany: matched,
      allowedCompanyIds,
    };
  }

  const fromSession = sessionActiveCompanyId
    ? userCompanyList.find((c) => c.id === sessionActiveCompanyId)
    : undefined;
  const fromDefault = userCompanyList.find((c) => c.isDefault);
  const activeCompany = fromSession || fromDefault || userCompanyList[0] || null;

  return {
    companies: userCompanyList,
    activeCompany,
    allowedCompanyIds,
  };
}

export async function switchUserActiveCompany(
  sessionToken: string,
  user: PublicDbUser,
  targetCompanyId: number,
  preloadedCompanies?: CompanyAccessInfo[]
): Promise<{ activeCompany: CompanyAccessInfo; companies: CompanyAccessInfo[] }> {
  if (!isMultiCompanySchemaReady()) {
    throw new AuthFlowError(
      'MULTI_COMPANY_NOT_MIGRATED',
      400,
      'Migrasi Multi-Company V2 belum diterapkan di database.'
    );
  }

  const resolved = await resolveActiveCompanyContext(
    user,
    targetCompanyId,
    null,
    preloadedCompanies
  );
  if (!resolved.activeCompany) {
    throw new AuthFlowError(
      'COMPANY_ACCESS_DENIED',
      403,
      'Perusahaan tidak ditemukan atau Anda tidak memiliki akses.'
    );
  }

  const tokenHash = hashSessionToken(sessionToken);
  await db
    .update(userSessions)
    .set({ activeCompanyId: resolved.activeCompany.id })
    .where(eq(userSessions.tokenHash, tokenHash));

  invalidateSessionCacheByTokenHash(tokenHash);

  await writeAuditLog(db, {
    companyId: resolved.activeCompany.id,
    userId: user.id,
    action: 'switch_company',
    entityType: 'company',
    entityId: resolved.activeCompany.id,
    summary: `Berpindah Company Context ke ${resolved.activeCompany.legalName} (${resolved.activeCompany.code})`,
    beforeJson: JSON.stringify({
      previousCompanyId: user.sessionActiveCompanyId ?? user.activeCompanyId ?? null,
    }),
    afterJson: JSON.stringify({
      companyId: resolved.activeCompany.id,
      code: resolved.activeCompany.code,
      legalName: resolved.activeCompany.legalName,
      companyRole: resolved.activeCompany.companyRole,
      role: resolved.activeCompany.role,
    }),
  });

  return {
    activeCompany: resolved.activeCompany,
    companies: resolved.companies,
  };
}

export async function listWorkspaceCompanies(workspaceOwnerId: number) {
  if (!isMultiCompanySchemaReady()) return [];
  const cacheKey = String(workspaceOwnerId);
  const cached = workspaceCompaniesCache.get(cacheKey);
  if (cached) {
    return cached as Array<typeof companies.$inferSelect>;
  }

  const fetchWorkspaceCompanies = () =>
    db
      .select()
      .from(companies)
      .where(
        or(
          eq(companies.workspaceOwnerId, workspaceOwnerId),
          isNull(companies.workspaceOwnerId)
        )
      )
      .orderBy(asc(companies.id));

  let rows = await fetchWorkspaceCompanies();
  if (rows.length < 2 || !rows.some((c) => c.code === 'SHI')) {
    await ensureMultiCompanyBaselineData(workspaceOwnerId);
    rows = await fetchWorkspaceCompanies();
  }

  workspaceCompaniesCache.set(cacheKey, rows, 30000);
  return rows;
}

function normalizeCompanyCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 12);
}

function sanitizeLogoUrl(raw?: string | null): string | null {
  if (raw === undefined || raw === null) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('//') || trimmed.length > 500) {
      throw new AuthFlowError('INVALID_LOGO_URL', 400, 'Path logo lokal tidak valid.');
    }
    return trimmed;
  }

  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    if (trimmed.length > 200_000) {
      throw new AuthFlowError('INVALID_LOGO_URL', 400, 'Ukuran data gambar logo terlalu besar (maks 200KB).');
    }
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new Error('bad protocol');
    }
    if (trimmed.length > 500) {
      throw new AuthFlowError('INVALID_LOGO_URL', 400, 'URL logo maksimal 500 karakter.');
    }
    return trimmed;
  } catch (err) {
    if (err instanceof AuthFlowError) throw err;
    throw new AuthFlowError(
      'INVALID_LOGO_URL',
      400,
      'Format Logo URL tidak valid. Gunakan path lokal (/assets/...), URL https://, atau data URI gambar PNG/JPG.'
    );
  }
}

export async function updateCompanyProfile(
  adminUser: PublicDbUser,
  companyId: number,
  input: {
    code?: string;
    legalName?: string;
    shortName?: string;
    companyRole?: string;
    npwp?: string | null;
    phone?: string | null;
    email?: string | null;
    address?: string | null;
    bpomFacilityCode?: string | null;
    logoUrl?: string | null;
    isActive?: boolean;
  }
) {
  if (!isMultiCompanySchemaReady()) {
    throw new AuthFlowError(
      'MULTI_COMPANY_NOT_MIGRATED',
      400,
      'Tabel companies belum tersedia di database.'
    );
  }

  const workspaceOwnerId = adminUser.workspaceOwnerId ?? adminUser.id;
  const [existing] = await db
    .select()
    .from(companies)
    .where(
      and(
        eq(companies.id, companyId),
        or(
          eq(companies.workspaceOwnerId, workspaceOwnerId),
          isNull(companies.workspaceOwnerId)
        )
      )
    )
    .limit(1);

  if (!existing) {
    throw new AuthFlowError('COMPANY_NOT_FOUND', 404, 'Data perusahaan tidak ditemukan.');
  }

  const patch: Partial<typeof companies.$inferInsert> = {
    updatedAt: new Date(),
  };

  if (input.code !== undefined) {
    const cleanCode = normalizeCompanyCode(String(input.code));
    if (cleanCode.length < 2) {
      throw new AuthFlowError(
        'INVALID_COMPANY_CODE',
        400,
        'Kode perusahaan minimal 2 karakter (huruf/angka, contoh: SHI, HCS, BBA).'
      );
    }
    if (cleanCode !== existing.code) {
      const [dup] = await db
        .select({ id: companies.id })
        .from(companies)
        .where(
          and(
            ne(companies.id, companyId),
            eq(companies.code, cleanCode),
            or(
              eq(companies.workspaceOwnerId, workspaceOwnerId),
              isNull(companies.workspaceOwnerId)
            )
          )
        )
        .limit(1);
      if (dup) {
        throw new AuthFlowError(
          'DUPLICATE_COMPANY_CODE',
          400,
          `Kode perusahaan "${cleanCode}" sudah digunakan oleh entitas lain.`
        );
      }
      patch.code = cleanCode;
    }
  }

  if (input.companyRole !== undefined) {
    if (input.companyRole !== 'manufacturer_maklon' && input.companyRole !== 'trading') {
      throw new AuthFlowError(
        'INVALID_COMPANY_ROLE',
        400,
        'Peran perusahaan harus manufacturer_maklon atau trading.'
      );
    }
    patch.companyRole = input.companyRole;
  }

  if (input.legalName !== undefined) {
    const clean = input.legalName.trim().slice(0, 140);
    if (!clean) throw new AuthFlowError('INVALID_LEGAL_NAME', 400, 'Nama badan hukum wajib diisi.');
    patch.legalName = clean;
  }
  if (input.shortName !== undefined) {
    const clean = input.shortName.trim().slice(0, 60);
    if (clean) patch.shortName = clean;
  }
  if (input.npwp !== undefined) patch.npwp = input.npwp?.trim().slice(0, 40) || null;
  if (input.phone !== undefined) patch.phone = input.phone?.trim().slice(0, 40) || null;
  if (input.email !== undefined) patch.email = input.email?.trim().slice(0, 100) || null;
  if (input.address !== undefined) patch.address = input.address?.trim().slice(0, 250) || null;
  if (input.bpomFacilityCode !== undefined) {
    patch.bpomFacilityCode = input.bpomFacilityCode?.trim().slice(0, 60) || null;
  }
  if (input.logoUrl !== undefined) {
    patch.logoUrl = sanitizeLogoUrl(input.logoUrl);
  }
  if (input.isActive !== undefined) {
    patch.isActive = Boolean(input.isActive);
  }

  const [updated] = await db
    .update(companies)
    .set(patch)
    .where(eq(companies.id, companyId))
    .returning();

  invalidateAllCompanyContextCaches(workspaceOwnerId);

  await writeAuditLog(db, {
    companyId: updated.id,
    userId: adminUser.id,
    action: 'update_company',
    entityType: 'company',
    entityId: updated.id,
    summary: `Memperbarui profil perusahaan ${updated.code}: ${updated.legalName}`,
    beforeJson: JSON.stringify(existing),
    afterJson: JSON.stringify(updated),
  });

  return updated;
}

export async function assertWorkspaceCompanyAccess(
  adminUser: PublicDbUser,
  companyId: number
) {
  if (!isMultiCompanySchemaReady()) {
    throw new AuthFlowError(
      'MULTI_COMPANY_NOT_MIGRATED',
      400,
      'Tabel companies belum tersedia di database.'
    );
  }

  const workspaceOwnerId = adminUser.workspaceOwnerId ?? adminUser.id;
  const [existing] = await db
    .select()
    .from(companies)
    .where(
      and(
        eq(companies.id, companyId),
        or(
          eq(companies.workspaceOwnerId, workspaceOwnerId),
          isNull(companies.workspaceOwnerId)
        )
      )
    )
    .limit(1);

  if (!existing) {
    throw new AuthFlowError('COMPANY_NOT_FOUND', 404, 'Data perusahaan tidak ditemukan.');
  }

  return { existing, workspaceOwnerId };
}

export async function updateCompanyLogoUrl(
  adminUser: PublicDbUser,
  companyId: number,
  logoUrl: string | null
) {
  const { existing, workspaceOwnerId } = await assertWorkspaceCompanyAccess(adminUser, companyId);
  const cleanLogoUrl = sanitizeLogoUrl(logoUrl);

  const [updated] = await db
    .update(companies)
    .set({
      logoUrl: cleanLogoUrl,
      updatedAt: new Date(),
    })
    .where(eq(companies.id, companyId))
    .returning();

  invalidateAllCompanyContextCaches(workspaceOwnerId);

  await writeAuditLog(db, {
    companyId: updated.id,
    userId: adminUser.id,
    action: cleanLogoUrl ? 'upload_company_logo' : 'clear_company_logo',
    entityType: 'company',
    entityId: updated.id,
    summary: cleanLogoUrl
      ? `Mengunggah logo perusahaan ${updated.code}`
      : `Menghapus logo kustom perusahaan ${updated.code}`,
    beforeJson: JSON.stringify({ logoUrl: existing.logoUrl }),
    afterJson: JSON.stringify({ logoUrl: updated.logoUrl }),
  });

  return updated;
}

export async function createWorkspaceCompany(
  adminUser: PublicDbUser,
  input: {
    code: string;
    legalName: string;
    shortName?: string;
    companyRole?: string;
    npwp?: string | null;
    phone?: string | null;
    email?: string | null;
    address?: string | null;
    bpomFacilityCode?: string | null;
    logoUrl?: string | null;
  }
) {
  if (!isMultiCompanySchemaReady()) {
    throw new AuthFlowError(
      'MULTI_COMPANY_NOT_MIGRATED',
      400,
      'Skema Multi-Company V2 belum tersedia di database.'
    );
  }

  const workspaceOwnerId = adminUser.workspaceOwnerId ?? adminUser.id;
  const cleanCode = normalizeCompanyCode(String(input.code || ''));
  if (cleanCode.length < 2) {
    throw new AuthFlowError(
      'INVALID_COMPANY_CODE',
      400,
      'Kode perusahaan minimal 2 karakter (contoh: HCS, BBA, TRD2).'
    );
  }

  const cleanLegalName = String(input.legalName || '').trim().slice(0, 140);
  if (!cleanLegalName) {
    throw new AuthFlowError('INVALID_LEGAL_NAME', 400, 'Nama badan hukum resmi wajib diisi.');
  }

  const cleanShortName = (String(input.shortName || '').trim() || cleanCode).slice(0, 60);
  const companyRole =
    input.companyRole === 'manufacturer_maklon' ? 'manufacturer_maklon' : 'trading';

  const [duplicate] = await db
    .select({ id: companies.id })
    .from(companies)
    .where(
      and(
        eq(companies.code, cleanCode),
        or(
          eq(companies.workspaceOwnerId, workspaceOwnerId),
          isNull(companies.workspaceOwnerId)
        )
      )
    )
    .limit(1);

  if (duplicate) {
    throw new AuthFlowError(
      'DUPLICATE_COMPANY_CODE',
      400,
      `Kode perusahaan "${cleanCode}" sudah terdaftar. Gunakan kode unik lain.`
    );
  }

  const year = new Date().getFullYear();
  const isTrading = companyRole === 'trading';
  const cleanLogoUrl = sanitizeLogoUrl(input.logoUrl);

  const created = await db.transaction(async (tx) => {
    const [co] = await tx
      .insert(companies)
      .values({
        workspaceOwnerId,
        code: cleanCode,
        legalName: cleanLegalName,
        shortName: cleanShortName,
        companyRole,
        npwp: input.npwp?.trim().slice(0, 40) || null,
        phone: input.phone?.trim().slice(0, 40) || null,
        email: input.email?.trim().slice(0, 100) || null,
        address: input.address?.trim().slice(0, 250) || null,
        bpomFacilityCode: isTrading
          ? null
          : input.bpomFacilityCode?.trim().slice(0, 60) || 'CPOBAB-ID-2026',
        logoUrl: cleanLogoUrl,
        isActive: true,
      })
      .returning();

    await tx.insert(companySettings).values({
      companyId: co.id,
      accentColor: isTrading ? '#017E84' : '#2E7D32',
      visibleAppsJson: isTrading
        ? '["dashboard","sales","invoicing","expenses","purchase","inventory","contacts","settings"]'
        : '["dashboard","sales","invoicing","expenses","purchase","inventory","manufacturing","quality","shopfloor","contacts","settings"]',
    });

    const docTypes = isTrading
      ? ['SO', 'PO', 'DO_CUST', 'INV', 'BILL', 'PAY', 'JRN']
      : [
          'SO',
          'PR',
          'PO',
          'GR',
          'SORT',
          'REJ',
          'RET',
          'MO',
          'PICK',
          'DI',
          'DO_INT',
          'INV',
          'BILL',
          'PAY',
          'JRN',
          'FGT',
          'QC',
        ];

    await tx.insert(companySequences).values(
      docTypes.map((docType) => ({
        companyId: co.id,
        docType,
        prefix:
          docType === 'DO_INT'
            ? `${cleanCode}/DO-INT`
            : docType === 'DO_CUST'
              ? `${cleanCode}/DO`
              : `${cleanCode}/${docType}`,
        fiscalYear: year,
        nextNumber: 1,
        padding: 4,
      }))
    );

    const adminUserIds = Array.from(new Set([adminUser.id, workspaceOwnerId]));
    const allowedMods = isTrading
      ? '["sales","invoicing","expenses","purchase","inventory","contacts","settings"]'
      : JSON.stringify(ALL_ERP_MODULES);

    for (const uid of adminUserIds) {
      await tx.insert(userCompanies).values({
        userId: uid,
        companyId: co.id,
        role: 'admin',
        department: 'Administrator Multi-Company',
        approvalLevel: 9,
        allowedModulesJson: allowedMods,
        allowedActionsJson: JSON.stringify(defaultActionsForRole('admin')),
        canCrossCompanyFinance: true,
        isDefault: false,
        isActive: true,
      });
    }

    await ensureCompanyAccountingDefaults(tx, workspaceOwnerId, co.id, co.code, co.companyRole);

    return co;
  });

  invalidateCompanyBaselineCache(workspaceOwnerId);
  invalidateAllCompanyContextCaches(workspaceOwnerId);

  await writeAuditLog(db, {
    companyId: created.id,
    userId: adminUser.id,
    action: 'create_company',
    entityType: 'company',
    entityId: created.id,
    summary: `Menambahkan perusahaan baru ${created.code}: ${created.legalName}`,
    afterJson: JSON.stringify(created),
  });

  return created;
}

export async function deleteWorkspaceCompany(adminUser: PublicDbUser, companyId: number) {
  if (!isMultiCompanySchemaReady()) {
    throw new AuthFlowError(
      'MULTI_COMPANY_NOT_MIGRATED',
      400,
      'Skema Multi-Company V2 belum tersedia di database.'
    );
  }

  const workspaceOwnerId = adminUser.workspaceOwnerId ?? adminUser.id;
  const allCos = await db
    .select()
    .from(companies)
    .where(
      or(
        eq(companies.workspaceOwnerId, workspaceOwnerId),
        isNull(companies.workspaceOwnerId)
      )
    )
    .orderBy(asc(companies.id));

  const target = allCos.find((c) => c.id === companyId);
  if (!target) {
    throw new AuthFlowError('COMPANY_NOT_FOUND', 404, 'Perusahaan tidak ditemukan.');
  }

  if (allCos.length <= 1) {
    throw new AuthFlowError(
      'LAST_COMPANY_FORBIDDEN',
      400,
      'Minimal harus ada satu perusahaan aktif dalam sistem.'
    );
  }

  const primaryMaker = allCos.find((c) => c.companyRole === 'manufacturer_maklon');
  if (target.code === 'SHI' || (primaryMaker && primaryMaker.id === target.id)) {
    throw new AuthFlowError(
      'PRIMARY_SHI_FORBIDDEN',
      400,
      'Perusahaan induk manufaktur PT Sentra Herbal Internasional (SHI) tidak dapat dihapus.'
    );
  }

  // Check if any transactional/inventory records reference this company
  const usageCheck = await pool.query<{ used_count: number }>(
    `SELECT (
       (SELECT COUNT(*)::int FROM sales_orders WHERE company_id = $1 OR trading_company_id = $1) +
       (SELECT COUNT(*)::int FROM purchase_orders WHERE company_id = $1 OR buyer_company_id = $1 OR owner_company_id = $1) +
       (SELECT COUNT(*)::int FROM manufacturing_orders WHERE company_id = $1 OR owner_company_id = $1) +
       (SELECT COUNT(*)::int FROM invoices WHERE company_id = $1) +
       (SELECT COUNT(*)::int FROM stock_lots WHERE company_id = $1 OR owner_company_id = $1) +
       (SELECT COUNT(*)::int FROM journal_entries WHERE company_id = $1) +
       (SELECT COUNT(*)::int FROM delivery_instructions WHERE company_id = $1 OR trading_company_id = $1) +
       (SELECT COUNT(*)::int FROM purchase_requests WHERE company_id = $1 OR trading_owner_id = $1)
     ) AS used_count`,
    [companyId]
  );
  if ((usageCheck.rows[0]?.used_count ?? 0) > 0) {
    throw new AuthFlowError(
      'COMPANY_HAS_TRANSACTIONS',
      400,
      `Perusahaan "${target.shortName}" sudah memiliki data transaksi atau stok sehingga tidak dapat dihapus permanen.`
    );
  }

  await db.transaction(async (tx) => {
    await tx
      .update(userSessions)
      .set({ activeCompanyId: null })
      .where(eq(userSessions.activeCompanyId, companyId));
    await tx.delete(userCompanies).where(eq(userCompanies.companyId, companyId));
    await tx.delete(companySettings).where(eq(companySettings.companyId, companyId));
    await tx.delete(companySequences).where(eq(companySequences.companyId, companyId));
    await tx.delete(companies).where(eq(companies.id, companyId));
  });

  invalidateCompanyBaselineCache(workspaceOwnerId);
  invalidateAllCompanyContextCaches(workspaceOwnerId);

  await writeAuditLog(db, {
    companyId: adminUser.activeCompanyId ?? null,
    userId: adminUser.id,
    action: 'delete_company',
    entityType: 'company',
    entityId: companyId,
    summary: `Menghapus entitas perusahaan ${target.code}: ${target.legalName}`,
    beforeJson: JSON.stringify(target),
  });

  return target;
}

export async function listUserCompanyMatrix(workspaceOwnerId: number): Promise<CompanyMatrixRow[]> {
  if (!isMultiCompanySchemaReady()) return [];
  await ensureMultiCompanyBaselineData(workspaceOwnerId);

  const rows = await db
    .select({
      access: userCompanies,
      company: companies,
      user: users,
    })
    .from(userCompanies)
    .innerJoin(companies, eq(userCompanies.companyId, companies.id))
    .innerJoin(users, eq(userCompanies.userId, users.id))
    .where(
      or(
        eq(users.id, workspaceOwnerId),
        eq(users.workspaceOwnerId, workspaceOwnerId),
        isNull(users.workspaceOwnerId)
      )
    )
    .orderBy(asc(userCompanies.userId), asc(companies.id));

  return rows.map(({ access, company }) => ({
    id: access.id,
    userId: access.userId,
    companyId: company.id,
    companyCode: company.code,
    companyShortName: company.shortName,
    role: access.role,
    department: access.department,
    approvalLevel: access.approvalLevel,
    allowedModules: parseAllowedModules(access.allowedModulesJson, access.role),
    allowedActions: parseAllowedActions(access.allowedActionsJson),
    canCrossCompanyFinance: access.canCrossCompanyFinance,
    isDefault: access.isDefault,
    isActive: access.isActive,
  }));
}

export async function upsertUserCompanyAccess(
  adminUser: PublicDbUser,
  targetUserId: number,
  assignments: Array<{
    companyId: number;
    isActive: boolean;
    role: string;
    department: string;
    approvalLevel?: number;
    allowedModules: string[];
    allowedActions?: Record<string, string[]>;
    canCrossCompanyFinance?: boolean;
    isDefault?: boolean;
  }>
) {
  if (!isMultiCompanySchemaReady()) {
    throw new AuthFlowError(
      'MULTI_COMPANY_NOT_MIGRATED',
      400,
      'Tabel user_companies belum tersedia di database.'
    );
  }
  if (adminUser.role !== 'admin' || adminUser.approvalStatus !== 'approved') {
    throw new AuthFlowError('ADMIN_REQUIRED', 403, 'Hanya Administrator yang dapat mengatur akses multi-company.');
  }

  const workspaceOwnerId = adminUser.workspaceOwnerId ?? adminUser.id;
  const workspaceCompanies = await listWorkspaceCompanies(workspaceOwnerId);
  const validCompanyIds = new Set(workspaceCompanies.map((c) => c.id));
  const allowedModSet = new Set<string>(ALL_ERP_MODULES);

  await db.transaction(async (tx) => {
    const activeAssignments = assignments.filter((a) => a.isActive && validCompanyIds.has(a.companyId));
    if (activeAssignments.length === 0) {
      throw new AuthFlowError(
        'COMPANY_REQUIRED',
        400,
        'Pilih minimal satu perusahaan aktif untuk pengguna.'
      );
    }

    let hasDefault = activeAssignments.some((a) => a.isDefault);

    for (let i = 0; i < assignments.length; i += 1) {
      const item = assignments[i];
      if (!validCompanyIds.has(item.companyId)) continue;

      const targetCo = workspaceCompanies.find((c) => c.id === item.companyId);
      const isTradingCo = targetCo?.companyRole === 'trading';
      const rawModules =
        item.role === 'admin'
          ? [...ALL_ERP_MODULES]
          : Array.from(new Set((item.allowedModules || []).filter((m) => allowedModSet.has(m))));
      const cleanModules = isTradingCo
        ? rawModules.filter((m) => !['manufacturing', 'quality', 'shopfloor'].includes(m))
        : rawModules;

      const actions =
        item.allowedActions && Object.keys(item.allowedActions).length > 0
          ? item.allowedActions
          : defaultActionsForRole(item.role, targetCo?.companyRole);
      const isDefault =
        item.isActive &&
        (item.isDefault || (!hasDefault && activeAssignments[0]?.companyId === item.companyId));
      if (isDefault) hasDefault = true;

      const [existing] = await tx
        .select()
        .from(userCompanies)
        .where(
          and(
            eq(userCompanies.userId, targetUserId),
            eq(userCompanies.companyId, item.companyId)
          )
        )
        .limit(1);

      if (existing) {
        await tx
          .update(userCompanies)
          .set({
            isActive: Boolean(item.isActive),
            role: item.role || 'staff',
            department: (item.department || 'Operasional').trim().slice(0, 60),
            approvalLevel: Math.max(0, Math.min(9, Math.round(item.approvalLevel ?? (item.role === 'admin' ? 9 : 1)))),
            allowedModulesJson: JSON.stringify(cleanModules),
            allowedActionsJson: JSON.stringify(actions),
            canCrossCompanyFinance: Boolean(item.canCrossCompanyFinance),
            isDefault: Boolean(isDefault),
          })
          .where(eq(userCompanies.id, existing.id));
      } else if (item.isActive) {
        await tx.insert(userCompanies).values({
          userId: targetUserId,
          companyId: item.companyId,
          role: item.role || 'staff',
          department: (item.department || 'Operasional').trim().slice(0, 60),
          approvalLevel: Math.max(0, Math.min(9, Math.round(item.approvalLevel ?? (item.role === 'admin' ? 9 : 1)))),
          allowedModulesJson: JSON.stringify(cleanModules),
          allowedActionsJson: JSON.stringify(actions),
          canCrossCompanyFinance: Boolean(item.canCrossCompanyFinance),
          isDefault: Boolean(isDefault),
          isActive: true,
        });
      }
    }
  });

  invalidateUserCompaniesCache(targetUserId);
  invalidateSessionCacheByUserId(targetUserId);

  await writeAuditLog(db, {
    companyId: adminUser.activeCompanyId ?? null,
    userId: adminUser.id,
    action: 'update_user_companies',
    entityType: 'user',
    entityId: targetUserId,
    summary: `Memperbarui akses multi-company untuk user #${targetUserId}`,
    afterJson: JSON.stringify(assignments),
  });

  return listUserCompanyMatrix(workspaceOwnerId);
}

export function getDefaultCompanySequenceSpec(
  companyCode: string,
  docType: string
): { prefix: string; padding: number } {
  if (docType === 'RO') {
    return { prefix: 'RO', padding: 5 };
  }
  if (docType === 'DO_INT') {
    return { prefix: `${companyCode}/DO-INT`, padding: 4 };
  }
  if (docType === 'DO_CUST') {
    return { prefix: `${companyCode}/DO`, padding: 4 };
  }
  return { prefix: `${companyCode}/${docType}`, padding: 4 };
}

export function formatCompanySequenceNumber(
  prefix: string,
  fiscalYear: number,
  seqNumber: number,
  padding: number
): string {
  return `${prefix}/${fiscalYear}/${String(Math.max(1, seqNumber)).padStart(padding, '0')}`;
}

export async function bumpCompanySequenceAtLeastInTx(
  txOrDb: typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0],
  companyId: number,
  docType: string,
  fiscalYear: number,
  minNextNumber: number
): Promise<void> {
  const safeMin = Math.max(1, Math.floor(minNextNumber));
  const [companyRow] = await txOrDb
    .select({ code: companies.code })
    .from(companies)
    .where(eq(companies.id, companyId))
    .limit(1);
  const { prefix, padding } = getDefaultCompanySequenceSpec(companyRow?.code || 'SHI', docType);

  const [existing] = await txOrDb
    .select()
    .from(companySequences)
    .where(
      and(
        eq(companySequences.companyId, companyId),
        eq(companySequences.docType, docType),
        eq(companySequences.fiscalYear, fiscalYear)
      )
    )
    .limit(1);

  if (!existing) {
    await txOrDb.insert(companySequences).values({
      companyId,
      docType,
      prefix,
      fiscalYear,
      nextNumber: safeMin,
      padding,
    });
    return;
  }

  if ((existing.nextNumber ?? 1) < safeMin) {
    await txOrDb
      .update(companySequences)
      .set({
        nextNumber: safeMin,
        updatedAt: new Date(),
      })
      .where(eq(companySequences.id, existing.id));
  }
}

export async function getNextCompanySequence(
  txOrDb: typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0],
  companyId: number,
  docType: string,
  fiscalYear = new Date().getFullYear()
): Promise<string> {
  const [companyRow] = await txOrDb
    .select({ code: companies.code })
    .from(companies)
    .where(eq(companies.id, companyId))
    .limit(1);

  const companyCode = companyRow?.code || 'SHI';
  const { prefix: defaultPrefix, padding: defaultPadding } = getDefaultCompanySequenceSpec(
    companyCode,
    docType
  );

  let [existing] = await txOrDb
    .select()
    .from(companySequences)
    .where(
      and(
        eq(companySequences.companyId, companyId),
        eq(companySequences.docType, docType),
        eq(companySequences.fiscalYear, fiscalYear)
      )
    )
    .limit(1);

  if (!existing && docType === 'FGT') {
    const [legacyAlias] = await txOrDb
      .select()
      .from(companySequences)
      .where(
        and(
          eq(companySequences.companyId, companyId),
          eq(companySequences.docType, 'FG_TRF'),
          eq(companySequences.fiscalYear, fiscalYear)
        )
      )
      .limit(1);
    if (legacyAlias) {
      const normalizedPrefix =
        legacyAlias.prefix.endsWith('/FG_TRF') && legacyAlias.nextNumber <= 1
          ? `${companyCode}/FGT`
          : legacyAlias.prefix;
      const [migrated] = await txOrDb
        .update(companySequences)
        .set({
          docType: 'FGT',
          prefix: normalizedPrefix,
          updatedAt: new Date(),
        })
        .where(eq(companySequences.id, legacyAlias.id))
        .returning();
      existing = migrated ?? legacyAlias;
    }
  }

  if (!existing) {
    const [inserted] = await txOrDb
      .insert(companySequences)
      .values({
        companyId,
        docType,
        prefix: defaultPrefix,
        fiscalYear,
        nextNumber: 2,
        padding: defaultPadding,
      })
      .returning();

    return formatCompanySequenceNumber(inserted.prefix, fiscalYear, 1, inserted.padding);
  }

  const [updated] = await txOrDb
    .update(companySequences)
    .set({
      nextNumber: sql`${companySequences.nextNumber} + 1`,
      updatedAt: new Date(),
    })
    .where(eq(companySequences.id, existing.id))
    .returning();

  const usedNum = Math.max(1, (updated.nextNumber ?? 2) - 1);
  return formatCompanySequenceNumber(updated.prefix, fiscalYear, usedNum, updated.padding);
}

export async function listCompanySequences(companyId: number) {
  if (!isMultiCompanySchemaReady()) return [];
  const rows = await db
    .select()
    .from(companySequences)
    .where(eq(companySequences.companyId, companyId))
    .orderBy(asc(companySequences.fiscalYear), asc(companySequences.docType));

  const hasFgtYears = new Set(rows.filter((r) => r.docType === 'FGT').map((r) => r.fiscalYear));
  return rows.filter(
    (r) => !(r.docType === 'FG_TRF' && r.nextNumber <= 1 && hasFgtYears.has(r.fiscalYear))
  );
}

export async function updateCompanySequence(
  adminUser: PublicDbUser,
  companyId: number,
  sequenceId: number,
  input: {
    prefix?: string;
    nextNumber?: number;
    padding?: number;
  }
) {
  if (!isMultiCompanySchemaReady()) {
    throw new AuthFlowError(
      'MULTI_COMPANY_NOT_MIGRATED',
      400,
      'Tabel company_sequences belum tersedia di database.'
    );
  }
  const [existing] = await db
    .select()
    .from(companySequences)
    .where(and(eq(companySequences.id, sequenceId), eq(companySequences.companyId, companyId)))
    .limit(1);

  if (!existing) {
    throw new AuthFlowError(
      'SEQUENCE_NOT_FOUND',
      404,
      'Data penomoran dokumen tidak ditemukan pada perusahaan aktif.'
    );
  }

  const patch: Partial<typeof companySequences.$inferInsert> = {
    updatedAt: new Date(),
  };

  if (input.prefix !== undefined) {
    const cleanPrefix = String(input.prefix).trim().replace(/\s+/g, '');
    if (!/^[A-Za-z0-9/_-]{2,32}$/.test(cleanPrefix)) {
      throw new AuthFlowError(
        'INVALID_SEQUENCE_PREFIX',
        400,
        'Prefix penomoran hanya boleh berisi huruf, angka, garis miring (/), hubung (-), atau underscore (2-32 karakter).'
      );
    }
    patch.prefix = cleanPrefix;
  }

  if (input.padding !== undefined) {
    const pad = Number(input.padding);
    if (!Number.isInteger(pad) || pad < 3 || pad > 8) {
      throw new AuthFlowError(
        'INVALID_SEQUENCE_PADDING',
        400,
        'Padding digit penomoran harus antara 3 hingga 8 digit.'
      );
    }
    patch.padding = pad;
  }

  if (input.nextNumber !== undefined) {
    const nextNum = Number(input.nextNumber);
    if (!Number.isInteger(nextNum) || nextNum < 1) {
      throw new AuthFlowError(
        'INVALID_SEQUENCE_NEXT_NUMBER',
        400,
        'Nomor urut berikutnya harus berupa bilangan bulat positif.'
      );
    }
    if (nextNum < existing.nextNumber) {
      throw new AuthFlowError(
        'SEQUENCE_BACKWARD_FORBIDDEN',
        400,
        `Nomor urut berikutnya (${nextNum}) tidak boleh mundur di bawah nomor saat ini (${existing.nextNumber}).`
      );
    }
    patch.nextNumber = nextNum;
  }

  const [updated] = await db
    .update(companySequences)
    .set(patch)
    .where(and(eq(companySequences.id, sequenceId), eq(companySequences.companyId, companyId)))
    .returning();

  await writeAuditLog(db, {
    companyId,
    userId: adminUser.id,
    action: 'update_company_sequence',
    entityType: 'company_sequence',
    entityId: updated.id,
    summary: `Mengubah urutan dokumen ${updated.docType} (${updated.fiscalYear}): prefix=${updated.prefix}, next=${updated.nextNumber}, pad=${updated.padding}`,
    beforeJson: JSON.stringify(existing),
    afterJson: JSON.stringify(updated),
  });

  return updated;
}

export async function writeAuditLog(
  txOrDb: typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0],
  input: {
    companyId: number | null;
    userId: number | null;
    action: string;
    entityType: string;
    entityId?: number | null;
    summary: string;
    beforeJson?: string | null;
    afterJson?: string | null;
  }
) {
  if (!isMultiCompanySchemaReady()) return;
  try {
    await txOrDb.insert(auditLogs).values({
      companyId: input.companyId,
      userId: input.userId,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      summary: input.summary.slice(0, 500),
      beforeJson: input.beforeJson ?? null,
      afterJson: input.afterJson ?? null,
    });
  } catch (err) {
    console.warn('Non-blocking audit log write warning:', err);
  }
}

export async function withCompanyDbContext<T>(
  userId: number,
  activeCompanyId: number,
  allowedCompanyIds: number[],
  fn: (client: import('pg').PoolClient) => Promise<T>,
  selectedCompanyIds?: number[]
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const selectedCsv = (
      selectedCompanyIds && selectedCompanyIds.length > 0
        ? selectedCompanyIds
        : [activeCompanyId]
    ).join(',');
    await client.query(
      `SELECT set_config('app.current_user_id', $1, true),
              set_config('app.active_company_id', $2, true),
              set_config('app.allowed_company_ids', $3, true),
              set_config('app.selected_company_ids', $4, true)`,
      [String(userId), String(activeCompanyId), allowedCompanyIds.join(','), selectedCsv]
    );
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export { companySettings };
