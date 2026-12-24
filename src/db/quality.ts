import { and, eq } from 'drizzle-orm';
import { db } from './index.ts';
import { isMultiCompanySchemaReady } from './bootstrap.ts';
import { writeAuditLog } from './companies.ts';
import { appError } from '../server/errors.ts';
import {
  LEGACY_EXTERNAL_INTEGRATION_COLS,
  normalizeLegacyExternalIntegration,
} from './legacyColumns.ts';
import {
  externalIntegrations,
  manufacturingOrders,
  stockLots,
} from './schema.ts';
import type {
  QualityAlert,
  QualityBundle,
  QualityCheck,
  QualityConfig,
  QualityControlPoint,
} from '../types/erp.ts';

const QC_STORE_CATEGORY = '__internal_qc__';
const QC_STORE_NAME = '__shi_qc_store__';

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function defaultQualityConfig(): QualityConfig {
  return {
    teams: [
      { id: 'team-qa-cpobab', name: 'Tim QA / QC CPOBAB', email: 'qc@sentraherbal.co.id', active: true },
      { id: 'team-lab-mikro', name: 'Lab Mikrobiologi & Kimia', email: 'lab@sentraherbal.co.id', active: true },
      { id: 'team-ipc', name: 'In-Process Control (IPC)', email: 'ipc@sentraherbal.co.id', active: true },
    ],
    tags: [
      { id: 'tag-kadar-air', name: 'Kadar Air Tinggi', color: '#D97706' },
      { id: 'tag-coa', name: 'Verifikasi CoA', color: '#017E84' },
      { id: 'tag-kemasan', name: 'Cacat Kemasan', color: '#DC2626' },
      { id: 'tag-cpobab', name: 'Audit CPOBAB', color: '#2E7D32' },
    ],
    reasons: [
      { id: 'rsn-coa', name: 'Bahan Tidak Sesuai CoA Supplier', category: 'Bahan Baku' },
      { id: 'rsn-moisture', name: 'Kadar Air Melebihi Batas Standar (> 10%)', category: 'Proses & Lab' },
      { id: 'rsn-weight', name: 'Bobot Netto di Luar Toleransi', category: 'Filling & Kemas' },
      { id: 'rsn-seal', name: 'Segel / Shrink / Label Rusak', category: 'Pengemasan' },
      { id: 'rsn-organo', name: 'Perubahan Warna / Aroma Organoleptik', category: 'Organoleptik' },
    ],
  };
}

interface QcSeedContext {
  products: Array<{ id: number; name: string; category: string; uom: string }>;
  stockLots: Array<{ id: number; productId: number; lotNumber: string; qcStatus: string }>;
  manufacturingOrders: Array<{
    id: number;
    moNumber: string;
    productId: number;
    batchLotNumber: string;
    stage: string;
    qcNotes: string | null;
  }>;
  purchaseOrders: Array<{ id: number; poNumber: string; productId: number | null; state: string }>;
  salesOrders: Array<{ id: number; orderNumber: string; productId: number | null; state: string }>;
  clientMaterialReceipts: Array<{
    id: number;
    receiptNumber: string;
    productId: number;
    state: string;
  }>;
}

