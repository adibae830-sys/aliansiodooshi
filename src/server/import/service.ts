// ============================================================================
// ODOO IMPORT SERVICE — PARTNERS & PRODUCTS
// - Dry-run preview (no mutations)
// - Idempotent commit per batch (<= 500 rows) via (COALESCE(company_id,0), external_source, external_id)
//   NOTE: For Partner & Product UI imports, `external_source` is set to:
//     - 'ui_import:<entity>:<batchCode>' so a single batch can be rolled back cleanly.
//   Wait: if a user re-imports the SAME external_id in a NEW batch, we also check
//   by (companyId, externalId) across ui_import:<entity>:* OR explicit source so re-runs
//   stay idempotent while keeping rollback scoped to rows created by that batch!
//   Let's store `externalSource = 'ui_import:<entity>:<batchCode>'` ONLY on newly inserted
//   rows (or keep original externalSource on update so rollback never deletes pre-existing records!).
// - Strictly parameterized Drizzle queries.
// - Audit logs written on commit and rollback.
// ============================================================================

import crypto from 'node:crypto';
import { and, desc, eq, inArray, or, sql } from 'drizzle-orm';
import { db } from '../../db';
import { writeAuditLog } from '../../db/companies';
import {
  bomLines,
  boms,
  expenses,
  importBatches,
  invoiceLines,
  invoices,
  journalItems,
  manufacturingOrders,
  partners,
  payments,
  products,
  purchaseOrderLines,
  purchaseOrders,
  repairOrderLines,
  repairOrderOperations,
  repairOrders,
  salesOrderLines,
  salesOrders,
  stockLots,
} from '../../db/schema';
import {
  IMPORT_BATCH_SIZE,
  ImportEntityType,
  ImportNumberFormat,
  ImportRowIssue,
  NormalizedPartnerImportRow,
  NormalizedProductImportRow,
  validatePartnerImportRow,
  validateProductImportRow,
} from './normalize';

export type DbTx = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];

export interface ImportActorContext {
  workspaceUserId: number;
  actorUserId: number;
  activeCompanyId: number;
  activeCompanyCode?: string;
}

export interface ImportPreviewRow {
  rowNumber: number;
  externalId: string;
  label: string;
  action: 'insert' | 'update' | 'skip' | 'error';
  matchedBy?: 'external_id' | 'sku_fallback' | null;
  note?: string;
  issues: ImportRowIssue[];
}

export interface ImportPreviewResult {
  entityType: ImportEntityType;
  batchCode: string;
  summary: {
    total: number;
    willInsert: number;
    willUpdate: number;
    willSkip: number;
    failed: number;
    skuFallbackCount: number;
  };
  rows: ImportPreviewRow[];
  issues: ImportRowIssue[];
}

export interface ImportCommitResult {
  batchCode: string;
  externalSource: string;
  entityType: ImportEntityType;
  status: 'completed' | 'partial' | 'failed';
  total: number;
  inserted: number;
  updated: number;
  skipped: number;
  failed: number;
  issues: ImportRowIssue[];
}

export function generateImportBatchCode(entity: ImportEntityType): string {
  const stamp = new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14);
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  const prefix = entity === 'partners' ? 'PRT' : 'PRD';
  return `${prefix}-${stamp}-${rand}`;
}

export function buildBatchExternalSource(entity: ImportEntityType, batchCode: string): string {
  return `ui_import:${entity}:${batchCode}`;
}

function assertBatchLength(rows: unknown[]): void {
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error('Tidak ada baris data yang dikirim.');
  }
  if (rows.length > IMPORT_BATCH_SIZE) {
    throw new Error(
      `Maksimal ${IMPORT_BATCH_SIZE} baris per batch request (diterima ${rows.length} baris).`
    );
  }
}

function assertValidBatchCode(raw?: string | null): string | null {
  if (!raw) return null;
  const s = String(raw).trim();
  if (!/^[A-Z0-9][A-Z0-9_-]{5,60}$/.test(s)) {
    throw new Error('Format batchCode tidak valid.');
  }
  return s;
}

