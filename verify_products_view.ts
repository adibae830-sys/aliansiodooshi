import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  PRODUCT_BULK_MAX_IDS,
  PRODUCT_LIST_PAGE_SIZE,
  PRODUCT_REFERENCE_SOURCES,
  buildProductPaginationLabel,
  evaluateProductDeleteBlockedItems,
  formatProductDeleteBlockedMessage,
  parseListPaginationParams,
} from './src/server/workspaceLite.ts';

function runUnitTests() {
  // 1. Pagination constants & label formatter
  assert.equal(PRODUCT_LIST_PAGE_SIZE, 80, 'Product view page size must be 80');
  assert.ok(PRODUCT_BULK_MAX_IDS >= 1410, 'Bulk action cap must support >1410 products');
  assert.equal(buildProductPaginationLabel(0, 80, 1410), '1-80 / 1410');
  assert.equal(buildProductPaginationLabel(80, 80, 1410), '81-160 / 1410');
  assert.equal(buildProductPaginationLabel(1360, 50, 1410), '1361-1410 / 1410');
  assert.equal(buildProductPaginationLabel(0, 0, 0), '0 / 0');

  // 2. Extended filter parsing for GET /api/products
  const parsed = parseListPaginationParams({
    q: '  curcuma  ',
    limit: '80',
    offset: '160',
    category: 'raw_material,packaging,invalid_cat,raw_material',
    ownership: 'factory,client_consigned',
    tracking: 'lot',
    canSell: '1',
    canPurchase: '0',
    archived: '1',
  });
  assert.equal(parsed.q, 'curcuma');
  assert.equal(parsed.limit, 80);
  assert.equal(parsed.offset, 160);
  assert.deepEqual(parsed.categories, ['raw_material', 'packaging']);
  assert.equal(parsed.category, 'raw_material');
  assert.deepEqual(parsed.ownerships, ['factory', 'client_consigned']);
  assert.equal(parsed.ownership, 'factory');
  assert.equal(parsed.tracking, 'lot');
  assert.equal(parsed.canSell, true);
  assert.equal(parsed.canPurchase, false);
  assert.equal(parsed.archivedMode, 'archived');

  const parsedDefault = parseListPaginationParams({});
  assert.equal(parsedDefault.archivedMode, 'active');
  assert.equal(parsedDefault.tracking, '');
  assert.equal(parsedDefault.canSell, null);
  assert.equal(parsedDefault.canPurchase, null);

  const parsedAll = parseListPaginationParams({ includeArchived: 'true' });
  assert.equal(parsedAll.archivedMode, 'all');

  const parsedNone = parseListPaginationParams({ tracking: 'none' });
  assert.equal(parsedNone.tracking, 'none');

  // 3. Delete-blocked rule checks (all 31 FK references covered)
  assert.equal(PRODUCT_REFERENCE_SOURCES.length, 31, 'All 31 product FKs must be checked before deletion');
  const expectedDocs = new Set([
    'BoM',
    'Stok Lot',
    'Sales Order',
    'Purchase Order',
    'Manufacturing Order',
    'Repair Order',
    'Invoice',
  ]);
  const actualLabels = new Set<string>(PRODUCT_REFERENCE_SOURCES.map((s) => s.label));
  for (const label of expectedDocs) {
    assert.ok(actualLabels.has(label), `Missing FK reference label: ${label}`);
  }

  const targets = [
    { id: 101, sku: 'RM-001', name: 'Ekstrak Kunyit' },
    { id: 102, sku: 'FG-002', name: 'Kapsul Herbal' },
    { id: 103, sku: 'PK-003', name: 'Botol 60ml' },
  ];
  const allowed = evaluateProductDeleteBlockedItems(targets, []);
  assert.equal(allowed.length, 0, 'Unreferenced products must be allowed for deletion');
  assert.equal(formatProductDeleteBlockedMessage([]), '');

  const blockedSingle = evaluateProductDeleteBlockedItems(targets, [
    { productId: 101, docLabel: 'BoM' },
    { productId: 101, docLabel: 'Stok Lot' },
    { productId: 101, docLabel: 'BoM' }, // duplicate deduped
  ]);
  assert.equal(blockedSingle.length, 1);
  assert.deepEqual(blockedSingle[0].usedBy, ['BoM', 'Stok Lot']);
  const singleMsg = formatProductDeleteBlockedMessage(blockedSingle);
  assert.ok(singleMsg.includes('RM-001'));
  assert.ok(singleMsg.includes('BoM'));
  assert.ok(singleMsg.includes('Stok Lot'));

  const blockedMulti = evaluateProductDeleteBlockedItems(targets, [
    { productId: 101, docLabel: 'Sales Order' },
    { productId: 102, docLabel: 'Purchase Order' },
    { productId: 103, docLabel: 'Repair Order' },
  ]);
  assert.equal(blockedMulti.length, 3);
  const multiMsg = formatProductDeleteBlockedMessage(blockedMulti);
  assert.ok(multiMsg.includes('Sales Order'));
  assert.ok(multiMsg.includes('Purchase Order'));
  assert.ok(multiMsg.includes('Repair Order'));
  assert.ok(multiMsg.includes('3 produk'));

  console.log('[OK] Unit tests passed: pagination, filters, delete-blocked rules');
}

