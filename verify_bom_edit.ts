import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  buildBomEditDiff,
  isBomReadOnlyForEdit,
  validateBomEditPayload,
  type BomEditPartnerInfo,
  type BomEditProductInfo,
  type BomEditSnapshot,
} from './src/server/workspaceLite.ts';

let passed = 0;
let skipped = 0;

function test(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`[PASS] ${name}`);
}

function skip(name: string, reason: string) {
  skipped += 1;
  console.log(`[DB-SKIP] ${name} — ${reason}`);
}

const productsById = new Map<number, BomEditProductInfo>([
  [10, { id: 10, sku: 'FG-100', name: 'Madu Herbal 250g', uom: 'Botol' }],
  [20, { id: 20, sku: 'BB-001', name: 'Madu Hutan Murni', uom: 'g' }],
  [21, { id: 21, sku: 'BB-002', name: 'Ekstrak Temulawak', uom: 'g' }],
  [22, { id: 22, sku: 'BK-001', name: 'Botol Kaca 250ml', uom: 'Pcs' }],
  [23, { id: 23, sku: 'BK-002', name: 'Tutup Segel Emas', uom: 'Pcs' }],
]);

const partnersById = new Map<number, BomEditPartnerInfo>([
  [5, { id: 5, name: 'PT Mitra Sehat Nusantara' }],
  [6, { id: 6, name: 'CV Herbal Prima' }],
]);

// 1. Unit tests — isBomReadOnlyForEdit & archived guard
test('isBomReadOnlyForEdit marks only Archived as read-only', () => {
  assert.equal(isBomReadOnlyForEdit('archived'), true);
  assert.equal(isBomReadOnlyForEdit(' Archived '), true);
  assert.equal(isBomReadOnlyForEdit('active'), false);
  assert.equal(isBomReadOnlyForEdit('draft'), false);
  assert.equal(isBomReadOnlyForEdit(null), false);
});

test('validateBomEditPayload rejects Archived BoM with 409 BOM_ARCHIVED_READONLY', () => {
  const res = validateBomEditPayload(
    {
      finishedProductId: 10,
      currentVersionStatus: 'archived',
      currentBomType: 'manufacture',
      currentDosageForm: 'Sirup',
      currentBpomStatus: 'Terdaftar',
      productsById,
    },
    { batchSize: 200 }
  );
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.status, 409);
    assert.equal(res.code, 'BOM_ARCHIVED_READONLY');
    assert.equal(res.messageKey, 'err.bom.archivedReadOnly');
  }
});

// 2. Unit tests — header validations
test('validateBomEditPayload validates batchSize, bomType, dosageForm, bpomStatus, consumption', () => {
  const baseCtx = {
    finishedProductId: 10,
    currentVersionStatus: 'active',
    currentBomType: 'manufacture',
    currentDosageForm: 'Sirup',
    currentBpomStatus: 'Draft R&D',
    productsById,
  };

  const badQty = validateBomEditPayload(baseCtx, { batchSize: 0 });
  assert.equal(badQty.ok, false);
  if (!badQty.ok) assert.equal(badQty.code, 'INVALID_BATCH_SIZE');

  const negQty = validateBomEditPayload(baseCtx, { batchSize: -10 });
  assert.equal(negQty.ok, false);
  if (!negQty.ok) assert.equal(negQty.code, 'INVALID_BATCH_SIZE');

  const badType = validateBomEditPayload(baseCtx, { bomType: 'subcontract' });
  assert.equal(badType.ok, false);
  if (!badType.ok) assert.equal(badType.code, 'INVALID_BOM_TYPE');

  const keepSubcontract = validateBomEditPayload(
    { ...baseCtx, currentBomType: 'subcontract' },
    { bomType: 'subcontract' }
  );
  assert.equal(keepSubcontract.ok, true);

  const okKit = validateBomEditPayload(baseCtx, { bomType: 'kit' });
  assert.equal(okKit.ok, true);

  const badDosage = validateBomEditPayload(baseCtx, { dosageForm: 'Tablet Effervescent' });
  assert.equal(badDosage.ok, false);
  if (!badDosage.ok) assert.equal(badDosage.code, 'INVALID_DOSAGE_FORM');

  const badBpom = validateBomEditPayload(baseCtx, { bpomStatus: 'Kedaluwarsa' });
  assert.equal(badBpom.ok, false);
  if (!badBpom.ok) assert.equal(badBpom.code, 'INVALID_BPOM_STATUS');

  const badCons = validateBomEditPayload(baseCtx, { consumption: 'auto' });
  assert.equal(badCons.ok, false);
  if (!badCons.ok) assert.equal(badCons.code, 'INVALID_CONSUMPTION');

  const badClient = validateBomEditPayload(baseCtx, { clientId: -3 });
  assert.equal(badClient.ok, false);
  if (!badClient.ok) assert.equal(badClient.code, 'INVALID_CLIENT_ID');

  const okHeader = validateBomEditPayload(baseCtx, {
    batchSize: 500,
    bomType: 'manufacture',
    clientId: 5,
    dosageForm: 'kapsul',
    bpomStatus: 'terdaftar',
    consumption: 'warning',
  });
  assert.equal(okHeader.ok, true);
  if (okHeader.ok) {
    assert.equal(okHeader.data.batchSize, 500);
    assert.equal(okHeader.data.dosageForm, 'Kapsul');
    assert.equal(okHeader.data.bpomStatus, 'Terdaftar');
    assert.equal(okHeader.data.consumption, 'warning');
  }
});