// ============================================================================
// PARTNERS IMPORT (PREVIEW & COMMIT)
// Decision #3: isolated to activeCompanyId by default; shareToAllCompanies explicit.
// Decision #4: external_id REQUIRED; NO name matching fallback.
// ============================================================================
export async function previewPartnersImport(
  tx: DbTx,
  ctx: ImportActorContext,
  rawRows: Array<Record<string, unknown>>,
  options?: {
    batchCode?: string;
    rowOffset?: number;
    shareToAllCompanies?: boolean;
  }
): Promise<ImportPreviewResult> {
  assertBatchLength(rawRows);
  const batchCode = assertValidBatchCode(options?.batchCode) || generateImportBatchCode('partners');
  const shareToAll = Boolean(options?.shareToAllCompanies);
  const rowOffset = Math.max(0, Math.floor(Number(options?.rowOffset || 0)));

  const parsed: Array<{
    rowNumber: number;
    rawExtId: string;
    ok: boolean;
    data?: NormalizedPartnerImportRow;
    issues: ImportRowIssue[];
  }> = [];
  const seenExtIds = new Set<string>();
  const extIdsToLookup: string[] = [];

  for (let i = 0; i < rawRows.length; i++) {
    const rowNum = rowOffset + i + 2; // +2 for 1-based Excel row with header at row 1
    const res = validatePartnerImportRow(rawRows[i] || {}, rowNum, {
      shareToAllCompanies: shareToAll,
    });
    const rawExtId = res.data?.externalId || res.issues[0]?.externalId || '';
    if (res.ok && res.data) {
      if (seenExtIds.has(res.data.externalId)) {
        parsed.push({
          rowNumber: rowNum,
          rawExtId: res.data.externalId,
          ok: false,
          issues: [
            {
              row: rowNum,
              externalId: res.data.externalId,
              field: 'external_id',
              code: 'DUPLICATE_IN_FILE',
              message: `external_id "${res.data.externalId}" duplikat di dalam batch.`,
            },
          ],
        });
        continue;
      }
      seenExtIds.add(res.data.externalId);
      extIdsToLookup.push(res.data.externalId);
    }
    parsed.push({ rowNumber: rowNum, rawExtId, ok: res.ok, data: res.data, issues: res.issues });
  }

  // Scope lookup strictly by active company (unless explicitly shared)
  const existingRows =
    extIdsToLookup.length > 0
      ? await tx
          .select({
            id: partners.id,
            externalId: partners.externalId,
            externalSource: partners.externalSource,
            name: partners.name,
            companyId: partners.companyId,
            isShared: partners.isShared,
          })
          .from(partners)
          .where(
            and(
              inArray(partners.externalId, extIdsToLookup),
              eq(partners.companyId, ctx.activeCompanyId)
            )
          )
      : [];

  const existingByExtId = new Map<string, (typeof existingRows)[number]>();
  for (const row of existingRows) {
    if (row.externalId) existingByExtId.set(row.externalId, row);
  }

  const previewRows: ImportPreviewRow[] = [];
  const allIssues: ImportRowIssue[] = [];
  let willInsert = 0;
  let willUpdate = 0;
  let willSkip = 0;
  let failed = 0;

  for (const p of parsed) {
    if (!p.ok || !p.data) {
      failed++;
      allIssues.push(...p.issues);
      previewRows.push({
        rowNumber: p.rowNumber,
        externalId: p.rawExtId,
        label: String(rawRows[p.rowNumber - rowOffset - 2]?.name || '-'),
        action: 'error',
        matchedBy: null,
        issues: p.issues,
      });
      continue;
    }
    const existing = existingByExtId.get(p.data.externalId);
    if (existing) {
      willUpdate++;
      previewRows.push({
        rowNumber: p.rowNumber,
        externalId: p.data.externalId,
        label: p.data.name,
        action: 'update',
        matchedBy: 'external_id',
        note: `Cocok via external_id (ID #${existing.id}: ${existing.name})`,
        issues: [],
      });
    } else {
      willInsert++;
      previewRows.push({
        rowNumber: p.rowNumber,
        externalId: p.data.externalId,
        label: p.data.name,
        action: 'insert',
        matchedBy: null,
        note: shareToAll ? 'Akan dibuat sebagai data shared lintas PT' : 'Akan dibuat untuk PT aktif',
        issues: [],
      });
    }
  }

  return {
    entityType: 'partners',
    batchCode,
    summary: {
      total: rawRows.length,
      willInsert,
      willUpdate,
      willSkip,
      failed,
      skuFallbackCount: 0,
    },
    rows: previewRows,
    issues: allIssues,
  };
}