function buildInitialQualityBundle(ctx?: QcSeedContext): QualityBundle {
  const fgProduct =
    ctx?.products.find((p) => p.category === 'finished_good') || ctx?.products[0];
  const rmProduct =
    ctx?.products.find((p) => p.category === 'raw_material') || ctx?.products[0];
  const pkgProduct =
    ctx?.products.find((p) => p.category === 'packaging') || fgProduct;

  const firstMo = ctx?.manufacturingOrders[0];
  const firstPo = ctx?.purchaseOrders[0];
  const firstSo = ctx?.salesOrders.find((s) => s.state !== 'draft' && s.state !== 'cancelled');
  const firstRmLot = ctx?.stockLots.find((l) => rmProduct && l.productId === rmProduct.id) || ctx?.stockLots[0];
  const firstFgLot = ctx?.stockLots.find((l) => fgProduct && l.productId === fgProduct.id) || ctx?.stockLots[0];

  const controlPoints: QualityControlPoint[] = [
    {
      id: 1,
      code: 'QCP0001',
      title: 'Pemeriksaan Organoleptik & CoA Bahan Baku Masuk',
      operationType: 'receipts',
      productId: rmProduct?.id ?? null,
      testType: 'pass_fail',
      teamName: 'Tim QA / QC CPOBAB',
      measureNorm: null,
      toleranceMin: null,
      toleranceMax: null,
      uom: 'Unit',
      frequencyType: 'all',
      frequencyPct: 100,
      instructions:
        'Periksa kesesuaian Certificate of Analysis (CoA), kondisi segel karung/drum, warna, bau khas simplisia, dan bebas cemaran fisik.',
      isActive: true,
    },
    {
      id: 2,
      code: 'QCP0002',
      title: 'Uji Kadar Air & Homogenitas Pencampuran (IPC)',
      operationType: 'manufacturing',
      productId: fgProduct?.id ?? null,
      testType: 'measure',
      teamName: 'Lab Mikrobiologi & Kimia',
      measureNorm: 7.5,
      toleranceMin: 3.0,
      toleranceMax: 10.0,
      uom: '%',
      frequencyType: 'all',
      frequencyPct: 100,
      instructions:
        'Ambil sampel komposit dari atas, tengah, dan bawah tangki pencampuran. Pastikan kadar air berada pada rentang 3.0% - 10.0% sesuai standar CPOBAB.',
      isActive: true,
    },
    {
      id: 3,
      code: 'QCP0003',
      title: 'Verifikasi Bobot Netto, Kode Batch & Segel Kemasan',
      operationType: 'manufacturing',
      productId: pkgProduct?.id ?? null,
      testType: 'instructions',
      teamName: 'In-Process Control (IPC)',
      measureNorm: null,
      toleranceMin: null,
      toleranceMax: null,
      uom: 'gram',
      frequencyType: 'all',
      frequencyPct: 100,
      instructions:
        'Pastikan cetakan nomor batch & expired date jelas terbaca, bobot netto sesuai etiket BPOM, dan tidak ada kebocoran segel.',
      isActive: true,
    },
    {
      id: 4,
      code: 'QCP0004',
      title: 'Inspeksi Akhir Release Barang Jadi sebelum Pengiriman (DO)',
      operationType: 'deliveries',
      productId: fgProduct?.id ?? null,
      testType: 'pass_fail',
      teamName: 'Tim QA / QC CPOBAB',
      measureNorm: null,
      toleranceMin: null,
      toleranceMax: null,
      uom: fgProduct?.uom || 'Unit',
      frequencyType: 'all',
      frequencyPct: 100,
      instructions:
        'Verifikasi status lot telah Lolos QC (Released), kelengkapan karton master, label pengiriman, dan dokumen CoA batch.',
      isActive: true,
    },
  ];

  const today = todayIso();
  const checks: QualityCheck[] = [];
  let seq = 1;

  if (firstMo) {
    const moDone = firstMo.stage === 'qc_passed' || firstMo.stage === 'done';
    checks.push({
      id: seq,
      reference: `QC${String(seq).padStart(4, '0')}`,
      title: 'Uji Kadar Air & Homogenitas Pencampuran (IPC)',
      controlPointId: 2,
      productId: firstMo.productId,
      lotId: firstFgLot?.id ?? null,
      moId: firstMo.id,
      poId: null,
      soId: null,
      cmrId: null,
      sourceDoc: firstMo.moNumber,
      operationType: 'manufacturing',
      testType: 'measure',
      teamName: 'Lab Mikrobiologi & Kimia',
      responsible: 'Tim QA / QC CPOBAB',
      state: moDone ? 'passed' : 'todo',
      measureValue: moDone ? 7.2 : null,
      toleranceMin: 3.0,
      toleranceMax: 10.0,
      uom: '%',
      notes: firstMo.qcNotes || 'Pemeriksaan IPC batch produksi sesuai protokol CPOBAB.',
      checkedAt: moDone ? today : null,
      createdAt: today,
    });
    seq += 1;
  }

  if (firstPo && (firstPo.productId || rmProduct?.id || fgProduct?.id)) {
    const poDone = firstPo.state === 'received';
    checks.push({
      id: seq,
      reference: `QC${String(seq).padStart(4, '0')}`,
      title: 'Pemeriksaan Organoleptik & CoA Bahan Baku Masuk',
      controlPointId: 1,
      productId: firstPo.productId ?? rmProduct?.id ?? fgProduct!.id,
      lotId: firstRmLot?.id ?? null,
      moId: null,
      poId: firstPo.id,
      soId: null,
      cmrId: null,
      sourceDoc: `WH/IN/${firstPo.poNumber}`,
      operationType: 'receipts',
      testType: 'pass_fail',
      teamName: 'Tim QA / QC CPOBAB',
      responsible: 'Tim QA / QC CPOBAB',
      state: poDone ? 'passed' : 'todo',
      measureValue: null,
      toleranceMin: null,
      toleranceMax: null,
      uom: 'Unit',
      notes: poDone ? 'CoA vendor lengkap dan kondisi fisik kemasan baik.' : 'Menunggu inspeksi penerimaan bahan.',
      checkedAt: poDone ? today : null,
      createdAt: today,
    });
    seq += 1;
  }

  if (firstSo && (firstSo.productId || fgProduct?.id)) {
    const soDone = ['delivered', 'delivered_unlocked', 'invoiced', 'invoiced_unlocked'].includes(
      firstSo.state
    );
    checks.push({
      id: seq,
      reference: `QC${String(seq).padStart(4, '0')}`,
      title: 'Inspeksi Akhir Release Barang Jadi sebelum Pengiriman (DO)',
      controlPointId: 4,
      productId: firstSo.productId ?? fgProduct!.id,
      lotId: firstFgLot?.id ?? null,
      moId: null,
      poId: null,
      soId: firstSo.id,
      cmrId: null,
      sourceDoc: `WH/OUT/${firstSo.orderNumber}`,
      operationType: 'deliveries',
      testType: 'pass_fail',
      teamName: 'Tim QA / QC CPOBAB',
      responsible: 'Tim QA / QC CPOBAB',
      state: soDone ? 'passed' : 'todo',
      measureValue: null,
      toleranceMin: null,
      toleranceMax: null,
      uom: 'Unit',
      notes: soDone
        ? 'Lot barang jadi telah dirilis QA dan siap dikirim ke klien.'
        : 'Menunggu verifikasi akhir sebelum validasi DO Gudang.',
      checkedAt: soDone ? today : null,
      createdAt: today,
    });
    seq += 1;
  }

  if (checks.length === 0 && fgProduct) {
    checks.push({
      id: 1,
      reference: 'QC0001',
      title: 'Uji Kadar Air & Homogenitas Pencampuran (IPC)',
      controlPointId: 2,
      productId: fgProduct.id,
      lotId: firstFgLot?.id ?? null,
      moId: null,
      poId: null,
      soId: null,
      cmrId: null,
      sourceDoc: 'IPC-SHIFT-1',
      operationType: 'manufacturing',
      testType: 'measure',
      teamName: 'Lab Mikrobiologi & Kimia',
      responsible: 'Tim QA / QC CPOBAB',
      state: 'todo',
      measureValue: null,
      toleranceMin: 3.0,
      toleranceMax: 10.0,
      uom: '%',
      notes: 'Menunggu hasil pengukuran kadar air sampel batch.',
      checkedAt: null,
      createdAt: today,
    });
  }

  const alerts: QualityAlert[] = fgProduct
    ? [
        {
          id: 1,
          reference: 'QA0001',
          title: 'Verifikasi Ulang Kelembaban Ruang Penyimpanan Bahan Higroskopis',
          checkId: null,
          productId: rmProduct?.id ?? fgProduct.id,
          lotId: firstRmLot?.id ?? null,
          sourceDoc: firstMo?.moNumber || 'WH/Stock/Factory',
          teamName: 'Tim QA / QC CPOBAB',
          responsible: 'Tim QA / QC CPOBAB',
          reason: 'Kadar Air Melebihi Batas Standar (> 10%)',
          priority: 2,
          stage: 'confirmed',
          tags: ['Kadar Air Tinggi', 'Audit CPOBAB'],
          rootCause: 'Fluktuasi RH gudang bahan baku saat shift malam.',
          correctiveAction: 'Aktifkan dehumidifier tambahan dan kalibrasi thermohygrometer harian.',
          createdAt: today,
        },
      ]
    : [];

  return {
    controlPoints,
    checks,
    alerts,
    config: defaultQualityConfig(),
  };
}

