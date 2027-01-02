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
import { and, desc, eq, inArray, ne, or, sql } from 'drizzle-orm';
import { db } from '../../db';
import { writeAuditLog } from '../../db/companies';
import {
  auditLogs,
  bomLines,
  boms,
  expenses,
  importBatches,
  invoiceLines,
  invoices,
  journalItems,
  manufacturingOrders,
  moUnbuilds,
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
  NormalizedBomImportRow,
  NormalizedPartnerImportRow,
  NormalizedProductImportRow,
  ProductSkuCandidate,
  RawGroupedBomInput,
  RollbackBatchCandidate,
  allocateBomCode,
  evaluateProductSkuConflict,
  findBlockingNewerBatch,
  findIgnoredImportHeaders,
  getProductSkuLookupScope,
  normalizeImportUom,
  normalizedUomMatchesProduct,
  summarizeBomDosageForms,
  validateBomImportObject,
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
  bomCode?: string;
  productLabel?: string;
  componentCount?: number;
  action: 'insert' | 'update' | 'skip' | 'error';
  matchedBy?: 'external_id' | 'sku_fallback' | null;
  note?: string;
  warnings?: string[];
  issues: ImportRowIssue[];
}

export interface ImportPreviewResult {
  entityType: ImportEntityType;
  batchCode: string;
  ignoredColumns: string[];
  summary: {
    total: number;
    willInsert: number;
    willUpdate: number;
    willSkip: number;
    failed: number;
    skuFallbackCount: number;
    roundedCostCount: number;
    largeRoundingCount: number;
    dosageFormCounts?: Record<string, number>;
  };
  rows: ImportPreviewRow[];
  issues: ImportRowIssue[];
}