export async function commitPartnersImportBatch(
  tx: DbTx,
  ctx: ImportActorContext,
  rawRows: Array<Record<string, unknown>>,
  options: {
    batchCode: string;
    fileName?: string;
    fileSha256?: string;
    rowOffset?: number;
    shareToAllCompanies?: boolean;
    totalChunks?: number;
    chunkIndex?: number;
  }
): Promise<ImportCommitResult> {
  assertBatchLength(rawRows);
  const batchCode = assertValidBatchCode(options.batchCode);
  if (!batchCode) throw new Error('batchCode wajib diisi saat commit.');

  const externalSource = buildBatchExternalSource('partners', batchCode);
  const shareToAll = Boolean(options.shareToAllCompanies);
  const rowOffset = Math.max(0, Math.floor(Number(options.rowOffset || 0)));

  // Ensure import_batches record exists (idempotent across chunks)
  const [existingBatch] = await tx
    .select()
    .from(importBatches)
    .where(
      and(
        eq(importBatches.companyId, ctx.activeCompanyId),
        eq(importBatches.batchCode, batchCode)
      )
    )
    .limit(1);

  if (existingBatch && existingBatch.status === 'rolled_back') {
    throw new Error(`Batch ${batchCode} sudah dibatalkan dan tidak dapat dipakai ulang.`);
  }

  let batchId = existingBatch?.id;
  if (!batchId) {
    const [createdBatch] = await tx
      .insert(importBatches)
      .values({
        companyId: ctx.activeCompanyId,
        entityType: 'partners',
        batchCode,
        externalSource,
        fileName: options.fileName ? String(options.fileName).slice(0, 200) : null,
        fileSha256: options.fileSha256 ? String(options.fileSha256).slice(0, 64) : null,
        status: 'committing',
        shareToAllCompanies: shareToAll,
        createdByUserId: ctx.actorUserId,
      })
      .returning({ id: importBatches.id });
    batchId = createdBatch.id;
  }

  const seenExtIds = new Set<string>();
  const validRows: NormalizedPartnerImportRow[] = [];
  const issues: ImportRowIssue[] = [];
  let failed = 0;

  for (let i = 0; i < rawRows.length; i++) {
    const rowNum = rowOffset + i + 2;
    const res = validatePartnerImportRow(rawRows[i] || {}, rowNum, {
      shareToAllCompanies: shareToAll,
    });
    if (!res.ok || !res.data) {
      failed++;
      issues.push(...res.issues);
      continue;
    }
    if (seenExtIds.has(res.data.externalId)) {
      failed++;
      issues.push({
        row: rowNum,
        externalId: res.data.externalId,
        field: 'external_id',
        code: 'DUPLICATE_IN_FILE',
        message: `external_id "${res.data.externalId}" duplikat di dalam batch.`,
      });
      continue;
    }
    seenExtIds.add(res.data.externalId);
    validRows.push(res.data);
  }

  const extIds = validRows.map((r) => r.externalId);
  const existingRows =
    extIds.length > 0
      ? await tx
          .select({
            id: partners.id,
            externalId: partners.externalId,
            externalSource: partners.externalSource,
          })
          .from(partners)
          .where(
            and(
              inArray(partners.externalId, extIds),
              eq(partners.companyId, ctx.activeCompanyId)
            )
          )
      : [];

  const existingByExtId = new Map(
    existingRows.filter((r) => r.externalId).map((r) => [r.externalId!, r])
  );

  let inserted = 0;
  let updated = 0;
  let skipped = 0;

  for (const row of validRows) {
    const existing = existingByExtId.get(row.externalId);
    if (existing) {
      // Preserve original externalSource so rollback only removes rows CREATED by this batch
      await tx
        .update(partners)
        .set({
          name: row.name,
          partnerType: row.partnerType,
          phone: row.phone,
          email: row.email,
          city: row.city,
          address: row.address,
          npwp: row.npwp,
          bpomRegPrefix: row.bpomRegPrefix,
          notes: row.notes,
          isShared: row.isShared,
        })
        .where(and(eq(partners.id, existing.id), eq(partners.companyId, ctx.activeCompanyId)));
      updated++;
    } else {
      await tx.insert(partners).values({
        userId: ctx.workspaceUserId,
        companyId: ctx.activeCompanyId,
        isShared: row.isShared,
        name: row.name,
        partnerType: row.partnerType,
        phone: row.phone,
        email: row.email,
        city: row.city,
        address: row.address,
        npwp: row.npwp,
        bpomRegPrefix: row.bpomRegPrefix,
        notes: row.notes,
        externalSource,
        externalId: row.externalId,
      });
      inserted++;
    }
  }

  const chunkStatus: 'completed' | 'partial' | 'failed' =
    failed > 0 && inserted + updated === 0 ? 'failed' : failed > 0 ? 'partial' : 'completed';

  const isLastChunk =
    options.totalChunks === undefined ||
    options.chunkIndex === undefined ||
    options.chunkIndex + 1 >= options.totalChunks;

  const prevTotal = existingBatch?.totalRows || 0;
  const prevInserted = existingBatch?.insertedCount || 0;
  const prevUpdated = existingBatch?.updatedCount || 0;
  const prevSkipped = existingBatch?.skippedCount || 0;
  const prevFailed = existingBatch?.failedCount || 0;
  const nextTotalFailed = prevFailed + failed;
  const nextTotalOk = prevInserted + inserted + prevUpdated + updated;
  const batchStatus: 'committing' | 'completed' | 'partial' | 'failed' = !isLastChunk
    ? 'committing'
    : nextTotalFailed > 0 && nextTotalOk === 0
      ? 'failed'
      : nextTotalFailed > 0
        ? 'partial'
        : 'completed';

  await tx
    .update(importBatches)
    .set({
      totalRows: prevTotal + rawRows.length,
      insertedCount: prevInserted + inserted,
      updatedCount: prevUpdated + updated,
      skippedCount: prevSkipped + skipped,
      failedCount: nextTotalFailed,
      status: batchStatus,
      errorSummaryJson: issues.length > 0 ? JSON.stringify(issues.slice(0, 100)) : existingBatch?.errorSummaryJson || null,
      committedAt: isLastChunk ? new Date() : existingBatch?.committedAt || null,
      updatedAt: new Date(),
    })
    .where(eq(importBatches.id, batchId));

  await writeAuditLog(tx, {
    companyId: ctx.activeCompanyId,
    userId: ctx.actorUserId,
    action: 'import_data_commit',
    entityType: 'partner',
    entityId: batchId,
    summary: `Impor batch Partner ${batchCode}: ${inserted} baru, ${updated} diperbarui, ${failed} gagal`,
    afterJson: JSON.stringify({
      batchCode,
      externalSource,
      chunkIndex: options.chunkIndex ?? 0,
      totalChunks: options.totalChunks ?? 1,
      inserted,
      updated,
      skipped,
      failed,
      shareToAllCompanies: shareToAll,
    }),
  });

  return {
    batchCode,
    externalSource,
    entityType: 'partners',
    status: chunkStatus,
    total: rawRows.length,
    inserted,
    updated,
    skipped,
    failed,
    issues,
  };
}