function normalizeBundle(raw: Partial<QualityBundle>, ctx?: QcSeedContext): QualityBundle {
  const defaults = buildInitialQualityBundle(ctx);
  return {
    controlPoints: Array.isArray(raw.controlPoints) ? raw.controlPoints : defaults.controlPoints,
    checks: Array.isArray(raw.checks) ? raw.checks : defaults.checks,
    alerts: Array.isArray(raw.alerts) ? raw.alerts : defaults.alerts,
    config:
      raw.config && Array.isArray(raw.config.teams)
        ? {
            teams: raw.config.teams,
            tags: Array.isArray(raw.config.tags) ? raw.config.tags : defaults.config.tags,
            reasons: Array.isArray(raw.config.reasons)
              ? raw.config.reasons
              : defaults.config.reasons,
          }
        : defaults.config,
  };
}

async function readOrSeedQualityStore(
  userId: number,
  ctx?: QcSeedContext,
  preloadedIntegrations?: Array<typeof externalIntegrations.$inferSelect>,
  companyId?: number | null
): Promise<{ rowId: number; bundle: QualityBundle }> {
  const mcReady = isMultiCompanySchemaReady();
  const useCompanyScope = Boolean(mcReady && companyId);

  const existingRows = preloadedIntegrations
    ? preloadedIntegrations.filter(
        (r) =>
          r.category === QC_STORE_CATEGORY &&
          (!useCompanyScope || r.companyId === companyId)
      )
    : mcReady
      ? await db
          .select()
          .from(externalIntegrations)
          .where(
            useCompanyScope && companyId
              ? and(
                  eq(externalIntegrations.userId, userId),
                  eq(externalIntegrations.companyId, companyId),
                  eq(externalIntegrations.category, QC_STORE_CATEGORY)
                )
              : and(
                  eq(externalIntegrations.userId, userId),
                  eq(externalIntegrations.category, QC_STORE_CATEGORY)
                )
          )
          .limit(1)
      : (
          await db
            .select(LEGACY_EXTERNAL_INTEGRATION_COLS)
            .from(externalIntegrations)
            .where(
              and(
                eq(externalIntegrations.userId, userId),
                eq(externalIntegrations.category, QC_STORE_CATEGORY)
              )
            )
            .limit(1)
        ).map(normalizeLegacyExternalIntegration);

  if (existingRows[0]) {
    let parsed: Partial<QualityBundle> = {};
    try {
      parsed = JSON.parse(existingRows[0].customHeaderValue || '{}') as Partial<QualityBundle>;
    } catch {
      parsed = {};
    }
    return { rowId: existingRows[0].id, bundle: normalizeBundle(parsed, ctx) };
  }

  const initial = buildInitialQualityBundle(ctx);
  const insertValues = {
    userId,
    ...(useCompanyScope && companyId ? { companyId } : {}),
    name: QC_STORE_NAME,
    category: QC_STORE_CATEGORY,
    baseUrl: 'internal://qc',
    httpMethod: 'POST',
    authType: 'none',
    envVarName: null,
    customHeaderName: 'X-Internal-Store',
    customHeaderValue: JSON.stringify(initial),
    triggerEvent: 'manual',
    isActive: true,
    lastTestStatus: 'Active',
  };

  const [inserted] = mcReady
    ? await db.insert(externalIntegrations).values(insertValues).returning()
    : await db
        .insert(externalIntegrations)
        .values(insertValues)
        .returning({ id: externalIntegrations.id });

  return { rowId: inserted.id, bundle: initial };
}