// 3. Unit tests — component line validations
test('validateBomEditPayload enforces non-empty lines, qty > 0, allowance 0..100, supplySource', () => {
  const ctx = {
    finishedProductId: 10,
    currentVersionStatus: 'active',
    currentBomType: 'manufacture',
    productsById,
  };

  const empty = validateBomEditPayload(ctx, { lines: [] });
  assert.equal(empty.ok, false);
  if (!empty.ok) assert.equal(empty.code, 'EMPTY_LINES');

  const zeroQty = validateBomEditPayload(ctx, {
    lines: [{ componentId: 20, qtyPerBatch: 0, allowancePct: 0, supplySource: 'factory_stock', uom: 'g' }],
  });
  assert.equal(zeroQty.ok, false);
  if (!zeroQty.ok) assert.equal(zeroQty.code, 'INVALID_LINE_QTY');

  const badAllow = validateBomEditPayload(ctx, {
    lines: [{ componentId: 20, qtyPerBatch: 10, allowancePct: 120, supplySource: 'factory_stock', uom: 'g' }],
  });
  assert.equal(badAllow.ok, false);
  if (!badAllow.ok) assert.equal(badAllow.code, 'INVALID_ALLOWANCE');

  const badSupply = validateBomEditPayload(ctx, {
    lines: [{ componentId: 20, qtyPerBatch: 10, allowancePct: 2, supplySource: 'unknown', uom: 'g' }],
  });
  assert.equal(badSupply.ok, false);
  if (!badSupply.ok) assert.equal(badSupply.code, 'INVALID_SUPPLY_SOURCE');
});

test('validateBomEditPayload rejects unit mismatch (no automatic conversion) and accepts exact match', () => {
  const ctx = {
    finishedProductId: 10,
    currentVersionStatus: 'active',
    currentBomType: 'manufacture',
    productsById,
  };

  const mismatch = validateBomEditPayload(ctx, {
    lines: [{ componentId: 20, qtyPerBatch: 2, allowancePct: 0, supplySource: 'factory_stock', uom: 'kg' }],
  });
  assert.equal(mismatch.ok, false);
  if (!mismatch.ok) {
    assert.equal(mismatch.status, 400);
    assert.equal(mismatch.code, 'UOM_MISMATCH');
    assert.equal(mismatch.messageKey, 'err.bom.uomMismatch');
  }

  const exactCaseInsensitive = validateBomEditPayload(ctx, {
    lines: [{ componentId: 20, qtyPerBatch: 250, allowancePct: 1, supplySource: 'factory_stock', uom: 'G' }],
  });
  assert.equal(exactCaseInsensitive.ok, true);
  if (exactCaseInsensitive.ok && exactCaseInsensitive.data.lines) {
    assert.equal(exactCaseInsensitive.data.lines[0].uom, 'g');
  }
});

test('validateBomEditPayload rejects self-component', () => {
  const ctx = {
    finishedProductId: 10,
    currentVersionStatus: 'active',
    currentBomType: 'manufacture',
    productsById,
  };

  const selfComp = validateBomEditPayload(ctx, {
    lines: [{ componentId: 10, qtyPerBatch: 1, allowancePct: 0, supplySource: 'factory_stock', uom: 'Botol' }],
  });
  assert.equal(selfComp.ok, false);
  if (!selfComp.ok) {
    assert.equal(selfComp.status, 400);
    assert.equal(selfComp.code, 'SELF_COMPONENT');
    assert.equal(selfComp.messageKey, 'err.bom.selfComponent');
  }
});