// ============================================================================
// PRODUCTS IMPORT (PREVIEW & COMMIT — helper ready for Step 2 UI)
// Decision #3: isolated to activeCompanyId by default; shareToAllCompanies explicit.
// Decision #4: external_id REQUIRED; optional SKU fallback flagged clearly in preview.
// ============================================================================
export async function previewProductsImport(
  tx: DbTx,
  ctx: ImportActorContext,
  rawRows: Array<Record<string, unknown>>,
  options?: {
    batchCode?: string;
    rowOffset?: number;
    numberFormat?: ImportNumberFormat;
    shareToAllCompanies?: boolean;
    allowSkuFallback?: boolean;
  }
): Promise<ImportPreviewResult> {
  assertBatchLength(rawRows);
  const batchCode = assertValidBatchCode(options?.batchCode) || generateImportBatchCode('products');
  const shareToAll = Boolean(options?.shareToAllCompanies);
  const allowSkuFallback = Boolean(options?.allowSkuFallback);
  const rowOffset = Math.max(0, Math.floor(Number(options?.rowOffset || 0)));

  const parsed: Array<{
    rowNumber: number;
    rawExtId: string;
    ok: boolean;
    data?: NormalizedProductImportRow;
    issues: ImportRowIssue[];
  }> = [];
  const seenExtIds = new Set<string>();
  const extIdsToLookup: string[] = [];
  const skusToLookup: string[] = [];
  const ownerPartnerExtIds = new Set<string>();

  for (let i = 0; i < rawRows.length; i++) {
    const rowNum = rowOffset + i + 2;
    const res = validateProductImportRow(rawRows[i] || {}, rowNum, {
      numberFormat: options?.numberFormat || 'en-US',
      shareToAllCompanies: shareToAll,
    });
    const rawExtId = res.data?.externalId || res.issues[0]?.externalId || '';
    if (res.ok && res.data) {
      if (seenExtIds.has(res.data.externalId)) {
        parsed.push({
          rowNumber: rowNum,
          rawExtId: res.data.externalId,
          ok: false,
          issues: [
            {
              row: rowNum,
              externalId: res.data.externalId,
              field: 'external_id',
              code: 'DUPLICATE_IN_FILE',
              message: `external_id "${res.data.externalId}" duplikat di dalam batch.`,
            },
          ],
        });
        continue;
      }
      seenExtIds.add(res.data.externalId);
      extIdsToLookup.push(res.data.externalId);
      if (allowSkuFallback) skusToLookup.push(res.data.sku);
      if (res.data.ownerPartnerExternalId) {
        ownerPartnerExtIds.add(res.data.ownerPartnerExternalId);
      }
    }
    parsed.push({ rowNumber: rowNum, rawExtId, ok: res.ok, data: res.data, issues: res.issues });
  }

  const [existingByExtRows, existingBySkuRows, ownerPartnerRows] = await Promise.all([
    extIdsToLookup.length > 0
      ? tx
          .select({ id: products.id, externalId: products.externalId, sku: products.sku, name: products.name })
          .from(products)
          .where(
            and(
              inArray(products.externalId, extIdsToLookup),
              eq(products.companyId, ctx.activeCompanyId)
            )
          )
      : Promise.resolve([]),
    allowSkuFallback && skusToLookup.length > 0
      ? tx
          .select({ id: products.id, sku: products.sku, name: products.name, externalId: products.externalId })
          .from(products)
          .where(
            and(inArray(products.sku, skusToLookup), eq(products.companyId, ctx.activeCompanyId))
          )
      : Promise.resolve([]),
    ownerPartnerExtIds.size > 0
      ? tx
          .select({ id: partners.id, externalId: partners.externalId })
          .from(partners)
          .where(
            and(
              inArray(partners.externalId, Array.from(ownerPartnerExtIds)),
              or(eq(partners.companyId, ctx.activeCompanyId), eq(partners.isShared, true))
            )
          )
      : Promise.resolve([]),
  ]);

  const byExtId = new Map(existingByExtRows.filter((r) => r.externalId).map((r) => [r.externalId!, r]));
  const bySku = new Map(existingBySkuRows.map((r) => [r.sku.toLowerCase(), r]));
  const partnerByExtId = new Map(
    ownerPartnerRows.filter((r) => r.externalId).map((r) => [r.externalId!, r.id])
  );

  const previewRows: ImportPreviewRow[] = [];
  const allIssues: ImportRowIssue[] = [];
  let willInsert = 0;
  let willUpdate = 0;
  let willSkip = 0;
  let failed = 0;
  let skuFallbackCount = 0;

  for (const p of parsed) {
    if (!p.ok || !p.data) {
      failed++;
      allIssues.push(...p.issues);
      previewRows.push({
        rowNumber: p.rowNumber,
        externalId: p.rawExtId,
        label: String(rawRows[p.rowNumber - rowOffset - 2]?.name || '-'),
        action: 'error',
        matchedBy: null,
        issues: p.issues,
      });
      continue;
    }

    if (p.data.ownerPartnerExternalId && !partnerByExtId.has(p.data.ownerPartnerExternalId)) {
      const refIssue: ImportRowIssue = {
        row: p.rowNumber,
        externalId: p.data.externalId,
        field: 'owner_partner_external_id',
        code: 'PARTNER_NOT_FOUND',
        message: `Partner pemilik "${p.data.ownerPartnerExternalId}" tidak ditemukan di perusahaan aktif.`,
      };
      failed++;
      allIssues.push(refIssue);
      previewRows.push({
        rowNumber: p.rowNumber,
        externalId: p.data.externalId,
        label: p.data.name,
        action: 'error',
        matchedBy: null,
        issues: [refIssue],
      });
      continue;
    }

    const matchExt = byExtId.get(p.data.externalId);
    if (matchExt) {
      willUpdate++;
      previewRows.push({
        rowNumber: p.rowNumber,
        externalId: p.data.externalId,
        label: `${p.data.sku} — ${p.data.name}`,
        action: 'update',
        matchedBy: 'external_id',
        note: `Cocok via external_id (ID #${matchExt.id})`,
        issues: [],
      });
      continue;
    }

    const matchSku = allowSkuFallback ? bySku.get(p.data.sku.toLowerCase()) : undefined;
    if (matchSku) {
      willUpdate++;
      skuFallbackCount++;
      previewRows.push({
        rowNumber: p.rowNumber,
        externalId: p.data.externalId,
        label: `${p.data.sku} — ${p.data.name}`,
        action: 'update',
        matchedBy: 'sku_fallback',
        note: `FALLBACK SKU: cocok ke produk #${matchSku.id} (${matchSku.name}) — butuh konfirmasi.`,
        issues: [],
      });
      continue;
    }

    willInsert++;
    previewRows.push({
      rowNumber: p.rowNumber,
      externalId: p.data.externalId,
      label: `${p.data.sku} — ${p.data.name}`,
      action: 'insert',
      matchedBy: null,
      note: shareToAll ? 'Akan dibuat sebagai data shared lintas PT' : 'Akan dibuat untuk PT aktif',
      issues: [],
    });
  }

  return {
    entityType: 'products',
    batchCode,
    summary: {
      total: rawRows.length,
      willInsert,
      willUpdate,
      willSkip,
      failed,
      skuFallbackCount,
    },
    rows: previewRows,
    issues: allIssues,
  };
}

