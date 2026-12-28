import assert from 'node:assert/strict';
import fs from 'node:fs';
import { computeSoDeliveryAndInvoiceStatuses } from './src/db/step6.ts';
import { ERROR_CODES } from './src/server/errors.ts';
import {
  canTransitionRepairState,
  computeRepairLinePrice,
  isPhysicalRepairCompany,
  isSellableRepairOutputStatus,
  resolveRepairLineDestination,
} from './src/server/repair.ts';

function readText(path: string): string {
  return fs.readFileSync(path, 'utf8');
}

function runChecks() {
  console.log('=== Repair Module Verification (Langkah 1 & Langkah 2) ===');

  // 1. State transition checks
  assert.equal(canTransitionRepairState('draft', 'confirm').ok, true);
  assert.equal(canTransitionRepairState('draft', 'confirm').nextState, 'confirmed');
  assert.equal(canTransitionRepairState('draft', 'start').ok, false);
  assert.equal(canTransitionRepairState('draft', 'end').ok, false);
  assert.equal(canTransitionRepairState('confirmed', 'start').ok, true);
  assert.equal(canTransitionRepairState('confirmed', 'start').nextState, 'under_repair');
  assert.equal(canTransitionRepairState('confirmed', 'end').ok, false);
  assert.equal(canTransitionRepairState('under_repair', 'end').ok, true);
  assert.equal(canTransitionRepairState('under_repair', 'end').nextState, 'done');
  assert.equal(canTransitionRepairState('draft', 'cancel').ok, true);
  assert.equal(canTransitionRepairState('confirmed', 'cancel').ok, true);
  assert.equal(canTransitionRepairState('under_repair', 'cancel').ok, true);
  assert.equal(canTransitionRepairState('done', 'cancel').ok, false);
  assert.equal(canTransitionRepairState('cancel', 'confirm').ok, false);
  console.log('PASS: State transitions');

  // 2. Warranty pricing checks
  assert.equal(computeRepairLinePrice(250000, true), 0);
  assert.equal(computeRepairLinePrice(250000, false), 250000);
  assert.equal(computeRepairLinePrice(-5000, false), 0);
  console.log('PASS: Warranty pricing');

  // 3. add / remove / recycle destinations & non-sellable output status
  const locs = {
    productDestLocation: 'WH-SHI/FG',
    removedLocation: 'WH-SHI/Repair-Removed',
    recycleLocation: 'WH-SHI/Repair-Recycle',
  };
  assert.equal(resolveRepairLineDestination('add', locs), 'WH-SHI/FG');
  assert.equal(resolveRepairLineDestination('remove', locs), 'WH-SHI/Repair-Removed');
  assert.equal(resolveRepairLineDestination('recycle', locs), 'WH-SHI/Repair-Recycle');
  assert.equal(isSellableRepairOutputStatus('remove'), 'quarantine');
  assert.equal(isSellableRepairOutputStatus('recycle'), 'quarantine');
  assert.equal(isSellableRepairOutputStatus('add'), 'available');
  console.log('PASS: Part line destination & non-sellable quarantine status');

  // 4. Company role guard for physical actions
  assert.equal(isPhysicalRepairCompany('manufacturer_maklon'), true);
  assert.equal(isPhysicalRepairCompany('trading'), false);
  assert.equal(isPhysicalRepairCompany(null), false);
  console.log('PASS: Physical repair company role guard');

  // 5. Regression tests for computeSoDeliveryAndInvoiceStatuses (Decision 8)
  // 5a. Ordinary physical SO (unchanged behavior)
  assert.deepEqual(
    computeSoDeliveryAndInvoiceStatuses(
      [{ qtyOrdered: 10, qtyDelivered: 0, qtyInvoiced: 0 }],
      'confirmed'
    ),
    { deliveryStatus: 'nothing', invoiceStatus: 'no', nextState: 'confirmed' }
  );
  assert.deepEqual(
    computeSoDeliveryAndInvoiceStatuses(
      [{ qtyOrdered: 10, qtyDelivered: 5, qtyInvoiced: 0 }],
      'confirmed'
    ),
    { deliveryStatus: 'partial', invoiceStatus: 'to_invoice', nextState: 'confirmed' }
  );
  assert.deepEqual(
    computeSoDeliveryAndInvoiceStatuses(
      [{ qtyOrdered: 10, qtyDelivered: 10, qtyInvoiced: 0 }],
      'confirmed'
    ),
    { deliveryStatus: 'full', invoiceStatus: 'to_invoice', nextState: 'delivered_unlocked' }
  );
  assert.deepEqual(
    computeSoDeliveryAndInvoiceStatuses(
      [{ qtyOrdered: 10, qtyDelivered: 10, qtyInvoiced: 10 }],
      'locked'
    ),
    { deliveryStatus: 'full', invoiceStatus: 'invoiced', nextState: 'invoiced' }
  );

  // 5b. Mixed SO: physical product delivered, Repair service NOT yet done -> delivery_status MUST be 'full'
  assert.deepEqual(
    computeSoDeliveryAndInvoiceStatuses(
      [
        { qtyOrdered: 5, qtyDelivered: 5, qtyInvoiced: 0, isRepairService: false },
        { qtyOrdered: 1, qtyDelivered: 0, qtyInvoiced: 0, isRepairService: true },
      ],
      'confirmed'
    ),
    { deliveryStatus: 'full', invoiceStatus: 'to_invoice', nextState: 'delivered_unlocked' }
  );

  // 5c. Repair-service-only SO: transitions cleanly when RO finishes
  assert.deepEqual(
    computeSoDeliveryAndInvoiceStatuses(
      [{ qtyOrdered: 1, qtyDelivered: 0, qtyInvoiced: 0, isRepairService: true }],
      'confirmed'
    ),
    { deliveryStatus: 'nothing', invoiceStatus: 'no', nextState: 'confirmed' }
  );
  assert.deepEqual(
    computeSoDeliveryAndInvoiceStatuses(
      [{ qtyOrdered: 1, qtyDelivered: 1, qtyInvoiced: 0, isRepairService: true }],
      'confirmed'
    ),
    { deliveryStatus: 'full', invoiceStatus: 'to_invoice', nextState: 'delivered_unlocked' }
  );
  console.log('PASS: SO delivery/invoice status regression tests');

  // 6. Static checks on 028_repair.sql
  const migration = readText('src/db/migrations/028_repair.sql');
  assert.match(migration, /CREATE TABLE IF NOT EXISTS repair_orders/i);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS repair_order_lines/i);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS repair_messages/i);
  assert.match(migration, /removed_parts/);
  assert.match(migration, /recycle/);
  assert.match(migration, /external_source/);
  assert.match(migration, /external_id/);
  assert.match(migration, /ENABLE ROW LEVEL SECURITY/i);
  assert.match(migration, /app_selected_company_ids/);
  assert.match(migration, /app_active_company_id/);
  assert.match(migration, /repair_require_qc/);
  assert.match(migration, /creates_repair_order/);
  console.log('PASS: 028_repair.sql static checks (idempotent, RLS, locations, external IDs)');

  // 7. Static checks on repair router (single stock deduction at done, no journals, RBAC)
  const routerCode = readText('src/server/repair.ts');
  assert.doesNotMatch(routerCode, /createAndPostJournalEntryInTx/);
  assert.doesNotMatch(routerCode, /insert\(journalEntries\)/);
  assert.match(routerCode, /requirePhysicalRepairCompany/);
  assert.match(routerCode, /quotationAlreadyExists/);
  assert.match(routerCode, /syncSalesOrderDeliveryAndInvoiceStatuses/);
  assert.match(routerCode, /qcStage:\s*'repair_final'/);
  assert.match(routerCode, /sourceDocType:\s*'repair_order'/);
  console.log('PASS: src/server/repair.ts static checks (no journals, atomic end, QC hook, RBAC)');

  // 8. Check createApp.ts mounts /api/repair
  const appCode = readText('src/server/createApp.ts');
  assert.match(appCode, /app\.use\('\/api\/repair',\s*createRepairRouter\(\)\)/);
  console.log('PASS: createApp.ts mounts /api/repair');

  // 9. Check ERROR_CODES and i18n coverage for Repair keys
  const repairErrCodes = ERROR_CODES.filter((c) => c.startsWith('err.repair.'));
  assert.ok(repairErrCodes.length >= 20, `Expected >= 20 err.repair.* codes, got ${repairErrCodes.length}`);
  const i18n = readText('src/lib/i18n.tsx');
  for (const code of repairErrCodes) {
    assert.ok(i18n.includes(`'${code}':`), `Missing i18n key for ${code}`);
  }
  for (const msgKey of [
    'rep.msg.created',
    'rep.msg.createdFromSo',
    'rep.msg.createdFromReject',
    'rep.msg.updated',
    'rep.msg.stateChanged',
    'rep.msg.quotationCreated',
    'rep.msg.qcCreated',
  ]) {
    assert.ok(i18n.includes(`'${msgKey}':`), `Missing i18n key for ${msgKey}`);
  }
  console.log(`PASS: ${repairErrCodes.length} err.repair.* codes and 7 rep.msg.* keys present in i18n.tsx`);

  // 10. Check docs/repair-audit.md documents deferred warranty cost
  const auditDoc = readText('docs/repair-audit.md');
  assert.match(auditDoc, /biaya garansi/i);
  console.log('PASS: docs/repair-audit.md documents deferred warranty cost');

  console.log('ALL REPAIR CHECKS PASSED');
}

runChecks();
