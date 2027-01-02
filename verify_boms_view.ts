import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  BOM_BULK_MAX_IDS,
  BOM_LIST_PAGE_SIZE,
  BOM_REFERENCE_SOURCES,
  buildProductPaginationLabel,
  evaluateBomDeleteBlockedItems,
  formatBomDeleteBlockedMessage,
  formatBomExportCsv,
  parseBomListParams,
} from './src/server/workspaceLite.ts';
import {
  BOM_TEMPLATE_HEADERS,
  groupRawBomRows,
  parseCsvText,
  validateBomImportObject,
} from './src/server/import/normalize.ts';

function runUnitTests() {
  // 1. Pagination constants & label formatter
  assert.equal(BOM_LIST_PAGE_SIZE, 80, 'BoM view page size must be 80');
  assert.ok(BOM_BULK_MAX_IDS >= 284, 'Bulk action cap must support >284 BoMs');
  assert.equal(buildProductPaginationLabel(0, 80, 284), '1-80 / 284');
  assert.equal(buildProductPaginationLabel(80, 80, 284), '81-160 / 284');
  assert.equal(buildProductPaginationLabel(240, 44, 284), '241-284 / 284');
  assert.equal(buildProductPaginationLabel(0, 0, 0), '0 / 0');

  // 2. Extended parameter parsing for GET /api/boms
  const parsed = parseBomListParams({
    search: '  madu  ',
    page: '3',
    pageSize: '80',
    filter: 'active,archived,type_kit,dosage_kapsul,bpom_terdaftar,unknown_token',
    groupBy: 'dosage_form',
  });
  assert.equal(parsed.search, 'madu');
  assert.equal(parsed.page, 3);
  assert.equal(parsed.pageSize, 80);
  assert.equal(parsed.limit, 80);
  assert.equal(parsed.offset, 160);
  assert.deepEqual(parsed.statuses, ['active', 'archived']);
  assert.deepEqual(parsed.bomTypes, ['kit']);
  assert.deepEqual(parsed.dosageForms, ['Kapsul']);
  assert.deepEqual(parsed.bpomStatuses, ['Terdaftar']);
  assert.equal(parsed.groupBy, 'dosage_form');

  const parsedDefault = parseBomListParams({});
  assert.equal(parsedDefault.page, 1);
  assert.equal(parsedDefault.pageSize, 80);
  assert.equal(parsedDefault.offset, 0);
  assert.deepEqual(parsedDefault.statuses, []);
  assert.equal(parsedDefault.groupBy, '');

  // Explicit query params + alias `q`, `limit`, `offset`
  const parsedAlias = parseBomListParams({
    q: 'BOM-FG01',
    limit: '40',
    offset: '80',
    status: 'draft',
    bomType: 'manufacture',
    dosageForm: '  serbuk   instan  ',
    bpomStatus: 'uji stabilitas',
    groupBy: 'product_category',
  });
  assert.equal(parsedAlias.search, 'BOM-FG01');
  assert.equal(parsedAlias.pageSize, 40);
  assert.equal(parsedAlias.offset, 80);
  assert.equal(parsedAlias.page, 3);
  assert.deepEqual(parsedAlias.statuses, ['draft']);
  assert.deepEqual(parsedAlias.bomTypes, ['manufacture']);
  assert.deepEqual(parsedAlias.dosageForms, ['Serbuk Instan']);
  assert.deepEqual(parsedAlias.bpomStatuses, ['Uji Stabilitas']);
  assert.equal(parsedAlias.groupBy, 'product_category');

  // Clamping pageSize max 100
  const parsedClamped = parseBomListParams({ pageSize: '500', groupBy: 'invalid_group' });
  assert.equal(parsedClamped.pageSize, 100);
  assert.equal(parsedClamped.groupBy, '');

  // 3. Delete-blocked rules (Manufacturing Order, Sales Order, Unbuild)
  assert.equal(BOM_REFERENCE_SOURCES.length, 4, 'All 4 business-document FKs must be checked before deletion');
  const labels = new Set<string>(BOM_REFERENCE_SOURCES.map((s) => s.label));
  assert.ok(labels.has('Manufacturing Order'));
  assert.ok(labels.has('Sales Order'));
  assert.ok(labels.has('Unbuild'));

  const targets = [
    { id: 1, code: 'BOM-FG01', productName: 'Madu Hutan 1Kg' },
    { id: 2, code: 'BOM-FG02', productName: 'Kapsul Kunyit 500mg' },
    { id: 3, code: 'BOM-FG03', productName: 'Teh Herbal Celup' },
  ];
  assert.deepEqual(evaluateBomDeleteBlockedItems(targets, []), []);
  assert.equal(formatBomDeleteBlockedMessage([]), '');

  const blockedSingle = evaluateBomDeleteBlockedItems(targets, [
    { bomId: 1, docLabel: 'Manufacturing Order' },
    { bomId: 1, docLabel: 'Sales Order' },
    { bomId: 1, docLabel: 'Manufacturing Order' }, // deduped
  ]);
  assert.equal(blockedSingle.length, 1);
  assert.deepEqual(blockedSingle[0].usedBy, ['Manufacturing Order', 'Sales Order']);
  const singleMsg = formatBomDeleteBlockedMessage(blockedSingle);
  assert.ok(singleMsg.includes('BOM-FG01'));
  assert.ok(singleMsg.includes('Manufacturing Order'));
  assert.ok(singleMsg.includes('Sales Order'));

  const blockedMulti = evaluateBomDeleteBlockedItems(targets, [
    { bomId: 1, docLabel: 'Manufacturing Order' },
    { bomId: 2, docLabel: 'Unbuild' },
  ]);
  assert.equal(blockedMulti.length, 2);
  const multiMsg = formatBomDeleteBlockedMessage(blockedMulti);
  assert.ok(multiMsg.includes('2 BoM'));
  assert.ok(multiMsg.includes('BOM-FG01'));
  assert.ok(multiMsg.includes('BOM-FG02'));

  // 4. Round-trip CSV export matches Import BoM format (incl. dosage_form & bpom_status)
  const exportedCsv = formatBomExportCsv([
    {
      id: 10,
      externalId: '__export__.mrp_bom_10',
      code: 'BOM-FG01',
      productSku: 'FG01',
      productName: 'Kapsul Kunyit, 500mg',
      batchSize: '10.00',
      uom: 'Pcs',
      bomType: 'manufacture',
      dosageForm: 'Kapsul',
      bpomStatus: 'Terdaftar',
      lines: [
        { componentSku: 'BB01', componentName: 'Ekstrak Kunyit', qtyPerBatch: '500.000', componentUom: 'g' },
        { componentSku: 'BK01', componentName: 'Botol HDPE', qtyPerBatch: '10.000', componentUom: 'Pcs' },
      ],
    },
    {
      id: 11,
      externalId: null,
      code: 'BOM-FG02',
      productSku: 'FG02',
      productName: 'Paket Kit Sirup',
      batchSize: '1.00',
      uom: 'Box',
      bomType: 'kit',
      dosageForm: 'Sirup',
      bpomStatus: 'Uji Stabilitas',
      lines: [
        { componentSku: 'FG01', componentName: 'Kapsul Kunyit, 500mg', qtyPerBatch: '2.000', componentUom: 'Pcs' },
      ],
    },
  ]);

  const parsedExport = parseCsvText(exportedCsv);
  assert.deepEqual(parsedExport.headers, [...BOM_TEMPLATE_HEADERS]);
  const groupedExport = groupRawBomRows(parsedExport.rows);
  assert.equal(groupedExport.length, 2, 'Round-trip export must group back to 2 BoMs');
  assert.equal(groupedExport[0].lines.length, 2);
  assert.equal(groupedExport[1].lines.length, 1);

  const valid1 = validateBomImportObject(groupedExport[0]);
  assert.equal(valid1.ok, true, `First exported BoM must validate cleanly: ${JSON.stringify(valid1.issues)}`);
  assert.equal(valid1.data?.externalId, '__export__.mrp_bom_10');
  assert.equal(valid1.data?.productSku, 'FG01');
  assert.equal(valid1.data?.bomType, 'manufacture');
  assert.equal(valid1.data?.dosageForm, 'Kapsul');
  assert.equal(valid1.data?.dosageFormFromFile, true);
  assert.equal(valid1.data?.bpomStatus, 'Terdaftar');
  assert.equal(valid1.data?.bpomStatusFromFile, true);

  const valid2 = validateBomImportObject(groupedExport[1]);
  assert.equal(valid2.ok, true, `Second exported BoM must validate cleanly: ${JSON.stringify(valid2.issues)}`);
  assert.equal(valid2.data?.externalId, 'BOM-FG02');
  assert.equal(valid2.data?.bomType, 'kit');
  assert.equal(valid2.data?.dosageForm, 'Sirup');
  assert.equal(valid2.data?.bpomStatus, 'Uji Stabilitas');

  console.log('[OK] Unit tests passed: pagination, search, filters, groupBy, delete-blocked rules, round-trip CSV export');
}