export async function commitProductsImportBatch(
  tx: DbTx,
  ctx: ImportActorContext,
  rawRows: Array<Record<string, unknown>>,
  options: {
    batchCode: string;
    fileName?: string;
    fileSha256?: string;
    rowOffset?: number;
    numberFormat?: ImportNumberFormat;
    shareToAllCompanies?: boolean;
    allowSkuFallback?: boolean;
    confirmSkuFallback?: boolean;
    totalChunks?: number;
    chunkIndex?: number;
  }
): Promise<ImportCommitResult> {
  assertBatchLength(rawRows);
  const batchCode = assertValidBatchCode(options.batchCode);
  if (!batchCode) throw new Error('batchCode wajib diisi saat commit.');

  if (options.allowSkuFallback && !options.confirmSkuFallback) {
    throw new Error('Pencocokan fallback SKU membutuhkan konfirmasi eksplisit (confirmSkuFallback: true).');
  }

  const externalSource = buildBatchExternalSource('products', batchCode);
  const shareToAll = Boolean(options.shareToAllCompanies);
  const allowSkuFallback = Boolean(options.allowSkuFallback && options.confirmSkuFallback);
  const rowOffset = Math.max(0, Math.floor(Number(options.rowOffset || 0)));

  const [existingBatch] = await tx
    .select()
    .from(importBatches)
    .where(
      and(
        eq(importBatches.companyId, ctx.activeCompanyId),
        eq(importBatches.batchCode, batchCode)
      )
    )
    .limit(1);

  if (existingBatch && existingBatch.status === 'rolled_back') {
    throw new Error(`Batch ${batchCode} sudah dibatalkan dan tidak dapat dipakai ulang.`);
  }

  let batchId = existingBatch?.id;
  if (!batchId) {
    const [createdBatch] = await tx
      .insert(importBatches)
      .values({
        companyId: ctx.activeCompanyId,
        entityType: 'products',
        batchCode,
        externalSource,
        fileName: options.fileName ? String(options.fileName).slice(0, 200) : null,
        fileSha256: options.fileSha256 ? String(options.fileSha256).slice(0, 64) : null,
        status: 'committing',
        shareToAllCompanies: shareToAll,
        allowSkuFallback,
        createdByUserId: ctx.actorUserId,
      })
      .returning({ id: importBatches.id });
    batchId = createdBatch.id;
  }

  const seenExtIds = new Set<string>();
  const validRows: NormalizedProductImportRow[] = [];
  const issues: ImportRowIssue[] = [];
  let failed = 0;

  for (let i = 0; i < rawRows.length; i++) {
    const rowNum = rowOffset + i + 2;
    const res = validateProductImportRow(rawRows[i] || {}, rowNum, {
      numberFormat: options.numberFormat || 'en-US',
      shareToAllCompanies: shareToAll,
    });
    if (!res.ok || !res.data) {
      failed++;
      issues.push(...res.issues);
      continue;
    }
    if (seenExtIds.has(res.data.externalId)) {
      failed++;
      issues.push({
        row: rowNum,
        externalId: res.data.externalId,
        field: 'external_id',
        code: 'DUPLICATE_IN_FILE',
        message: `external_id "${res.data.externalId}" duplikat di dalam batch.`,
      });
      continue;
    }
    seenExtIds.add(res.data.externalId);
    validRows.push(res.data);
  }

  const extIds = validRows.map((r) => r.externalId);
  const skus = validRows.map((r) => r.sku);
  const ownerExtIds = Array.from(
    new Set(validRows.map((r) => r.ownerPartnerExternalId).filter((v): v is string => Boolean(v)))
  );

  const [existingByExtRows, existingBySkuRows, ownerPartnerRows] = await Promise.all([
    extIds.length > 0
      ? tx
          .select({ id: products.id, externalId: products.externalId })
          .from(products)
          .where(and(inArray(products.externalId, extIds), eq(products.companyId, ctx.activeCompanyId)))
      : Promise.resolve([]),
    allowSkuFallback && skus.length > 0
      ? tx
          .select({ id: products.id, sku: products.sku })
          .from(products)
          .where(and(inArray(products.sku, skus), eq(products.companyId, ctx.activeCompanyId)))
      : Promise.resolve([]),
    ownerExtIds.length > 0
      ? tx
          .select({ id: partners.id, externalId: partners.externalId })
          .from(partners)
          .where(
            and(
              inArray(partners.externalId, ownerExtIds),
              or(eq(partners.companyId, ctx.activeCompanyId), eq(partners.isShared, true))
            )
          )
      : Promise.resolve([]),
  ]);

  const byExtId = new Map(existingByExtRows.filter((r) => r.externalId).map((r) => [r.externalId!, r]));
  const bySku = new Map(existingBySkuRows.map((r) => [r.sku.toLowerCase(), r]));
  const partnerByExtId = new Map(
    ownerPartnerRows.filter((r) => r.externalId).map((r) => [r.externalId!, r.id])
  );

  let inserted = 0;
  let updated = 0;
  let skipped = 0;

  for (const row of validRows) {
    let ownerPartnerId: number | null = null;
    if (row.ownerPartnerExternalId) {
      const resolved = partnerByExtId.get(row.ownerPartnerExternalId);
      if (!resolved) {
        failed++;
        issues.push({
          row: row.rowNumber,
          externalId: row.externalId,
          field: 'owner_partner_external_id',
          code: 'PARTNER_NOT_FOUND',
          message: `Partner pemilik "${row.ownerPartnerExternalId}" tidak ditemukan di perusahaan aktif.`,
        });
        continue;
      }
      ownerPartnerId = resolved;
    }

    const matchExt = byExtId.get(row.externalId);
    const matchSku = !matchExt && allowSkuFallback ? bySku.get(row.sku.toLowerCase()) : undefined;
    const matchId = matchExt?.id ?? matchSku?.id;

    if (matchId) {
      await tx
        .update(products)
        .set({
          sku: row.sku,
          name: row.name,
          category: row.category,
          ownership: row.ownership,
          ownerPartnerId,
          ownerCompanyId: row.ownership === 'trading_owned' ? ctx.activeCompanyId : null,
          uom: row.uom,
          unitCost: row.unitCost,
          salePrice: row.salePrice,
          minStock: row.minStock.toFixed(2),
          productType: row.productType,
          requiresLot: row.requiresLot,
          trackInventory: row.trackInventory,
          canSell: row.canSell,
          canPurchase: row.canPurchase,
          salesTaxRate: row.salesTaxRate.toFixed(2),
          purchaseTaxRate: row.purchaseTaxRate.toFixed(2),
          barcode: row.barcode,
          tags: row.tags,
          internalNotes: row.internalNotes,
          isShared: row.isShared,
        })
        .where(and(eq(products.id, matchId), eq(products.companyId, ctx.activeCompanyId)));
      updated++;
    } else {
      await tx.insert(products).values({
        userId: ctx.workspaceUserId,
        companyId: ctx.activeCompanyId,
        isShared: row.isShared,
        ownerCompanyId: row.ownership === 'trading_owned' ? ctx.activeCompanyId : null,
        ownerPartnerId,
        sku: row.sku,
        name: row.name,
        category: row.category,
        ownership: row.ownership,
        uom: row.uom,
        unitCost: row.unitCost,
        salePrice: row.salePrice,
        minStock: row.minStock.toFixed(2),
        productType: row.productType,
        requiresLot: row.requiresLot,
        trackInventory: row.trackInventory,
        canSell: row.canSell,
        canPurchase: row.canPurchase,
        salesTaxRate: row.salesTaxRate.toFixed(2),
        purchaseTaxRate: row.purchaseTaxRate.toFixed(2),
        barcode: row.barcode,
        tags: row.tags,
        internalNotes: row.internalNotes,
        externalSource,
        externalId: row.externalId,
      });
      inserted++;
    }
  }

  const chunkStatus: 'completed' | 'partial' | 'failed' =
    failed > 0 && inserted + updated === 0 ? 'failed' : failed > 0 ? 'partial' : 'completed';
  const isLastChunk =
    options.totalChunks === undefined ||
    options.chunkIndex === undefined ||
    options.chunkIndex + 1 >= options.totalChunks;

  const prevTotal = existingBatch?.totalRows || 0;
  const prevInserted = existingBatch?.insertedCount || 0;
  const prevUpdated = existingBatch?.updatedCount || 0;
  const prevSkipped = existingBatch?.skippedCount || 0;
  const prevFailed = existingBatch?.failedCount || 0;
  const nextTotalFailed = prevFailed + failed;
  const nextTotalOk = prevInserted + inserted + prevUpdated + updated;
  const batchStatus: 'committing' | 'completed' | 'partial' | 'failed' = !isLastChunk
    ? 'committing'
    : nextTotalFailed > 0 && nextTotalOk === 0
      ? 'failed'
      : nextTotalFailed > 0
        ? 'partial'
        : 'completed';

  await tx
    .update(importBatches)
    .set({
      totalRows: prevTotal + rawRows.length,
      insertedCount: prevInserted + inserted,
      updatedCount: prevUpdated + updated,
      skippedCount: prevSkipped + skipped,
      failedCount: nextTotalFailed,
      status: batchStatus,
      errorSummaryJson: issues.length > 0 ? JSON.stringify(issues.slice(0, 100)) : existingBatch?.errorSummaryJson || null,
      committedAt: isLastChunk ? new Date() : existingBatch?.committedAt || null,
      updatedAt: new Date(),
    })
    .where(eq(importBatches.id, batchId));

  await writeAuditLog(tx, {
    companyId: ctx.activeCompanyId,
    userId: ctx.actorUserId,
    action: 'import_data_commit',
    entityType: 'product',
    entityId: batchId,
    summary: `Impor batch Produk ${batchCode}: ${inserted} baru, ${updated} diperbarui, ${failed} gagal`,
    afterJson: JSON.stringify({
      batchCode,
      externalSource,
      chunkIndex: options.chunkIndex ?? 0,
      totalChunks: options.totalChunks ?? 1,
      inserted,
      updated,
      skipped,
      failed,
      shareToAllCompanies: shareToAll,
      allowSkuFallback,
    }),
  });

  return {
    batchCode,
    externalSource,
    entityType: 'products',
    status: chunkStatus,
    total: rawRows.length,
    inserted,
    updated,
    skipped,
    failed,
    issues,
  };
}