function resolveIgnoredColumns(
  entity: ImportEntityType,
  rawRows: Array<Record<string, unknown>>,
  explicitHeaders?: string[]
): string[] {
  if (Array.isArray(explicitHeaders) && explicitHeaders.length > 0) {
    return findIgnoredImportHeaders(entity, explicitHeaders);
  }
  const seen = new Set<string>();
  const collected: string[] = [];
  for (const r of rawRows) {
    if (!r || typeof r !== 'object') continue;
    for (const k of Object.keys(r)) {
      if (!seen.has(k)) {
        seen.add(k);
        collected.push(k);
      }
    }
  }
  return findIgnoredImportHeaders(entity, collected);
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
  const prefix = entity === 'partners' ? 'PRT' : entity === 'products' ? 'PRD' : 'BOM';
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
    headers?: string[];
  }
): Promise<ImportPreviewResult> {
  assertBatchLength(rawRows);
  const batchCode = assertValidBatchCode(options?.batchCode) || generateImportBatchCode('partners');
  const shareToAll = Boolean(options?.shareToAllCompanies);
  const rowOffset = Math.max(0, Math.floor(Number(options?.rowOffset || 0)));
  const ignoredColumns = resolveIgnoredColumns('partners', rawRows, options?.headers);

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
    ignoredColumns,
    summary: {
      total: rawRows.length,
      willInsert,
      willUpdate,
      willSkip,
      failed,
      skuFallbackCount: 0,
      roundedCostCount: 0,
      largeRoundingCount: 0,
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
  const touchedIds: number[] = [];
  const touchedExternalIds: string[] = [];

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
      touchedIds.push(existing.id);
      if (row.externalId) touchedExternalIds.push(row.externalId);
      updated++;
    } else {
      const [insertedRow] = await tx
        .insert(partners)
        .values({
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
        })
        .returning({ id: partners.id });
      if (insertedRow?.id) touchedIds.push(insertedRow.id);
      if (row.externalId) touchedExternalIds.push(row.externalId);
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
      touchedIds,
      touchedExternalIds,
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
    roundUnitCost?: boolean;
    headers?: string[];
  }
): Promise<ImportPreviewResult> {
  assertBatchLength(rawRows);
  const batchCode = assertValidBatchCode(options?.batchCode) || generateImportBatchCode('products');
  const shareToAll = Boolean(options?.shareToAllCompanies);
  const allowSkuFallback = Boolean(options?.allowSkuFallback);
  const roundUnitCost = Boolean(options?.roundUnitCost);
  const rowOffset = Math.max(0, Math.floor(Number(options?.rowOffset || 0)));
  const ignoredColumns = resolveIgnoredColumns('products', rawRows, options?.headers);

  const parsed: Array<{
    rowNumber: number;
    rawExtId: string;
    ok: boolean;
    data?: NormalizedProductImportRow;
    issues: ImportRowIssue[];
    warnings?: string[];
  }> = [];
  const seenExtIds = new Set<string>();
  const seenSkus = new Set<string>();
  const extIdsToLookup: string[] = [];
  const lowerSkusToLookup: string[] = [];
  const ownerPartnerExtIds = new Set<string>();

  for (let i = 0; i < rawRows.length; i++) {
    const rowNum = rowOffset + i + 2;
    const res = validateProductImportRow(rawRows[i] || {}, rowNum, {
      numberFormat: options?.numberFormat || 'en-US',
      shareToAllCompanies: shareToAll,
      allowEmptyExternalIdForSkuMatch: true,
      roundUnitCost,
    });
    const rawExtId = res.data?.externalId || res.issues[0]?.externalId || '';
    if (res.ok && res.data) {
      if (res.data.externalId) {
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
      const lowerSku = res.data.sku.toLowerCase();
      if (seenSkus.has(lowerSku)) {
        parsed.push({
          rowNumber: rowNum,
          rawExtId: res.data.externalId,
          ok: false,
          issues: [
            {
              row: rowNum,
              externalId: res.data.externalId,
              field: 'sku',
              code: 'DUPLICATE_SKU_IN_FILE',
              message: `SKU "${res.data.sku}" duplikat di dalam berkas.`,
            },
          ],
        });
        continue;
      }
      seenSkus.add(lowerSku);
      lowerSkusToLookup.push(lowerSku);
      if (res.data.ownerPartnerExternalId) {
        ownerPartnerExtIds.add(res.data.ownerPartnerExternalId);
      }
    }
    parsed.push({
      rowNumber: rowNum,
      rawExtId,
      ok: res.ok,
      data: res.data,
      issues: res.issues,
      warnings: res.warnings || [],
    });
  }

  const skuLookupScope = getProductSkuLookupScope(shareToAll);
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
    lowerSkusToLookup.length > 0
      ? tx
          .select({
            id: products.id,
            sku: products.sku,
            name: products.name,
            externalId: products.externalId,
            companyId: products.companyId,
            isShared: products.isShared,
          })
          .from(products)
          .where(
            skuLookupScope === 'all_companies'
              ? inArray(sql`lower(${products.sku})`, lowerSkusToLookup)
              : and(
                  inArray(sql`lower(${products.sku})`, lowerSkusToLookup),
                  or(eq(products.companyId, ctx.activeCompanyId), eq(products.isShared, true))
                )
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
  const bySku = new Map<string, ProductSkuCandidate[]>();
  for (const r of existingBySkuRows) {
    const key = r.sku.toLowerCase();
    const list = bySku.get(key);
    if (list) list.push(r);
    else bySku.set(key, [r]);
  }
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
  let roundedCostCount = 0;
  let largeRoundingCount = 0;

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

    const matchExt = p.data.externalId ? byExtId.get(p.data.externalId) : undefined;
    const skuCandidates = bySku.get(p.data.sku.toLowerCase()) || [];
    const skuEval = evaluateProductSkuConflict({
      sku: p.data.sku,
      externalId: p.data.externalId,
      activeCompanyId: ctx.activeCompanyId,
      shareToAllCompanies: shareToAll,
      allowSkuFallback,
      matchExtId: matchExt?.id ?? null,
      candidates: skuCandidates,
    });

    if (skuEval.kind === 'error') {
      const skuErr: ImportRowIssue = {
        row: p.rowNumber,
        externalId: p.data.externalId,
        field: 'sku',
        code: skuEval.code,
        message: skuEval.message,
      };
      failed++;
      allIssues.push(skuErr);
      previewRows.push({
        rowNumber: p.rowNumber,
        externalId: p.data.externalId || '-',
        label: `${p.data.sku} — ${p.data.name}`,
        action: 'error',
        matchedBy: null,
        issues: [skuErr],
      });
      continue;
    }

    if (matchExt) {
      if (p.data.roundedCost) {
        roundedCostCount++;
        if (p.data.roundedCost.largeRounding) largeRoundingCount++;
      }
      willUpdate++;
      previewRows.push({
        rowNumber: p.rowNumber,
        externalId: p.data.externalId,
        label: `${p.data.sku} — ${p.data.name}`,
        action: 'update',
        matchedBy: 'external_id',
        note: `Cocok via external_id (ID #${matchExt.id})`,
        warnings: p.warnings,
        issues: [],
      });
      continue;
    }

    if (skuEval.kind === 'allow_fallback') {
      if (p.data.roundedCost) {
        roundedCostCount++;
        if (p.data.roundedCost.largeRounding) largeRoundingCount++;
      }
      willUpdate++;
      skuFallbackCount++;
      previewRows.push({
        rowNumber: p.rowNumber,
        externalId: p.data.externalId || '-',
        label: `${p.data.sku} — ${p.data.name}`,
        action: 'update',
        matchedBy: 'sku_fallback',
        note: `Cocok via SKU: produk #${skuEval.candidate.id} (${skuEval.candidate.name}) — butuh konfirmasi.`,
        warnings: p.warnings,
        issues: [],
      });
      continue;
    }

    if (!p.data.externalId) {
      const extErr: ImportRowIssue = {
        row: p.rowNumber,
        externalId: '',
        field: 'external_id',
        code: 'EXTERNAL_ID_REQUIRED',
        message: 'external_id wajib diisi untuk produk baru (hanya boleh kosong jika SKU cocok dengan produk yang sudah ada).',
      };
      failed++;
      allIssues.push(extErr);
      previewRows.push({
        rowNumber: p.rowNumber,
        externalId: '-',
        label: `${p.data.sku} — ${p.data.name}`,
        action: 'error',
        matchedBy: null,
        issues: [extErr],
      });
      continue;
    }

    if (p.data.roundedCost) {
      roundedCostCount++;
      if (p.data.roundedCost.largeRounding) largeRoundingCount++;
    }
    willInsert++;
    previewRows.push({
      rowNumber: p.rowNumber,
      externalId: p.data.externalId,
      label: `${p.data.sku} — ${p.data.name}`,
      action: 'insert',
      matchedBy: null,
      note: shareToAll ? 'Akan dibuat sebagai data shared lintas PT' : 'Akan dibuat untuk PT aktif',
      warnings: p.warnings,
      issues: [],
    });
  }

  return {
    entityType: 'products',
    batchCode,
    ignoredColumns,
    summary: {
      total: rawRows.length,
      willInsert,
      willUpdate,
      willSkip,
      failed,
      skuFallbackCount,
      roundedCostCount,
      largeRoundingCount,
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
    roundUnitCost?: boolean;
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
  const confirmSkuFallback = Boolean(options.confirmSkuFallback);
  const roundUnitCost = Boolean(options.roundUnitCost);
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
        allowSkuFallback: allowSkuFallback || confirmSkuFallback,
        createdByUserId: ctx.actorUserId,
      })
      .returning({ id: importBatches.id });
    batchId = createdBatch.id;
  }

  const seenExtIds = new Set<string>();
  const seenSkus = new Set<string>();
  const validRows: NormalizedProductImportRow[] = [];
  const issues: ImportRowIssue[] = [];
  let failed = 0;

  for (let i = 0; i < rawRows.length; i++) {
    const rowNum = rowOffset + i + 2;
    const res = validateProductImportRow(rawRows[i] || {}, rowNum, {
      numberFormat: options.numberFormat || 'en-US',
      shareToAllCompanies: shareToAll,
      allowEmptyExternalIdForSkuMatch: true,
      roundUnitCost,
    });
    if (!res.ok || !res.data) {
      failed++;
      issues.push(...res.issues);
      continue;
    }
    if (res.data.externalId) {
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
    }
    const lowerSku = res.data.sku.toLowerCase();
    if (seenSkus.has(lowerSku)) {
      failed++;
      issues.push({
        row: rowNum,
        externalId: res.data.externalId,
        field: 'sku',
        code: 'DUPLICATE_SKU_IN_FILE',
        message: `SKU "${res.data.sku}" duplikat di dalam berkas.`,
      });
      continue;
    }
    seenSkus.add(lowerSku);
    validRows.push(res.data);
  }

  const extIds = validRows.map((r) => r.externalId).filter(Boolean);
  const lowerSkus = validRows.map((r) => r.sku.toLowerCase());
  const ownerExtIds = Array.from(
    new Set(validRows.map((r) => r.ownerPartnerExternalId).filter((v): v is string => Boolean(v)))
  );

  const skuLookupScope = getProductSkuLookupScope(shareToAll);
  const [existingByExtRows, existingBySkuRows, ownerPartnerRows] = await Promise.all([
    extIds.length > 0
      ? tx
          .select({ id: products.id, externalId: products.externalId })
          .from(products)
          .where(and(inArray(products.externalId, extIds), eq(products.companyId, ctx.activeCompanyId)))
      : Promise.resolve([]),
    lowerSkus.length > 0
      ? tx
          .select({
            id: products.id,
            sku: products.sku,
            name: products.name,
            externalId: products.externalId,
            companyId: products.companyId,
            isShared: products.isShared,
          })
          .from(products)
          .where(
            skuLookupScope === 'all_companies'
              ? inArray(sql`lower(${products.sku})`, lowerSkus)
              : and(
                  inArray(sql`lower(${products.sku})`, lowerSkus),
                  or(eq(products.companyId, ctx.activeCompanyId), eq(products.isShared, true))
                )
          )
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
  const bySku = new Map<string, ProductSkuCandidate[]>();
  for (const r of existingBySkuRows) {
    const key = r.sku.toLowerCase();
    const list = bySku.get(key);
    if (list) list.push(r);
    else bySku.set(key, [r]);
  }
  const partnerByExtId = new Map(
    ownerPartnerRows.filter((r) => r.externalId).map((r) => [r.externalId!, r.id])
  );

  let inserted = 0;
  let updated = 0;
  let skipped = 0;
  const touchedIds: number[] = [];
  const touchedExternalIds: string[] = [];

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

    const matchExt = row.externalId ? byExtId.get(row.externalId) : undefined;
    const skuCandidates = bySku.get(row.sku.toLowerCase()) || [];
    const skuEval = evaluateProductSkuConflict({
      sku: row.sku,
      externalId: row.externalId,
      activeCompanyId: ctx.activeCompanyId,
      shareToAllCompanies: shareToAll,
      allowSkuFallback,
      matchExtId: matchExt?.id ?? null,
      candidates: skuCandidates,
    });

    if (skuEval.kind === 'error') {
      failed++;
      issues.push({
        row: row.rowNumber,
        externalId: row.externalId,
        field: 'sku',
        code: skuEval.code,
        message: skuEval.message,
      });
      continue;
    }

    let matchId: number | undefined = matchExt?.id;
    let isSkuFallbackMatch = false;
    let matchedExistingExtId: string | null = null;

    if (!matchId) {
      if (skuEval.kind === 'allow_fallback') {
        if (!confirmSkuFallback) {
          throw new Error('Pencocokan fallback SKU membutuhkan konfirmasi eksplisit (confirmSkuFallback: true).');
        }
        matchId = skuEval.candidate.id;
        matchedExistingExtId = skuEval.candidate.externalId ?? null;
        isSkuFallbackMatch = true;
      } else if (!row.externalId) {
        failed++;
        issues.push({
          row: row.rowNumber,
          externalId: '',
          field: 'external_id',
          code: 'EXTERNAL_ID_REQUIRED',
          message: 'external_id wajib diisi untuk produk baru (hanya boleh kosong jika SKU cocok dengan produk yang sudah ada).',
        });
        continue;
      }
    }

    if (matchId) {
      // Preserve original externalSource so rollback only removes rows CREATED by this batch.
      // Only attach externalId on SKU fallback if existing record had none and row provides one.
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
          ...(isSkuFallbackMatch && !matchedExistingExtId && row.externalId
            ? { externalId: row.externalId }
            : {}),
        })
        .where(and(eq(products.id, matchId), eq(products.companyId, ctx.activeCompanyId)));
      touchedIds.push(matchId);
      const trackedExt = row.externalId || matchedExistingExtId;
      if (trackedExt) touchedExternalIds.push(trackedExt);
      updated++;
    } else {
      const [insertedRow] = await tx
        .insert(products)
        .values({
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
        })
        .returning({ id: products.id });
      if (insertedRow?.id) touchedIds.push(insertedRow.id);
      if (row.externalId) touchedExternalIds.push(row.externalId);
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
      touchedIds,
      touchedExternalIds,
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
// BoM IMPORT (PREVIEW & COMMIT — Step 3)
// - One grouped BoM object per entry (chunking never splits a BoM).
// - Product references extracted strictly from leading [SKU] brackets.
// - Never calls createBom (which archives other BoMs).
// - Idempotent via external_id; skips update if already used by MO.
// ============================================================================
type BomProductLookupRow = {
  id: number;
  sku: string;
  name: string;
  uom: string;
  isActive: boolean;
  companyId: number | null;
  isShared: boolean;
};

function pickProductBySku(
  bySku: Map<string, BomProductLookupRow[]>,
  sku: string,
  activeCompanyId: number
): BomProductLookupRow | null {
  const list = bySku.get(sku.toLowerCase());
  if (!list || list.length === 0) return null;
  return list.find((p) => p.companyId === activeCompanyId) || list.find((p) => p.isShared || p.companyId === null) || list[0];
}

export async function previewBomsImport(
  tx: DbTx,
  ctx: ImportActorContext,
  rawBoms: RawGroupedBomInput[],
  options?: {
    batchCode?: string;
    rowOffset?: number;
    numberFormat?: ImportNumberFormat;
    shareToAllCompanies?: boolean;
    dosageForm?: string;
    bpomStatus?: string;
    headers?: string[];
  }
): Promise<ImportPreviewResult> {
  assertBatchLength(rawBoms);
  const batchCode = assertValidBatchCode(options?.batchCode) || generateImportBatchCode('boms');
  const shareToAll = Boolean(options?.shareToAllCompanies);
  const rowOffset = Math.max(0, Math.floor(Number(options?.rowOffset || 0)));
  const ignoredColumns = options?.headers ? findIgnoredImportHeaders('boms', options.headers) : [];

  const parsed: Array<{
    rowNumber: number;
    rawExtId: string;
    rawProductRef: string;
    rawComponentCount: number;
    ok: boolean;
    data?: NormalizedBomImportRow;
    issues: ImportRowIssue[];
  }> = [];

  const seenExtIds = new Set<string>();
  const extIdsToLookup: string[] = [];
  const lowerSkusToLookup = new Set<string>();

  for (let i = 0; i < rawBoms.length; i++) {
    const rawBom = rawBoms[i] || ({} as RawGroupedBomInput);
    const fallbackRowNum = rowOffset + i + 2;
    const bomRowNum = Number.isFinite(rawBom.rowNumber) && rawBom.rowNumber > 0 ? Math.floor(rawBom.rowNumber) : fallbackRowNum;
    const res = validateBomImportObject(
      { ...rawBom, rowNumber: bomRowNum },
      {
        numberFormat: options?.numberFormat || 'en-US',
        dosageForm: options?.dosageForm,
        bpomStatus: options?.bpomStatus,
        shareToAllCompanies: shareToAll,
      }
    );
    const rawExtId = res.data?.externalId || String(rawBom.externalId || '').trim();
    const rawProductRef = String(rawBom.productRef || '-').trim() || '-';
    const rawComponentCount = Array.isArray(rawBom.lines) ? rawBom.lines.length : 0;

    if (res.ok && res.data) {
      if (seenExtIds.has(res.data.externalId)) {
        parsed.push({
          rowNumber: bomRowNum,
          rawExtId: res.data.externalId,
          rawProductRef,
          rawComponentCount,
          ok: false,
          issues: [
            {
              row: bomRowNum,
              externalId: res.data.externalId,
              field: 'id',
              code: 'DUPLICATE_IN_FILE',
              message: `External ID BoM "${res.data.externalId}" duplikat di dalam batch.`,
            },
          ],
        });
        continue;
      }
      seenExtIds.add(res.data.externalId);
      extIdsToLookup.push(res.data.externalId);
      lowerSkusToLookup.add(res.data.productSku.toLowerCase());
      for (const ln of res.data.lines) {
        lowerSkusToLookup.add(ln.componentSku.toLowerCase());
      }
    }

    parsed.push({
      rowNumber: bomRowNum,
      rawExtId,
      rawProductRef,
      rawComponentCount,
      ok: res.ok,
      data: res.data,
      issues: res.issues,
    });
  }

  const skuLookupScope = getProductSkuLookupScope(shareToAll);
  const skuList = Array.from(lowerSkusToLookup);

  const [existingBomRows, productRows, companyBomCodesRows] = await Promise.all([
    extIdsToLookup.length > 0
      ? tx
          .select({
            id: boms.id,
            code: boms.code,
            externalId: boms.externalId,
            productId: boms.productId,
            isActive: boms.isActive,
            versionStatus: boms.versionStatus,
            dosageForm: boms.dosageForm,
            bpomStatus: boms.bpomStatus,
          })
          .from(boms)
          .where(
            and(
              inArray(boms.externalId, extIdsToLookup),
              eq(boms.companyId, ctx.activeCompanyId)
            )
          )
      : Promise.resolve([]),
    skuList.length > 0
      ? tx
          .select({
            id: products.id,
            sku: products.sku,
            name: products.name,
            uom: products.uom,
            isActive: products.isActive,
            companyId: products.companyId,
            isShared: products.isShared,
          })
          .from(products)
          .where(
            skuLookupScope === 'all_companies'
              ? inArray(sql`lower(${products.sku})`, skuList)
              : and(
                  inArray(sql`lower(${products.sku})`, skuList),
                  or(eq(products.companyId, ctx.activeCompanyId), eq(products.isShared, true))
                )
          )
      : Promise.resolve([]),
    tx
      .select({ code: boms.code })
      .from(boms)
      .where(eq(boms.companyId, ctx.activeCompanyId)),
  ]);

  const byExtId = new Map(existingBomRows.filter((r) => r.externalId).map((r) => [r.externalId!, r]));
  const matchedBomIds = existingBomRows.map((r) => r.id);

  const bySku = new Map<string, BomProductLookupRow[]>();
  for (const r of productRows) {
    const k = r.sku.toLowerCase();
    const list = bySku.get(k);
    if (list) list.push(r);
    else bySku.set(k, [r]);
  }

  const fgProductIds = Array.from(
    new Set(
      parsed
        .filter((p) => p.ok && p.data)
        .map((p) => pickProductBySku(bySku, p.data!.productSku, ctx.activeCompanyId)?.id)
        .filter((id): id is number => typeof id === 'number')
    )
  );

  const [moUsageRows, activeBomRows] = await Promise.all([
    matchedBomIds.length > 0
      ? tx
          .select({
            bomId: manufacturingOrders.bomId,
            cnt: sql<number>`count(*)::int`,
          })
          .from(manufacturingOrders)
          .where(inArray(manufacturingOrders.bomId, matchedBomIds))
          .groupBy(manufacturingOrders.bomId)
      : Promise.resolve([]),
    fgProductIds.length > 0
      ? tx
          .select({
            id: boms.id,
            productId: boms.productId,
            isActive: boms.isActive,
            versionStatus: boms.versionStatus,
          })
          .from(boms)
          .where(
            and(
              eq(boms.companyId, ctx.activeCompanyId),
              inArray(boms.productId, fgProductIds),
              or(eq(boms.isActive, true), eq(boms.versionStatus, 'active'))
            )
          )
      : Promise.resolve([]),
  ]);

  const moCountByBomId = new Map(moUsageRows.map((r) => [r.bomId, Number(r.cnt || 0)]));
  const activeProductIds = new Set(activeBomRows.map((r) => r.productId));
  const usedCodesLower = new Set(companyBomCodesRows.map((r) => r.code.toLowerCase()));

  const previewRows: ImportPreviewRow[] = [];
  const allIssues: ImportRowIssue[] = [];
  const effectiveDosageForms: string[] = [];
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
        externalId: p.rawExtId || '-',
        label: p.rawProductRef,
        bomCode: '-',
        productLabel: p.rawProductRef,
        componentCount: p.rawComponentCount,
        action: 'error',
        matchedBy: null,
        issues: p.issues,
      });
      continue;
    }

    const rowIssues: ImportRowIssue[] = [];
    const fgProd = pickProductBySku(bySku, p.data.productSku, ctx.activeCompanyId);
    if (!fgProd) {
      rowIssues.push({
        row: p.rowNumber,
        externalId: p.data.externalId,
        field: 'product_tmpl_id',
        code: 'PRODUCT_NOT_FOUND',
        message: `Produk jadi SKU "${p.data.productSku}" tidak ditemukan di perusahaan aktif.`,
      });
    } else if (!fgProd.isActive) {
      rowIssues.push({
        row: p.rowNumber,
        externalId: p.data.externalId,
        field: 'product_tmpl_id',
        code: 'PRODUCT_INACTIVE',
        message: `Produk jadi [${fgProd.sku}] ${fgProd.name} sudah diarsipkan/nonaktif.`,
      });
    } else if (!normalizedUomMatchesProduct(p.data.uom, fgProd.uom)) {
      rowIssues.push({
        row: p.rowNumber,
        externalId: p.data.externalId,
        field: 'product_uom_id',
        code: 'UOM_MISMATCH',
        message: `Satuan BoM "${p.data.uom}" berbeda dengan satuan produk jadi [${fgProd.sku}] di ERP ("${fgProd.uom}"). Konversi satuan otomatis tidak didukung.`,
      });
    }

    for (const line of p.data.lines) {
      const compProd = pickProductBySku(bySku, line.componentSku, ctx.activeCompanyId);
      if (!compProd) {
        rowIssues.push({
          row: line.rowNumber,
          externalId: p.data.externalId,
          field: 'bom_line_ids/product_id',
          code: 'COMPONENT_NOT_FOUND',
          message: `Komponen SKU "${line.componentSku}" tidak ditemukan di perusahaan aktif.`,
        });
      } else if (!compProd.isActive) {
        rowIssues.push({
          row: line.rowNumber,
          externalId: p.data.externalId,
          field: 'bom_line_ids/product_id',
          code: 'PRODUCT_INACTIVE',
          message: `Komponen [${compProd.sku}] ${compProd.name} sudah diarsipkan/nonaktif.`,
        });
      } else if (!normalizedUomMatchesProduct(line.uom, compProd.uom)) {
        rowIssues.push({
          row: line.rowNumber,
          externalId: p.data.externalId,
          field: 'bom_line_ids/product_uom_id',
          code: 'UOM_MISMATCH',
          message: `Satuan komponen [${compProd.sku}] "${line.uom}" berbeda dengan satuan di ERP ("${compProd.uom}"). Konversi satuan otomatis tidak didukung.`,
        });
      }
    }

    const fgLabel = fgProd ? `[${fgProd.sku}] ${fgProd.name}` : p.data.productRef;

    if (rowIssues.length > 0 || !fgProd) {
      failed++;
      allIssues.push(...rowIssues);
      previewRows.push({
        rowNumber: p.rowNumber,
        externalId: p.data.externalId,
        label: fgLabel,
        bomCode: '-',
        productLabel: fgLabel,
        componentCount: p.data.lines.length,
        action: 'error',
        matchedBy: null,
        issues: rowIssues,
      });
      continue;
    }

    const existing = byExtId.get(p.data.externalId);
    if (existing) {
      const moCount = moCountByBomId.get(existing.id) || 0;
      if (moCount > 0) {
        willSkip++;
        previewRows.push({
          rowNumber: p.rowNumber,
          externalId: p.data.externalId,
          label: `${existing.code} — ${fgLabel}`,
          bomCode: existing.code,
          productLabel: fgLabel,
          componentCount: p.data.lines.length,
          action: 'skip',
          matchedBy: 'external_id',
          note: `dilewati: BoM sudah dipakai MO (${moCount} MO).`,
          issues: [],
        });
        continue;
      }

      const effectiveDosageForm = p.data.dosageFormFromFile ? p.data.dosageForm : existing.dosageForm;
      const effectiveBpomStatus = p.data.bpomStatusFromFile ? p.data.bpomStatus : existing.bpomStatus;
      const preservedParts: string[] = [];
      if (!p.data.dosageFormFromFile) preservedParts.push('bentuk sediaan');
      if (!p.data.bpomStatusFromFile) preservedParts.push('status BPOM');
      const preservedSuffix = preservedParts.length > 0 ? ` — ${preservedParts.join(' & ')} lama dipertahankan` : '';

      effectiveDosageForms.push(effectiveDosageForm);
      willUpdate++;
      previewRows.push({
        rowNumber: p.rowNumber,
        externalId: p.data.externalId,
        label: `${existing.code} — ${fgLabel}`,
        bomCode: existing.code,
        productLabel: fgLabel,
        componentCount: p.data.lines.length,
        action: 'update',
        matchedBy: 'external_id',
        note: `Cocok via external_id (ID #${existing.id}); ${p.data.lines.length} komponen akan diganti, ${effectiveDosageForm} / ${effectiveBpomStatus}${preservedSuffix}.`,
        issues: [],
      });
      continue;
    }

    const allocatedCode = allocateBomCode(fgProd.sku, usedCodesLower);
    usedCodesLower.add(allocatedCode.toLowerCase());
    const warnings: string[] = [];
    const willBeDraft = activeProductIds.has(fgProd.id);
    if (willBeDraft) {
      warnings.push('Sudah ada BoM aktif untuk produk ini; BoM baru akan disimpan sebagai draft.');
    } else {
      activeProductIds.add(fgProd.id);
    }

    effectiveDosageForms.push(p.data.dosageForm);
    willInsert++;
    previewRows.push({
      rowNumber: p.rowNumber,
      externalId: p.data.externalId,
      label: `${allocatedCode} — ${fgLabel}`,
      bomCode: allocatedCode,
      productLabel: fgLabel,
      componentCount: p.data.lines.length,
      action: 'insert',
      matchedBy: null,
      note: willBeDraft
        ? `Akan dibuat sebagai DRAFT (${p.data.lines.length} komponen, ${p.data.dosageForm} / ${p.data.bpomStatus})`
        : `Akan dibuat sebagai AKTIF (${p.data.lines.length} komponen, ${p.data.dosageForm} / ${p.data.bpomStatus})`,
      warnings,
      issues: [],
    });
  }

  return {
    entityType: 'boms',
    batchCode,
    ignoredColumns,
    summary: {
      total: rawBoms.length,
      willInsert,
      willUpdate,
      willSkip,
      failed,
      skuFallbackCount: 0,
      roundedCostCount: 0,
      largeRoundingCount: 0,
      dosageFormCounts: summarizeBomDosageForms(effectiveDosageForms),
    },
    rows: previewRows,
    issues: allIssues,
  };
}