async function saveQualityStore(rowId: number, bundle: QualityBundle) {
  await db
    .update(externalIntegrations)
    .set({
      customHeaderValue: JSON.stringify(bundle),
      lastTestedAt: new Date(),
    })
    .where(eq(externalIntegrations.id, rowId));
}

export async function getQualityBundle(
  userId: number,
  ctx?: QcSeedContext,
  preloadedIntegrations?: Array<typeof externalIntegrations.$inferSelect>,
  companyId?: number | null
): Promise<QualityBundle> {
  const { bundle } = await readOrSeedQualityStore(userId, ctx, preloadedIntegrations, companyId);
  return bundle;
}

export async function createQualityControlPoint(
  userId: number,
  input: {
    title: string;
    operationType: string;
    productId?: number | null;
    testType: string;
    teamName?: string;
    measureNorm?: number | null;
    toleranceMin?: number | null;
    toleranceMax?: number | null;
    uom?: string;
    frequencyType?: string;
    frequencyPct?: number;
    instructions?: string;
  },
  companyId?: number | null
) {
  const { rowId, bundle } = await readOrSeedQualityStore(userId, undefined, undefined, companyId);
  const nextId =
    bundle.controlPoints.reduce((max, item) => Math.max(max, item.id), 0) + 1;
  const code = `QCP${String(nextId).padStart(4, '0')}`;
  const validOps = ['receipts', 'manufacturing', 'deliveries'];
  const validTests = ['pass_fail', 'measure', 'instructions'];

  const created: QualityControlPoint = {
    id: nextId,
    code,
    title: input.title.trim().slice(0, 140),
    operationType: validOps.includes(input.operationType)
      ? input.operationType
      : 'manufacturing',
    productId: input.productId ? Number(input.productId) : null,
    testType: validTests.includes(input.testType) ? input.testType : 'pass_fail',
    teamName: input.teamName?.trim() || bundle.config.teams[0]?.name || 'Tim QA / QC CPOBAB',
    measureNorm:
      input.measureNorm !== undefined && input.measureNorm !== null && input.measureNorm !== 0
        ? Number(input.measureNorm)
        : null,
    toleranceMin:
      input.toleranceMin !== undefined && input.toleranceMin !== null
        ? Number(input.toleranceMin)
        : null,
    toleranceMax:
      input.toleranceMax !== undefined && input.toleranceMax !== null
        ? Number(input.toleranceMax)
        : null,
    uom: input.uom?.trim() || 'Unit',
    frequencyType: input.frequencyType || 'all',
    frequencyPct: Math.min(100, Math.max(1, Number(input.frequencyPct) || 100)),
    instructions: input.instructions?.trim() || '',
    isActive: true,
  };

  bundle.controlPoints = [created, ...bundle.controlPoints];
  await saveQualityStore(rowId, bundle);
  return created;
}