// ============================================================================
// LIST & SAFE ROLLBACK BY EXTERNAL_SOURCE
// ============================================================================
export async function listImportBatches(
  tx: DbTx,
  companyId: number,
  entityType: ImportEntityType
) {
  return tx
    .select()
    .from(importBatches)
    .where(
      and(eq(importBatches.companyId, companyId), eq(importBatches.entityType, entityType))
    )
    .orderBy(desc(importBatches.createdAt), desc(importBatches.id))
    .limit(50);
}

async function countPartnerReferences(tx: DbTx, partnerIds: number[]): Promise<number> {
  if (partnerIds.length === 0) return 0;
  const checks = await Promise.all([
    tx.select({ cnt: sql<number>`count(*)::int` }).from(salesOrders).where(inArray(salesOrders.clientId, partnerIds)),
    tx.select({ cnt: sql<number>`count(*)::int` }).from(purchaseOrders).where(inArray(purchaseOrders.supplierId, partnerIds)),
    tx.select({ cnt: sql<number>`count(*)::int` }).from(invoices).where(inArray(invoices.partnerId, partnerIds)),
    tx.select({ cnt: sql<number>`count(*)::int` }).from(payments).where(inArray(payments.partnerId, partnerIds)),
    tx.select({ cnt: sql<number>`count(*)::int` }).from(products).where(inArray(products.ownerPartnerId, partnerIds)),
    tx.select({ cnt: sql<number>`count(*)::int` }).from(boms).where(inArray(boms.clientId, partnerIds)),
    tx.select({ cnt: sql<number>`count(*)::int` }).from(stockLots).where(inArray(stockLots.ownerPartnerId, partnerIds)),
    tx.select({ cnt: sql<number>`count(*)::int` }).from(repairOrders).where(inArray(repairOrders.partnerId, partnerIds)),
    tx.select({ cnt: sql<number>`count(*)::int` }).from(expenses).where(inArray(expenses.vendorPartnerId, partnerIds)),
    tx.select({ cnt: sql<number>`count(*)::int` }).from(journalItems).where(inArray(journalItems.partnerId, partnerIds)),
  ]);
  return checks.reduce((sum, r) => sum + Number(r[0]?.cnt || 0), 0);
}

