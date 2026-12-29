import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  canAccessLookup,
  escapeLikePattern,
  matchesScopedEntityRow,
  matchesScopedLotRow,
  parseLookupParams,
  rankProductItems,
  resolveLookupPermissionRequirement,
  type LookupCompanyScope,
} from './src/server/lookup.ts';

let passed = 0;

function check(label: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`  PASS  ${label}`);
}

const root = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

console.log('=== VERIFY LOOKUP (LANGKAH 1: STATIC + PURE UNIT TESTS) ===');

// ---------------------------------------------------------------------------
// 1. Static check: migration 030_lookup_trgm_indexes.sql
// ---------------------------------------------------------------------------
const mig030 = read('src/db/migrations/030_lookup_trgm_indexes.sql');

check('migration 030 enables pg_trgm safely with NOTICE fallback', () => {
  assert.match(mig030, /CREATE\s+EXTENSION\s+IF\s+NOT\s+EXISTS\s+pg_trgm/i);
  assert.match(mig030, /EXCEPTION\s+WHEN/i);
  assert.match(mig030, /RAISE\s+NOTICE/i);
  assert.match(mig030, /FROM\s+pg_extension\s+WHERE\s+extname\s*=\s*'pg_trgm'/i);
});

check('migration 030 defines idempotent GIN trigram indexes on products & partners', () => {
  assert.match(mig030, /idx_products_name_trgm[\s\S]*USING\s+gin\s*\(\s*name\s+gin_trgm_ops\s*\)/i);
  assert.match(mig030, /idx_products_sku_trgm[\s\S]*USING\s+gin\s*\(\s*sku\s+gin_trgm_ops\s*\)/i);
  assert.match(mig030, /idx_products_barcode_trgm[\s\S]*USING\s+gin\s*\(\s*barcode\s+gin_trgm_ops\s*\)/i);
  assert.match(mig030, /idx_partners_name_trgm[\s\S]*USING\s+gin\s*\(\s*name\s+gin_trgm_ops\s*\)/i);
});

check('migration 030 defines lower(sku) text_pattern_ops fallback & no CONCURRENTLY statement', () => {
  assert.match(mig030, /idx_products_sku_lower_pat[\s\S]*lower\(\s*sku\s*\)\s+text_pattern_ops/i);
  assert.match(mig030, /idx_products_name_lower_pat[\s\S]*lower\(\s*name\s*\)\s+text_pattern_ops/i);
  assert.match(mig030, /idx_partners_name_lower_pat[\s\S]*lower\(\s*name\s*\)\s+text_pattern_ops/i);
  const mig030NoComments = mig030.replace(/--.*$/gm, '');
  assert.doesNotMatch(mig030NoComments, /CREATE\s+INDEX\s+CONCURRENTLY/i);
});

// ---------------------------------------------------------------------------
// 2. Static check: src/server/lookup.ts & mount in createApp.ts
// ---------------------------------------------------------------------------
const lookupSrc = read('src/server/lookup.ts');
const createAppSrc = read('src/server/createApp.ts');

check('lookup router mounted at /api/lookup in createApp.ts', () => {
  assert.match(createAppSrc, /import\s+\{\s*createLookupRouter\s*\}\s+from\s+'\.\/lookup\.ts'/);
  assert.match(createAppSrc, /app\.use\('\/api\/lookup',\s*createLookupRouter\(\)\)/);
});

check('all 4 lookup routes enforce auth, company context, per-entity permission, and RLS tx', () => {
  for (const entity of ['products', 'partners', 'boms', 'lots']) {
    const routePattern = new RegExp(
      `router\\.get\\(\\s*'\\/${entity}'[\\s\\S]{0,220}requireAuth[\\s\\S]{0,120}requireCompanyContext\\(\\)[\\s\\S]{0,120}requireLookupPermission\\('${entity}'\\)[\\s\\S]{0,120}withCompanyContext`
    );
    assert.match(lookupSrc, routePattern, `Missing guards on /${entity}`);
  }
  assert.match(lookupSrc, /eq\(products\.userId,\s*scope\.workspaceUserId\)/);
  assert.match(lookupSrc, /eq\(partners\.userId,\s*scope\.workspaceUserId\)/);
  assert.match(lookupSrc, /eq\(boms\.userId,\s*scope\.workspaceUserId\)/);
  assert.match(lookupSrc, /eq\(stockLots\.userId,\s*scope\.workspaceUserId\)/);
  assert.match(lookupSrc, /eq\(products\.isShared,\s*true\)/);
  assert.match(lookupSrc, /eq\(partners\.isShared,\s*true\)/);
  assert.match(lookupSrc, /eq\(boms\.isShared,\s*true\)/);
  // Ensure lookup.ts never uses requireAnyPermission ("any permission" shortcut)
  assert.doesNotMatch(lookupSrc, /requireAnyPermission/);
  // Ensure boms joins products with company scoping on BOTH boms and products
  assert.match(lookupSrc, /\.innerJoin\(products,\s*eq\(boms\.productId,\s*products\.id\)\)/);
});

