import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  checkLotExpiryConsistency,
  checkLotProductUniqueness,
  isExpiryWithinMonths,
  normalizeBatchLot,
  validateBatchLotFormat,
  validateExpiryDate,
} from './src/db/erp.ts';

interface TestResult {
  id: string;
  name: string;
  status: 'PASS' | 'FAIL';
  detail: string;
}

const results: TestResult[] = [];

function record(id: string, name: string, fn: () => void) {
  try {
    fn();
    results.push({ id, name, status: 'PASS', detail: 'Verified' });
  } catch (err) {
    results.push({
      id,
      name,
      status: 'FAIL',
      detail: err instanceof Error ? err.message : String(err),
    });
  }
}

function readText(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

function extractBlock(content: string, marker: string, maxLen = 50000): string {
  const idx = content.indexOf(marker);
  assert.notEqual(idx, -1, `Marker not found: ${marker}`);
  const rest = content.slice(idx);
  const nextExport = rest.slice(marker.length).search(/\nexport\s+(async\s+)?function\s+/);
  if (nextExport === -1) return rest.slice(0, maxLen);
  return rest.slice(0, Math.min(maxLen, marker.length + nextExport));
}

function main() {
  // T7.1 — Migration 021, schema/types/legacy/bootstrap sync, and standalone legacy -DUP- SQL review script
  record('T7.1', 'Migration 021, sync files, and read-only legacy DUP recovery script', () => {
    const mig = readText('src/db/migrations/021_manual_lot_expiry.sql');
    assert.match(mig, /BEGIN;/i);
    assert.match(mig, /COMMIT;/i);
    assert.match(mig, /ADD COLUMN IF NOT EXISTS expiry_date TEXT/i);
    assert.match(mig, /idx_mo_company_batch_lot_uq/i);
    assert.match(mig, /\(company_id,\s*product_id,\s*batch_lot_number\)/i);
    assert.match(mig, /ENABLE ROW LEVEL SECURITY/i);
    assert.doesNotMatch(mig, /UPDATE\s+manufacturing_orders/i, 'Migration 021 must NOT alter existing rows');

    const schema = readText('src/db/schema.ts');
    const moBlock = schema.slice(schema.indexOf('export const manufacturingOrders = pgTable'));
    assert.match(moBlock, /expiryDate:\s*text\('expiry_date'\)/);

    const legacy = readText('src/db/legacyColumns.ts');
    assert.match(legacy, /expiryDate:\s*null/);

    const types = readText('src/types/erp.ts');
    assert.match(types, /expiryDate\?:\s*string \| null;/);

    const bootstrap = readText('src/db/bootstrap.ts');
    assert.match(bootstrap, /021_manual_lot_expiry\.sql/);
    assert.match(bootstrap, /hasMissingTahap7ManualLotExpiry/);

    const reviewSql = readText('scripts/review_recover_dup_lots.sql');
    assert.match(reviewSql, /%-DUP-%/);
    assert.match(reviewSql, /proposed_original_lot/i);
    assert.match(reviewSql, /regexp_replace/i);
    assert.match(reviewSql, /conflict_with_different_product/i);
  });

  // T7.2 — Zero automatic addYearsDate and zero auto BATCH-/SCH- MO lot generation in src/db/erp.ts
  record('T7.2', 'No addYearsDate defaults and no auto BATCH-/SCH- MO lot generation', () => {
    const erp = readText('src/db/erp.ts');
    assert.equal(
      erp.includes('addYearsDate'),
      false,
      'src/db/erp.ts must not contain any addYearsDate call or definition'
    );
    assert.equal(
      erp.includes('`BATCH-${skuSlug}'),
      false,
      'Auto BATCH-${skuSlug} generation must be removed'
    );
    assert.equal(
      erp.includes('`BATCH-${mo.id}`'),
      false,
      'Auto BATCH-${mo.id} fallback must be removed'
    );
    assert.equal(
      erp.includes('`SCH-${moNumber'),
      false,
      'Auto SCH-${moNumber} lot generation must be removed'
    );
  });

  // T7.3 — Direct runtime unit tests on lot/expiry validation helpers
  record('T7.3', 'Manual lot normalization, required checks, expiry & uniqueness rules', () => {
    // Normalization: trim, uppercase, collapse multiple spaces
    assert.equal(normalizeBatchLot('  lot   abc-01  '), 'LOT ABC-01');
    assert.equal(validateBatchLotFormat('  bch   2026/01  ', { required: true }), 'BCH 2026/01');

    // Empty lot rejected when required
    assert.throws(
      () => validateBatchLotFormat('   ', { required: true, label: 'Nomor Lot' }),
      /wajib diisi secara manual/i
    );
    // Draft allows empty lot
    assert.equal(validateBatchLotFormat('   ', { required: false }), '');
    // Invalid lot format rejected with Indonesian error
    assert.throws(
      () => validateBatchLotFormat('LOT@INVALID#', { required: true }),
      /Format Nomor Lot.*tidak valid/i
    );

    // Empty expiry rejected with exact Indonesian message
    assert.throws(
      () => validateExpiryDate('', 'lot abc-01', '2026-12-01'),
      (err: unknown) =>
        err instanceof Error &&
        err.message === 'Tanggal kedaluwarsa wajib diisi untuk lot LOT ABC-01'
    );
    assert.throws(
      () => validateExpiryDate('   ', 'BCH-99', '2026-12-01'),
      (err: unknown) =>
        err instanceof Error &&
        err.message === 'Tanggal kedaluwarsa wajib diisi untuk lot BCH-99'
    );

    // Invalid calendar date rejected
    assert.throws(
      () => validateExpiryDate('2026-02-30', 'BCH-99', '2026-01-01'),
      /Format tanggal kedaluwarsa tidak valid/i
    );

    // Expiry earlier than or equal to production date rejected
    assert.throws(
      () => validateExpiryDate('2026-12-01', 'BCH-99', '2026-12-01'),
      /harus lebih besar dari tanggal produksi/i
    );
    assert.throws(
      () => validateExpiryDate('2026-11-30', 'BCH-99', '2026-12-01'),
      /harus lebih besar dari tanggal produksi/i
    );
    assert.equal(validateExpiryDate('2027-12-01', 'BCH-99', '2026-12-01'), '2027-12-01');

    // Duplicate lot on SAME product allowed (split batch), DIFFERENT product rejected
    const existingMos = [
      { id: 1, moNumber: 'MO/2026/001', productId: 10, batchLotNumber: 'LOT-001', productName: 'Kapsul Kunyit' },
    ];
    const sameProd = checkLotProductUniqueness(existingMos, {
      productId: 10,
      batchLotNumber: '  lot-001 ',
    });
    assert.equal(sameProd.ok, true);
    assert.equal(sameProd.sameProductMatches.length, 1);

    const diffProd = checkLotProductUniqueness(existingMos, {
      productId: 20,
      batchLotNumber: 'lot-001',
    });
    assert.equal(diffProd.ok, false);
    assert.equal(diffProd.conflict?.moNumber, 'MO/2026/001');

    // Duplicate lot on SAME product with DIFFERENT expiry rejected
    const existingExpiries = [
      { source: 'MO MO/2026/001', productId: 10, lotNumber: 'LOT-001', expiryDate: '2028-06-30' },
      { source: 'Stok Lot (WH-SHI/FG)', productId: 10, lotNumber: 'LOT-001', expiryDate: '2028-06-30' },
    ];
    const consistent = checkLotExpiryConsistency(existingExpiries, {
      productId: 10,
      lotNumber: 'lot-001',
      expiryDate: '2028-06-30',
    });
    assert.equal(consistent.ok, true);

    const inconsistent = checkLotExpiryConsistency(existingExpiries, {
      productId: 10,
      lotNumber: 'lot-001',
      expiryDate: '2028-07-01',
    });
    assert.equal(inconsistent.ok, false);
    assert.equal(inconsistent.conflict?.expiryDate, '2028-06-30');

    // Yellow warning threshold (< 6 months)
    assert.equal(isExpiryWithinMonths('2027-03-01', 6, '2026-12-01'), true);
    assert.equal(isExpiryWithinMonths('2027-06-01', 6, '2026-12-01'), false);
    assert.equal(isExpiryWithinMonths('2027-12-31', 6, '2026-12-01'), false);
  });

  // T7.4 — Server guards wired in schedule, advance, report output, validate completion, FG receipt, and route forwarding
  record('T7.4', 'Server guards enforced across MO lifecycle and routes forward expiryDate', () => {
    const erp = readText('src/db/erp.ts');
    const schedBlock = extractBlock(erp, 'export async function scheduleManufacturingOrder(');
    assert.match(schedBlock, /validateBatchLotFormat/);
    assert.match(schedBlock, /assertUniqueBatchLot\([^)]*mo\.productId/);
    assert.match(schedBlock, /assertConsistentLotExpiry/);

    const advBlock = extractBlock(erp, 'export async function advanceManufacturingStage(');
    assert.match(advBlock, /mo\.stage === 'draft' && nextStage === 'material_check'/);
    assert.match(advBlock, /validateBatchLotFormat\(mo\.batchLotNumber/);

    const reportBlock = extractBlock(erp, 'export async function reportProductionOutput(');
    assert.match(reportBlock, /validateExpiryDate\(input\.expiryDate/);
    assert.match(reportBlock, /assertConsistentLotExpiry/);

    const validateBlock = extractBlock(erp, 'export async function validateMoCompletion(');
    assert.match(validateBlock, /validateExpiryDate/);
    assert.match(validateBlock, /assertConsistentLotExpiry/);

    const fgBlock = extractBlock(erp, 'export async function receiveFgTransfer(');
    assert.match(fgBlock, /validateExpiryDate/);
    assert.match(fgBlock, /assertConsistentLotExpiry/);

    const app = readText('src/server/createApp.ts');
    const schedRouteIdx = app.indexOf('const updated = await scheduleManufacturingOrder(');
    assert.notEqual(schedRouteIdx, -1);
    const schedRouteSlice = app.slice(schedRouteIdx, schedRouteIdx + 900);
    assert.match(schedRouteSlice, /expiryDate:/);
  });

  // T7.5 — UI side-by-side mandatory fields, yellow <6 month warning, non-blocking same-product duplicate warning
  record('T7.5', 'MO Detail and Production Output UI show mandatory side-by-side lot/expiry and warnings', () => {
    const view = readText('src/components/odoo/ManufacturingOrderDetailView.tsx');
    assert.match(view, /t\('manufacturing\.detail\.metaLotNo'\)\s*\}?\s*<span className="text-rose-600">\*<\/span>/);
    assert.match(view, /t\('manufacturing\.detail\.metaExpDate'\)\s*\}?\s*<span className="text-rose-600">\*<\/span>/);
    assert.match(view, /t\('manufacturing\.detail\.warnExpUnder6m'\)/);
    assert.match(view, /bg-amber-50 text-amber-800/);
    assert.match(view, /t\('manufacturing\.detail\.warnLotSameProdBody'/);
    assert.equal(view.includes('`BATCH-${selectedMo.id}`'), false);
    assert.match(view, /t\('manufacturing\.detail\.errExpRequiredForLot'/);
  });

  let passed = 0;
  let failed = 0;
  for (const r of results) {
    if (r.status === 'PASS') passed += 1;
    else failed += 1;
    console.log(`[${r.status}] ${r.id} - ${r.name}${r.status === 'FAIL' ? `: ${r.detail}` : ''}`);
  }
  console.log(`\nTahap 7 verification summary: ${passed}/${results.length} PASSED, ${failed} FAILED`);
  if (failed > 0) process.exit(1);
}

main();