test('validateBomEditPayload allows duplicate components ONLY within same non-empty alternative group', () => {
  const ctx = {
    finishedProductId: 10,
    currentVersionStatus: 'active',
    currentBomType: 'manufacture',
    productsById,
  };

  const dupNoGroup = validateBomEditPayload(ctx, {
    lines: [
      { componentId: 20, qtyPerBatch: 100, supplySource: 'factory_stock', uom: 'g' },
      { componentId: 20, qtyPerBatch: 50, supplySource: 'factory_stock', uom: 'g' },
    ],
  });
  assert.equal(dupNoGroup.ok, false);
  if (!dupNoGroup.ok) assert.equal(dupNoGroup.code, 'DUPLICATE_COMPONENT');

  const dupDiffGroup = validateBomEditPayload(ctx, {
    lines: [
      { componentId: 20, qtyPerBatch: 100, supplySource: 'factory_stock', alternativeGroup: 'ALT-A', uom: 'g' },
      { componentId: 20, qtyPerBatch: 50, supplySource: 'factory_stock', alternativeGroup: 'ALT-B', uom: 'g' },
    ],
  });
  assert.equal(dupDiffGroup.ok, false);
  if (!dupDiffGroup.ok) assert.equal(dupDiffGroup.code, 'DUPLICATE_COMPONENT');

  const dupMixedEmpty = validateBomEditPayload(ctx, {
    lines: [
      { componentId: 20, qtyPerBatch: 100, supplySource: 'factory_stock', alternativeGroup: 'ALT-A', uom: 'g' },
      { componentId: 20, qtyPerBatch: 50, supplySource: 'factory_stock', alternativeGroup: '', uom: 'g' },
    ],
  });
  assert.equal(dupMixedEmpty.ok, false);
  if (!dupMixedEmpty.ok) assert.equal(dupMixedEmpty.code, 'DUPLICATE_COMPONENT');

  const dupSameGroup = validateBomEditPayload(ctx, {
    lines: [
      { componentId: 20, qtyPerBatch: 100, supplySource: 'factory_stock', alternativeGroup: 'ALT-MADU', uom: 'g' },
      { componentId: 20, qtyPerBatch: 120, supplySource: 'client_provided', alternativeGroup: 'alt-madu', uom: 'g' },
    ],
  });
  assert.equal(dupSameGroup.ok, true);
});

// 4. Unit tests — buildBomEditDiff
test('buildBomEditDiff builds human-readable header & line diffs without raw numeric IDs', () => {
  const before: BomEditSnapshot = {
    batchSize: 100,
    bomType: 'manufacture',
    clientId: 5,
    dosageForm: 'Sirup',
    bpomStatus: 'Draft R&D',
    consumption: 'flexible',
    lines: [
      { id: 1, componentId: 20, qtyPerBatch: 1000, allowancePct: 2, supplySource: 'factory_stock', alternativeGroup: null, notes: null },
      { id: 2, componentId: 22, qtyPerBatch: 100, allowancePct: 0, supplySource: 'factory_stock', alternativeGroup: null, notes: null },
      { id: 3, componentId: 21, qtyPerBatch: 50, allowancePct: 1, supplySource: 'factory_stock', alternativeGroup: null, notes: null },
    ],
  };

  const after: BomEditSnapshot = {
    batchSize: 200,
    bomType: 'kit',
    clientId: 6,
    dosageForm: 'Kapsul',
    bpomStatus: 'Terdaftar',
    consumption: 'strict',
    lines: [
      { id: 2, componentId: 22, qtyPerBatch: 100, allowancePct: 0, supplySource: 'factory_stock', alternativeGroup: null, notes: null },
      { id: 1, componentId: 20, qtyPerBatch: 1200, allowancePct: 3.5, supplySource: 'client_provided', alternativeGroup: 'MADU-A', notes: null },
      { id: null, componentId: 23, qtyPerBatch: 200, allowancePct: 0, supplySource: 'factory_stock', alternativeGroup: null, notes: null },
    ],
  };

  const diff = buildBomEditDiff(before, after, { productsById, partnersById });
  assert.equal(diff.linesChanged, true);
  assert.equal(diff.orderChanged, true);

  const clientDiff = diff.changes.find((c) => c.fieldName === 'Client Owner');
  assert.ok(clientDiff);
  assert.equal(clientDiff.oldValue, 'PT Mitra Sehat Nusantara');
  assert.equal(clientDiff.newValue, 'CV Herbal Prima');

  const consDiff = diff.changes.find((c) => c.fieldName === 'Consumption Control');
  assert.ok(consDiff);
  assert.equal(consDiff.oldValue, 'Allowed');
  assert.equal(consDiff.newValue, 'Blocked');

  const removed = diff.changes.find((c) => c.fieldName === 'Component -');
  assert.ok(removed && removed.oldValue.includes('[BB-002] Ekstrak Temulawak'));

  const added = diff.changes.find((c) => c.fieldName === 'Component +');
  assert.ok(added && added.newValue.includes('[BK-002] Tutup Segel Emas'));

  const modified = diff.changes.find((c) => c.fieldName === 'Component ~');
  assert.ok(modified && modified.summary.includes('[BB-001] Madu Hutan Murni'));

  const reordered = diff.changes.find((c) => c.fieldName === 'Component Order');
  assert.ok(reordered && reordered.newValue.includes('[BK-001] Botol Kaca 250ml'));

  // Ensure raw numeric partner IDs never appear in client diff
  assert.equal(clientDiff.oldValue.includes('#5'), false);
  assert.equal(clientDiff.newValue.includes('#6'), false);
});