// ---------------------------------------------------------------------------
// 3. Static check: GET /api/repair/lookups leak fix (Tambahan Wajib A)
// ---------------------------------------------------------------------------
const repairSrc = read('src/server/repair.ts');
const lookupsBlockStart = repairSrc.indexOf("router.get(\n    '/lookups'");
assert.ok(lookupsBlockStart !== -1, 'GET /lookups block must exist in src/server/repair.ts');
const lookupsBlock = repairSrc.slice(lookupsBlockStart, lookupsBlockStart + 3600);

check('GET /api/repair/lookups filters partners, products, stockLots, and customerDOs by scope', () => {
  assert.match(
    lookupsBlock,
    /\.from\(partners\)[\s\S]{0,260}eq\(partners\.userId,\s*workspaceUserId\)[\s\S]{0,200}inArray\(partners\.companyId,\s*scopeIds\)[\s\S]{0,120}eq\(partners\.isShared,\s*true\)/
  );
  assert.match(
    lookupsBlock,
    /\.from\(products\)[\s\S]{0,260}eq\(products\.userId,\s*workspaceUserId\)[\s\S]{0,200}inArray\(products\.companyId,\s*scopeIds\)[\s\S]{0,120}eq\(products\.isShared,\s*true\)/
  );
  assert.match(
    lookupsBlock,
    /\.from\(stockLots\)[\s\S]{0,260}eq\(stockLots\.userId,\s*workspaceUserId\)[\s\S]{0,120}eq\(stockLots\.companyId,\s*companyId\)/
  );
  assert.match(
    lookupsBlock,
    /\.from\(customerDeliveryOrders\)[\s\S]{0,220}inArray\(customerDeliveryOrders\.companyId,\s*scopeIds\)/
  );
});

// ---------------------------------------------------------------------------
// 4. Pure-function unit tests: Company isolation (Tambahan Wajib B)
// ---------------------------------------------------------------------------
const companyAScope: LookupCompanyScope = { workspaceUserId: 100, scopeCompanyIds: [1] };

check('Company A cannot see Company B private partner/product/BoM rows', () => {
  const companyBPrivate = { userId: 100, companyId: 2, isShared: false };
  const otherWorkspace = { userId: 999, companyId: 1, isShared: true };
  const unassignedPrivate = { userId: 100, companyId: null, isShared: false };
  const companyAOwn = { userId: 100, companyId: 1, isShared: false };
  const workspaceShared = { userId: 100, companyId: 2, isShared: true };

  assert.equal(matchesScopedEntityRow(companyBPrivate, companyAScope), false);
  assert.equal(matchesScopedEntityRow(otherWorkspace, companyAScope), false);
  assert.equal(matchesScopedEntityRow(unassignedPrivate, companyAScope), false);
  assert.equal(matchesScopedEntityRow(companyAOwn, companyAScope), true);
  assert.equal(matchesScopedEntityRow(workspaceShared, companyAScope), true);
});

check('Company A cannot see Company B stock lots', () => {
  assert.equal(
    matchesScopedLotRow(
      { userId: 100, companyId: 2, physicalCompanyId: 2, ownerCompanyId: 2 },
      companyAScope
    ),
    false
  );
  assert.equal(
    matchesScopedLotRow(
      { userId: 999, companyId: 1, physicalCompanyId: 1, ownerCompanyId: 1 },
      companyAScope
    ),
    false
  );
  assert.equal(
    matchesScopedLotRow(
      { userId: 100, companyId: 2, physicalCompanyId: 1, ownerCompanyId: 2 },
      companyAScope
    ),
    true
  );
});