async function countProductReferences(tx: DbTx, productIds: number[]): Promise<number> {
  if (productIds.length === 0) return 0;
  const checks = await Promise.all([
    tx.select({ cnt: sql<number>`count(*)::int` }).from(boms).where(inArray(boms.productId, productIds)),
    tx.select({ cnt: sql<number>`count(*)::int` }).from(bomLines).where(inArray(bomLines.componentId, productIds)),
    tx.select({ cnt: sql<number>`count(*)::int` }).from(stockLots).where(inArray(stockLots.productId, productIds)),
    tx.select({ cnt: sql<number>`count(*)::int` }).from(salesOrderLines).where(inArray(salesOrderLines.productId, productIds)),
    tx.select({ cnt: sql<number>`count(*)::int` }).from(purchaseOrderLines).where(inArray(purchaseOrderLines.productId, productIds)),
    tx.select({ cnt: sql<number>`count(*)::int` }).from(invoiceLines).where(inArray(invoiceLines.productId, productIds)),
    tx.select({ cnt: sql<number>`count(*)::int` }).from(manufacturingOrders).where(inArray(manufacturingOrders.productId, productIds)),
    tx.select({ cnt: sql<number>`count(*)::int` }).from(repairOrders).where(inArray(repairOrders.productId, productIds)),
    tx.select({ cnt: sql<number>`count(*)::int` }).from(repairOrderLines).where(inArray(repairOrderLines.productId, productIds)),
    tx.select({ cnt: sql<number>`count(*)::int` }).from(repairOrderOperations).where(inArray(repairOrderOperations.productId, productIds)),
  ]);
  return checks.reduce((sum, r) => sum + Number(r[0]?.cnt || 0), 0);
}

