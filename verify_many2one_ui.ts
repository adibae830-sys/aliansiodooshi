import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

let passed = 0;

function check(label: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`  PASS  ${label}`);
}

const root = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

console.log('=== VERIFY MANY2ONE UI (LANGKAH 2: STATIC CHECKS) ===');

const m2oSrc = read('src/components/odoo/OdooMany2One.tsx');
const salesSrc = read('src/components/odoo/OdooSalesFormSheet.tsx');
const i18nSrc = read('src/lib/i18n.tsx');
const lookupSrc = read('src/server/lookup.ts');
const auditDoc = read('docs/product-picker-audit.md');

check('OdooMany2One implements 250ms debounce and AbortController cancellation', () => {
  assert.match(m2oSrc, /const\s+DEBOUNCE_MS\s*=\s*250\b/);
  assert.match(m2oSrc, /new\s+AbortController\(\)/);
  assert.match(m2oSrc, /signal:\s*controller\.signal/);
  assert.match(m2oSrc, /\.abort\(\)/);
  assert.match(m2oSrc, /isAbortError/);
});

check('OdooMany2One defaults to 8 items and renders Search More paginated modal via createPortal', () => {
  assert.match(m2oSrc, /const\s+DEFAULT_DROPDOWN_LIMIT\s*=\s*8\b/);
  assert.match(m2oSrc, /createPortal\(/);
  assert.match(m2oSrc, /document\.body/);
  assert.match(m2oSrc, /t\('many2one\.searchMore'\)/);
  assert.match(m2oSrc, /includeTotal:\s*true/);
  assert.match(m2oSrc, /modalHasMore/);
  assert.match(m2oSrc, /modalOffset/);
  assert.match(m2oSrc, /t\('many2one\.prev'\)/);
  assert.match(m2oSrc, /t\('many2one\.next'\)/);
});

check('OdooMany2One handles full keyboard nav, click outside, and viewport flip', () => {
  assert.match(m2oSrc, /e\.key\s*===\s*'ArrowDown'/);
  assert.match(m2oSrc, /e\.key\s*===\s*'ArrowUp'/);
  assert.match(m2oSrc, /e\.key\s*===\s*'Enter'/);
  assert.match(m2oSrc, /e\.key\s*===\s*'Escape'/);
  assert.match(m2oSrc, /e\.key\s*===\s*'Tab'/);
  assert.match(m2oSrc, /document\.addEventListener\('mousedown'/);
  assert.match(m2oSrc, /getBoundingClientRect\(\)/);
  assert.match(m2oSrc, /openUp/);
});

check('OdooMany2One hydrates selected item outside result page via ?ids= and keeps states', () => {
  assert.match(m2oSrc, /qs\.set\('ids',\s*params\.ids\.join\(','\)\)/);
  assert.match(m2oSrc, /ids:\s*\[value\]/);
  assert.match(m2oSrc, /t\('many2one\.loading'\)/);
  assert.match(m2oSrc, /t\('many2one\.empty'\)/);
  assert.match(m2oSrc, /t\('many2one\.error'\)/);
});

check('OdooMany2One enforces accessibility attributes and dark mode classes', () => {
  assert.match(m2oSrc, /role="combobox"/);
  assert.match(m2oSrc, /aria-expanded=\{isOpen\}/);
  assert.match(m2oSrc, /aria-activedescendant=\{activeDescendantId\}/);
  assert.match(m2oSrc, /role="listbox"/);
  assert.match(m2oSrc, /role="option"/);
  assert.match(m2oSrc, /aria-selected=\{isSelected\}/);
  assert.match(m2oSrc, /dark:bg-slate-900/);
  assert.match(m2oSrc, /dark:border-slate-700/);
});

check('OdooSalesFormSheet uses OdooMany2One for Order Lines and Customer with source="sales"', () => {
  assert.match(salesSrc, /import\s*\{[\s\S]*OdooMany2One[\s\S]*\}\s*from\s*'\.\/OdooMany2One'/);
  assert.match(salesSrc, /<OdooMany2One<LookupProductItem>[\s\S]{0,220}entity="products"[\s\S]{0,120}source="sales"/);
  assert.match(salesSrc, /<OdooMany2One<LookupBomItem>[\s\S]{0,220}entity="boms"[\s\S]{0,120}source="sales"/);
  assert.match(salesSrc, /<OdooMany2One<LookupPartnerItem>[\s\S]{0,220}entity="partners"[\s\S]{0,120}source="sales"/);
  assert.match(salesSrc, /SALES_CUSTOMER_PARAMS\s*=\s*\{\s*type:\s*'customer'\s*\}/);
  assert.match(salesSrc, /sales\.form\.phSelectBom/);
  assert.match(salesSrc, /sales\.form\.phSelectBomExisting/);
  // Auto-fill fallback from lookup payload
  assert.match(salesSrc, /lookupBom\?\.batchSize/);
  assert.match(salesSrc, /lookupBom\?\.salePrice/);
  assert.match(salesSrc, /lookupProd\?\.salePrice/);
  // Fase 5: old client-side Customer combobox state removed
  assert.doesNotMatch(salesSrc, /\bclientQuery\b/);
  assert.doesNotMatch(salesSrc, /\bfilteredClients\b/);
});

check('i18n contains all many2one.* keys in both id and en', () => {
  const required = [
    'many2one.loading',
    'many2one.empty',
    'many2one.error',
    'many2one.searchMore',
    'many2one.clear',
    'many2one.modalTitle',
    'many2one.modalSearchPh',
    'many2one.modalEmpty',
    'many2one.modalTotal',
    'many2one.modalRange',
    'many2one.prev',
    'many2one.next',
    'many2one.close',
    'many2one.colCode',
    'many2one.colName',
    'many2one.colDetail',
  ];
  for (const key of required) {
    const escaped = key.replace(/\./g, '\\.');
    const re = new RegExp(`'${escaped}':\\s*\\{\\s*id:\\s*'[^']+',\\s*en:\\s*'[^']+'\\s*\\}`);
    assert.match(i18nSrc, re, `Missing id/en entry for ${key}`);
  }
});

check('lookup API returns batchSize/salesTaxRate and supports sellableOnly for BoMs', () => {
  assert.match(lookupSrc, /batchSize:\s*boms\.batchSize/);
  assert.match(lookupSrc, /salesTaxRate:\s*products\.salesTaxRate/);
  assert.match(lookupSrc, /sellableOnly/);
});

check('docs/product-picker-audit.md includes expected EXPLAIN plan section', () => {
  assert.match(auditDoc, /EXPLAIN/);
  assert.match(auditDoc, /idx_products_name_trgm/);
  assert.match(auditDoc, /idx_products_sku_lower_pat/);
  assert.match(auditDoc, /products_pkey/);
});

// ---------------------------------------------------------------------------
// Fase 3 — Purchase module checks
// ---------------------------------------------------------------------------
const purchaseFormSrc = read('src/components/odoo/OdooPurchaseFormSheet.tsx');
const purchaseViewSrc = read('src/components/odoo/OdooPurchaseView.tsx');
const receiptsViewSrc = read('src/components/odoo/OdooInventoryReceiptsView.tsx');

function assertNoEntitySelect(src: string, fileLabel: string) {
  const lines = src.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    if (/<select(\s|>|$)/.test(lines[i])) {
      const chunk = lines.slice(i, Math.min(lines.length, i + 30)).join(' ');
      const hasEntity =
        /(supplierOptions|supplierChoices|rowProductChoices|data\.partners|data\.products|data\.boms|data\.stockLots|value=\{(supplierId|convertSupplierId|row\.productId|newPoSupplierId|newPoProductId))/.test(
          chunk
        );
      assert.equal(
        hasEntity,
        false,
        `Found remaining native entity <select> in ${fileLabel}:${i + 1}`
      );
    }
  }
}

check('Purchase files have zero native <select> for products/partners/boms/lots', () => {
  assertNoEntitySelect(purchaseFormSrc, 'OdooPurchaseFormSheet.tsx');
  assertNoEntitySelect(purchaseViewSrc, 'OdooPurchaseView.tsx');
  assertNoEntitySelect(receiptsViewSrc, 'OdooInventoryReceiptsView.tsx');
});

check('Purchase files use OdooMany2One with source="purchase" and supplier filter', () => {
  assert.match(
    purchaseFormSrc,
    /<OdooMany2One<LookupPartnerItem>[\s\S]{0,200}entity="partners"[\s\S]{0,120}source="purchase"/
  );
  assert.match(
    purchaseFormSrc,
    /<OdooMany2One<LookupProductItem>[\s\S]{0,200}entity="products"[\s\S]{0,120}source="purchase"/
  );
  assert.match(purchaseFormSrc, /type:\s*'supplier'/);
  assert.match(purchaseFormSrc, /lookupProd\?\.unitCost/);
  assert.match(
    purchaseViewSrc,
    /<OdooMany2One<LookupPartnerItem>[\s\S]{0,200}entity="partners"[\s\S]{0,120}source="purchase"/
  );
  assert.match(
    receiptsViewSrc,
    /<OdooMany2One<LookupPartnerItem>[\s\S]{0,200}entity="partners"[\s\S]{0,120}source="purchase"/
  );
  assert.match(
    receiptsViewSrc,
    /<OdooMany2One<LookupProductItem>[\s\S]{0,200}entity="products"[\s\S]{0,120}source="purchase"/
  );
});

check('docs/product-picker-audit.md includes section 8 Purchase migration inventory', () => {
  assert.match(auditDoc, /## 8\./);
  assert.match(auditDoc, /OdooPurchaseFormSheet\.tsx:1358/);
  assert.match(auditDoc, /OdooPurchaseFormSheet\.tsx:1629/);
  assert.match(auditDoc, /OdooPurchaseView\.tsx:3770/);
  assert.match(auditDoc, /OdooInventoryReceiptsView\.tsx:1722/);
  assert.match(auditDoc, /OdooInventoryReceiptsView\.tsx:1739/);
});

// ---------------------------------------------------------------------------
// Fase 4 — Repair & Manufacturing (MO/BoM) module checks
// ---------------------------------------------------------------------------
const repairFormSrc = read('src/components/odoo/repair/OdooRepairFormSheet.tsx');
const moDetailSrc = read('src/components/odoo/ManufacturingOrderDetailView.tsx');
const mfgSubSrc = read('src/components/odoo/ManufacturingSubViews.tsx');
const mfgViewSrc = read('src/components/odoo/OdooManufacturingView.tsx');
const prodBomSrc = read('src/components/odoo/OdooProductBomSubView.tsx');
const compPickSrc = read('src/components/odoo/OdooComponentPickingSheet.tsx');
const invMfgOpsSrc = read('src/components/odoo/OdooInventoryMfgOpsView.tsx');

function assertNoEntitySelectFase4(
  src: string,
  fileLabel: string,
  allowedValueRegex?: RegExp
) {
  const selectRegex = /<select(?:\s|>|$)[\s\S]*?<\/select>/g;
  let match: RegExpExecArray | null;
  while ((match = selectRegex.exec(src)) !== null) {
    const chunk = match[0];
    if (allowedValueRegex && allowedValueRegex.test(chunk)) {
      continue;
    }
    const lineNum = src.slice(0, match.index).split(/\r?\n/).length;
    const hasEntity =
      /(data\.partners|data\.products|data\.boms|data\.stockLots|lookups\.products|lookups\.partners|lookups\.lots|\bclients\.map\(|\bcomponents\.map\(|value=\{(productId|lotId|partnerId|line\.productId|line\.lotId|op\.productId|addLineCompId|selectedBom|clientId|bulkFromId|bulkToId|selectedBom\.subcontractVendorId|row\.productId|bomProductId|line\.componentId|assignedLotId|unbuildProductId|unbuildLotId|newMoBomId|newMoClientId)(\s|\|\||\?|\}))/.test(
        chunk
      );
    assert.equal(
      hasEntity,
      false,
      `Found remaining native entity <select> in ${fileLabel}:${lineNum}`
    );
  }
}

check('Repair & MO/BoM files have zero native <select> for products/partners/boms/lots', () => {
  assertNoEntitySelectFase4(repairFormSrc, 'OdooRepairFormSheet.tsx');
  assertNoEntitySelectFase4(moDetailSrc, 'ManufacturingOrderDetailView.tsx', /value=\{retComponentId\}/);
  assertNoEntitySelectFase4(mfgSubSrc, 'ManufacturingSubViews.tsx');
  assertNoEntitySelectFase4(mfgViewSrc, 'OdooManufacturingView.tsx');
  assertNoEntitySelectFase4(prodBomSrc, 'OdooProductBomSubView.tsx');
  assertNoEntitySelectFase4(compPickSrc, 'OdooComponentPickingSheet.tsx', /value=\{effectiveCompId\}/);
  assertNoEntitySelectFase4(invMfgOpsSrc, 'OdooInventoryMfgOpsView.tsx', /value=\{unbuildMoId\}/);
});

check('Repair form uses OdooMany2One with source="repair" and keeps pricelist as select', () => {
  assert.match(
    repairFormSrc,
    /<OdooMany2One<LookupProductItem>[\s\S]{0,200}entity="products"[\s\S]{0,120}source="repair"/
  );
  assert.match(
    repairFormSrc,
    /<OdooMany2One<LookupPartnerItem>[\s\S]{0,200}entity="partners"[\s\S]{0,120}source="repair"/
  );
  assert.match(
    repairFormSrc,
    /<OdooMany2One<LookupLotItem>[\s\S]{0,200}entity="lots"[\s\S]{0,120}source="repair"/
  );
  assert.match(repairFormSrc, /value=\{pricelistId\}/);
});

check('MO/BoM files use OdooMany2One with source="manufacturing" and lot stock/qc filters', () => {
  assert.match(moDetailSrc, /entity="products"[\s\S]{0,120}source="manufacturing"/);
  assert.match(mfgSubSrc, /entity="boms"[\s\S]{0,120}source="manufacturing"/);
  assert.match(mfgSubSrc, /entity="partners"[\s\S]{0,120}source="manufacturing"/);
  assert.match(mfgViewSrc, /entity="products"[\s\S]{0,120}source="manufacturing"/);
  assert.match(mfgViewSrc, /entity="partners"[\s\S]{0,120}source="manufacturing"/);
  assert.match(prodBomSrc, /entity="products"[\s\S]{0,120}source="manufacturing"/);
  assert.match(prodBomSrc, /entity="partners"[\s\S]{0,120}source="manufacturing"/);
  assert.match(prodBomSrc, /item\?\.ownership/);
  assert.match(compPickSrc, /entity="lots"[\s\S]{0,120}source="manufacturing"/);
  assert.match(compPickSrc, /stockStatus:\s*'available'/);
  assert.match(compPickSrc, /qcStatus:\s*'passed'/);
  assert.match(invMfgOpsSrc, /entity="products"[\s\S]{0,120}source="manufacturing"/);
  assert.match(invMfgOpsSrc, /entity="lots"[\s\S]{0,120}source="manufacturing"/);
  assert.match(invMfgOpsSrc, /entity="boms"[\s\S]{0,120}source="manufacturing"/);
  assert.match(invMfgOpsSrc, /entity="partners"[\s\S]{0,120}source="manufacturing"/);
});

check('docs/product-picker-audit.md includes section 9 Fase 4 Repair & MO/BoM migration inventory', () => {
  assert.match(auditDoc, /## 9\./);
  assert.match(auditDoc, /OdooRepairFormSheet\.tsx:982/);
  assert.match(auditDoc, /OdooRepairFormSheet\.tsx:1422/);
  assert.match(auditDoc, /OdooRepairFormSheet\.tsx:1649/);
  assert.match(auditDoc, /ManufacturingOrderDetailView\.tsx:4458/);
  assert.match(auditDoc, /OdooComponentPickingSheet\.tsx:556/);
  assert.match(auditDoc, /OdooInventoryMfgOpsView\.tsx:1651/);
});

// ---------------------------------------------------------------------------
// Fase 5 — Expenses + Sales Customer + Accounting checks
// ---------------------------------------------------------------------------
const expenseFormSrc = read('src/components/odoo/expenses/OdooExpenseFormSheet.tsx');
const accountingViewSrc = read('src/components/odoo/OdooAccountingView.tsx');

check('Expenses & Accounting files have zero native <select> for products/partners/boms/lots', () => {
  function assertNoFase5EntitySelect(src: string, fileLabel: string) {
    const selectRegex = /<select(?:\s|>|$)[\s\S]*?<\/select>/g;
    let match: RegExpExecArray | null;
    while ((match = selectRegex.exec(src)) !== null) {
      const chunk = match[0];
      const lineNum = src.slice(0, match.index).split(/\r?\n/).length;
      const hasEntity =
        /(data\.partners|data\.products|data\.boms|data\.stockLots|\bpartners\.map\(|value=\{(vendorPartnerId|formPartnerId|formExpenseProductId)(\s|\|\||\?|\}))/.test(
          chunk
        );
      assert.equal(
        hasEntity,
        false,
        `Found remaining native entity <select> in ${fileLabel}:${lineNum}`
      );
    }
  }
  assertNoFase5EntitySelect(expenseFormSrc, 'OdooExpenseFormSheet.tsx');
  assertNoFase5EntitySelect(accountingViewSrc, 'OdooAccountingView.tsx');
});

check('Expenses uses source="expenses" and Accounting uses source="accounting" with auto-fill', () => {
  assert.match(
    expenseFormSrc,
    /<OdooMany2One<LookupPartnerItem>[\s\S]{0,200}entity="partners"[\s\S]{0,120}source="expenses"/
  );
  assert.match(
    accountingViewSrc,
    /<OdooMany2One<LookupPartnerItem>[\s\S]{0,200}entity="partners"[\s\S]{0,120}source="accounting"/
  );
  assert.match(
    accountingViewSrc,
    /<OdooMany2One<LookupProductItem>[\s\S]{0,200}entity="products"[\s\S]{0,120}source="accounting"/
  );
  assert.match(accountingViewSrc, /item\?\.expenseAccount/);
});

check('docs/product-picker-audit.md includes section 10 Fase 5 migration & remaining selects inventory', () => {
  assert.match(auditDoc, /## 10\./);
  assert.match(auditDoc, /OdooExpenseFormSheet\.tsx:812/);
  assert.match(auditDoc, /OdooSalesFormSheet\.tsx:1770|OdooSalesFormSheet\.tsx:1806/);
  assert.match(auditDoc, /OdooAccountingView\.tsx:3192/);
  assert.match(auditDoc, /OdooAccountingView\.tsx:3332/);
  assert.match(auditDoc, /ErpModals\.tsx/);
});

// ---------------------------------------------------------------------------
// Fase 6 Langkah 1 — MODULE_FIELDS quick win + 17 active selects + ErpModals
// ---------------------------------------------------------------------------
const appSrc = read('src/App.tsx');
const inventoryViewSrc = read('src/components/odoo/OdooInventoryView.tsx');
const forecastViewSrc = read('src/components/odoo/OdooProductForecastView.tsx');
const step6DeliverySrc = read('src/components/odoo/OdooStep6DeliveryPanel.tsx');
const quarantineSrc = read('src/components/odoo/OdooWarehouseQuarantineRejectView.tsx');
const productFormSrc = read('src/components/odoo/OdooProductFormSheet.tsx');
const qualityViewSrc = read('src/components/odoo/OdooQualityView.tsx');
const erpModalsSrc = read('src/components/ErpModals.tsx');

check('MODULE_FIELDS.repair and MODULE_FIELDS.expenses drop migrated entity tables', () => {
  const mfStart = appSrc.indexOf('const MODULE_FIELDS');
  const mfEnd = appSrc.indexOf('const REFRESH_SETS', mfStart);
  assert.ok(mfStart !== -1 && mfEnd > mfStart, 'MODULE_FIELDS must exist');
  const mfBlock = appSrc.slice(mfStart, mfEnd);

  const expMatch = mfBlock.match(/expenses:\s*\[([\s\S]*?)\]/);
  assert.ok(expMatch, 'MODULE_FIELDS.expenses must exist');
  assert.doesNotMatch(expMatch[1], /'partners'/);

  const repMatch = mfBlock.match(/repair:\s*\[([\s\S]*?)\]/);
  assert.ok(repMatch, 'MODULE_FIELDS.repair must exist');
  assert.doesNotMatch(repMatch[1], /'partners'/);
  assert.doesNotMatch(repMatch[1], /'products'/);
  assert.doesNotMatch(repMatch[1], /'stockLots'/);
  assert.match(repMatch[1], /'registeredUsers'/);
});

check('Fase 6 Langkah 1 files have zero remaining native entity <select> elements', () => {
  function assertNoFase6EntitySelect(src: string, fileLabel: string) {
    const selectRegex = /<select(?:\s|>|$)[\s\S]*?<\/select>/g;
    let match: RegExpExecArray | null;
    while ((match = selectRegex.exec(src)) !== null) {
      const chunk = match[0];
      const lineNum = src.slice(0, match.index).split(/\r?\n/).length;
      const hasEntity =
        /(data\.partners|data\.products|data\.boms|data\.stockLots|supplierChoices\.map\(|productLots\.map\(|availLots\.map\(|productBoms\.map\(|finishedGoods\.map\(|clients\.map\(|components\.map\(|value=\{(templateBomId|line\.bomId|convertSupplierId|selectedLotId|repSupplierId|row\.preferredLotId|row\.lotId|manualRejectProductId|manualRejectLotId|ownerPartnerId|line\.vendorId|editingQcp\.productId|newCheckForm\.productId|newCheckForm\.lotId|alertForm\.productId|alertForm\.lotId|bomProductId|bomClientId|bomSubcontractVendorId|line\.componentId|lotProdId)(\s|\|\||\?|\}))/.test(
          chunk
        );
      assert.equal(
        hasEntity,
        false,
        `Found remaining native entity <select> in ${fileLabel}:${lineNum}`
      );
    }
  }

  assertNoFase6EntitySelect(salesSrc, 'OdooSalesFormSheet.tsx');
  assertNoFase6EntitySelect(inventoryViewSrc, 'OdooInventoryView.tsx');
  assertNoFase6EntitySelect(forecastViewSrc, 'OdooProductForecastView.tsx');
  assertNoFase6EntitySelect(step6DeliverySrc, 'OdooStep6DeliveryPanel.tsx');
  assertNoFase6EntitySelect(quarantineSrc, 'OdooWarehouseQuarantineRejectView.tsx');
  assertNoFase6EntitySelect(productFormSrc, 'OdooProductFormSheet.tsx');
  assertNoFase6EntitySelect(qualityViewSrc, 'OdooQualityView.tsx');

  // Active modals in ErpModals.tsx only (dead new_so / new_product kept untouched & marked)
  const newBomStart = erpModalsSrc.indexOf("modal.type === 'new_bom'");
  const newProdStart = erpModalsSrc.indexOf("modal.type === 'new_product'");
  const addLotStart = erpModalsSrc.indexOf("modal.type === 'add_lot'");
  const receiveCmrStart = erpModalsSrc.indexOf("modal.type === 'receive_cmr'");
  assert.ok(newBomStart !== -1 && newProdStart > newBomStart);
  assert.ok(addLotStart !== -1 && receiveCmrStart > addLotStart);
  assertNoFase6EntitySelect(erpModalsSrc.slice(newBomStart, newProdStart), 'ErpModals.tsx#new_bom');
  assertNoFase6EntitySelect(erpModalsSrc.slice(addLotStart, receiveCmrStart), 'ErpModals.tsx#add_lot');

  // Dead modals preserved with cleanup markers
  assert.match(erpModalsSrc, /TODO\(cleanup\): dead modal[\s\S]{0,120}new_so/);
  assert.match(erpModalsSrc, /TODO\(cleanup\): dead modal[\s\S]{0,120}new_product/);
});

check('Step 6 Delivery & Quarantine preserve exact FEFO/QC/Reject filters with OdooMany2One', () => {
  assert.match(step6DeliverySrc, /locations:\s*'WH-SHI\/FG,WH\/Finished-Goods'/);
  assert.match(step6DeliverySrc, /stockStatus:\s*'available'/);
  assert.match(step6DeliverySrc, /qcStatus:\s*'passed'/);
  assert.match(step6DeliverySrc, /inStockOnly:\s*'1'/);
  assert.match(step6DeliverySrc, /sort:\s*'fefo'/);
  assert.match(quarantineSrc, /excludeLocation:\s*'WH-SHI\/Reject'/);
  assert.match(quarantineSrc, /inStockOnly:\s*'1'/);
  assert.match(qualityViewSrc, /source="quality"/);
  assert.match(erpModalsSrc, /excludeCategory:\s*'finished_good'/);
});

check('docs/product-picker-audit.md includes section 11 Fase 6 Langkah 1 inventory', () => {
  assert.match(auditDoc, /## 11\./);
  assert.match(auditDoc, /MODULE_FIELDS/);
  assert.match(auditDoc, /new_so/);
  assert.match(auditDoc, /new_product/);
  assert.match(auditDoc, /SalesModule/);
});

console.log(`\nALL ${passed} MANY2ONE UI CHECKS PASSED`);