// ---------------------------------------------------------------------------
// 5. Pure-function unit tests: Per-entity & per-source permission matrix
// ---------------------------------------------------------------------------
check('lookup requires explicit allowed source & exact module permission', () => {
  const missing = resolveLookupPermissionRequirement('products', undefined);
  assert.equal(missing.ok, false);
  if (!missing.ok) assert.equal(missing.status, 400);

  const disallowed = resolveLookupPermissionRequirement('boms', 'expenses');
  assert.equal(disallowed.ok, false);
  if (!disallowed.ok) assert.equal(disallowed.status, 403);

  // User has ONLY sales:view (must NOT unlock purchase/repair/expenses sources)
  const hasOnlySales = (req: { module: string; action?: string }) =>
    req.module === 'sales' && req.action === 'view';

  assert.equal(canAccessLookup('products', 'sales', hasOnlySales).ok, true);
  assert.equal(canAccessLookup('boms', 'sales', hasOnlySales).ok, true);
  assert.equal(canAccessLookup('partners', 'sales', hasOnlySales).ok, true);

  const deniedPurchase = canAccessLookup('products', 'purchase', hasOnlySales);
  assert.equal(deniedPurchase.ok, false);
  if (!deniedPurchase.ok) assert.equal(deniedPurchase.status, 403);

  // Expenses partners requires expenses:view_own specifically
  const hasOnlyExpensesOwn = (req: { module: string; action?: string }) =>
    req.module === 'expenses' && req.action === 'view_own';
  assert.equal(canAccessLookup('partners', 'expenses', hasOnlyExpensesOwn).ok, true);
  assert.equal(canAccessLookup('products', 'expenses', hasOnlyExpensesOwn).ok, false);

  // Fase 3 Purchase: source=purchase denied for user without purchase:view, allowed with purchase:view
  const deniedPurchasePartner = canAccessLookup('partners', 'purchase', hasOnlyExpensesOwn);
  assert.equal(deniedPurchasePartner.ok, false);
  if (!deniedPurchasePartner.ok) assert.equal(deniedPurchasePartner.status, 403);

  const deniedPurchaseProduct = canAccessLookup('products', 'purchase', hasOnlySales);
  assert.equal(deniedPurchaseProduct.ok, false);
  if (!deniedPurchaseProduct.ok) assert.equal(deniedPurchaseProduct.status, 403);

  const hasOnlyPurchase = (req: { module: string; action?: string }) =>
    req.module === 'purchase' && req.action === 'view';
  assert.equal(canAccessLookup('products', 'purchase', hasOnlyPurchase).ok, true);
  assert.equal(canAccessLookup('partners', 'purchase', hasOnlyPurchase).ok, true);
  assert.equal(canAccessLookup('boms', 'purchase', hasOnlyPurchase).ok, false);
  assert.equal(canAccessLookup('lots', 'purchase', hasOnlyPurchase).ok, false);

  // Fase 4 Repair: source=repair requires repair:view strictly; allows products, partners, lots (NOT boms)
  const deniedRepairProduct = canAccessLookup('products', 'repair', hasOnlySales);
  assert.equal(deniedRepairProduct.ok, false);
  if (!deniedRepairProduct.ok) assert.equal(deniedRepairProduct.status, 403);

  const deniedRepairLot = canAccessLookup('lots', 'repair', hasOnlyPurchase);
  assert.equal(deniedRepairLot.ok, false);
  if (!deniedRepairLot.ok) assert.equal(deniedRepairLot.status, 403);

  const hasOnlyRepair = (req: { module: string; action?: string }) =>
    req.module === 'repair' && req.action === 'view';
  assert.equal(canAccessLookup('products', 'repair', hasOnlyRepair).ok, true);
  assert.equal(canAccessLookup('partners', 'repair', hasOnlyRepair).ok, true);
  assert.equal(canAccessLookup('lots', 'repair', hasOnlyRepair).ok, true);
  assert.equal(canAccessLookup('boms', 'repair', hasOnlyRepair).ok, false);

  // Fase 4 Manufacturing: source=manufacturing requires manufacturing:view strictly; allows all 4 entities
  const deniedMfgProduct = canAccessLookup('products', 'manufacturing', hasOnlyRepair);
  assert.equal(deniedMfgProduct.ok, false);
  if (!deniedMfgProduct.ok) assert.equal(deniedMfgProduct.status, 403);

  const deniedMfgBom = canAccessLookup('boms', 'manufacturing', hasOnlySales);
  assert.equal(deniedMfgBom.ok, false);
  if (!deniedMfgBom.ok) assert.equal(deniedMfgBom.status, 403);

  const hasOnlyMfg = (req: { module: string; action?: string }) =>
    req.module === 'manufacturing' && req.action === 'view';
  assert.equal(canAccessLookup('products', 'manufacturing', hasOnlyMfg).ok, true);
  assert.equal(canAccessLookup('partners', 'manufacturing', hasOnlyMfg).ok, true);
  assert.equal(canAccessLookup('boms', 'manufacturing', hasOnlyMfg).ok, true);
  assert.equal(canAccessLookup('lots', 'manufacturing', hasOnlyMfg).ok, true);

  // Fase 5 Expenses & Accounting: strict module permission checks (no "any permission" fallback)
  const deniedExpPartner = canAccessLookup('partners', 'expenses', hasOnlySales);
  assert.equal(deniedExpPartner.ok, false);
  if (!deniedExpPartner.ok) assert.equal(deniedExpPartner.status, 403);
  assert.equal(canAccessLookup('partners', 'expenses', hasOnlyExpensesOwn).ok, true);
  assert.equal(canAccessLookup('products', 'expenses', hasOnlyExpensesOwn).ok, false);
  assert.equal(canAccessLookup('boms', 'expenses', hasOnlyExpensesOwn).ok, false);
  assert.equal(canAccessLookup('lots', 'expenses', hasOnlyExpensesOwn).ok, false);

  const deniedAcctProduct = canAccessLookup('products', 'accounting', hasOnlySales);
  assert.equal(deniedAcctProduct.ok, false);
  if (!deniedAcctProduct.ok) assert.equal(deniedAcctProduct.status, 403);
  const deniedAcctPartner = canAccessLookup('partners', 'accounting', hasOnlyExpensesOwn);
  assert.equal(deniedAcctPartner.ok, false);
  if (!deniedAcctPartner.ok) assert.equal(deniedAcctPartner.status, 403);

  const hasOnlyInvoicing = (req: { module: string; action?: string }) =>
    req.module === 'invoicing' && req.action === 'view';
  assert.equal(canAccessLookup('products', 'accounting', hasOnlyInvoicing).ok, true);
  assert.equal(canAccessLookup('partners', 'accounting', hasOnlyInvoicing).ok, true);
  assert.equal(canAccessLookup('boms', 'accounting', hasOnlyInvoicing).ok, false);
  assert.equal(canAccessLookup('lots', 'accounting', hasOnlyInvoicing).ok, false);

  // Fase 6 Langkah 1 Inventory & Quality: strict module permission checks (no "any permission" fallback)
  const deniedInvProduct = canAccessLookup('products', 'inventory', hasOnlySales);
  assert.equal(deniedInvProduct.ok, false);
  if (!deniedInvProduct.ok) assert.equal(deniedInvProduct.status, 403);
  const deniedInvLot = canAccessLookup('lots', 'inventory', hasOnlyRepair);
  assert.equal(deniedInvLot.ok, false);
  if (!deniedInvLot.ok) assert.equal(deniedInvLot.status, 403);

  const hasOnlyInventory = (req: { module: string; action?: string }) =>
    req.module === 'inventory' && req.action === 'view';
  assert.equal(canAccessLookup('products', 'inventory', hasOnlyInventory).ok, true);
  assert.equal(canAccessLookup('partners', 'inventory', hasOnlyInventory).ok, true);
  assert.equal(canAccessLookup('boms', 'inventory', hasOnlyInventory).ok, true);
  assert.equal(canAccessLookup('lots', 'inventory', hasOnlyInventory).ok, true);

  const deniedQualityProduct = canAccessLookup('products', 'quality', hasOnlyInventory);
  assert.equal(deniedQualityProduct.ok, false);
  if (!deniedQualityProduct.ok) assert.equal(deniedQualityProduct.status, 403);
  const deniedQualityLot = canAccessLookup('lots', 'quality', hasOnlyMfg);
  assert.equal(deniedQualityLot.ok, false);
  if (!deniedQualityLot.ok) assert.equal(deniedQualityLot.status, 403);

  const hasOnlyQuality = (req: { module: string; action?: string }) =>
    req.module === 'quality' && req.action === 'view';
  assert.equal(canAccessLookup('products', 'quality', hasOnlyQuality).ok, true);
  assert.equal(canAccessLookup('boms', 'quality', hasOnlyQuality).ok, true);
  assert.equal(canAccessLookup('lots', 'quality', hasOnlyQuality).ok, true);
  assert.equal(canAccessLookup('partners', 'quality', hasOnlyQuality).ok, false);
});