export async function updateQualityControlPoint(
  userId: number,
  qcpId: number,
  patch: Partial<QualityControlPoint>,
  companyId?: number | null
) {
  const { rowId, bundle } = await readOrSeedQualityStore(userId, undefined, undefined, companyId);
  const idx = bundle.controlPoints.findIndex((q) => q.id === qcpId);
  if (idx === -1) throw appError('err.qc.qcpNotFound', undefined, 'Titik Kontrol Kualitas (QCP) tidak ditemukan.');

  const current = bundle.controlPoints[idx];
  const updated: QualityControlPoint = {
    ...current,
    ...(patch.title !== undefined ? { title: String(patch.title).trim().slice(0, 140) } : {}),
    ...(patch.operationType !== undefined ? { operationType: String(patch.operationType) } : {}),
    ...(patch.productId !== undefined ? { productId: patch.productId ? Number(patch.productId) : null } : {}),
    ...(patch.testType !== undefined ? { testType: String(patch.testType) } : {}),
    ...(patch.teamName !== undefined ? { teamName: String(patch.teamName) } : {}),
    ...(patch.toleranceMin !== undefined ? { toleranceMin: patch.toleranceMin } : {}),
    ...(patch.toleranceMax !== undefined ? { toleranceMax: patch.toleranceMax } : {}),
    ...(patch.uom !== undefined ? { uom: String(patch.uom) } : {}),
    ...(patch.instructions !== undefined ? { instructions: String(patch.instructions) } : {}),
    ...(patch.isActive !== undefined ? { isActive: Boolean(patch.isActive) } : {}),
  };
  bundle.controlPoints[idx] = updated;
  await saveQualityStore(rowId, bundle);
  return updated;
}

export async function deleteQualityControlPoint(
  userId: number,
  qcpId: number,
  companyId?: number | null
) {
  const { rowId, bundle } = await readOrSeedQualityStore(userId, undefined, undefined, companyId);
  const before = bundle.controlPoints.length;
  bundle.controlPoints = bundle.controlPoints.filter((q) => q.id !== qcpId);
  if (bundle.controlPoints.length === before) {
    throw appError('err.qc.qcpNotFound', undefined, 'Titik Kontrol Kualitas (QCP) tidak ditemukan.');
  }
  await saveQualityStore(rowId, bundle);
  return { deletedId: qcpId };
}

export async function createQualityCheck(
  userId: number,
  input: {
    title: string;
    controlPointId?: number | null;
    productId: number;
    lotId?: number | null;
    moId?: number | null;
    poId?: number | null;
    soId?: number | null;
    cmrId?: number | null;
    sourceDoc?: string;
    operationType: string;
    testType: string;
    teamName?: string;
    responsible?: string;
    toleranceMin?: number | null;
    toleranceMax?: number | null;
    uom?: string;
    notes?: string;
  },
  companyId?: number | null
) {
  const { rowId, bundle } = await readOrSeedQualityStore(userId, undefined, undefined, companyId);
  const nextId = bundle.checks.reduce((max, item) => Math.max(max, item.id), 0) + 1;
  const reference = `QC${String(nextId).padStart(4, '0')}`;
  const today = todayIso();

  const created: QualityCheck = {
    id: nextId,
    reference,
    title: input.title.trim().slice(0, 140),
    controlPointId: input.controlPointId ? Number(input.controlPointId) : null,
    productId: Number(input.productId),
    lotId: input.lotId ? Number(input.lotId) : null,
    moId: input.moId ? Number(input.moId) : null,
    poId: input.poId ? Number(input.poId) : null,
    soId: input.soId ? Number(input.soId) : null,
    cmrId: input.cmrId ? Number(input.cmrId) : null,
    sourceDoc: input.sourceDoc?.trim() || 'Manual QC',
    operationType: ['receipts', 'manufacturing', 'deliveries'].includes(input.operationType)
      ? input.operationType
      : 'manufacturing',
    testType: ['pass_fail', 'measure', 'instructions'].includes(input.testType)
      ? input.testType
      : 'pass_fail',
    teamName: input.teamName?.trim() || bundle.config.teams[0]?.name || 'Tim QA / QC CPOBAB',
    responsible: input.responsible?.trim() || 'Tim QA / QC CPOBAB',
    state: 'todo',
    measureValue: null,
    toleranceMin:
      input.toleranceMin !== undefined && input.toleranceMin !== null
        ? Number(input.toleranceMin)
        : null,
    toleranceMax:
      input.toleranceMax !== undefined && input.toleranceMax !== null
        ? Number(input.toleranceMax)
        : null,
    uom: input.uom?.trim() || 'Unit',
    notes: input.notes?.trim() || '',
    checkedAt: null,
    createdAt: today,
  };

  bundle.checks = [created, ...bundle.checks];
  await saveQualityStore(rowId, bundle);
  return created;
}