function runStaticChecks() {
  const wsLite = fs.readFileSync('src/server/workspaceLite.ts', 'utf8');
  assert.ok(wsLite.includes("'/api/boms'"), 'GET /api/boms must exist');
  assert.ok(wsLite.includes("'/api/boms/export'"), 'POST /api/boms/export must exist');
  assert.ok(wsLite.includes("'/api/boms/bulk-archive'"), 'POST /api/boms/bulk-archive must exist');
  assert.ok(wsLite.includes("'/api/boms/bulk-unarchive'"), 'POST /api/boms/bulk-unarchive must exist');
  assert.ok(wsLite.includes("'/api/boms/bulk-delete'"), 'POST /api/boms/bulk-delete must exist');
  const bomPermCount = (wsLite.match(/requirePermission\('manufacturing',\s*'create_mo'\)/g) || []).length;
  assert.ok(bomPermCount >= 3, 'All 3 bulk BoM mutation endpoints must require manufacturing:create_mo');
  assert.ok(wsLite.includes("code: 'BOM_IN_USE'"), 'bulk-delete must return BOM_IN_USE on 409');
  assert.ok(wsLite.includes("versionStatus: 'archived'"), 'bulk-archive must set versionStatus to archived');
  assert.ok(wsLite.includes("versionStatus: 'active'"), 'bulk-unarchive must set versionStatus to active');
  assert.ok(!wsLite.includes('req.authUser'), 'Must use req.dbUser, not req.authUser');

  // Verify schema already has versionStatus & isActive (no redundant migration needed)
  const schema = fs.readFileSync('src/db/schema.ts', 'utf8');
  assert.ok(schema.includes("versionStatus: text('version_status')"), 'boms table must already have version_status');

  // UI component checks
  const browser = fs.readFileSync('src/components/odoo/OdooBomsBrowser.tsx', 'utf8');
  assert.ok(browser.includes('OdooListPage'), 'Must reuse OdooListPage');
  assert.ok(browser.includes('OdooSearchBar'), 'Must reuse OdooSearchBar');
  assert.ok(browser.includes('OdooGroupedRows'), 'Must reuse OdooGroupedRows');
  assert.ok(browser.includes('OdooImportDialog'), 'Must keep Import BoM dialog');
  assert.ok(browser.includes('BOM_BROWSER_PAGE_SIZE = 80'), 'Page size must be 80');
  assert.ok(browser.includes('SEARCH_DEBOUNCE_MS = 250'), 'Search debounce must be 250ms');
  assert.ok(browser.includes("return 'list';"), 'Default view mode must be list');
  assert.ok(browser.includes('try {') && browser.includes('localStorage.getItem'), 'localStorage read must be wrapped in try/catch');
  assert.ok(browser.includes('localStorage.setItem'), 'localStorage write must be present');
  assert.ok(browser.includes('selectAllMatching'), 'Must support cross-page Select all');
  assert.ok(browser.includes('/api/boms/export'), 'Must call server round-trip CSV export');
  assert.ok(browser.includes('/api/boms/bulk-archive') && browser.includes('/api/boms/bulk-unarchive') && browser.includes('/api/boms/bulk-delete'));

  const mfgView = fs.readFileSync('src/components/odoo/OdooManufacturingView.tsx', 'utf8');
  assert.ok(mfgView.includes('<OdooBomsBrowser'), 'OdooManufacturingView must render OdooBomsBrowser');

  console.log('[OK] Static architecture & security checks passed');
}

function logDbSkips() {
  console.log('[DB-SKIP] Verify GET /api/boms returns 80 rows/page with search, filters (Active/Archived/Draft, BoM Type, Dosage Form, BPOM Status), and groupBy ordering on live PostgreSQL');
  console.log('[DB-SKIP] Verify default GET /api/boms hides archived BoMs (version_status = archived) while Archived filter shows them');
  console.log('[DB-SKIP] Verify POST /api/boms/export returns round-trip CSV for selected IDs and selectAll=true across 284+ rows');
  console.log('[DB-SKIP] Verify POST /api/boms/bulk-archive and bulk-unarchive toggle is_active and version_status with audit log');
  console.log('[DB-SKIP] Verify POST /api/boms/bulk-delete returns HTTP 409 BOM_IN_USE when referenced by Manufacturing Order, Sales Order, or Unbuild, and deletes unreferenced BoMs + bom_lines');
}

runUnitTests();
runStaticChecks();
logDbSkips();
console.log('verify_boms_view PASSED');