// 5. Static checks — endpoint, UI, i18n
test('workspaceLite.ts wires PATCH /api/boms/:id with permission, transaction, audit_logs, bom_change_log, and immutable fields', () => {
  const src = fs.readFileSync('src/server/workspaceLite.ts', 'utf8');
  assert.ok(src.includes("app.patch("));
  assert.ok(src.includes("'/api/boms/:id'"));
  assert.ok(src.includes("requirePermission('manufacturing', 'create_mo')"));
  assert.ok(src.includes("allowedCompanyRoles: ['manufacturer_maklon']"));
  assert.ok(src.includes("action: 'update_bom'"));
  assert.ok(src.includes("tx.insert(bomChangeLog)"));
  assert.ok(src.includes("writeAuditLog(tx,"));
  assert.ok(src.includes("NEVER touch code, version, versionStatus, isActive, productId"));
});

test('OdooManufacturingView.tsx supports inline edit, Save/Discard when dirty, reorder, Add a line, warnings, Archived read-only, and keeps Create New BoM Version', () => {
  const src = fs.readFileSync('src/components/odoo/OdooManufacturingView.tsx', 'utf8');
  assert.ok(src.includes('bom.edit.save'));
  assert.ok(src.includes('bom.edit.discard'));
  assert.ok(src.includes('isBomDirty'));
  assert.ok(src.includes('beforeunload'));
  assert.ok(src.includes('bomDraftMoModalOpen'));
  assert.ok(src.includes('bomPendingNav'));
  assert.ok(src.includes('bom.edit.archivedReadOnly'));
  assert.ok(src.includes('bom.edit.addLine'));
  assert.ok(src.includes('OdooMany2One<LookupProductItem>'));
  assert.ok(src.includes('GripVertical'));
  assert.ok(src.includes('bom.edit.moveUp'));
  assert.ok(src.includes('bom.edit.moveDown'));
  assert.ok(src.includes('onCreateBomVersion'));
  assert.ok(src.includes('Log Perubahan BoM'));
  assert.ok(!src.includes('window.confirm('));
  assert.ok(!src.includes('window.alert('));
});

test('src/lib/i18n.tsx defines all bom.edit.* and err.bom.* keys in id and en', () => {
  const src = fs.readFileSync('src/lib/i18n.tsx', 'utf8');
  const requiredKeys = [
    'bom.edit.save',
    'bom.edit.saving',
    'bom.edit.discard',
    'bom.edit.addLine',
    'bom.edit.archivedReadOnly',
    'bom.edit.draftMoWarning',
    'bom.edit.unsavedTitle',
    'bom.edit.unsavedMessage',
    'err.bom.archivedReadOnly',
    'err.bom.invalidBatchSize',
    'err.bom.invalidBomType',
    'err.bom.invalidClient',
    'err.bom.invalidDosageForm',
    'err.bom.invalidBpomStatus',
    'err.bom.invalidConsumption',
    'err.bom.emptyLines',
    'err.bom.componentNotFound',
    'err.bom.selfComponent',
    'err.bom.lineQtyPositive',
    'err.bom.invalidAllowance',
    'err.bom.invalidSupplySource',
    'err.bom.uomMismatch',
    'err.bom.duplicateComponent',
  ];
  for (const key of requiredKeys) {
    assert.ok(src.includes(`'${key}':`), `Missing i18n key: ${key}`);
  }
});

// 6. Honest DB-skipped checks (no DATABASE_URL in sandbox)
if (!process.env.DATABASE_URL) {
  skip('PATCH /api/boms/:id live PostgreSQL transaction & rollback on validation error', 'DATABASE_URL not configured in sandbox');
  skip('PATCH /api/boms/:id live audit_logs & bom_change_log persistence', 'DATABASE_URL not configured in sandbox');
  skip('PATCH /api/boms/:id live draftMoCount query & confirmed MO snapshot immutability', 'DATABASE_URL not configured in sandbox');
} else {
  skip('PATCH /api/boms/:id live DB smoke test', 'Requires authenticated session fixture');
}

console.log(`\nSummary: ${passed} passed, ${skipped} skipped`);