export async function evaluateQualityCheck(
  userId: number,
  checkId: number,
  input: {
    outcome: 'passed' | 'failed' | 'todo';
    measureValue?: number | null;
    notes?: string;
    actorName?: string;
    actorUserId?: number | null;
  },
  companyId?: number | null
) {
  const { rowId, bundle } = await readOrSeedQualityStore(userId, undefined, undefined, companyId);
  const idx = bundle.checks.findIndex((c) => c.id === checkId);
  if (idx === -1) throw appError('err.qc.checkNotFound', undefined, 'Dokumen Pemeriksaan Kualitas tidak ditemukan.');

  const current = bundle.checks[idx];
  let resolvedState: 'todo' | 'passed' | 'failed' = input.outcome;
  const measureVal =
    input.measureValue !== undefined && input.measureValue !== null
      ? Number(input.measureValue)
      : current.measureValue;

  if (
    current.testType === 'measure' &&
    input.outcome !== 'todo' &&
    measureVal !== null &&
    Number.isFinite(measureVal)
  ) {
    if (
      (current.toleranceMin !== null && measureVal < current.toleranceMin) ||
      (current.toleranceMax !== null && measureVal > current.toleranceMax)
    ) {
      resolvedState = 'failed';
    }
  }

  const today = todayIso();
  const updatedCheck: QualityCheck = {
    ...current,
    state: resolvedState,
    measureValue: measureVal,
    notes: input.notes !== undefined ? input.notes.trim() : current.notes,
    responsible: input.actorName?.trim() || current.responsible,
    checkedAt: resolvedState === 'todo' ? null : today,
  };

  bundle.checks[idx] = updatedCheck;
  await saveQualityStore(rowId, bundle);

  // Sync linked Stock Lot QC status in PostgreSQL if present
  if (updatedCheck.lotId && (resolvedState === 'passed' || resolvedState === 'failed')) {
    await db
      .update(stockLots)
      .set({ qcStatus: resolvedState === 'passed' ? 'passed' : 'rejected' })
      .where(and(eq(stockLots.id, updatedCheck.lotId), eq(stockLots.userId, userId)));
  }

  // Sync linked MO QC notes if present
  if (updatedCheck.moId && (resolvedState === 'passed' || resolvedState === 'failed')) {
    const statusLabel = resolvedState === 'passed' ? 'LULUS QC' : 'GAGAL QC';
    const measureText =
      updatedCheck.testType === 'measure' && updatedCheck.measureValue !== null
        ? ` (${updatedCheck.measureValue} ${updatedCheck.uom})`
        : '';
    const noteLine = `[${updatedCheck.reference} ${statusLabel}${measureText}] ${
      updatedCheck.notes || updatedCheck.title
    }`.slice(0, 300);

    await db
      .update(manufacturingOrders)
      .set({ qcNotes: noteLine })
      .where(
        and(eq(manufacturingOrders.id, updatedCheck.moId), eq(manufacturingOrders.userId, userId))
      );
  }

  await writeAuditLog(db, {
    companyId: companyId ?? null,
    userId: input.actorUserId ?? userId,
    action: 'qc_decision',
    entityType: 'quality_check',
    entityId: updatedCheck.id,
    summary: `Keputusan QC ${updatedCheck.reference} (${updatedCheck.title}): ${resolvedState.toUpperCase()}`,
    beforeJson: JSON.stringify({ state: current.state, measureValue: current.measureValue }),
    afterJson: JSON.stringify({
      state: updatedCheck.state,
      measureValue: updatedCheck.measureValue,
      lotId: updatedCheck.lotId ?? null,
      moId: updatedCheck.moId ?? null,
    }),
  });

  return updatedCheck;
}

