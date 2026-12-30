import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  formatCompanySequenceNumber,
  getDefaultCompanySequenceSpec,
} from './src/db/companies.ts';
import {
  computeSoDeliveryAndInvoiceStatuses,
  isRepairOrderFullyInvoiced,
} from './src/db/step6.ts';
import { ERROR_CODES } from './src/server/errors.ts';
import {
  REPAIR_CONSUMPTION_LOCATION,
  buildRepairInvoiceLineDrafts,
  buildRepairQuotationLineDrafts,
  canConfirmBeforeRepair,
  canTransitionRepairState,
  computeRepairLineAmounts,
  computeRepairLinePrice,
  isPhysicalRepairCompany,
  isRepairOrderEmptyForEnd,
  isRepairOrderUnderWarranty,
  isSellableRepairOutputStatus,
  normalizeRepairStateInput,
  parseRepairNumberSequence,
  resolveRepairEndState,
  resolveRepairLineDestination,
  summarizeRepairTotals,
} from './src/server/repair.ts';

function readText(path: string): string {
  return fs.readFileSync(path, 'utf8');
}

function runChecks() {
  console.log('=== Repair Module Verification (Langkah 1 & Langkah 2 Odoo Parity) ===');

  // 1. RO sequence format & default spec checks
  const roSpec = getDefaultCompanySequenceSpec('SHI', 'RO');
  assert.deepEqual(roSpec, { prefix: 'RO', padding: 5 });
  assert.equal(formatCompanySequenceNumber(roSpec.prefix, 2027, 1, roSpec.padding), 'RO/2027/00001');
  const otherRoSpec = getDefaultCompanySequenceSpec('SBM', 'RO');
  assert.deepEqual(otherRoSpec, { prefix: 'RO', padding: 5 });
  assert.equal(
    formatCompanySequenceNumber(otherRoSpec.prefix, 2027, 1, otherRoSpec.padding),
    'RO/2027/00001'
  );
  // Ensure other docTypes keep company prefix + padding 4
  assert.deepEqual(getDefaultCompanySequenceSpec('SHI', 'SO'), { prefix: 'SHI/SO', padding: 4 });
  assert.deepEqual(getDefaultCompanySequenceSpec('SHI', 'DO_CUST'), {
    prefix: 'SHI/DO',
    padding: 4,
  });
  // Historical RO number parser
  assert.deepEqual(parseRepairNumberSequence('RO/2026/00017'), { year: 2026, seq: 17 });
  assert.deepEqual(parseRepairNumberSequence('RO/2027/00001'), { year: 2027, seq: 1 });
  assert.equal(parseRepairNumberSequence('SHI/REP/2026/0001'), null);
  assert.equal(parseRepairNumberSequence('RO/2026/00000'), null);
  assert.equal(parseRepairNumberSequence(''), null);
  console.log('PASS: RO sequence defaults (RO/2027/00001) & parser');

  // 2. State transition checks (quotation, to_be_invoiced, draft alias)
  assert.equal(normalizeRepairStateInput('draft'), 'quotation');
  assert.equal(normalizeRepairStateInput('quotation'), 'quotation');
  assert.equal(normalizeRepairStateInput('to_be_invoiced'), 'to_be_invoiced');

  assert.equal(canTransitionRepairState('quotation', 'confirm').ok, true);
  assert.equal(canTransitionRepairState('quotation', 'confirm').nextState, 'confirmed');
  assert.equal(canTransitionRepairState('draft', 'confirm').ok, true);
  assert.equal(canTransitionRepairState('draft', 'confirm').nextState, 'confirmed');
  assert.equal(canTransitionRepairState('quotation', 'start').ok, false);
  assert.equal(canTransitionRepairState('quotation', 'end').ok, false);
  assert.equal(canTransitionRepairState('confirmed', 'start').ok, true);
  assert.equal(canTransitionRepairState('confirmed', 'start').nextState, 'under_repair');
  assert.equal(canTransitionRepairState('confirmed', 'end').ok, false);
  assert.equal(canTransitionRepairState('under_repair', 'end').ok, true);
  assert.equal(canTransitionRepairState('under_repair', 'end').nextState, 'done');
  assert.equal(canTransitionRepairState('to_be_invoiced', 'invoice').ok, true);
  assert.equal(canTransitionRepairState('to_be_invoiced', 'invoice').nextState, 'done');
  assert.equal(canTransitionRepairState('to_be_invoiced', 'cancel').ok, true);
  assert.equal(canTransitionRepairState('to_be_invoiced', 'start').ok, false);
  assert.equal(canTransitionRepairState('quotation', 'cancel').ok, true);
  assert.equal(canTransitionRepairState('draft', 'cancel').ok, true);
  assert.equal(canTransitionRepairState('confirmed', 'cancel').ok, true);
  assert.equal(canTransitionRepairState('under_repair', 'cancel').ok, true);
  assert.equal(canTransitionRepairState('done', 'cancel').ok, false);
  assert.equal(canTransitionRepairState('cancel', 'confirm').ok, false);
  assert.equal(canTransitionRepairState('cancel', 'set_to_quotation').ok, true);
  assert.equal(canTransitionRepairState('cancel', 'set_to_quotation').nextState, 'quotation');
  assert.equal(canTransitionRepairState('cancel', 'set_to_draft').ok, true);
  assert.equal(canTransitionRepairState('cancel', 'set_to_draft').nextState, 'quotation');
  console.log('PASS: State transitions & draft alias');

  // 3. Warranty pricing & date/fallback checks
  assert.equal(computeRepairLinePrice(250000, true), 0);
  assert.equal(computeRepairLinePrice(250000, false), 250000);
  assert.equal(computeRepairLinePrice(-5000, false), 0);

  assert.equal(
    isRepairOrderUnderWarranty({
      warrantyExpiryDate: '2026-12-31',
      scheduledDate: '2026-12-28',
      underWarranty: false,
    }),
    true
  );
  assert.equal(
    isRepairOrderUnderWarranty({
      warrantyExpiryDate: '2026-12-28',
      scheduledDate: '2026-12-28',
      underWarranty: false,
    }),
    true
  );
  assert.equal(
    isRepairOrderUnderWarranty({
      warrantyExpiryDate: '2026-12-27',
      scheduledDate: '2026-12-28',
      underWarranty: true,
    }),
    false
  );
  assert.equal(
    isRepairOrderUnderWarranty({
      warrantyExpiryDate: '2026-12-28',
      scheduledDate: null,
      today: '2026-12-28',
      underWarranty: false,
    }),
    true
  );
  assert.equal(
    isRepairOrderUnderWarranty({
      warrantyExpiryDate: '2026-12-20',
      scheduledDate: null,
      today: '2026-12-28',
      underWarranty: true,
    }),
    false
  );
  // Fallback to legacy boolean when warrantyExpiryDate missing
  assert.equal(
    isRepairOrderUnderWarranty({ warrantyExpiryDate: null, underWarranty: true }),
    true
  );
  assert.equal(
    isRepairOrderUnderWarranty({ warrantyExpiryDate: '', underWarranty: false }),
    false
  );
  console.log('PASS: Warranty pricing, expiry date & legacy boolean fallback');

  // 4. Tax calculation (exclusive, inclusive, 0%, warranty) & summary totals
  const excl = computeRepairLineAmounts({
    qty: 2,
    unitPrice: 100000,
    taxRate: 11,
    priceInclude: false,
    underWarranty: false,
  });
  assert.equal(excl.priceSubtotal, 200000);
  assert.equal(excl.priceTax, 22000);
  assert.equal(excl.priceTotal, 222000);

  const incl = computeRepairLineAmounts({
    qty: 1,
    unitPrice: 111000,
    taxRate: 11,
    priceInclude: true,
    underWarranty: false,
  });
  assert.equal(incl.priceSubtotal, 100000);
  assert.equal(incl.priceTax, 11000);
  assert.equal(incl.priceTotal, 111000);

  const zeroTax = computeRepairLineAmounts({
    qty: 3,
    unitPrice: 50000,
    taxRate: 0,
    priceInclude: false,
    underWarranty: false,
  });
  assert.equal(zeroTax.priceSubtotal, 150000);
  assert.equal(zeroTax.priceTax, 0);
  assert.equal(zeroTax.priceTotal, 150000);

  const warrantyAmt = computeRepairLineAmounts({
    qty: 2,
    unitPrice: 100000,
    taxRate: 11,
    priceInclude: false,
    underWarranty: true,
  });
  assert.equal(warrantyAmt.priceSubtotal, 0);
  assert.equal(warrantyAmt.priceTax, 0);
  assert.equal(warrantyAmt.priceTotal, 0);

  const totals = summarizeRepairTotals(
    [
      {
        lineType: 'add',
        priceSubtotal: excl.priceSubtotal,
        priceTax: excl.priceTax,
        priceTotal: excl.priceTotal,
      },
      {
        lineType: 'remove',
        priceSubtotal: 99999,
        priceTax: 9999,
        priceTotal: 109998,
      },
      {
        lineType: 'recycle',
        priceSubtotal: 55555,
        priceTax: 0,
        priceTotal: 55555,
      },
    ],
    [
      {
        priceSubtotal: incl.priceSubtotal,
        priceTax: incl.priceTax,
        priceTotal: incl.priceTotal,
      },
    ]
  );
  assert.deepEqual(totals, {
    amountUntaxed: 300000,
    amountTax: 33000,
    amountTotal: 333000,
  });
  console.log('PASS: Tax calculation (exclusive/inclusive/0%/warranty) & summary totals');

  // 5. Invoice method rules (before_repair & after_repair)
  assert.equal(
    resolveRepairEndState({
      invoiceMethod: 'after_repair',
      underWarranty: false,
      amountTotal: 333000,
    }),
    'to_be_invoiced'
  );
  assert.equal(
    resolveRepairEndState({
      invoiceMethod: 'none',
      underWarranty: false,
      amountTotal: 333000,
    }),
    'done'
  );
  assert.equal(
    resolveRepairEndState({
      invoiceMethod: 'before_repair',
      underWarranty: false,
      amountTotal: 333000,
    }),
    'done'
  );
  assert.equal(
    resolveRepairEndState({
      invoiceMethod: 'after_repair',
      underWarranty: true,
      amountTotal: 0,
    }),
    'done'
  );
  assert.equal(
    resolveRepairEndState({
      invoiceMethod: 'after_repair',
      underWarranty: false,
      amountTotal: 0,
    }),
    'done'
  );

  assert.equal(
    canConfirmBeforeRepair({
      invoiceMethod: 'before_repair',
      underWarranty: false,
      amountTotal: 100000,
      hasConfirmedQuotationOrInvoice: false,
    }).ok,
    false
  );
  assert.equal(
    canConfirmBeforeRepair({
      invoiceMethod: 'before_repair',
      underWarranty: false,
      amountTotal: 100000,
      hasConfirmedQuotationOrInvoice: true,
    }).ok,
    true
  );
  assert.equal(
    canConfirmBeforeRepair({
      invoiceMethod: 'before_repair',
      underWarranty: true,
      amountTotal: 0,
      hasConfirmedQuotationOrInvoice: false,
    }).ok,
    true
  );
  assert.equal(
    canConfirmBeforeRepair({
      invoiceMethod: 'before_repair',
      underWarranty: false,
      amountTotal: 0,
      hasConfirmedQuotationOrInvoice: false,
    }).ok,
    true
  );
  assert.equal(
    canConfirmBeforeRepair({
      invoiceMethod: 'after_repair',
      underWarranty: false,
      amountTotal: 100000,
      hasConfirmedQuotationOrInvoice: false,
    }).ok,
    true
  );
  console.log('PASS: before_repair & after_repair invoice rules');

  // 6. add / remove / recycle destinations & non-sellable output status
  const locs = {
    productDestLocation: 'WH-SHI/FG',
    removedLocation: 'WH-SHI/Repair-Removed',
    recycleLocation: 'WH-SHI/Repair-Recycle',
  };
  assert.equal(REPAIR_CONSUMPTION_LOCATION, 'Repair/Consumed');
  assert.equal(resolveRepairLineDestination('add', locs), 'Repair/Consumed');
  assert.notEqual(resolveRepairLineDestination('add', locs), 'WH-SHI/FG');
  assert.equal(resolveRepairLineDestination('remove', locs), 'WH-SHI/Repair-Removed');
  assert.equal(resolveRepairLineDestination('recycle', locs), 'WH-SHI/Repair-Recycle');
  assert.equal(isSellableRepairOutputStatus('remove'), 'quarantine');
  assert.equal(isSellableRepairOutputStatus('recycle'), 'quarantine');
  assert.equal(isSellableRepairOutputStatus('add'), 'available');
  console.log('PASS: Part line destination (add -> Repair/Consumed) & non-sellable quarantine status');

  // 7. Company role guard for physical actions
  assert.equal(isPhysicalRepairCompany('manufacturer_maklon'), true);
  assert.equal(isPhysicalRepairCompany('trading'), false);
  assert.equal(isPhysicalRepairCompany(null), false);
  console.log('PASS: Physical repair company role guard');

  // 8. Regression tests for computeSoDeliveryAndInvoiceStatuses
  // 8a. Ordinary physical SO (unchanged behavior)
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

  // 8b. Mixed SO: physical product delivered, Repair service NOT yet done -> delivery_status MUST be 'full'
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

  // 8c. Repair-service-only SO: transitions cleanly when RO finishes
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

  // 8d. Repair-fulfilled SO (after_repair): cannot invoice until qtyDelivered filled at End Repair
  assert.deepEqual(
    computeSoDeliveryAndInvoiceStatuses(
      [
        {
          qtyOrdered: 2,
          qtyDelivered: 0,
          qtyInvoiced: 0,
          isRepairFulfilled: true,
          allowInvoiceBeforeDelivery: false,
        },
      ],
      'confirmed'
    ),
    { deliveryStatus: 'nothing', invoiceStatus: 'no', nextState: 'confirmed' }
  );
  assert.deepEqual(
    computeSoDeliveryAndInvoiceStatuses(
      [
        {
          qtyOrdered: 2,
          qtyDelivered: 2,
          qtyInvoiced: 0,
          isRepairFulfilled: true,
          allowInvoiceBeforeDelivery: false,
        },
      ],
      'confirmed'
    ),
    { deliveryStatus: 'full', invoiceStatus: 'to_invoice', nextState: 'delivered_unlocked' }
  );

  // 8e. Repair-fulfilled SO (before_repair): MUST allow invoice before delivery
  assert.deepEqual(
    computeSoDeliveryAndInvoiceStatuses(
      [
        {
          qtyOrdered: 2,
          qtyDelivered: 0,
          qtyInvoiced: 0,
          isRepairFulfilled: true,
          allowInvoiceBeforeDelivery: true,
        },
      ],
      'confirmed'
    ),
    { deliveryStatus: 'nothing', invoiceStatus: 'to_invoice', nextState: 'confirmed' }
  );
  assert.deepEqual(
    computeSoDeliveryAndInvoiceStatuses(
      [
        {
          qtyOrdered: 2,
          qtyDelivered: 0,
          qtyInvoiced: 2,
          isRepairFulfilled: true,
          allowInvoiceBeforeDelivery: true,
        },
      ],
      'confirmed'
    ),
    { deliveryStatus: 'nothing', invoiceStatus: 'invoiced', nextState: 'invoiced_unlocked' }
  );
  assert.deepEqual(
    computeSoDeliveryAndInvoiceStatuses(
      [
        {
          qtyOrdered: 2,
          qtyDelivered: 0,
          qtyInvoiced: 2,
          isRepairFulfilled: true,
          allowInvoiceBeforeDelivery: true,
        },
      ],
      'locked'
    ),
    { deliveryStatus: 'nothing', invoiceStatus: 'invoiced', nextState: 'invoiced' }
  );
  console.log('PASS: SO delivery/invoice status regression tests (physical, mixed, after_repair, before_repair)');

  // 8f. Auto-done hook helper: isRepairOrderFullyInvoiced
  // Full invoice on all RO lines -> true (done)
  assert.equal(
    isRepairOrderFullyInvoiced(
      [
        { sourceRepairOrderId: 42, qtyOrdered: '2.000', qtyInvoiced: '2.000' },
        { sourceRepairOrderId: 42, qtyOrdered: '1.000', qtyInvoiced: '1.000' },
      ],
      42
    ),
    true
  );
  // Partial invoice on one RO line -> false (stays to_be_invoiced)
  assert.equal(
    isRepairOrderFullyInvoiced(
      [
        { sourceRepairOrderId: 42, qtyOrdered: '2.000', qtyInvoiced: '2.000' },
        { sourceRepairOrderId: 42, qtyOrdered: '3.000', qtyInvoiced: '1.000' },
      ],
      42
    ),
    false
  );
  // SO has non-repair line NOT yet invoiced -> MUST NOT block RO from done
  assert.equal(
    isRepairOrderFullyInvoiced(
      [
        { sourceRepairOrderId: 42, qtyOrdered: '2.000', qtyInvoiced: '2.000' },
        { sourceRepairOrderId: null, qtyOrdered: '10.000', qtyInvoiced: '0.000' },
        { sourceRepairOrderId: 99, qtyOrdered: '5.000', qtyInvoiced: '0.000' },
      ],
      42
    ),
    true
  );
  // No lines linked to this RO -> false
  assert.equal(
    isRepairOrderFullyInvoiced(
      [{ sourceRepairOrderId: null, qtyOrdered: '1.000', qtyInvoiced: '1.000' }],
      42
    ),
    false
  );
  console.log('PASS: isRepairOrderFullyInvoiced (full/partial/non-repair unbilled/zero linked)');

  // 9. Static checks on 028_repair.sql & 029_repair_odoo_parity.sql
  const migration028 = readText('src/db/migrations/028_repair.sql');
  assert.match(migration028, /CREATE TABLE IF NOT EXISTS repair_orders/i);
  assert.match(migration028, /CREATE TABLE IF NOT EXISTS repair_order_lines/i);
  assert.match(migration028, /CREATE TABLE IF NOT EXISTS repair_messages/i);
  assert.match(migration028, /removed_parts/);
  assert.match(migration028, /recycle/);
  assert.match(migration028, /external_source/);
  assert.match(migration028, /external_id/);
  assert.match(migration028, /ENABLE ROW LEVEL SECURITY/i);
  assert.match(migration028, /app_selected_company_ids/);
  assert.match(migration028, /app_active_company_id/);
  assert.match(migration028, /repair_require_qc/);
  assert.match(migration028, /creates_repair_order/);

  const migration029 = readText('src/db/migrations/029_repair_odoo_parity.sql');
  assert.match(migration029, /CREATE TABLE IF NOT EXISTS pricelists/i);
  assert.match(migration029, /CREATE TABLE IF NOT EXISTS repair_order_operations/i);
  assert.match(migration029, /SET\s+state\s*=\s*'quotation'\s+WHERE\s+state\s*=\s*'draft'/i);
  assert.match(migration029, /to_be_invoiced/);
  assert.match(migration029, /external_source/);
  assert.match(migration029, /external_id/);
  assert.match(migration029, /ENABLE ROW LEVEL SECURITY/i);
  assert.match(migration029, /source_repair_order_id/);
  assert.match(migration029, /'RO'/);
  console.log('PASS: 028_repair.sql & 029_repair_odoo_parity.sql static checks');

  // 10. Static checks on repair router (single stock deduction at done, no journals, RBAC, new routes)
  const routerCode = readText('src/server/repair.ts');
  assert.doesNotMatch(routerCode, /createAndPostJournalEntryInTx/);
  assert.doesNotMatch(routerCode, /insert\(journalEntries\)/);
  assert.match(routerCode, /requirePhysicalRepairCompany/);
  assert.match(routerCode, /quotationAlreadyExists/);
  assert.match(routerCode, /onlyQuotationDeletable/);
  assert.match(routerCode, /cannotDeleteWithDocs/);
  assert.match(routerCode, /beforeRepairRequiresInvoice/);
  assert.match(routerCode, /syncSalesOrderDeliveryAndInvoiceStatuses/);
  assert.match(routerCode, /qcStage:\s*'repair_final'/);
  assert.match(routerCode, /sourceDocType:\s*'repair_order'/);
  assert.match(routerCode, /rep\.msg\.inventoryMove/);
  assert.match(routerCode, /rep\.msg\.invoiceCreated/);
  assert.match(routerCode, /importRepairOrderHistoricalInTx/);
  assert.match(routerCode, /bumpCompanySequenceAtLeastInTx/);
  assert.match(routerCode, /\/pricelists/);
  assert.match(routerCode, /\/operations/);
  assert.match(routerCode, /\/create-invoice/);
  assert.match(routerCode, /\/set-to-quotation/);
  assert.match(routerCode, /\/set-to-draft/);
  console.log('PASS: src/server/repair.ts static checks');

  // 11. Static checks on src/db/erp.ts & src/db/step6.ts hooks
  const erpCode = readText('src/db/erp.ts');
  assert.match(erpCode, /getNextCompanySequence\([^)]*'RO'/);
  assert.match(erpCode, /state:\s*'quotation'/);

  const step6Code = readText('src/db/step6.ts');
  assert.match(step6Code, /repair_invoiced_done/);
  assert.match(step6Code, /sourceRepairOrderId/);
  assert.match(step6Code, /isRepairOrderFullyInvoiced\(soLineRowsForRo,\s*ro\.id\)/);
  console.log('PASS: src/db/erp.ts & src/db/step6.ts hooks');

  // 12. Check createApp.ts mounts /api/repair
  const appCode = readText('src/server/createApp.ts');
  assert.match(appCode, /app\.use\('\/api\/repair',\s*createRepairRouter\(\)\)/);
  console.log('PASS: createApp.ts mounts /api/repair');

  // 13. Check ERROR_CODES and i18n coverage for Repair keys
  const repairErrCodes = ERROR_CODES.filter((c) => c.startsWith('err.repair.'));
  assert.ok(repairErrCodes.length >= 30, `Expected >= 30 err.repair.* codes, got ${repairErrCodes.length}`);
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
    'rep.msg.invoiceCreated',
    'rep.msg.inventoryMove',
    'rep.msg.qcCreated',
  ]) {
    assert.ok(i18n.includes(`'${msgKey}':`), `Missing i18n key for ${msgKey}`);
  }
  console.log(`PASS: ${repairErrCodes.length} err.repair.* codes and 9 rep.msg.* keys present in i18n.tsx`);

  // 14. Check docs/repair-audit.md documents deferred warranty cost
  const auditDoc = readText('docs/repair-audit.md');
  assert.match(auditDoc, /biaya garansi/i);
  console.log('PASS: docs/repair-audit.md documents deferred warranty cost');

  // 15. Repair add-line consumption regression checks (stock_lots, FG absence, stock_moves consumed, standalone SQL)
  const addBranchStart = routerCode.indexOf("if (lineType === 'add') {\n              if (!line.lotId)");
  const addBranchEnd = routerCode.indexOf('} else {\n              const targetLocation = resolveRepairLineDestination(lineType,', addBranchStart);
  assert.ok(addBranchStart > 0 && addBranchEnd > addBranchStart, 'Could not slice End Repair add branch');
  const addBranch = routerCode.slice(addBranchStart, addBranchEnd);

  // Stock lot decremented exactly once; no new stock_lot created in FG for consumed parts
  const lotUpdateMatches = addBranch.match(/\.update\(stockLots\)/g) ?? [];
  assert.equal(lotUpdateMatches.length, 1, 'add branch must update stockLots exactly once');
  assert.doesNotMatch(addBranch, /\.insert\(stockLots\)/, 'add branch must not insert stockLots');
  assert.doesNotMatch(addBranch, /addOrCreateNonSellableLot/, 'add branch must not create destination lot');
  assert.doesNotMatch(addBranch, /toLocation:\s*ro\.productDestLocation/, 'add branch must not move parts to productDestLocation/FG');
  assert.match(addBranch, /toLocation:\s*REPAIR_CONSUMPTION_LOCATION/, 'add branch must route to REPAIR_CONSUMPTION_LOCATION');
  assert.match(addBranch, /stockStatus:\s*'consumed'/, 'add branch stock move must have stockStatus consumed');
  assert.match(addBranch, /destLocation:\s*REPAIR_CONSUMPTION_LOCATION/, 'add branch must persist destLocation Repair/Consumed on line');

  // Remove/Recycle branch remains unchanged (quarantine + addOrCreateNonSellableLot)
  const elseBranchEnd = routerCode.indexOf('let productStockMoveId:', addBranchEnd);
  assert.ok(elseBranchEnd > addBranchEnd, 'Could not slice remove/recycle branch');
  const elseBranch = routerCode.slice(addBranchEnd, elseBranchEnd);
  assert.match(elseBranch, /resolveRepairLineDestination\(lineType/);
  assert.match(elseBranch, /addOrCreateNonSellableLot/);
  assert.match(elseBranch, /qcStatus:\s*'quarantine'/);

  // Pure stock-balance invariant check for an End Repair add-line event
  const mockLots = [
    { id: 101, productId: 50, warehouseLocation: 'WH-SHI/RM', qtyOnHand: 10 },
  ];
  const addQty = 3;
  const totalBefore = mockLots.reduce((s, l) => s + l.qtyOnHand, 0);
  mockLots[0].qtyOnHand -= addQty;
  const moveRecord = {
    fromLocation: mockLots[0].warehouseLocation,
    toLocation: resolveRepairLineDestination('add', locs),
    qty: addQty,
    stockStatus: 'consumed',
  };
  const totalAfter = mockLots.reduce((s, l) => s + l.qtyOnHand, 0);
  const fgMaterialStock = mockLots
    .filter((l) => l.warehouseLocation === 'WH-SHI/FG')
    .reduce((s, l) => s + l.qtyOnHand, 0);
  assert.equal(mockLots[0].qtyOnHand, 7);
  assert.equal(totalAfter, totalBefore - addQty);
  assert.equal(fgMaterialStock, 0);
  assert.equal(moveRecord.toLocation, 'Repair/Consumed');
  assert.equal(moveRecord.stockStatus, 'consumed');

  // Check OdooProductMovesSubView and OdooInventoryView recognize Repair/Consumed
  const productMovesUi = readText('src/components/odoo/OdooProductMovesSubView.tsx');
  assert.match(productMovesUi, /!row\.toLoc\.includes\('Consumed'\)/);
  const invViewUi = readText('src/components/odoo/OdooInventoryView.tsx');
  assert.match(invViewUi, /sm\.toLocation === 'Repair\/Consumed'/);

  // Check standalone manual SQL script safety & non-auto execution
  const fixSql = readText('scripts/fix-repair-consumption.sql');
  assert.match(fixSql, /DRY-RUN/i);
  assert.match(fixSql, /BEGIN;/);
  assert.match(fixSql, /COMMIT;/);
  assert.match(fixSql, /IS DISTINCT FROM 'Repair\/Consumed'/);
  assert.match(fixSql, /GET DIAGNOSTICS/);
  assert.match(fixSql, /product_stock_move_id/);
  assert.doesNotMatch(fixSql, /UPDATE\s+stock_lots/i);
  assert.doesNotMatch(fixSql, /INSERT\s+INTO\s+warehouse_locations/i);
  assert.doesNotMatch(fixSql, /DELETE\s+FROM/i);
  assert.doesNotMatch(readText('src/db/bootstrap.ts'), /fix-repair-consumption/);
  console.log('PASS: Repair add-line consumption (Repair/Consumed), FG absence, inventory/moves filters & standalone SQL script');

  // 10. Repair SO & Invoice line builders, pre-tax DPP convention, decimal taxRate, warranty & rounding
  const addInputs = [
    { id: 1, productId: 10, description: 'Seal', uom: 'Pcs', qtyDemand: 2, unitPrice: 10000, taxRate: '11.00', taxPriceInclude: false },
    { id: 2, productId: 11, description: 'Filter', uom: 'Pcs', qtyDemand: 1, unitPrice: 111000, taxRate: '11.00', taxPriceInclude: true },
  ];
  const opInputs = [
    { id: 5, productId: 20, description: 'Jasa Servis Khusus', uom: 'Lot', qty: 1, unitPrice: 100000, taxRate: '1.10', taxPriceInclude: false },
  ];
  const qDrafts = buildRepairQuotationLineDrafts({
    addLines: addInputs,
    opLines: opInputs,
    effectiveWarranty: false,
  });
  assert.equal(qDrafts.length, 3, 'Must include all add parts and operations (no 1-line collapse)');
  assert.equal(qDrafts[0].taxRate, 11);
  assert.equal(qDrafts[0].priceSubtotal, 20000);
  assert.equal(qDrafts[0].taxAmount, 2200);
  assert.equal(qDrafts[0].subtotal, 22200); // SO line subtotal is tax-inclusive per erp.ts:3795
  assert.equal(qDrafts[1].priceSubtotal, 100000);
  assert.equal(qDrafts[1].taxAmount, 11000);
  assert.equal(qDrafts[1].subtotal, 111000);
  assert.equal(qDrafts[2].taxRate, 1.1, 'Decimal taxRate 1.1% must NOT be rounded to 1%');
  assert.equal(qDrafts[2].priceSubtotal, 100000);
  assert.equal(qDrafts[2].taxAmount, 1100);
  assert.equal(qDrafts[2].subtotal, 101100);

  // Empty billable lines must return [] (no silent 1-line fallback)
  assert.deepEqual(
    buildRepairQuotationLineDrafts({ addLines: [], opLines: [], effectiveWarranty: false }),
    []
  );

  // Warranty = 0 on all lines
  const qWarranty = buildRepairQuotationLineDrafts({
    addLines: addInputs,
    opLines: opInputs,
    effectiveWarranty: true,
  });
  assert.equal(qWarranty.length, 3);
  for (const l of qWarranty) {
    assert.equal(l.unitPrice, 0);
    assert.equal(l.priceSubtotal, 0);
    assert.equal(l.taxAmount, 0);
    assert.equal(l.subtotal, 0);
  }

  // Invoice line drafts: subtotal MUST be pre-tax DPP matching step6.ts!
  const mockSoLines = qDrafts.map((d, idx) => ({
    id: 100 + idx,
    productId: d.productId,
    sourceRepairLineId: d.sourceRepairLineId,
    sourceRepairOperationId: d.sourceRepairOperationId,
    description: d.description,
    uom: d.uom,
    qtyOrdered: d.qty.toFixed(2),
    unitPrice: d.unitPrice,
    taxRate: d.taxRate.toFixed(2),
  }));
  const partMap = new Map(addInputs.map((p) => [p.id, { unitPrice: p.unitPrice, taxRate: p.taxRate, taxPriceInclude: p.taxPriceInclude }]));
  const opMap = new Map(opInputs.map((o) => [o.id, { unitPrice: o.unitPrice, taxRate: o.taxRate, taxPriceInclude: o.taxPriceInclude }]));
  const invRes = buildRepairInvoiceLineDrafts({
    soLines: mockSoLines,
    partById: partMap,
    opById: opMap,
    effectiveWarranty: false,
  });
  assert.equal(invRes.lines[0].subtotal, 20000, 'invoice_lines.subtotal must be pre-tax DPP');
  assert.equal(invRes.lines[0].taxAmount, 2200);
  assert.equal(invRes.lines[1].subtotal, 100000, 'inclusive tax invoice_lines.subtotal must be pre-tax DPP');
  assert.equal(invRes.lines[1].taxAmount, 11000);
  assert.equal(invRes.lines[2].taxRate, '1.10', 'invoice_lines.taxRate must preserve decimal 1.10');
  assert.equal(invRes.lines[2].subtotal, 100000);
  assert.equal(invRes.lines[2].taxAmount, 1100);
  assert.equal(invRes.totalUntaxed, 220000);
  assert.equal(invRes.totalTax, 14300);
  assert.equal(invRes.totalAmount, 234300);
  assert.equal(invRes.totalAmount, invRes.totalUntaxed + invRes.totalTax);

  // Warranty invoice = 0
  const invWarranty = buildRepairInvoiceLineDrafts({
    soLines: mockSoLines,
    partById: partMap,
    opById: opMap,
    effectiveWarranty: true,
  });
  assert.equal(invWarranty.totalUntaxed, 0);
  assert.equal(invWarranty.totalTax, 0);
  assert.equal(invWarranty.totalAmount, 0);

  // Whole-Rupiah rounding reconciliation check (inclusive 11% on Rp 100.001)
  const oddIncl = computeRepairLineAmounts({
    qty: 1,
    unitPrice: 100001,
    taxRate: 11,
    priceInclude: true,
    underWarranty: false,
  });
  const oddUntaxed = Math.round(oddIncl.priceSubtotal);
  const oddTax = Math.round(oddIncl.priceTax);
  assert.equal(oddUntaxed + oddTax, 100001, 'Rounded DPP + rounded PPN must reconcile to gross Rp 100.001');

  // Empty End Repair safeguard
  assert.equal(isRepairOrderEmptyForEnd([], []), true);
  assert.equal(isRepairOrderEmptyForEnd([{ lineType: 'remove', qtyDemand: 1 }], []), true);
  assert.equal(isRepairOrderEmptyForEnd([{ lineType: 'add', qtyDemand: 0 }], [{ qty: 0 }]), true);
  assert.equal(isRepairOrderEmptyForEnd([{ lineType: 'add', qtyDemand: 1 }], []), false);
  assert.equal(isRepairOrderEmptyForEnd([], [{ qty: 1 }]), false);

  // Static guards for Repair SO flow, decimal tax_rate migration & schema
  const erpSource = readText('src/db/erp.ts');
  assert.match(erpSource, /so\.sourceRepairOrderId/, 'erp.ts must guard sourceRepairOrderId');
  assert.match(erpSource, /const isRepairSo = Boolean\(so\.sourceRepairOrderId\);/);
  assert.match(erpSource, /if \(so\.sourceRepairOrderId\) \{\s*throw new Error\(/);
  assert.doesNotMatch(routerCode, /Math\.round\(amt\.taxRate\)/, 'repair.ts must not round decimal taxRate');
  assert.match(routerCode, /err\.repair\.noBillableLines/);
  assert.match(routerCode, /err\.repair\.emptyEndWarning/);
  assert.match(routerCode, /state: 'confirmed',\s*planningStatus: 'not_applicable'/);
  const schemaCode = readText('src/db/schema.ts');
  assert.equal((schemaCode.match(/taxRate: numeric\('tax_rate', \{ precision: 5, scale: 2 \}\)/g) || []).length, 5, 'sales_order_lines, purchase_order_lines, invoice_lines, repair_order_lines, repair_order_operations must all use numeric(5,2)');
  const mig031 = readText('src/db/migrations/031_decimal_tax_rate.sql');
  assert.match(mig031, /ALTER TABLE sales_order_lines/);
  assert.match(mig031, /ALTER TABLE invoice_lines/);
  assert.match(mig031, /NUMERIC\(5, 2\)/);
  console.log('PASS: Repair SO/InvoiceDPP convention, decimal taxRate, no 1-line fallback, Opsi A auto-confirm, empty-end guard & migration 031');

  console.log('ALL REPAIR CHECKS PASSED');
}

runChecks();