function runStaticChecks() {
  // Migration 033
  const mig033 = fs.readFileSync('src/db/migrations/033_products_is_active.sql', 'utf8');
  assert.ok(mig033.includes('ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true'));

  // Bootstrap registers 030, 031, and 033
  const bootstrap = fs.readFileSync('src/db/bootstrap.ts', 'utf8');
  assert.ok(bootstrap.includes('030_lookup_trgm_indexes.sql'), 'bootstrap must register 030');
  assert.ok(bootstrap.includes('031_decimal_tax_rate.sql'), 'bootstrap must register 031');
  assert.ok(bootstrap.includes('033_products_is_active.sql'), 'bootstrap must register 033');

  // Lookup hides archived products in dropdowns
  const lookup = fs.readFileSync('src/server/lookup.ts', 'utf8');
  assert.ok(lookup.includes('eq(products.isActive, true)'), 'lookup API must exclude archived products');

  // Bulk endpoints require inventory:adjust_stock permission
  const wsLite = fs.readFileSync('src/server/workspaceLite.ts', 'utf8');
  assert.ok(wsLite.includes("'/api/products/bulk-archive'"));
  assert.ok(wsLite.includes("'/api/products/bulk-unarchive'"));
  assert.ok(wsLite.includes("'/api/products/bulk-delete'"));
  const permCount = (wsLite.match(/requirePermission\('inventory',\s*'adjust_stock',\s*1\)/g) || []).length;
  assert.ok(permCount >= 3, 'All 3 bulk product endpoints must require inventory:adjust_stock');
  assert.ok(wsLite.includes("code: 'PRODUCT_IN_USE'"), 'bulk-delete must return PRODUCT_IN_USE on 409');
  assert.ok(!wsLite.includes('req.authUser'), 'Must use req.dbUser, not req.authUser');
  assert.ok(!wsLite.includes('metadata:'), 'Must use afterJson in writeAuditLog, not metadata');

  // UI component checks
  const browser = fs.readFileSync('src/components/odoo/OdooProductsBrowser.tsx', 'utf8');
  assert.ok(browser.includes('OdooListPage'), 'Must reuse OdooListPage');
  assert.ok(browser.includes('OdooSearchBar'), 'Must reuse OdooSearchBar');
  assert.ok(browser.includes('OdooGroupedRows'), 'Must reuse OdooGroupedRows');
  assert.ok(browser.includes('OdooExportDialog'), 'Must reuse OdooExportDialog');
  assert.ok(browser.includes('OdooImportDialog'), 'Must reuse OdooImportDialog');
  assert.ok(browser.includes('SEARCH_DEBOUNCE_MS = 250'), 'Search debounce must be 250ms');
  assert.ok(browser.includes('PRODUCT_BROWSER_PAGE_SIZE = 80'), 'Page size must be 80');
  assert.ok(browser.includes("xl:grid-cols-4"), 'Kanban must use 4 columns on wide screens');
  assert.ok(browser.includes("try {") && browser.includes('localStorage.getItem'), 'localStorage read must be wrapped in try/catch');
  assert.ok(browser.includes('localStorage.setItem'), 'localStorage write must be present');
  assert.ok(!browser.includes('data.products'), 'OdooProductsBrowser must not rely on data.products');
  assert.ok(browser.includes('selectAllMatching'), 'Must support cross-page Select all');
  assert.ok(browser.includes('bulk-archive') && browser.includes('bulk-unarchive') && browser.includes('bulk-delete'));

  const invView = fs.readFileSync('src/components/odoo/OdooInventoryView.tsx', 'utf8');
  assert.ok(invView.includes('<OdooProductsBrowser'), 'OdooInventoryView must render OdooProductsBrowser');
  assert.ok(!invView.includes('groupedProducts'), 'Legacy groupedProducts table must be removed');

  console.log('[OK] Static architecture & security checks passed');
}

function logDbSkips() {
  console.log('[DB-SKIP] Apply migrations 030, 031, 033 on live PostgreSQL');
  console.log('[DB-SKIP] Verify archived products (is_active=false) are excluded from GET /api/lookup/products and default GET /api/products');
  console.log('[DB-SKIP] Verify GET /api/products returns 80 rows/page with accurate qtyOnHand and forecastedQty aggregates');
  console.log('[DB-SKIP] Verify POST /api/products/bulk-archive and bulk-unarchive with selectAll=true across 1,400+ rows');
  console.log('[DB-SKIP] Verify POST /api/products/bulk-delete returns HTTP 409 PRODUCT_IN_USE naming referencing documents');
}

runUnitTests();
runStaticChecks();
logDbSkips();
console.log('verify_products_view PASSED');
