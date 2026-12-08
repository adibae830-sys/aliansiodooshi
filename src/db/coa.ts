import { and, asc, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import { db } from './index.ts';
import { isMultiCompanySchemaReady } from './bootstrap.ts';
import { writeAuditLog } from './companies.ts';
import { LEGACY_COA_COLS, normalizeLegacyCoa } from './legacyColumns.ts';
import { chartOfAccounts } from './schema.ts';

export interface CoaAuditContext {
  actorUserId?: number | null;
  isCrossCompanyFinanceSession?: boolean;
}

export const ACCOUNT_TYPES = [
  'Bank dan Tunai',
  'Aktiva Lancar',
  'Piutang',
  'Prabayar',
  'Aktiva Tetap',
  'Aset Tidak Lancar',
  'Utang',
  'Kartu Kredit',
  'Kewajiban Lancar',
  'Kewajiban Tidak Lancar',
  'Ekuitas',
  'Penghasilan Tahun Berjalan',
  'Pendapatan',
  'Pendapatan Lainnya',
  'Harga Pokok Penjualan',
  'Beban',
  'Depresiasi',
  'Pengeluaran Lainnya',
] as const;

const DEFAULT_INDONESIAN_COA: Array<{
  code: string;
  name: string;
  accountType: string;
  allowReconcile: boolean;
}> = [
  // Prefix 1 - Aset (matching Odoo l10n_id Bagan Akun screenshot)
  { code: '11110001', name: 'Kas', accountType: 'Bank dan Tunai', allowReconcile: false },
  { code: '11110010', name: 'Kas Kecil', accountType: 'Bank dan Tunai', allowReconcile: false },
  { code: '11120001', name: 'Rekening Perantara Bank', accountType: 'Aktiva Lancar', allowReconcile: true },
  { code: '11120002', name: 'Penerimaan Dalam Proses', accountType: 'Aktiva Lancar', allowReconcile: true },
  { code: '11120003', name: 'Pembayaran Dalam Proses', accountType: 'Aktiva Lancar', allowReconcile: true },
  { code: '11120004', name: 'Bank', accountType: 'Bank dan Tunai', allowReconcile: false },
  { code: '11210010', name: 'Piutang Dagang', accountType: 'Piutang', allowReconcile: true },
  { code: '11210011', name: 'Piutang Dagang (PoS)', accountType: 'Piutang', allowReconcile: true },
  { code: '11210012', name: 'Piutang PPN', accountType: 'Piutang', allowReconcile: true },
  { code: '11210013', name: 'Piutang PPN Barang Mewah', accountType: 'Piutang', allowReconcile: true },
  { code: '11210014', name: 'PPh 28A', accountType: 'Piutang', allowReconcile: true },
  { code: '11210030', name: 'PPN Masukan', accountType: 'Aktiva Lancar', allowReconcile: false },
  { code: '11210040', name: 'Biaya Dibayar Dimuka', accountType: 'Aktiva Lancar', allowReconcile: false },
  { code: '11210050', name: 'Pendapatan yang Masih Harus Diterima', accountType: 'Aktiva Lancar', allowReconcile: false },
  { code: '11300180', name: 'Persediaan', accountType: 'Aktiva Lancar', allowReconcile: false },
  { code: '11300190', name: 'Persediaan Bahan Baku Herbal & Kemas', accountType: 'Aktiva Lancar', allowReconcile: false },
  { code: '11300200', name: 'Persediaan Barang Jadi Maklon', accountType: 'Aktiva Lancar', allowReconcile: false },
  { code: '11410010', name: 'Sewa Gedung', accountType: 'Prabayar', allowReconcile: false },
  { code: '11410020', name: 'Asuransi Dibayar Dimuka', accountType: 'Prabayar', allowReconcile: false },
  { code: '11410030', name: 'Iklan Dibayar Dimuka', accountType: 'Prabayar', allowReconcile: false },
  { code: '11510010', name: 'Pajak PPh 21 Dibayar Dimuka', accountType: 'Prabayar', allowReconcile: false },
  { code: '11510020', name: 'Pajak PPh 22 Dibayar Dimuka', accountType: 'Prabayar', allowReconcile: false },
  { code: '11510030', name: 'Pajak PPh 23 Dibayar Dimuka', accountType: 'Prabayar', allowReconcile: false },
  { code: '11510040', name: 'Pajak PPh 25 Dibayar Dimuka', accountType: 'Prabayar', allowReconcile: false },
  { code: '11800000', name: 'Uang Muka', accountType: 'Prabayar', allowReconcile: false },
  { code: '12210100', name: 'Tanah', accountType: 'Aktiva Tetap', allowReconcile: false },
  { code: '12210200', name: 'Bangunan Permanen', accountType: 'Aktiva Tetap', allowReconcile: false },
  { code: '12210210', name: 'Bangunan Non-Permanen', accountType: 'Aktiva Tetap', allowReconcile: false },
  { code: '12210300', name: 'Sepeda Motor', accountType: 'Aktiva Tetap', allowReconcile: false },
  { code: '12210310', name: 'Kendaraan Operasional & Box', accountType: 'Aktiva Tetap', allowReconcile: false },
  { code: '12210400', name: 'Mesin Ekstraksi & Produksi CPOBAB', accountType: 'Aktiva Tetap', allowReconcile: false },
  { code: '12210410', name: 'Peralatan Laboratorium QC', accountType: 'Aktiva Tetap', allowReconcile: false },
  { code: '12210500', name: 'Akumulasi Penyusutan Bangunan', accountType: 'Aktiva Tetap', allowReconcile: false },
  { code: '12210600', name: 'Akumulasi Penyusutan Mesin & Peralatan', accountType: 'Aktiva Tetap', allowReconcile: false },

  // Prefix 2 - Kewajiban
  { code: '21110010', name: 'Utang Usaha', accountType: 'Utang', allowReconcile: true },
  { code: '21110020', name: 'Utang Usaha Supplier Bahan Baku', accountType: 'Utang', allowReconcile: true },
  { code: '21110030', name: 'Penerimaan Barang Belum Ditagih', accountType: 'Kewajiban Lancar', allowReconcile: true },
  { code: '21210010', name: 'PPN Keluaran', accountType: 'Kewajiban Lancar', allowReconcile: false },
  { code: '21210020', name: 'Utang Pajak PPh 21', accountType: 'Kewajiban Lancar', allowReconcile: false },
  { code: '21210030', name: 'Utang Pajak PPh 23', accountType: 'Kewajiban Lancar', allowReconcile: false },
  { code: '21210040', name: 'Utang Pajak PPh 25/29', accountType: 'Kewajiban Lancar', allowReconcile: false },
  { code: '21210050', name: 'Utang Pajak PPh Final 4(2)', accountType: 'Kewajiban Lancar', allowReconcile: false },
  { code: '21310010', name: 'Uang Muka Pelanggan (DP Maklon)', accountType: 'Kewajiban Lancar', allowReconcile: false },
  { code: '21410010', name: 'Biaya yang Masih Harus Dibayar', accountType: 'Kewajiban Lancar', allowReconcile: false },
  { code: '21410020', name: 'Utang Gaji & Tunjangan', accountType: 'Kewajiban Lancar', allowReconcile: false },
  { code: '22110010', name: 'Utang Bank Jangka Panjang', accountType: 'Kewajiban Tidak Lancar', allowReconcile: false },
  { code: '22110020', name: 'Utang Leasing Mesin Pabrik', accountType: 'Kewajiban Tidak Lancar', allowReconcile: false },

  // Prefix 3 - Ekuitas
  { code: '31100010', name: 'Modal Saham Disetor', accountType: 'Ekuitas', allowReconcile: false },
  { code: '31200010', name: 'Tambahan Modal Disetor', accountType: 'Ekuitas', allowReconcile: false },
  { code: '32100010', name: 'Laba Ditahan', accountType: 'Ekuitas', allowReconcile: false },
  { code: '32200010', name: 'Dividen', accountType: 'Ekuitas', allowReconcile: false },
  { code: '39999999', name: 'Laba Tahun Berjalan (Otomatis)', accountType: 'Penghasilan Tahun Berjalan', allowReconcile: false },

  // Prefix 4 - Pendapatan
  { code: '41100010', name: 'Penjualan Jasa Maklon Herbal', accountType: 'Pendapatan', allowReconcile: false },
  { code: '41100020', name: 'Penjualan Produk Jadi Herbal', accountType: 'Pendapatan', allowReconcile: false },
  { code: '41100030', name: 'Pendapatan Jasa Uji Lab & Registrasi BPOM', accountType: 'Pendapatan', allowReconcile: false },
  { code: '41100040', name: 'Pendapatan Desain & Kemasan', accountType: 'Pendapatan', allowReconcile: false },
  { code: '41200010', name: 'Potongan Penjualan', accountType: 'Pendapatan', allowReconcile: false },
  { code: '41200020', name: 'Retur Penjualan', accountType: 'Pendapatan', allowReconcile: false },

  // Prefix 5 - HPP / Harga Pokok Penjualan
  { code: '51100010', name: 'Harga Pokok Penjualan Bahan Baku', accountType: 'Harga Pokok Penjualan', allowReconcile: false },
  { code: '51100020', name: 'Harga Pokok Kemasan & Labeling', accountType: 'Harga Pokok Penjualan', allowReconcile: false },
  { code: '51200010', name: 'Biaya Tenaga Kerja Produksi Langsung', accountType: 'Harga Pokok Penjualan', allowReconcile: false },
  { code: '51300010', name: 'Biaya Overhead Pabrik & Ekstraksi', accountType: 'Harga Pokok Penjualan', allowReconcile: false },
  { code: '51400010', name: 'Selisih Penilaian Persediaan', accountType: 'Harga Pokok Penjualan', allowReconcile: false },

  // Prefix 6 - Beban Operasional
  { code: '61100010', name: 'Beban Gaji Karyawan & Staff', accountType: 'Beban', allowReconcile: false },
  { code: '61100020', name: 'Beban BPJS & Kesejahteraan Karyawan', accountType: 'Beban', allowReconcile: false },
  { code: '61200010', name: 'Beban Listrik, Air & Gas Pabrik', accountType: 'Beban', allowReconcile: false },
  { code: '61200020', name: 'Beban Internet & Telekomunikasi', accountType: 'Beban', allowReconcile: false },
  { code: '61300010', name: 'Beban Pemeliharaan Mesin & CPOBAB', accountType: 'Beban', allowReconcile: false },
  { code: '61300020', name: 'Beban Sertifikasi BPOM & Halal', accountType: 'Beban', allowReconcile: false },
  { code: '61400010', name: 'Beban Pemasaran & Promosi', accountType: 'Beban', allowReconcile: false },
  { code: '61500010', name: 'Beban Pengiriman & Ekspedisi', accountType: 'Beban', allowReconcile: false },
  { code: '61600010', name: 'Beban Perlengkapan Kantor & ATK', accountType: 'Beban', allowReconcile: false },
  { code: '62100010', name: 'Beban Penyusutan Bangunan', accountType: 'Depresiasi', allowReconcile: false },
  { code: '62100020', name: 'Beban Penyusutan Mesin & Peralatan', accountType: 'Depresiasi', allowReconcile: false },
  { code: '62100030', name: 'Beban Penyusutan Kendaraan', accountType: 'Depresiasi', allowReconcile: false },

  // Prefix 8 - Pendapatan & Beban Lainnya
  { code: '81100010', name: 'Pendapatan Bunga Bank & Jasa Giro', accountType: 'Pendapatan Lainnya', allowReconcile: false },
  { code: '81100020', name: 'Keuntungan Selisih Kurs', accountType: 'Pendapatan Lainnya', allowReconcile: false },
  { code: '82100010', name: 'Beban Administrasi Bank', accountType: 'Pengeluaran Lainnya', allowReconcile: false },
  { code: '82100020', name: 'Beban Bunga Pinjaman', accountType: 'Pengeluaran Lainnya', allowReconcile: false },
  { code: '82100030', name: 'Kerugian Selisih Kurs', accountType: 'Pengeluaran Lainnya', allowReconcile: false },

  // Prefix 9 - Penutup & Off-Balance
  { code: '91100010', name: 'Ikhtisar Laba Rugi (Penutup)', accountType: 'Ekuitas', allowReconcile: false },
  { code: '91200010', name: 'Akun Penyeimbang Saldo Awal', accountType: 'Ekuitas', allowReconcile: false },
  { code: '99999999', name: 'Akun Transfer Likuiditas', accountType: 'Aktiva Lancar', allowReconcile: true },
];

function normalizeCompanyIds(companyScope?: number | number[] | null): number[] {
  if (Array.isArray(companyScope)) {
    return Array.from(new Set(companyScope.filter((id) => Number.isInteger(id) && id > 0)));
  }
  if (typeof companyScope === 'number' && Number.isInteger(companyScope) && companyScope > 0) {
    return [companyScope];
  }
  return [];
}

function coaScopeWhere(userId: number, companyScope?: number | number[] | null) {
  const ids = normalizeCompanyIds(companyScope);
  if (isMultiCompanySchemaReady() && ids.length > 0) {
    return ids.length === 1
      ? and(eq(chartOfAccounts.userId, userId), eq(chartOfAccounts.companyId, ids[0]))
      : and(eq(chartOfAccounts.userId, userId), inArray(chartOfAccounts.companyId, ids));
  }
  return eq(chartOfAccounts.userId, userId);
}

export async function ensureDefaultChartOfAccounts(
  userId: number,
  companyId?: number | null
) {
  const mcReady = isMultiCompanySchemaReady();
  const scopedWhere =
    mcReady && companyId
      ? and(
          eq(chartOfAccounts.userId, userId),
          or(eq(chartOfAccounts.companyId, companyId), isNull(chartOfAccounts.companyId))
        )
      : eq(chartOfAccounts.userId, userId);

  const countRow = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(chartOfAccounts)
    .where(scopedWhere);

  if ((countRow[0]?.count || 0) === 0) {
    await db.insert(chartOfAccounts).values(
      DEFAULT_INDONESIAN_COA.map((acc) => ({
        userId,
        ...(mcReady && companyId ? { companyId } : {}),
        code: acc.code,
        name: acc.name,
        accountType: acc.accountType,
        allowReconcile: acc.allowReconcile,
      }))
    );
  }
}

export async function listChartOfAccounts(
  userId: number,
  companyScope?: number | number[] | null
) {
  const mcReady = isMultiCompanySchemaReady();
  const ids = normalizeCompanyIds(companyScope);
  const whereClause = coaScopeWhere(userId, ids);
  const selectCoa = async () =>
    mcReady
      ? db
          .select()
          .from(chartOfAccounts)
          .where(whereClause)
          .orderBy(asc(chartOfAccounts.code), asc(chartOfAccounts.id))
      : (
          await db
            .select(LEGACY_COA_COLS)
            .from(chartOfAccounts)
            .where(whereClause)
            .orderBy(asc(chartOfAccounts.code), asc(chartOfAccounts.id))
        ).map(normalizeLegacyCoa);

  const existing = await selectCoa();
  if (existing.length > 0) {
    return existing;
  }

  await ensureDefaultChartOfAccounts(userId, ids[0] ?? null);
  return selectCoa();
}

export async function createChartAccount(
  userId: number,
  input: {
    code: string;
    name: string;
    accountType: string;
    allowReconcile?: boolean;
  },
  companyId?: number | null,
  auditCtx?: CoaAuditContext
) {
  const code = input.code.trim().slice(0, 24);
  const name = input.name.trim().slice(0, 120);
  const accountType = input.accountType.trim().slice(0, 60);

  if (!code || !name || !accountType) {
    throw new Error('Kode, Nama Akun, dan Jenis Akun wajib diisi.');
  }

  const mcReady = isMultiCompanySchemaReady();
  const [duplicate] = await db
    .select({ id: chartOfAccounts.id })
    .from(chartOfAccounts)
    .where(and(coaScopeWhere(userId, companyId), eq(chartOfAccounts.code, code)));

  if (duplicate) {
    throw new Error(`Kode akun ${code} sudah terdaftar.`);
  }

  const allowReconcile =
    accountType === 'Bank dan Tunai' ? false : Boolean(input.allowReconcile);

  const created = mcReady
    ? (
        await db
          .insert(chartOfAccounts)
          .values({
            userId,
            ...(companyId ? { companyId } : {}),
            code,
            name,
            accountType,
            allowReconcile,
          })
          .returning()
      )[0]
    : normalizeLegacyCoa(
        (
          await db
            .insert(chartOfAccounts)
            .values({
              userId,
              code,
              name,
              accountType,
              allowReconcile,
            })
            .returning(LEGACY_COA_COLS)
        )[0]
      );

  const isCrossCo = Boolean(auditCtx?.isCrossCompanyFinanceSession);
  await writeAuditLog(db, {
    companyId: companyId ?? null,
    userId: auditCtx?.actorUserId ?? userId,
    action: isCrossCo ? 'cross_company_finance_coa' : 'manage_coa_create',
    entityType: 'chart_of_account',
    entityId: created.id,
    summary: `${isCrossCo ? '[Cross-Company Finance] ' : ''}Menambahkan akun COA ${created.code} (${created.name})`,
    afterJson: JSON.stringify({
      code: created.code,
      name: created.name,
      accountType: created.accountType,
      crossCompanyFinance: isCrossCo,
    }),
  });

  return created;
}

export async function updateChartAccount(
  userId: number,
  accountId: number,
  input: {
    code?: string;
    name?: string;
    accountType?: string;
    allowReconcile?: boolean;
  },
  companyScope?: number | number[] | null,
  auditCtx?: CoaAuditContext
) {
  const mcReady = isMultiCompanySchemaReady();
  const [existing] = mcReady
    ? await db
        .select()
        .from(chartOfAccounts)
        .where(and(eq(chartOfAccounts.id, accountId), coaScopeWhere(userId, companyScope)))
    : (
        await db
          .select(LEGACY_COA_COLS)
          .from(chartOfAccounts)
          .where(and(eq(chartOfAccounts.id, accountId), coaScopeWhere(userId, companyScope)))
      ).map(normalizeLegacyCoa);

  if (!existing) {
    throw new Error('Akun tidak ditemukan.');
  }

  const nextCode = input.code !== undefined ? input.code.trim().slice(0, 24) : existing.code;
  const nextName = input.name !== undefined ? input.name.trim().slice(0, 120) : existing.name;
  const nextType =
    input.accountType !== undefined ? input.accountType.trim().slice(0, 60) : existing.accountType;

  if (!nextCode || !nextName || !nextType) {
    throw new Error('Kode, Nama Akun, dan Jenis Akun tidak boleh kosong.');
  }

  if (nextCode !== existing.code) {
    const [duplicate] = await db
      .select({ id: chartOfAccounts.id })
      .from(chartOfAccounts)
      .where(and(coaScopeWhere(userId, existing.companyId ?? companyScope), eq(chartOfAccounts.code, nextCode)));
    if (duplicate) {
      throw new Error(`Kode akun ${nextCode} sudah digunakan akun lain.`);
    }
  }

  const nextReconcile =
    nextType === 'Bank dan Tunai'
      ? false
      : input.allowReconcile !== undefined
        ? Boolean(input.allowReconcile)
        : existing.allowReconcile;

  const updated = mcReady
    ? (
        await db
          .update(chartOfAccounts)
          .set({
            code: nextCode,
            name: nextName,
            accountType: nextType,
            allowReconcile: nextReconcile,
          })
          .where(and(eq(chartOfAccounts.id, accountId), coaScopeWhere(userId, companyScope)))
          .returning()
      )[0]
    : normalizeLegacyCoa(
        (
          await db
            .update(chartOfAccounts)
            .set({
              code: nextCode,
              name: nextName,
              accountType: nextType,
              allowReconcile: nextReconcile,
            })
            .where(and(eq(chartOfAccounts.id, accountId), coaScopeWhere(userId, companyScope)))
            .returning(LEGACY_COA_COLS)
        )[0]
      );

  const isCrossCo = Boolean(auditCtx?.isCrossCompanyFinanceSession);
  const targetCoId =
    typeof companyScope === 'number'
      ? companyScope
      : Array.isArray(companyScope)
        ? (companyScope[0] ?? null)
        : (existing.companyId ?? null);

  await writeAuditLog(db, {
    companyId: targetCoId,
    userId: auditCtx?.actorUserId ?? userId,
    action: isCrossCo ? 'cross_company_finance_coa' : 'manage_coa_update',
    entityType: 'chart_of_account',
    entityId: updated.id,
    summary: `${isCrossCo ? '[Cross-Company Finance] ' : ''}Memperbarui akun COA ${updated.code} (${updated.name})`,
    beforeJson: JSON.stringify({
      code: existing.code,
      name: existing.name,
      accountType: existing.accountType,
    }),
    afterJson: JSON.stringify({
      code: updated.code,
      name: updated.name,
      accountType: updated.accountType,
      crossCompanyFinance: isCrossCo,
    }),
  });

  return updated;
}

export async function importChartAccounts(
  userId: number,
  rows: Array<{
    code: string;
    name: string;
    accountType?: string;
    allowReconcile?: boolean;
  }>,
  companyId?: number | null,
  auditCtx?: CoaAuditContext
) {
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error('Tidak ada baris akun valid untuk diimpor.');
  }

  const mcReady = isMultiCompanySchemaReady();
  const whereClause = coaScopeWhere(userId, companyId);
  const existingRows = mcReady
    ? await db.select().from(chartOfAccounts).where(whereClause)
    : (await db.select(LEGACY_COA_COLS).from(chartOfAccounts).where(whereClause)).map(
        normalizeLegacyCoa
      );
  const byCode = new Map(existingRows.map((r) => [r.code, r]));

  let inserted = 0;
  let updated = 0;

  await db.transaction(async (tx) => {
    for (const row of rows.slice(0, 200)) {
      const code = String(row.code || '').trim().slice(0, 24);
      const name = String(row.name || '').trim().slice(0, 120);
      const accountType = String(row.accountType || 'Aktiva Lancar').trim().slice(0, 60);
      if (!code || !name) continue;
      const allowReconcile =
        accountType === 'Bank dan Tunai' ? false : Boolean(row.allowReconcile);

      const match = byCode.get(code);
      if (match) {
        await tx
          .update(chartOfAccounts)
          .set({ name, accountType, allowReconcile })
          .where(and(eq(chartOfAccounts.id, match.id), whereClause));
        updated += 1;
      } else {
        await tx.insert(chartOfAccounts).values({
          userId,
          ...(mcReady && companyId ? { companyId } : {}),
          code,
          name,
          accountType,
          allowReconcile,
        });
        byCode.set(code, {
          id: -1,
          userId,
          companyId: companyId ?? null,
          code,
          name,
          accountType,
          allowReconcile,
          createdAt: new Date(),
        });
        inserted += 1;
      }
    }
  });

  const isCrossCo = Boolean(auditCtx?.isCrossCompanyFinanceSession);
  await writeAuditLog(db, {
    companyId: companyId ?? null,
    userId: auditCtx?.actorUserId ?? userId,
    action: isCrossCo ? 'cross_company_finance_coa' : 'manage_coa_import',
    entityType: 'chart_of_account',
    summary: `${isCrossCo ? '[Cross-Company Finance] ' : ''}Impor massal COA: ${inserted} ditambah, ${updated} diperbarui`,
    afterJson: JSON.stringify({ inserted, updated, crossCompanyFinance: isCrossCo }),
  });

  return { inserted, updated };
}