export async function commitBomsImportBatch(
  tx: DbTx,
  ctx: ImportActorContext,
  rawBoms: RawGroupedBomInput[],
  options: {
    batchCode: string;
    fileName?: string;
    fileSha256?: string;
    rowOffset?: number;
    numberFormat?: ImportNumberFormat;
    shareToAllCompanies?: boolean;
    dosageForm?: string;
    bpomStatus?: string;
    totalChunks?: number;
    chunkIndex?: number;
  }
): Promise<ImportCommitResult> {
  assertBatchLength(rawBoms);
  const batchCode = assertValidBatchCode(options.batchCode);
  if (!batchCode) throw new Error('batchCode wajib diisi saat commit.');

  const externalSource = buildBatchExternalSource('boms', batchCode);
  const shareToAll = Boolean(options.shareToAllCompanies);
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
        entityType: 'boms',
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
  const validBoms: NormalizedBomImportRow[] = [];
  const issues: ImportRowIssue[] = [];
  let failed = 0;
  const lowerSkusToLookup = new Set<string>();

  for (let i = 0; i < rawBoms.length; i++) {
    const rawBom = rawBoms[i] || ({} as RawGroupedBomInput);
    const bomRowNum = Number.isFinite(rawBom.rowNumber) && rawBom.rowNumber > 0 ? Math.floor(rawBom.rowNumber) : rowOffset + i + 2;
    const res = validateBomImportObject(
      { ...rawBom, rowNumber: bomRowNum },
      {
        numberFormat: options.numberFormat || 'en-US',
        dosageForm: options.dosageForm,
        bpomStatus: options.bpomStatus,
        shareToAllCompanies: shareToAll,
      }
    );
    if (!res.ok || !res.data) {
      failed++;
      issues.push(...res.issues);
      continue;
    }
    if (seenExtIds.has(res.data.externalId)) {
      failed++;
      issues.push({
        row: bomRowNum,
        externalId: res.data.externalId,
        field: 'id',
        code: 'DUPLICATE_IN_FILE',
        message: `External ID BoM "${res.data.externalId}" duplikat di dalam batch.`,
      });
      continue;
    }
    seenExtIds.add(res.data.externalId);
    lowerSkusToLookup.add(res.data.productSku.toLowerCase());
    for (const ln of res.data.lines) {
      lowerSkusToLookup.add(ln.componentSku.toLowerCase());
    }
    validBoms.push(res.data);
  }

  const extIds = validBoms.map((b) => b.externalId);
  const skuList = Array.from(lowerSkusToLookup);
  const skuLookupScope = getProductSkuLookupScope(shareToAll);

  const [existingBomRows, productRows, companyBomCodesRows] = await Promise.all([
    extIds.length > 0
      ? tx
          .select({
            id: boms.id,
            code: boms.code,
            externalId: boms.externalId,
            productId: boms.productId,
            dosageForm: boms.dosageForm,
            bpomStatus: boms.bpomStatus,
          })
          .from(boms)
          .where(
            and(
              inArray(boms.externalId, extIds),
              eq(boms.companyId, ctx.activeCompanyId)
            )
          )
      : Promise.resolve([]),
    skuList.length > 0
      ? tx
          .select({
            id: products.id,
            sku: products.sku,
            name: products.name,
            uom: products.uom,
            isActive: products.isActive,
            companyId: products.companyId,
            isShared: products.isShared,
          })
          .from(products)
          .where(
            skuLookupScope === 'all_companies'
              ? inArray(sql`lower(${products.sku})`, skuList)
              : and(
                  inArray(sql`lower(${products.sku})`, skuList),
                  or(eq(products.companyId, ctx.activeCompanyId), eq(products.isShared, true))
                )
          )
      : Promise.resolve([]),
    tx
      .select({ code: boms.code })
      .from(boms)
      .where(eq(boms.companyId, ctx.activeCompanyId)),
  ]);

  const byExtId = new Map(existingBomRows.filter((r) => r.externalId).map((r) => [r.externalId!, r]));
  const matchedBomIds = existingBomRows.map((r) => r.id);

  const bySku = new Map<string, BomProductLookupRow[]>();
  for (const r of productRows) {
    const k = r.sku.toLowerCase();
    const list = bySku.get(k);
    if (list) list.push(r);
    else bySku.set(k, [r]);
  }

  const fgProductIds = Array.from(
    new Set(
      validBoms
        .map((b) => pickProductBySku(bySku, b.productSku, ctx.activeCompanyId)?.id)
        .filter((id): id is number => typeof id === 'number')
    )
  );

  const [moUsageRows, activeBomRows] = await Promise.all([
    matchedBomIds.length > 0
      ? tx
          .select({
            bomId: manufacturingOrders.bomId,
            cnt: sql<number>`count(*)::int`,
          })
          .from(manufacturingOrders)
          .where(inArray(manufacturingOrders.bomId, matchedBomIds))
          .groupBy(manufacturingOrders.bomId)
      : Promise.resolve([]),
    fgProductIds.length > 0
      ? tx
          .select({ productId: boms.productId })
          .from(boms)
          .where(
            and(
              eq(boms.companyId, ctx.activeCompanyId),
              inArray(boms.productId, fgProductIds),
              or(eq(boms.isActive, true), eq(boms.versionStatus, 'active'))
            )
          )
      : Promise.resolve([]),
  ]);

  const moCountByBomId = new Map(moUsageRows.map((r) => [r.bomId, Number(r.cnt || 0)]));
  const activeProductIds = new Set(activeBomRows.map((r) => r.productId));
  const usedCodesLower = new Set(companyBomCodesRows.map((r) => r.code.toLowerCase()));

  let inserted = 0;
  let updated = 0;
  let skipped = 0;
  const touchedIds: number[] = [];
  const touchedExternalIds: string[] = [];

  for (const bom of validBoms) {
    const rowIssues: ImportRowIssue[] = [];
    const fgProd = pickProductBySku(bySku, bom.productSku, ctx.activeCompanyId);
    if (!fgProd) {
      rowIssues.push({
        row: bom.rowNumber,
        externalId: bom.externalId,
        field: 'product_tmpl_id',
        code: 'PRODUCT_NOT_FOUND',
        message: `Produk jadi SKU "${bom.productSku}" tidak ditemukan di perusahaan aktif.`,
      });
    } else if (!fgProd.isActive) {
      rowIssues.push({
        row: bom.rowNumber,
        externalId: bom.externalId,
        field: 'product_tmpl_id',
        code: 'PRODUCT_INACTIVE',
        message: `Produk jadi [${fgProd.sku}] ${fgProd.name} sudah diarsipkan/nonaktif.`,
      });
    } else if (!normalizedUomMatchesProduct(bom.uom, fgProd.uom)) {
      rowIssues.push({
        row: bom.rowNumber,
        externalId: bom.externalId,
        field: 'product_uom_id',
        code: 'UOM_MISMATCH',
        message: `Satuan BoM "${bom.uom}" berbeda dengan satuan produk jadi [${fgProd.sku}] di ERP ("${fgProd.uom}").`,
      });
    }

    const resolvedLines: Array<{ componentId: number; qty: number }> = [];
    for (const ln of bom.lines) {
      const compProd = pickProductBySku(bySku, ln.componentSku, ctx.activeCompanyId);
      if (!compProd) {
        rowIssues.push({
          row: ln.rowNumber,
          externalId: bom.externalId,
          field: 'bom_line_ids/product_id',
          code: 'COMPONENT_NOT_FOUND',
          message: `Komponen SKU "${ln.componentSku}" tidak ditemukan di perusahaan aktif.`,
        });
      } else if (!compProd.isActive) {
        rowIssues.push({
          row: ln.rowNumber,
          externalId: bom.externalId,
          field: 'bom_line_ids/product_id',
          code: 'PRODUCT_INACTIVE',
          message: `Komponen [${compProd.sku}] ${compProd.name} sudah diarsipkan/nonaktif.`,
        });
      } else if (!normalizedUomMatchesProduct(ln.uom, compProd.uom)) {
        rowIssues.push({
          row: ln.rowNumber,
          externalId: bom.externalId,
          field: 'bom_line_ids/product_uom_id',
          code: 'UOM_MISMATCH',
          message: `Satuan komponen [${compProd.sku}] "${ln.uom}" berbeda dengan satuan di ERP ("${compProd.uom}").`,
        });
      } else {
        resolvedLines.push({ componentId: compProd.id, qty: ln.qty });
      }
    }

    if (rowIssues.length > 0 || !fgProd) {
      failed++;
      issues.push(...rowIssues);
      continue;
    }

    const existing = byExtId.get(bom.externalId);
    if (existing) {
      const moCount = moCountByBomId.get(existing.id) || 0;
      if (moCount > 0) {
        skipped++;
        issues.push({
          row: bom.rowNumber,
          externalId: bom.externalId,
          field: 'id',
          code: 'BOM_USED_BY_MO',
          message: `dilewati: BoM sudah dipakai MO (${moCount} MO).`,
        });
        continue;
      }

      // Preserve original externalSource, code, version, versionStatus, isActive on update.
      // Preserve existing dosageForm/bpomStatus when the optional columns are blank/absent in the file.
      await tx
        .update(boms)
        .set({
          productId: fgProd.id,
          batchSize: bom.qty.toFixed(2),
          dosageForm: bom.dosageFormFromFile ? bom.dosageForm : existing.dosageForm,
          bpomStatus: bom.bpomStatusFromFile ? bom.bpomStatus : existing.bpomStatus,
          bomType: bom.bomType,
          consumption: 'flexible',
          maklonFeePerUnit: 0,
          clientId: null,
          isShared: bom.isShared,
        })
        .where(and(eq(boms.id, existing.id), eq(boms.companyId, ctx.activeCompanyId)));

      await tx.delete(bomLines).where(eq(bomLines.bomId, existing.id));
      await tx.insert(bomLines).values(
        resolvedLines.map((ln) => ({
          userId: ctx.workspaceUserId,
          companyId: ctx.activeCompanyId,
          bomId: existing.id,
          componentId: ln.componentId,
          qtyPerBatch: ln.qty.toFixed(3),
          allowancePct: '0',
          supplySource: 'factory_stock',
        }))
      );

      touchedIds.push(existing.id);
      touchedExternalIds.push(bom.externalId);
      updated++;
    } else {
      const code = allocateBomCode(fgProd.sku, usedCodesLower);
      usedCodesLower.add(code.toLowerCase());
      const isDraft = activeProductIds.has(fgProd.id);
      if (!isDraft) activeProductIds.add(fgProd.id);

      const [insertedBom] = await tx
        .insert(boms)
        .values({
          userId: ctx.workspaceUserId,
          companyId: ctx.activeCompanyId,
          isShared: bom.isShared,
          code,
          version: 'v1.0',
          versionStatus: isDraft ? 'draft' : 'active',
          isActive: !isDraft,
          productId: fgProd.id,
          clientId: null,
          batchSize: bom.qty.toFixed(2),
          dosageForm: bom.dosageForm,
          bpomStatus: bom.bpomStatus,
          bomType: bom.bomType,
          consumption: 'flexible',
          maklonFeePerUnit: 0,
          externalSource,
          externalId: bom.externalId,
        })
        .returning({ id: boms.id });

      await tx.insert(bomLines).values(
        resolvedLines.map((ln) => ({
          userId: ctx.workspaceUserId,
          companyId: ctx.activeCompanyId,
          bomId: insertedBom.id,
          componentId: ln.componentId,
          qtyPerBatch: ln.qty.toFixed(3),
          allowancePct: '0',
          supplySource: 'factory_stock',
        }))
      );

      touchedIds.push(insertedBom.id);
      touchedExternalIds.push(bom.externalId);
      inserted++;
    }
  }

  const chunkStatus: 'completed' | 'partial' | 'failed' =
    failed > 0 && inserted + updated + skipped === 0
      ? 'failed'
      : failed > 0
        ? 'partial'
        : 'completed';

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
  const nextTotalOk = prevInserted + inserted + prevUpdated + updated + prevSkipped + skipped;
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
      totalRows: prevTotal + rawBoms.length,
      insertedCount: prevInserted + inserted,
      updatedCount: prevUpdated + updated,
      skippedCount: prevSkipped + skipped,
      failedCount: nextTotalFailed,
      status: batchStatus,
      errorSummaryJson:
        issues.length > 0
          ? JSON.stringify(issues.slice(0, 100))
          : existingBatch?.errorSummaryJson || null,
      committedAt: isLastChunk ? new Date() : existingBatch?.committedAt || null,
      updatedAt: new Date(),
    })
    .where(eq(importBatches.id, batchId));

  await writeAuditLog(tx, {
    companyId: ctx.activeCompanyId,
    userId: ctx.actorUserId,
    action: 'import_data_commit',
    entityType: 'bom',
    entityId: batchId,
    summary: `Impor batch BoM ${batchCode}: ${inserted} baru, ${updated} diperbarui, ${skipped} dilewati, ${failed} gagal`,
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
      dosageForm: options.dosageForm || null,
      bpomStatus: options.bpomStatus || null,
      touchedIds,
      touchedExternalIds,
    }),
  });

  return {
    batchCode,
    externalSource,
    entityType: 'boms',
    status: chunkStatus,
    total: rawBoms.length,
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

async function countBomReferences(tx: DbTx, bomIds: number[]): Promise<number> {
  if (bomIds.length === 0) return 0;
  const checks = await Promise.all([
    tx.select({ cnt: sql<number>`count(*)::int` }).from(manufacturingOrders).where(inArray(manufacturingOrders.bomId, bomIds)),
    tx.select({ cnt: sql<number>`count(*)::int` }).from(salesOrders).where(inArray(salesOrders.bomId, bomIds)),
    tx.select({ cnt: sql<number>`count(*)::int` }).from(salesOrderLines).where(inArray(salesOrderLines.bomId, bomIds)),
    tx.select({ cnt: sql<number>`count(*)::int` }).from(moUnbuilds).where(inArray(moUnbuilds.bomId, bomIds)),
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
  if (String(batch.status || '').toLowerCase() === 'rolled_back') {
    return { batchCode: safeCode, deletedCount: 0 };
  }

  const auditEntityType =
    entityType === 'partners' ? 'partner' : entityType === 'products' ? 'product' : 'bom';

  // Step 2A: Reject rollback if any newer non-ROLLED_BACK batch in the same company & entity
  // inserted or updated any overlapping row.
  const allNewerActiveBatches = await tx
    .select()
    .from(importBatches)
    .where(
      and(
        eq(importBatches.companyId, ctx.activeCompanyId),
        eq(importBatches.entityType, entityType),
        ne(importBatches.id, batch.id),
        sql`lower(${importBatches.status}) <> 'rolled_back'`
      )
    )
    .orderBy(desc(importBatches.createdAt), desc(importBatches.id));

  const batchCreatedMs = batch.createdAt ? new Date(batch.createdAt).getTime() : 0;
  const strictlyNewerBatches = allNewerActiveBatches.filter((b) => {
    const ms = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return ms > batchCreatedMs || (ms === batchCreatedMs && b.id > batch.id);
  });

  const targetRows =
    entityType === 'partners'
      ? await tx
          .select({ id: partners.id, externalId: partners.externalId })
          .from(partners)
          .where(
            and(
              eq(partners.companyId, ctx.activeCompanyId),
              eq(partners.externalSource, batch.externalSource)
            )
          )
      : entityType === 'products'
        ? await tx
            .select({ id: products.id, externalId: products.externalId })
            .from(products)
            .where(
              and(
                eq(products.companyId, ctx.activeCompanyId),
                eq(products.externalSource, batch.externalSource)
              )
            )
        : await tx
            .select({ id: boms.id, externalId: boms.externalId })
            .from(boms)
            .where(
              and(
                eq(boms.companyId, ctx.activeCompanyId),
                eq(boms.externalSource, batch.externalSource)
              )
            );

  const createdIds = targetRows.map((r) => r.id);
  const createdExtIds = targetRows
    .map((r) => r.externalId)
    .filter((v): v is string => Boolean(v));

  if (strictlyNewerBatches.length > 0) {
    const lookupBatchIds = [batch.id, ...strictlyNewerBatches.map((b) => b.id)];
    const commitAuditRows = await tx
      .select({ entityId: auditLogs.entityId, afterJson: auditLogs.afterJson })
      .from(auditLogs)
      .where(
        and(
          eq(auditLogs.companyId, ctx.activeCompanyId),
          eq(auditLogs.action, 'import_data_commit'),
          eq(auditLogs.entityType, auditEntityType),
          inArray(auditLogs.entityId, lookupBatchIds)
        )
      );

    const touchedByBatch = new Map<
      number,
      { hasLogs: boolean; allTracked: boolean; ids: Set<number>; extIds: Set<string> }
    >();

    for (const row of commitAuditRows) {
      if (!row.entityId) continue;
      let entry = touchedByBatch.get(row.entityId);
      if (!entry) {
        entry = { hasLogs: true, allTracked: true, ids: new Set(), extIds: new Set() };
        touchedByBatch.set(row.entityId, entry);
      }
      try {
        const parsed = row.afterJson ? JSON.parse(row.afterJson) : {};
        if (Array.isArray(parsed?.touchedIds)) {
          for (const id of parsed.touchedIds) {
            if (typeof id === 'number') entry.ids.add(id);
          }
        } else {
          entry.allTracked = false;
        }
        if (Array.isArray(parsed?.touchedExternalIds)) {
          for (const ext of parsed.touchedExternalIds) {
            if (typeof ext === 'string' && ext) entry.extIds.add(ext);
          }
        }
      } catch {
        entry.allTracked = false;
      }
    }

    const targetMeta = touchedByBatch.get(batch.id);
    const targetIdUnion = Array.from(
      new Set([...createdIds, ...(targetMeta ? Array.from(targetMeta.ids) : [])])
    );
    const targetExtUnion = Array.from(
      new Set([...createdExtIds, ...(targetMeta ? Array.from(targetMeta.extIds) : [])])
    );

    const candidates: RollbackBatchCandidate[] = strictlyNewerBatches.map((b) => {
      const meta = touchedByBatch.get(b.id);
      return {
        id: b.id,
        batchCode: b.batchCode,
        entityType: b.entityType,
        companyId: b.companyId,
        status: b.status,
        updatedCount: b.updatedCount,
        insertedCount: b.insertedCount,
        touchedIds: meta && meta.hasLogs && meta.allTracked ? Array.from(meta.ids) : null,
        touchedExternalIds: meta ? Array.from(meta.extIds) : null,
      };
    });

    const blocker = findBlockingNewerBatch(
      {
        id: batch.id,
        entityType: batch.entityType,
        companyId: batch.companyId,
        targetIds: targetIdUnion,
        targetExternalIds: targetExtUnion,
      },
      candidates
    );
    if (blocker) {
      throw new Error(blocker.message);
    }
  }

  let deletedCount = 0;

  if (entityType === 'partners') {
    const refCount = await countPartnerReferences(tx, createdIds);
    if (refCount > 0) {
      throw new Error(
        `Rollback ditolak: ${refCount} transaksi/dokumen masih mereferensikan Partner dari batch ${safeCode}.`
      );
    }
    if (createdIds.length > 0) {
      await tx
        .delete(partners)
        .where(
          and(
            eq(partners.companyId, ctx.activeCompanyId),
            eq(partners.externalSource, batch.externalSource)
          )
        );
      deletedCount = createdIds.length;
    }
  } else if (entityType === 'products') {
    const refCount = await countProductReferences(tx, createdIds);
    if (refCount > 0) {
      throw new Error(
        `Rollback ditolak: ${refCount} dokumen/BoM/lot masih mereferensikan Produk dari batch ${safeCode}.`
      );
    }
    if (createdIds.length > 0) {
      await tx
        .delete(products)
        .where(
          and(
            eq(products.companyId, ctx.activeCompanyId),
            eq(products.externalSource, batch.externalSource)
          )
        );
      deletedCount = createdIds.length;
    }
  } else {
    const refCount = await countBomReferences(tx, createdIds);
    if (refCount > 0) {
      throw new Error(
        `Rollback ditolak: ${refCount} dokumen (MO/SO/Unbuild) masih mereferensikan BoM dari batch ${safeCode}.`
      );
    }
    if (createdIds.length > 0) {
      await tx.delete(bomLines).where(inArray(bomLines.bomId, createdIds));
      await tx
        .delete(boms)
        .where(
          and(
            eq(boms.companyId, ctx.activeCompanyId),
            eq(boms.externalSource, batch.externalSource)
          )
        );
      deletedCount = createdIds.length;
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
    entityType: auditEntityType,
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