export async function syncQualityChecksFromOperations(
  userId: number,
  ctx: QcSeedContext,
  actorName?: string,
  companyId?: number | null
) {
  const { rowId, bundle } = await readOrSeedQualityStore(userId, ctx, undefined, companyId);
  const existingKeys = new Set(
    bundle.checks.map((c) => {
      if (c.moId) return `mo:${c.moId}`;
      if (c.poId) return `po:${c.poId}`;
      if (c.soId) return `so:${c.soId}`;
      if (c.cmrId) return `cmr:${c.cmrId}`;
      return `ref:${c.sourceDoc}`;
    })
  );

  let nextId = bundle.checks.reduce((max, item) => Math.max(max, item.id), 0) + 1;
  const today = todayIso();
  const added: QualityCheck[] = [];

  const qcpReceipts = bundle.controlPoints.find(
    (q) => q.isActive && q.operationType === 'receipts'
  );
  const qcpMfg = bundle.controlPoints.find(
    (q) => q.isActive && q.operationType === 'manufacturing'
  );
  const qcpDeliveries = bundle.controlPoints.find(
    (q) => q.isActive && q.operationType === 'deliveries'
  );

  for (const mo of ctx.manufacturingOrders) {
    if (existingKeys.has(`mo:${mo.id}`)) continue;
    const lot = ctx.stockLots.find((l) => l.lotNumber === mo.batchLotNumber);
    const moDone = mo.stage === 'qc_passed' || mo.stage === 'done';
    const check: QualityCheck = {
      id: nextId,
      reference: `QC${String(nextId).padStart(4, '0')}`,
      title: qcpMfg?.title || 'Inspeksi Batch Produksi CPOBAB',
      controlPointId: qcpMfg?.id ?? null,
      productId: mo.productId,
      lotId: lot?.id ?? null,
      moId: mo.id,
      poId: null,
      soId: null,
      cmrId: null,
      sourceDoc: mo.moNumber,
      operationType: 'manufacturing',
      testType: qcpMfg?.testType || 'measure',
      teamName: qcpMfg?.teamName || 'Tim QA / QC CPOBAB',
      responsible: actorName || 'Tim QA / QC CPOBAB',
      state: moDone ? 'passed' : 'todo',
      measureValue: moDone ? qcpMfg?.measureNorm ?? 7.5 : null,
      toleranceMin: qcpMfg?.toleranceMin ?? 3.0,
      toleranceMax: qcpMfg?.toleranceMax ?? 10.0,
      uom: qcpMfg?.uom || '%',
      notes: mo.qcNotes || 'Pemeriksaan otomatis dari Manufacturing Order aktif.',
      checkedAt: moDone ? today : null,
      createdAt: today,
    };
    added.push(check);
    nextId += 1;
  }

  const fallbackProductId = ctx.products[0]?.id ?? 0;

  for (const po of ctx.purchaseOrders.filter((p) => p.state !== 'cancelled')) {
    if (existingKeys.has(`po:${po.id}`)) continue;
    if (!po.productId && !fallbackProductId) continue;
    const poDone = po.state === 'received';
    const check: QualityCheck = {
      id: nextId,
      reference: `QC${String(nextId).padStart(4, '0')}`,
      title: qcpReceipts?.title || 'Inspeksi Bahan Baku Masuk (PO)',
      controlPointId: qcpReceipts?.id ?? null,
      productId: po.productId ?? fallbackProductId,
      lotId: null,
      moId: null,
      poId: po.id,
      soId: null,
      cmrId: null,
      sourceDoc: `WH/IN/${po.poNumber}`,
      operationType: 'receipts',
      testType: qcpReceipts?.testType || 'pass_fail',
      teamName: qcpReceipts?.teamName || 'Tim QA / QC CPOBAB',
      responsible: actorName || 'Tim QA / QC CPOBAB',
      state: poDone ? 'passed' : 'todo',
      measureValue: null,
      toleranceMin: null,
      toleranceMax: null,
      uom: 'Unit',
      notes: 'Inspeksi organoleptik & CoA penerimaan supplier.',
      checkedAt: poDone ? today : null,
      createdAt: today,
    };
    added.push(check);
    nextId += 1;
  }

  for (const so of ctx.salesOrders.filter((s) => s.state !== 'draft' && s.state !== 'cancelled')) {
    if (existingKeys.has(`so:${so.id}`)) continue;
    if (!so.productId && !fallbackProductId) continue;
    const soDone = ['delivered', 'delivered_unlocked', 'invoiced', 'invoiced_unlocked'].includes(
      so.state
    );
    const check: QualityCheck = {
      id: nextId,
      reference: `QC${String(nextId).padStart(4, '0')}`,
      title: qcpDeliveries?.title || 'Release Produk Jadi Sebelum Delivery Order',
      controlPointId: qcpDeliveries?.id ?? null,
      productId: so.productId ?? fallbackProductId,
      lotId: null,
      moId: null,
      poId: null,
      soId: so.id,
      cmrId: null,
      sourceDoc: `WH/OUT/${so.orderNumber}`,
      operationType: 'deliveries',
      testType: qcpDeliveries?.testType || 'pass_fail',
      teamName: qcpDeliveries?.teamName || 'Tim QA / QC CPOBAB',
      responsible: actorName || 'Tim QA / QC CPOBAB',
      state: soDone ? 'passed' : 'todo',
      measureValue: null,
      toleranceMin: null,
      toleranceMax: null,
      uom: 'Unit',
      notes: 'Pemeriksaan akhir kemasan & release barang jadi DO.',
      checkedAt: soDone ? today : null,
      createdAt: today,
    };
    added.push(check);
    nextId += 1;
  }

  if (added.length > 0) {
    bundle.checks = [...added, ...bundle.checks];
    await saveQualityStore(rowId, bundle);
  }

  return { addedCount: added.length, checks: bundle.checks };
}