export async function deleteChartAccount(
  userId: number,
  accountId: number,
  companyScope?: number | number[] | null,
  auditCtx?: CoaAuditContext
) {
  const mcReady = isMultiCompanySchemaReady();
  const deleted = mcReady
    ? (
        await db
          .delete(chartOfAccounts)
          .where(and(eq(chartOfAccounts.id, accountId), coaScopeWhere(userId, companyScope)))
          .returning()
      )[0]
    : (
        await db
          .delete(chartOfAccounts)
          .where(and(eq(chartOfAccounts.id, accountId), coaScopeWhere(userId, companyScope)))
          .returning(LEGACY_COA_COLS)
      ).map(normalizeLegacyCoa)[0];

  if (!deleted) {
    throw new Error('Akun tidak ditemukan.');
  }

  const isCrossCo = Boolean(auditCtx?.isCrossCompanyFinanceSession);
  const targetCoId =
    typeof companyScope === 'number'
      ? companyScope
      : Array.isArray(companyScope)
        ? (companyScope[0] ?? null)
        : (deleted.companyId ?? null);

  await writeAuditLog(db, {
    companyId: targetCoId,
    userId: auditCtx?.actorUserId ?? userId,
    action: isCrossCo ? 'cross_company_finance_coa' : 'manage_coa_delete',
    entityType: 'chart_of_account',
    entityId: deleted.id,
    summary: `${isCrossCo ? '[Cross-Company Finance] ' : ''}Menghapus akun COA ${deleted.code} (${deleted.name})`,
    beforeJson: JSON.stringify({
      code: deleted.code,
      name: deleted.name,
      accountType: deleted.accountType,
    }),
    afterJson: JSON.stringify({ crossCompanyFinance: isCrossCo }),
  });

  return deleted;
}