export async function rollbackImportBatch(
  tx: DbTx,
  ctx: ImportActorContext,
  entityType: ImportEntityType,
  batchCode: string
): Promise<{ batchCode: string; deletedCount: number }> {
  const safeCode = assertValidBatchCode(batchCode);
  if (!safeCode) throw new Error('batchCode tidak valid.');

  const [batch] = await tx
    .select()
    .from(importBatches)
    .where(
      and(
        eq(importBatches.companyId, ctx.activeCompanyId),
        eq(importBatches.entityType, entityType),
        eq(importBatches.batchCode, safeCode)
      )
    )
    .limit(1);

  if (!batch) {
    throw new Error(`Batch impor "${safeCode}" tidak ditemukan di perusahaan aktif.`);
  }
  if (batch.status === 'rolled_back') {
    return { batchCode: safeCode, deletedCount: 0 };
  }

  let deletedCount = 0;

  if (entityType === 'partners') {
    const targetRows = await tx
      .select({ id: partners.id })
      .from(partners)
      .where(
        and(
          eq(partners.companyId, ctx.activeCompanyId),
          eq(partners.externalSource, batch.externalSource)
        )
      );
    const targetIds = targetRows.map((r) => r.id);
    const refCount = await countPartnerReferences(tx, targetIds);
    if (refCount > 0) {
      throw new Error(
        `Rollback ditolak: ${refCount} transaksi/dokumen masih mereferensikan Partner dari batch ${safeCode}.`
      );
    }
    if (targetIds.length > 0) {
      await tx
        .delete(partners)
        .where(
          and(
            eq(partners.companyId, ctx.activeCompanyId),
            eq(partners.externalSource, batch.externalSource)
          )
        );
      deletedCount = targetIds.length;
    }
  } else {
    const targetRows = await tx
      .select({ id: products.id })
      .from(products)
      .where(
        and(
          eq(products.companyId, ctx.activeCompanyId),
          eq(products.externalSource, batch.externalSource)
        )
      );
    const targetIds = targetRows.map((r) => r.id);
    const refCount = await countProductReferences(tx, targetIds);
    if (refCount > 0) {
      throw new Error(
        `Rollback ditolak: ${refCount} dokumen/BoM/lot masih mereferensikan Produk dari batch ${safeCode}.`
      );
    }
    if (targetIds.length > 0) {
      await tx
        .delete(products)
        .where(
          and(
            eq(products.companyId, ctx.activeCompanyId),
            eq(products.externalSource, batch.externalSource)
          )
        );
      deletedCount = targetIds.length;
    }
  }

  await tx
    .update(importBatches)
    .set({
      status: 'rolled_back',
      rolledBackAt: new Date(),
      rolledBackByUserId: ctx.actorUserId,
      updatedAt: new Date(),
    })
    .where(eq(importBatches.id, batch.id));

  await writeAuditLog(tx, {
    companyId: ctx.activeCompanyId,
    userId: ctx.actorUserId,
    action: 'import_data_rollback',
    entityType: entityType === 'partners' ? 'partner' : 'product',
    entityId: batch.id,
    summary: `Rollback batch impor ${safeCode} (${entityType}): ${deletedCount} baris dihapus`,
    afterJson: JSON.stringify({
      batchCode: safeCode,
      externalSource: batch.externalSource,
      deletedCount,
    }),
  });

  return { batchCode: safeCode, deletedCount };
}