export async function createQualityAlert(
  userId: number,
  input: {
    title: string;
    checkId?: number | null;
    productId: number;
    lotId?: number | null;
    sourceDoc?: string;
    teamName?: string;
    responsible?: string;
    reason?: string;
    priority?: 1 | 2 | 3;
    tags?: string[];
    rootCause?: string;
    correctiveAction?: string;
  },
  companyId?: number | null
) {
  const { rowId, bundle } = await readOrSeedQualityStore(userId, undefined, undefined, companyId);
  const nextId = bundle.alerts.reduce((max, item) => Math.max(max, item.id), 0) + 1;
  const reference = `QA${String(nextId).padStart(4, '0')}`;
  const today = todayIso();

  const created: QualityAlert = {
    id: nextId,
    reference,
    title: input.title.trim().slice(0, 140),
    checkId: input.checkId ? Number(input.checkId) : null,
    productId: Number(input.productId),
    lotId: input.lotId ? Number(input.lotId) : null,
    sourceDoc: input.sourceDoc?.trim() || 'Internal QA',
    teamName: input.teamName?.trim() || bundle.config.teams[0]?.name || 'Tim QA / QC CPOBAB',
    responsible: input.responsible?.trim() || 'Tim QA / QC CPOBAB',
    reason: input.reason?.trim() || bundle.config.reasons[0]?.name || 'Deviasi Kualitas',
    priority: input.priority === 3 ? 3 : input.priority === 1 ? 1 : 2,
    stage: 'new',
    tags: Array.isArray(input.tags) ? input.tags : [],
    rootCause: input.rootCause?.trim() || '',
    correctiveAction: input.correctiveAction?.trim() || '',
    createdAt: today,
  };

  bundle.alerts = [created, ...bundle.alerts];
  await saveQualityStore(rowId, bundle);
  return created;
}

export async function updateQualityAlert(
  userId: number,
  alertId: number,
  patch: Partial<QualityAlert>,
  companyId?: number | null
) {
  const { rowId, bundle } = await readOrSeedQualityStore(userId, undefined, undefined, companyId);
  const idx = bundle.alerts.findIndex((a) => a.id === alertId);
  if (idx === -1) throw appError('err.qc.alertNotFound', undefined, 'Peringatan Kualitas (Quality Alert) tidak ditemukan.');

  const validStages = ['new', 'confirmed', 'progress', 'solved'];
  const current = bundle.alerts[idx];
  const updated: QualityAlert = {
    ...current,
    ...(patch.title !== undefined ? { title: String(patch.title).trim().slice(0, 140) } : {}),
    ...(patch.stage !== undefined && validStages.includes(String(patch.stage))
      ? { stage: String(patch.stage) }
      : {}),
    ...(patch.priority !== undefined
      ? { priority: patch.priority === 3 ? 3 : patch.priority === 1 ? 1 : 2 }
      : {}),
    ...(patch.reason !== undefined ? { reason: String(patch.reason) } : {}),
    ...(patch.responsible !== undefined ? { responsible: String(patch.responsible) } : {}),
    ...(patch.teamName !== undefined ? { teamName: String(patch.teamName) } : {}),
    ...(patch.tags !== undefined && Array.isArray(patch.tags) ? { tags: patch.tags } : {}),
    ...(patch.rootCause !== undefined ? { rootCause: String(patch.rootCause) } : {}),
    ...(patch.correctiveAction !== undefined
      ? { correctiveAction: String(patch.correctiveAction) }
      : {}),
  };

  bundle.alerts[idx] = updated;
  await saveQualityStore(rowId, bundle);
  return updated;
}

export async function updateQualityConfig(
  userId: number,
  configPatch: Partial<QualityConfig>,
  companyId?: number | null
) {
  const { rowId, bundle } = await readOrSeedQualityStore(userId, undefined, undefined, companyId);
  bundle.config = {
    teams: Array.isArray(configPatch.teams) ? configPatch.teams : bundle.config.teams,
    tags: Array.isArray(configPatch.tags) ? configPatch.tags : bundle.config.tags,
    reasons: Array.isArray(configPatch.reasons) ? configPatch.reasons : bundle.config.reasons,
  };
  await saveQualityStore(rowId, bundle);
  return bundle.config;
}