check('products lookup returns purchaseTaxRate, deliveryLeadDays, ownership & expenseAccount; customer filter includes client; lots supports stockStatus, qcStatus, locations, excludeLocation & fefo sort', () => {
  assert.match(lookupSrc, /purchaseTaxRate:\s*products\.purchaseTaxRate/);
  assert.match(lookupSrc, /deliveryLeadDays:\s*products\.deliveryLeadDays/);
  assert.match(lookupSrc, /ownership:\s*products\.ownership/);
  assert.match(lookupSrc, /expenseAccount:\s*products\.expenseAccount/);
  assert.match(lookupSrc, /excludeCategory/);
  assert.match(lookupSrc, /inArray\(partners\.partnerType,\s*\['supplier',\s*'both'\]\)/);
  assert.match(lookupSrc, /inArray\(partners\.partnerType,\s*\['client',\s*'customer',\s*'both'\]\)/);
  assert.match(lookupSrc, /stockStatus/);
  assert.match(lookupSrc, /qcStatus/);
  assert.match(lookupSrc, /rawLocations/);
  assert.match(lookupSrc, /rawExcludeLocation/);
  assert.match(lookupSrc, /rawSort\s*===\s*'fefo'/);
});

// ---------------------------------------------------------------------------
// 6. Pure-function unit tests: Params, escaping, ranking
// ---------------------------------------------------------------------------
check('parseLookupParams handles empty q, 1-char q, clamping, ids, and filters', () => {
  const empty = parseLookupParams({}, 'products');
  assert.equal(empty.q, '');
  assert.equal(empty.limit, 8);
  assert.equal(empty.offset, 0);
  assert.equal(empty.type, 'all');

  const oneChar = parseLookupParams(
    { q: ' k ', limit: '999', offset: '-5', ids: '3,abc,3,7,0,-1', type: 'sellable', includeTotal: '1' },
    'products'
  );
  assert.equal(oneChar.q, 'k');
  assert.equal(oneChar.limit, 50);
  assert.equal(oneChar.offset, 0);
  assert.deepEqual(oneChar.ids, [3, 7]);
  assert.equal(oneChar.type, 'sellable');
  assert.equal(oneChar.includeTotal, true);

  const badType = parseLookupParams({ type: 'drop_table' }, 'partners');
  assert.equal(badType.type, 'all');
});

check('escapeLikePattern escapes %, _, and backslash', () => {
  assert.equal(escapeLikePattern('100%_a\\b'), '100\\%\\_a\\\\b');
});

check('rankProductItems prioritizes exact SKU/barcode, prefix SKU, prefix name, substring', () => {
  const sample = [
    { id: 1, sku: 'RM-900', barcode: null, name: 'Ekstrak Kunyit Super' },
    { id: 2, sku: 'KUN-01', barcode: null, name: 'Kapsul Herbal' },
    { id: 3, sku: 'KUN', barcode: null, name: 'Produk Uji' },
    { id: 4, sku: 'ZZ-01', barcode: 'kun', name: 'Item Barcode Match' },
    { id: 5, sku: 'FG-05', barcode: null, name: 'Kunyit Bubuk' },
  ];
  const ranked = rankProductItems(sample, 'kun').map((r) => r.id);
  assert.deepEqual(ranked, [4, 3, 2, 5, 1]);

  // Empty query falls back to favorites -> newest -> name
  const emptyRanked = rankProductItems(
    [
      { id: 10, sku: 'A', name: 'Alpha', isFavorite: false },
      { id: 25, sku: 'B', name: 'Beta', isFavorite: false },
      { id: 3, sku: 'C', name: 'Gamma', isFavorite: true },
    ],
    ''
  ).map((r) => r.id);
  assert.deepEqual(emptyRanked, [3, 25, 10]);
});

console.log(`\nALL ${passed} LOOKUP CHECKS PASSED`);

// ---------------------------------------------------------------------------
// 7. Database integration tests (clearly marked — require live DATABASE_URL)
// ---------------------------------------------------------------------------
if (!process.env.DATABASE_URL) {
  console.log(
    '[DB-SKIP] Live PostgreSQL integration checks skipped (DATABASE_URL not set):'
  );
  console.log(
    '  - Apply migration 030_lookup_trgm_indexes.sql twice (idempotency + pg_trgm/NOTICE fallback)'
  );
  console.log(
    '  - Seed Company A & B rows and assert HTTP GET /api/lookup/{products,partners,boms,lots}?source=sales'
  );
  console.log(
    '  - Assert HTTP GET /api/repair/lookups never returns Company B private partner/product/lot/DO rows'
  );
} else {
  console.log(
    '[DB-NOTE] DATABASE_URL is present; run end-to-end HTTP isolation checks against seeded Company A/B tenants.'
  );
}
