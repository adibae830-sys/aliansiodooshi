// ============================================================================
// VERIFY ODOO IMPORT INFRASTRUCTURE (PURE FUNCTIONS + STATIC CHECKS)
// NOTE: DB-dependent integration checks (upsert idempotency, RLS isolation,
//       rollback reference guards) require a live PostgreSQL database and are
//       explicitly marked [NEEDS DB] below.
// ============================================================================

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  IMPORT_BATCH_SIZE,
  IMPORT_MAX_FILE_BYTES,
  UOM_MAP,
  allocateBomCode,
  buildCsvTemplateString,
  checkTextFormulaInjection,
  chunkImportItems,
  cleanFloatNoise,
  evaluateProductSkuConflict,
  extractSkuFromBracketRef,
  findBlockingNewerBatch,
  findIgnoredImportHeaders,
  getProductSkuLookupScope,
  groupRawBomRows,
  isSharedProductRecord,
  normalizeBomOption,
  normalizeImportProductCategory,
  normalizeImportUom,
  normalizedUomMatchesProduct,
  parseCsvText,
  parseImportNumber,
  summarizeBomDosageForms,
  validateBomImportObject,
  validateForeignCurrencyRejected,
  validateImportLotNumber,
  validateOpeningLotExpiryDate,
  validatePartnerImportRow,
  validateProductImportRow,
} from './src/server/import/normalize';
import { parseXlsxBufferServer } from './src/server/import/xlsxParser';
import ExcelJS from 'exceljs';

async function main() {
  console.log('=== Odoo Import Verification (Pure + Static) ===');

  // 1. Constants
  assert.equal(IMPORT_BATCH_SIZE, 500);
  assert.equal(IMPORT_MAX_FILE_BYTES, 5 * 1024 * 1024);
  console.log('PASS: Batch size (500) and file size limit (5 MB)');

  // 2. Formula injection guard (Decision #6)
  assert.equal(checkTextFormulaInjection('PT Herbal').ok, true);
  assert.equal(checkTextFormulaInjection('=SUM(A1:A2)').ok, false);
  assert.equal(checkTextFormulaInjection('+1+1').ok, false);
  assert.equal(checkTextFormulaInjection('-100').ok, false);
  assert.equal(checkTextFormulaInjection('@cmd').ok, false);
  assert.equal(checkTextFormulaInjection('\tfoo').ok, false);
  assert.equal(checkTextFormulaInjection('\rfoo').ok, false);
  // Phone exception strictly /^\+\d{6,15}$/
  assert.equal(checkTextFormulaInjection('+628123456789', { isPhone: true }).ok, true);
  assert.equal(checkTextFormulaInjection('+62 812 3456', { isPhone: true }).ok, false);
  assert.equal(checkTextFormulaInjection('+12', { isPhone: true }).ok, false);
  assert.equal(checkTextFormulaInjection('=HYPERLINK("http://x")', { isPhone: true }).ok, false);
  console.log('PASS: Formula injection guard & phone +E.164 exception');

  // 3. Currency guard (Decision #5)
  assert.equal(validateForeignCurrencyRejected(''), null);
  assert.equal(validateForeignCurrencyRejected('IDR'), null);
  assert.equal(validateForeignCurrencyRejected('idr'), null);
  assert.equal(validateForeignCurrencyRejected('Rp'), null);
  assert.notEqual(validateForeignCurrencyRejected('USD'), null);
  assert.notEqual(validateForeignCurrencyRejected('EUR'), null);
  assert.notEqual(validateForeignCurrencyRejected('SGD'), null);
  console.log('PASS: Foreign currency rejection (IDR only)');

  // 4. UoM & Product Category normalization (Decision #2 + Step 2B strict error)
  assert.equal(normalizeImportUom('Unit(s)'), 'pcs');
  assert.equal(normalizeImportUom('Pcs'), 'pcs');
  assert.equal(normalizeImportUom('Kg'), 'kg');
  assert.equal(normalizeImportUom('gram'), 'gram');
  assert.equal(normalizeImportUom('bottle'), 'botol');
  assert.equal(normalizeImportUom('LTR'), 'liter');
  assert.equal(normalizeImportUom('satuan_tidak_dikenal'), null);
  assert.equal(normalizeImportUom(''), null);
  assert.ok(Object.keys(UOM_MAP).length >= 50);
  assert.equal(normalizeImportProductCategory('All / Saleable / Finished Goods'), 'finished_good');
  assert.equal(normalizeImportProductCategory('Bahan Baku'), 'raw_material');
  assert.equal(normalizeImportProductCategory('kemasan'), 'packaging');
  assert.equal(normalizeImportProductCategory('Unknown Category'), null);
  console.log('PASS: Strict UoM & Product Category normalization dictionaries');

  // 5. Number parsing (en-US & id-ID)
  assert.deepEqual(parseImportNumber('1,250.50', 'en-US'), { ok: true, value: 1250.5 });
  assert.deepEqual(parseImportNumber('1.250,50', 'id-ID'), { ok: true, value: 1250.5 });
  assert.equal(parseImportNumber('=1+2', 'en-US').ok, false);
  console.log('PASS: Number parsing (en-US & id-ID)');

  // 6. Lot number delegates to validateBatchLotFormat & expiry required (Decision #9)
  assert.equal(validateImportLotNumber('  lot-001/a  ', true), 'LOT-001/A');
  assert.throws(() => validateImportLotNumber('', true));
  assert.throws(() => validateImportLotNumber('BAD@LOT!', true));
  assert.equal(validateOpeningLotExpiryDate('', true).ok, false);
  assert.equal(validateOpeningLotExpiryDate('2027-02-30', true).ok, false);
  assert.deepEqual(validateOpeningLotExpiryDate('2027-12-31', true), { ok: true, value: '2027-12-31' });
  assert.deepEqual(validateOpeningLotExpiryDate('', false), { ok: true, value: null });
  console.log('PASS: Lot format reuse & mandatory expiry_date when requires_lot=true');

  // 7. Partner validation (Decision #3, #4, #6)
  const validPartner = validatePartnerImportRow(
    {
      external_id: 'odoo_p_1',
      name: 'PT Sehat Alami',
      partner_type: 'client',
      phone: '+6281122334455',
      email: 'ops@sehatalami.co.id',
      city: 'Bandung',
      npwp: '01.234.567.8-901.000',
    },
    2,
    { shareToAllCompanies: false }
  );
  assert.equal(validPartner.ok, true);
  assert.equal(validPartner.data?.isShared, false);

  const missingExtId = validatePartnerImportRow(
    { name: 'PT Tanpa External ID', partner_type: 'client' },
    3
  );
  assert.equal(missingExtId.ok, false);
  assert.ok(missingExtId.issues.some((i) => i.code === 'EXTERNAL_ID_REQUIRED'));

  const formulaPartner = validatePartnerImportRow(
    { external_id: 'odoo_p_2', name: '=CMD()', partner_type: 'supplier', phone: '+62-invalid' },
    4
  );
  assert.equal(formulaPartner.ok, false);
  assert.ok(formulaPartner.issues.some((i) => i.field === 'name' && i.code === 'FORMULA_INJECTION'));
  assert.ok(formulaPartner.issues.some((i) => i.field === 'phone' && i.code === 'FORMULA_INJECTION'));
  console.log('PASS: Partner row validator (external_id required, default isolated, formula/phone rules)');

  // 8. Product validation (Decision #2-#6 + Step 2B strict rules)
  const validProd = validateProductImportRow(
    {
      external_id: 'odoo_prod_1',
      sku: 'FG-001',
      name: 'Kapsul Herbal',
      category: 'finished_good',
      ownership: 'factory',
      uom: 'Unit(s)',
      cost_price: '25000',
      sale_price: '45000',
      currency: 'IDR',
      requires_lot: 'true',
      shelf_life_days: '730',
      sales_tax_rate: '11.50',
      purchase_tax_rate: '11.25',
      description: 'Catatan deskripsi produk',
    },
    2,
    { numberFormat: 'en-US', shareToAllCompanies: false }
  );
  assert.equal(validProd.ok, true);
  assert.equal(validProd.data?.uom, 'pcs');
  assert.equal(validProd.data?.unitCost, 25000);
  assert.equal(validProd.data?.salePrice, 45000);
  assert.equal(validProd.data?.shelfLifeDays, 730);
  assert.equal(validProd.data?.salesTaxRate, 11.5);
  assert.equal(validProd.data?.purchaseTaxRate, 11.25);
  assert.equal(validProd.data?.internalNotes, 'Catatan deskripsi produk');

  const unifiedTaxProd = validateProductImportRow(
    {
      external_id: 'odoo_prod_tax',
      sku: 'SVC-001',
      name: 'Jasa Maklon',
      product_type: 'service',
      category: 'finished_good',
      uom: 'jasa',
      sale_price: '10000',
      unit_cost: '0',
      tax_rate: '11',
      requires_lot: 'false',
    },
    2
  );
  assert.equal(unifiedTaxProd.ok, true);
  assert.equal(unifiedTaxProd.data?.salesTaxRate, 11);
  assert.equal(unifiedTaxProd.data?.purchaseTaxRate, 11);
  assert.equal(unifiedTaxProd.data?.shelfLifeDays, null);

  // Unknown UoM must fail
  const badUomProd = validateProductImportRow(
    {
      external_id: 'odoo_prod_uom',
      sku: 'RM-UOM',
      name: 'Bahan X',
      category: 'raw_material',
      uom: 'karung_aneh',
      shelf_life_days: '180',
    },
    3
  );
  assert.equal(badUomProd.ok, false);
  assert.ok(badUomProd.issues.some((i) => i.field === 'uom' && i.code === 'INVALID_UOM'));

  // Decimal sale_price & unit_cost rejected in en-US and id-ID
  const decimalProdEn = validateProductImportRow(
    {
      external_id: 'odoo_prod_dec1',
      sku: 'FG-DEC1',
      name: 'Produk Desimal EN',
      category: 'finished_good',
      uom: 'pcs',
      sale_price: '45000.50',
      unit_cost: '25000.25',
      shelf_life_days: '365',
    },
    4,
    { numberFormat: 'en-US' }
  );
  assert.equal(decimalProdEn.ok, false);
  assert.ok(decimalProdEn.issues.some((i) => i.field === 'sale_price' && i.code === 'DECIMAL_NOT_ALLOWED'));
  assert.ok(decimalProdEn.issues.some((i) => i.field === 'unit_cost' && i.code === 'DECIMAL_NOT_ALLOWED'));

  const decimalProdId = validateProductImportRow(
    {
      external_id: 'odoo_prod_dec2',
      sku: 'FG-DEC2',
      name: 'Produk Desimal ID',
      category: 'finished_good',
      uom: 'Kg',
      sale_price: '1.250,75',
      shelf_life_days: '365',
    },
    5,
    { numberFormat: 'id-ID' }
  );
  assert.equal(decimalProdId.ok, false);
  assert.ok(decimalProdId.issues.some((i) => i.field === 'sale_price' && i.code === 'DECIMAL_NOT_ALLOWED'));

  // Tax rate range & precision NUMERIC(5,2)
  const badTaxProd = validateProductImportRow(
    {
      external_id: 'odoo_prod_badtax',
      sku: 'FG-TAX',
      name: 'Produk Pajak Salah',
      category: 'finished_good',
      uom: 'pcs',
      sales_tax_rate: '105',
      purchase_tax_rate: '11.125',
      shelf_life_days: '365',
    },
    6
  );
  assert.equal(badTaxProd.ok, false);
  assert.ok(badTaxProd.issues.some((i) => i.field === 'sales_tax_rate' && i.code === 'OUT_OF_RANGE'));
  assert.ok(badTaxProd.issues.some((i) => i.field === 'purchase_tax_rate' && i.code === 'TOO_MANY_DECIMALS'));

  // Step 2B: requires_lot=true without shelf_life_days is now ALLOWED (optional at product level)
  const noShelfLifeProd = validateProductImportRow(
    {
      external_id: 'odoo_prod_nosl',
      sku: 'FG-NOSL',
      name: 'Produk Lot Tanpa Shelf Life',
      category: 'finished_good',
      uom: 'botol',
      requires_lot: 'true',
    },
    7
  );
  assert.equal(noShelfLifeProd.ok, true);
  assert.equal(noShelfLifeProd.data?.requiresLot, true);
  assert.equal(noShelfLifeProd.data?.shelfLifeDays, null);

  const badShelfLifeProd = validateProductImportRow(
    {
      external_id: 'odoo_prod_badsl',
      sku: 'FG-BADSL',
      name: 'Produk Shelf Life Negatif',
      category: 'finished_good',
      uom: 'botol',
      requires_lot: 'true',
      shelf_life_days: '0',
    },
    8
  );
  assert.equal(badShelfLifeProd.ok, false);
  assert.ok(badShelfLifeProd.issues.some((i) => i.field === 'shelf_life_days' && i.code === 'INVALID_SHELF_LIFE'));

  // Formula injection on product fields including optional bpom_reg_number
  const formulaProd = validateProductImportRow(
    {
      external_id: 'odoo_prod_inj',
      sku: '+BAD-SKU',
      name: '=HYPERLINK("http://evil")',
      category: 'finished_good',
      uom: 'pcs',
      shelf_life_days: '365',
      bpom_reg_number: '@CMD',
    },
    9
  );
  assert.equal(formulaProd.ok, false);
  assert.ok(formulaProd.issues.some((i) => i.field === 'sku' && i.code === 'FORMULA_INJECTION'));
  assert.ok(formulaProd.issues.some((i) => i.field === 'name' && i.code === 'FORMULA_INJECTION'));
  assert.ok(formulaProd.issues.some((i) => i.field === 'bpom_reg_number' && i.code === 'FORMULA_INJECTION'));

  // Empty external_id allowed only when caller opts in for SKU fallback check
  const emptyExtStrict = validateProductImportRow(
    { sku: 'FG-001', name: 'Produk Lama', category: 'finished_good', uom: 'pcs', shelf_life_days: '365' },
    10
  );
  assert.equal(emptyExtStrict.ok, false);
  assert.ok(emptyExtStrict.issues.some((i) => i.code === 'EXTERNAL_ID_REQUIRED'));

  const emptyExtSkuFallback = validateProductImportRow(
    { sku: 'FG-001', name: 'Produk Lama', category: 'finished_good', uom: 'pcs', shelf_life_days: '365' },
    10,
    { allowEmptyExternalIdForSkuMatch: true }
  );
  assert.equal(emptyExtSkuFallback.ok, true);
  assert.equal(emptyExtSkuFallback.data?.externalId, '');

  const usdProd = validateProductImportRow(
    {
      external_id: 'odoo_prod_2',
      sku: 'RM-002',
      name: 'Import Extract',
      category: 'raw_material',
      uom: 'kg',
      currency: 'USD',
      shelf_life_days: '365',
    },
    11
  );
  assert.equal(usdProd.ok, false);
  assert.ok(usdProd.issues.some((i) => i.code === 'CURRENCY_NOT_IDR'));

  const consignedMissingOwner = validateProductImportRow(
    {
      external_id: 'odoo_prod_3',
      sku: 'RM-003',
      name: 'Titipan Klien',
      category: 'raw_material',
      uom: 'kg',
      ownership: 'client_consigned',
      shelf_life_days: '365',
    },
    12
  );
  assert.equal(consignedMissingOwner.ok, false);
  assert.ok(consignedMissingOwner.issues.some((i) => i.code === 'REQUIRED_FOR_CONSIGNED'));
  console.log('PASS: Product row validator (UoM strict, decimal IDR rejected, NUMERIC(5,2) tax, shelf_life_days, SKU fallback opt-in, formula guard, IDR only, consigned owner)');

  // 9. Rollback dependency blocker (Step 2A)
  const blockedById = findBlockingNewerBatch(
    { id: 1, entityType: 'products', companyId: 10, targetIds: [101, 102], targetExternalIds: ['p1', 'p2'] },
    [
      {
        id: 2,
        batchCode: 'PRD-20261230-NEW01',
        entityType: 'products',
        companyId: 10,
        status: 'completed',
        insertedCount: 0,
        updatedCount: 1,
        touchedIds: [102],
        touchedExternalIds: ['p2'],
      },
    ]
  );
  assert.ok(blockedById !== null);
  assert.equal(blockedById.batchCode, 'PRD-20261230-NEW01');
  assert.ok(blockedById.message.includes('Batalkan batch PRD-20261230-NEW01 lebih dulu.'));

  const blockedByExtId = findBlockingNewerBatch(
    { id: 1, entityType: 'products', companyId: 10, targetIds: [101], targetExternalIds: ['ext-overlap'] },
    [
      {
        id: 3,
        batchCode: 'PRD-20261230-EXT01',
        entityType: 'products',
        companyId: 10,
        status: 'partial',
        insertedCount: 0,
        updatedCount: 1,
        touchedIds: [999],
        touchedExternalIds: ['ext-overlap'],
      },
    ]
  );
  assert.ok(blockedByExtId !== null);
  assert.ok(blockedByExtId.message.includes('Batalkan batch PRD-20261230-EXT01 lebih dulu.'));

  const allowedWhenRolledBack = findBlockingNewerBatch(
    { id: 1, entityType: 'products', companyId: 10, targetIds: [101, 102], targetExternalIds: ['p1', 'p2'] },
    [
      {
        id: 4,
        batchCode: 'PRD-OLD-RB',
        entityType: 'products',
        companyId: 10,
        status: 'ROLLED_BACK',
        insertedCount: 0,
        updatedCount: 1,
        touchedIds: [102],
      },
    ]
  );
  assert.equal(allowedWhenRolledBack, null);

  const allowedWhenDisjoint = findBlockingNewerBatch(
    { id: 1, entityType: 'products', companyId: 10, targetIds: [101, 102], targetExternalIds: ['p1', 'p2'] },
    [
      {
        id: 5,
        batchCode: 'PRD-DISJOINT',
        entityType: 'products',
        companyId: 10,
        status: 'completed',
        insertedCount: 1,
        updatedCount: 0,
        touchedIds: [200],
        touchedExternalIds: ['p200'],
      },
    ]
  );
  assert.equal(allowedWhenDisjoint, null);

  const allowedDifferentEntityOrCompany = findBlockingNewerBatch(
    { id: 1, entityType: 'products', companyId: 10, targetIds: [101], targetExternalIds: ['p1'] },
    [
      {
        id: 6,
        batchCode: 'PRT-OTHER',
        entityType: 'partners',
        companyId: 10,
        status: 'completed',
        insertedCount: 0,
        updatedCount: 1,
        touchedIds: [101],
      },
      {
        id: 7,
        batchCode: 'PRD-OTHER-CO',
        entityType: 'products',
        companyId: 20,
        status: 'completed',
        insertedCount: 0,
        updatedCount: 1,
        touchedIds: [101],
      },
    ]
  );
  assert.equal(allowedDifferentEntityOrCompany, null);

  const blockedByLegacyUntracked = findBlockingNewerBatch(
    { id: 1, entityType: 'partners', companyId: 10, targetIds: [55], targetExternalIds: ['pt-55'] },
    [
      {
        id: 8,
        batchCode: 'PRT-LEGACY',
        entityType: 'partners',
        companyId: 10,
        status: 'completed',
        insertedCount: 0,
        updatedCount: 2,
        touchedIds: null,
      },
    ]
  );
  assert.ok(blockedByLegacyUntracked !== null);
  assert.ok(blockedByLegacyUntracked.message.includes('Batalkan batch PRT-LEGACY lebih dulu.'));
  console.log('PASS: Rollback dependency blocker (overlap ID, overlap ext_id, ROLLED_BACK ignored, disjoint allowed, cross-entity/company ignored, legacy untracked blocked)');

  // 9b. Step 2B — Real Odoo Export Compatibility (aliases, paths, tracking, rounding, unknown cols)
  assert.equal(normalizeImportProductCategory('All / Bahan Baku / Bahan Kemas'), 'packaging');
  assert.equal(normalizeImportProductCategory('All / Bahan Baku / Bahan Utama'), 'raw_material');
  assert.equal(normalizeImportProductCategory('All / Saleable / Produk Jadi'), 'finished_good');
  assert.equal(normalizeImportProductCategory('All / Saleable'), 'finished_good');
  assert.equal(cleanFloatNoise(12.530000000000001), 12.53);

  const odooPartnerRes = validatePartnerImportRow(
    {
      'External ID': '__export__.res_partner_777_a1b2c3d4',
      Name: 'PT Ekspor Odoo Asli',
      partner_type: 'client',
      Phone: '+6281299988877',
      Email: 'halo@odooasli.co.id',
      City: 'Surabaya',
      'Tax ID': '02.345.678.9-012.000',
    },
    2
  );
  assert.equal(odooPartnerRes.ok, true);
  assert.equal(odooPartnerRes.data?.externalId, '__export__.res_partner_777_a1b2c3d4');
  assert.equal(odooPartnerRes.data?.npwp, '02.345.678.9-012.000');

  const odooRows = [
    {
      'External ID': '__export__.product_template_4343_ff67d9fa',
      'Internal Reference': 'ODOO-FG-01',
      Name: 'Fiktif Kapsul Temulawak 60s',
      'Product Category': 'All / Saleable / Produk Jadi',
      'Product Type': 'Storable Product',
      'Unit of Measure': 'Unit(s)',
      'Sales Price': '20000.0',
      Cost: '12500.0',
      Tracking: 'By Lots',
      'Product Tags': 'herbal,bpom',
    },
    {
      'External ID': '__export__.product_template_4344_1122aabb',
      'Internal Reference': 'ODOO-RM-01',
      Name: 'Fiktif Ekstrak Jahe Merah',
      'Product Category': 'All / Bahan Baku / Bahan Utama',
      'Product Type': 'Consumable',
      'Unit of Measure': 'Kg',
      'Sales Price': '0',
      Cost: '85000',
      Tracking: 'No Tracking',
      'Product Tags': 'ekstrak',
    },
    {
      'External ID': '__export__.product_template_4345_cc33ddee',
      'Internal Reference': 'ODOO-PKG-01',
      Name: 'Fiktif Botol Amber 60ml',
      'Product Category': 'All / Bahan Baku / Bahan Kemas',
      'Product Type': 'Storable Product',
      'Unit of Measure': 'Unit(s)',
      'Sales Price': '0',
      Cost: '2500',
      Tracking: 'By Lots',
    },
    {
      'External ID': '__export__.product_template_4346_99887766',
      'Internal Reference': 'ODOO-SVC-01',
      Name: 'Fiktif Jasa Pengemasan',
      'Product Category': 'All / Saleable',
      'Product Type': 'Service',
      'Unit of Measure': 'Unit(s)',
      'Sales Price': '5000',
      Cost: '0',
      Tracking: 'No Tracking',
    },
    {
      'External ID': '__export__.product_template_4347_55443322',
      'Internal Reference': 'ODOO-DEC-01',
      Name: 'Fiktif Bahan Desimal Kecil',
      'Product Category': 'All / Bahan Baku / Bahan Utama',
      'Product Type': 'Storable Product',
      'Unit of Measure': 'gram',
      'Sales Price': '0',
      Cost: '12.530000000000001',
      Tracking: 'By Lots',
    },
  ];

  const r0 = validateProductImportRow(odooRows[0], 2);
  assert.equal(r0.ok, true);
  assert.equal(r0.data?.externalId, '__export__.product_template_4343_ff67d9fa');
  assert.equal(r0.data?.category, 'finished_good');
  assert.equal(r0.data?.productType, 'goods');
  assert.equal(r0.data?.uom, 'pcs');
  assert.equal(r0.data?.salePrice, 20000);
  assert.equal(r0.data?.unitCost, 12500);
  assert.equal(r0.data?.requiresLot, true);
  assert.equal(r0.data?.tags, 'herbal,bpom');

  const r1 = validateProductImportRow(odooRows[1], 3);
  assert.equal(r1.ok, true);
  assert.equal(r1.data?.category, 'raw_material');
  assert.equal(r1.data?.productType, 'goods');
  assert.equal(r1.data?.uom, 'kg');
  assert.equal(r1.data?.requiresLot, false);

  const r2 = validateProductImportRow(odooRows[2], 4);
  assert.equal(r2.ok, true);
  assert.equal(r2.data?.category, 'packaging'); // last segment wins over Bahan Baku!
  assert.equal(r2.data?.requiresLot, true);

  const r3 = validateProductImportRow(odooRows[3], 5);
  assert.equal(r3.ok, true);
  assert.equal(r3.data?.category, 'finished_good');
  assert.equal(r3.data?.productType, 'service');
  assert.equal(r3.data?.requiresLot, false);

  // Decimal cost rejected when roundUnitCost=false (default)
  const r4Strict = validateProductImportRow(odooRows[4], 6, { roundUnitCost: false });
  assert.equal(r4Strict.ok, false);
  assert.ok(r4Strict.issues.some((i) => i.field === 'unit_cost' && i.code === 'DECIMAL_NOT_ALLOWED'));

  // Decimal cost rounded with float noise stripped when roundUnitCost=true
  const r4Rounded = validateProductImportRow(odooRows[4], 6, { roundUnitCost: true });
  assert.equal(r4Rounded.ok, true);
  assert.equal(r4Rounded.data?.unitCost, 13);
  assert.ok(r4Rounded.warnings?.some((w) => w.includes('dibulatkan dari 12.53 menjadi 13')));

  // Small non-zero cost (< 10) emits "pembulatan besar" warning
  const smallCostRounded = validateProductImportRow(
    { ...odooRows[4], 'External ID': '__export__.product_template_4348_tiny0001', Cost: '4.6' },
    7,
    { roundUnitCost: true }
  );
  assert.equal(smallCostRounded.ok, true);
  assert.equal(smallCostRounded.data?.unitCost, 5);
  assert.ok(smallCostRounded.warnings?.some((w) => w.includes('pembulatan besar')));

  // sale_price remains strictly integer even when roundUnitCost=true
  const decSaleEvenWhenRoundingCost = validateProductImportRow(
    { ...odooRows[0], 'Sales Price': '20000.5' },
    8,
    { roundUnitCost: true }
  );
  assert.equal(decSaleEvenWhenRoundingCost.ok, false);
  assert.ok(
    decSaleEvenWhenRoundingCost.issues.some(
      (i) => i.field === 'sale_price' && i.code === 'DECIMAL_NOT_ALLOWED'
    )
  );

  // By Unique Serial Number rejected with clear error
  const serialRes = validateProductImportRow(
    { ...odooRows[0], Tracking: 'By Unique Serial Number' },
    9
  );
  assert.equal(serialRes.ok, false);
  assert.ok(serialRes.issues.some((i) => i.code === 'SERIAL_NOT_SUPPORTED'));

  // Unknown columns reported as warnings (not errors)
  const ignoredCols = findIgnoredImportHeaders('products', [
    'External ID',
    'Internal Reference',
    'Name',
    'Custom Odoo Field',
    'Unused Extra Column',
  ]);
  assert.deepEqual(ignoredCols, ['Custom Odoo Field', 'Unused Extra Column']);
  console.log('PASS: Step 2B real Odoo export compatibility (aliases, path-last category, Tracking/Serial, optional shelf_life_days, .0 ints, float noise & cost rounding, __export__ ID, ignored columns warning)');

  // 9c. Step 2C — Product SKU lookup scope & shared/cross-company collision guards
  assert.equal(getProductSkuLookupScope(false), 'active_company_or_shared');
  assert.equal(getProductSkuLookupScope(true), 'all_companies');
  assert.equal(isSharedProductRecord({ companyId: null, isShared: true }), true);
  assert.equal(isSharedProductRecord({ companyId: null, isShared: false }), true);
  assert.equal(isSharedProductRecord({ companyId: 10, isShared: true }), true);
  assert.equal(isSharedProductRecord({ companyId: 10, isShared: false }), false);

  const sharedProd = {
    id: 34,
    sku: 'FG-KL-1001',
    name: 'Produk Bersama Uji',
    externalId: 'odoo_shared_34',
    companyId: null,
    isShared: true,
  };
  const activeCoProd = {
    id: 50,
    sku: 'FG-KL-1001',
    name: 'Produk PT Aktif',
    externalId: 'odoo_active_50',
    companyId: 10,
    isShared: false,
  };
  const otherCoProd = {
    id: 88,
    sku: 'FG-KL-1001',
    name: 'Produk PT Lain',
    externalId: 'odoo_other_88',
    companyId: 20,
    isShared: false,
  };

  // Shared product ALWAYS errors, even with allowSkuFallback=true or empty externalId
  const sharedDefaultErr = evaluateProductSkuConflict({
    sku: 'FG-KL-1001',
    externalId: 'new_ext_1',
    activeCompanyId: 10,
    shareToAllCompanies: false,
    allowSkuFallback: false,
    candidates: [sharedProd],
  });
  assert.equal(sharedDefaultErr.kind, 'error');
  assert.equal(sharedDefaultErr.code, 'SKU_ALREADY_EXISTS');
  assert.ok(sharedDefaultErr.message.includes('produk bersama'));
  assert.ok(sharedDefaultErr.message.includes('#34'));

  const sharedFallbackBlocked = evaluateProductSkuConflict({
    sku: 'FG-KL-1001',
    externalId: 'new_ext_1',
    activeCompanyId: 10,
    shareToAllCompanies: false,
    allowSkuFallback: true,
    candidates: [sharedProd],
  });
  assert.equal(sharedFallbackBlocked.kind, 'error');
  assert.equal(sharedFallbackBlocked.code, 'SKU_ALREADY_EXISTS');
  assert.ok(sharedFallbackBlocked.message.includes('#34'));

  const sharedEmptyExtBlocked = evaluateProductSkuConflict({
    sku: 'FG-KL-1001',
    externalId: '',
    activeCompanyId: 10,
    shareToAllCompanies: false,
    allowSkuFallback: true,
    candidates: [sharedProd],
  });
  assert.equal(sharedEmptyExtBlocked.kind, 'error');
  assert.ok(sharedEmptyExtBlocked.message.includes('produk bersama'));

  // Shared product error takes priority even if active-company product also matches
  const sharedPriority = evaluateProductSkuConflict({
    sku: 'FG-KL-1001',
    externalId: 'new_ext_1',
    activeCompanyId: 10,
    shareToAllCompanies: false,
    allowSkuFallback: true,
    candidates: [activeCoProd, sharedProd],
  });
  assert.equal(sharedPriority.kind, 'error');
  assert.equal(sharedPriority.candidate.id, 34);

  // matchExt pointing to activeCoProd still fails if sharedProd also holds the SKU
  const extMatchVsShared = evaluateProductSkuConflict({
    sku: 'FG-KL-1001',
    externalId: 'odoo_active_50',
    activeCompanyId: 10,
    shareToAllCompanies: false,
    allowSkuFallback: false,
    matchExtId: 50,
    candidates: [activeCoProd, sharedProd],
  });
  assert.equal(extMatchVsShared.kind, 'error');
  assert.equal(extMatchVsShared.candidate.id, 34);

  // shareToAllCompanies=true rejects collision against another company and against active company
  const shareAllOtherCoErr = evaluateProductSkuConflict({
    sku: 'FG-KL-1001',
    externalId: 'new_ext_shared',
    activeCompanyId: 10,
    shareToAllCompanies: true,
    allowSkuFallback: true,
    candidates: [otherCoProd],
  });
  assert.equal(shareAllOtherCoErr.kind, 'error');
  assert.equal(shareAllOtherCoErr.code, 'SKU_ALREADY_EXISTS');
  assert.ok(shareAllOtherCoErr.message.includes('#88'));
  assert.ok(shareAllOtherCoErr.message.includes('company_id #20'));

  const shareAllActiveCoErr = evaluateProductSkuConflict({
    sku: 'FG-KL-1001',
    externalId: 'new_ext_shared',
    activeCompanyId: 10,
    shareToAllCompanies: true,
    allowSkuFallback: true,
    candidates: [activeCoProd],
  });
  assert.equal(shareAllActiveCoErr.kind, 'error');
  assert.equal(shareAllActiveCoErr.code, 'SKU_ALREADY_EXISTS');
  assert.ok(shareAllActiveCoErr.message.includes('#50'));

  // Single-company import allows fallback only for non-shared active-company rows
  const singleCoFallback = evaluateProductSkuConflict({
    sku: 'FG-KL-1001',
    externalId: 'new_ext_1',
    activeCompanyId: 10,
    shareToAllCompanies: false,
    allowSkuFallback: true,
    candidates: [activeCoProd],
  });
  assert.equal(singleCoFallback.kind, 'allow_fallback');
  assert.equal(singleCoFallback.candidate.id, 50);

  const singleCoEmptyExtFallback = evaluateProductSkuConflict({
    sku: 'FG-KL-1001',
    externalId: '',
    activeCompanyId: 10,
    shareToAllCompanies: false,
    allowSkuFallback: false,
    candidates: [activeCoProd],
  });
  assert.equal(singleCoEmptyExtFallback.kind, 'allow_fallback');
  assert.equal(singleCoEmptyExtFallback.candidate.id, 50);

  const singleCoNoFallbackErr = evaluateProductSkuConflict({
    sku: 'FG-KL-1001',
    externalId: 'new_ext_1',
    activeCompanyId: 10,
    shareToAllCompanies: false,
    allowSkuFallback: false,
    candidates: [activeCoProd],
  });
  assert.equal(singleCoNoFallbackErr.kind, 'error');
  assert.equal(singleCoNoFallbackErr.code, 'SKU_ALREADY_EXISTS');

  // Matching same record by external_id stays allowed (no conflict)
  const sameExtMatch = evaluateProductSkuConflict({
    sku: 'FG-KL-1001',
    externalId: 'odoo_active_50',
    activeCompanyId: 10,
    shareToAllCompanies: false,
    allowSkuFallback: false,
    matchExtId: 50,
    candidates: [activeCoProd],
  });
  assert.equal(sameExtMatch.kind, 'none');

  // Non-shared product from another company ignored in single-company scope
  const otherCoIgnoredInSingle = evaluateProductSkuConflict({
    sku: 'FG-KL-1001',
    externalId: 'new_ext_1',
    activeCompanyId: 10,
    shareToAllCompanies: false,
    allowSkuFallback: false,
    candidates: [otherCoProd],
  });
  assert.equal(otherCoIgnoredInSingle.kind, 'none');
  console.log('PASS: Step 2C SKU lookup scope & shared/cross-company collision guards');

  // 10. CSV templates & parser round-trip
  const partnerTpl = buildCsvTemplateString('partners');
  const parsedTpl = parseCsvText(partnerTpl);
  assert.ok(parsedTpl.headers.includes('external_id'));
  assert.equal(parsedTpl.rows.length, 1);
  assert.ok(parsedTpl.rows[0].external_id.startsWith('__export__.res_partner_'));

  const productTpl = buildCsvTemplateString('products');
  const parsedProdTpl = parseCsvText(productTpl);
  assert.ok(parsedProdTpl.headers.includes('external_id'));
  assert.ok(parsedProdTpl.headers.includes('shelf_life_days'));
  assert.ok(parsedProdTpl.headers.includes('unit_cost'));
  assert.ok(parsedProdTpl.headers.includes('sale_price'));
  assert.equal(parsedProdTpl.rows.length, 1);
  assert.ok(parsedProdTpl.rows[0].name.toUpperCase().includes('CONTOH'));
  const prodTplCheck = validateProductImportRow(parsedProdTpl.rows[0], 2);
  assert.equal(prodTplCheck.ok, true, `Product template row must be valid: ${JSON.stringify(prodTplCheck.issues)}`);

  const semiCsv = parseCsvText('external_id;name;partner_type\np1;"PT Satu; Jaya";client\n');
  assert.equal(semiCsv.rows[0].name, 'PT Satu; Jaya');
  console.log('PASS: CSV templates (Partner + Product fictional example valid) & RFC-4180 parser (, and ;)');

  // 11. Server-only ExcelJS XLSX parser round-trip + formula cell preservation
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Partners');
  ws.addRow(['external_id', 'name', 'partner_type', 'phone']);
  ws.addRow(['xp1', 'PT Excel Uji', 'supplier', '+628123456789']);
  ws.addRow(['xp2', { formula: '1+1', result: 2 }, 'client', '']);
  const xlsxArrBuf = await wb.xlsx.writeBuffer();
  const parsedXlsx = await parseXlsxBufferServer(Buffer.from(xlsxArrBuf));
  assert.equal(parsedXlsx.rows.length, 2);
  assert.equal(parsedXlsx.rows[0].name, 'PT Excel Uji');
  assert.ok(parsedXlsx.rows[1].name.startsWith('='));
  const formulaCheck = validatePartnerImportRow(parsedXlsx.rows[1], 3);
  assert.equal(formulaCheck.ok, false);
  assert.ok(formulaCheck.issues.some((i) => i.code === 'FORMULA_INJECTION'));
  console.log('PASS: Server-only ExcelJS XLSX parsing & formula rejection');

  // 12. Static checks on migration 032, bootstrap, permissions, COA fix, service, routes & UI wiring
  const mig032 = fs.readFileSync(
    path.resolve('src/db/migrations/032_import_infrastructure.sql'),
    'utf8'
  );
  assert.ok(mig032.includes('CREATE TABLE IF NOT EXISTS import_batches'));
  assert.ok(mig032.includes('idx_partners_external_uq'));
  assert.ok(mig032.includes('idx_products_external_uq'));
  assert.ok(mig032.includes('sales_tax_rate'));
  assert.ok(mig032.includes('purchase_tax_rate'));
  assert.ok(mig032.includes('purchase_order_lines'));
  // Ensure RLS on partners/products was NOT enabled in migration 032 (Decision #3)
  assert.ok(!/ENABLE ROW LEVEL SECURITY/i.test(mig032.replace(/ALTER TABLE import_batches ENABLE ROW LEVEL SECURITY/gi, '')));
  assert.ok(mig032.includes('ALTER TABLE import_batches ENABLE ROW LEVEL SECURITY'));

  const bootstrap = fs.readFileSync(path.resolve('src/db/bootstrap.ts'), 'utf8');
  assert.ok(bootstrap.includes('032_import_infrastructure.sql'));

  const companies = fs.readFileSync(path.resolve('src/db/companies.ts'), 'utf8');
  assert.ok(companies.includes("key: 'import_data'"));

  const coa = fs.readFileSync(path.resolve('src/db/coa.ts'), 'utf8');
  assert.ok(!coa.includes('rows.slice(0, 200)'));
  assert.ok(coa.includes('MAX_COA_IMPORT_BATCH = 500'));

  const importNormalize = fs.readFileSync(path.resolve('src/server/import/normalize.ts'), 'utf8');
  const importService = fs.readFileSync(path.resolve('src/server/import/service.ts'), 'utf8');
  assert.ok(importService.includes('DUPLICATE_SKU_IN_FILE'));
  assert.ok(importNormalize.includes('SKU_ALREADY_EXISTS'));
  assert.ok(importService.includes('getProductSkuLookupScope'));
  assert.ok(importService.includes('evaluateProductSkuConflict'));
  assert.ok(importService.includes('or(eq(products.companyId, ctx.activeCompanyId), eq(products.isShared, true))'));
  assert.ok(importService.includes('touchedIds'));
  assert.ok(importService.includes('findBlockingNewerBatch'));
  assert.ok(!/eq\(products\.name\b|inArray\(products\.name\b/.test(importService));
  // Ensure external_id lookups stay scoped strictly to activeCompanyId (Requirement #4)
  const extLookupMatches = importService.match(/inArray\(products\.externalId,\s*\w+\),\s*eq\(products\.companyId,\s*ctx\.activeCompanyId\)/g) || [];
  assert.equal(extLookupMatches.length, 2, 'Both preview and commit external_id lookups must remain scoped to activeCompanyId');

  const importRoutes = fs.readFileSync(path.resolve('src/server/import/routes.ts'), 'utf8');
  assert.ok(importRoutes.includes("raw === 'products' || raw === 'product'"));

  const dialog = fs.readFileSync(path.resolve('src/components/odoo/OdooImportDialog.tsx'), 'utf8');
  assert.ok(!dialog.includes('exceljs'));

  const invView = fs.readFileSync(path.resolve('src/components/odoo/OdooInventoryView.tsx'), 'utf8');
  assert.ok(invView.includes('<OdooProductsBrowser'));
  const productsBrowser = fs.readFileSync(path.resolve('src/components/odoo/OdooProductsBrowser.tsx'), 'utf8');
  assert.ok(productsBrowser.includes('entity="products"'));
  assert.ok(productsBrowser.includes("t('inventory.toolbar.import')"));

  console.log('PASS: Static checks (migration 032, no partners/products RLS, bootstrap, import_data perm, COA 500-row limit, SKU collision & shared/all-company guards, rollback guards, exceljs server-only, Product Master button wired)');

  // 13. Step 3 BoM Import — Duplicate "id","id" headers (CSV + XLSX) keep FIRST column
  const dupIdCsv = [
    '"id","id","product_tmpl_id","product_qty","product_uom_id","type","bom_line_ids/product_id","bom_line_ids/product_qty","bom_line_ids/product_uom_id"',
    '"__export__.mrp_bom_1001_first","__export__.mrp_bom_1001_SECOND","[FG-T01] Kapsul Uji 1","10.0","Pcs","Manufacture this product","[BB-T01] Bahan A","500.0","g"',
    '"","","","","","","[BK-T01] Botol A","10.0","Pcs"',
  ].join('\n');
  const parsedDupCsv = parseCsvText(dupIdCsv);
  assert.equal(parsedDupCsv.headers.filter((h) => h.toLowerCase() === 'id').length, 1);
  assert.equal(parsedDupCsv.rows[0].id, '__export__.mrp_bom_1001_first');

  const wbDup = new ExcelJS.Workbook();
  const wsDup = wbDup.addWorksheet('BoM');
  wsDup.addRow(['id', 'id', 'product_tmpl_id', 'product_qty', 'product_uom_id', 'type', 'bom_line_ids/product_id', 'bom_line_ids/product_qty', 'bom_line_ids/product_uom_id']);
  wsDup.addRow(['ext_xlsx_FIRST', 'ext_xlsx_SECOND', '[FG-T01] Kapsul Uji 1', 10, 'Pcs', 'Manufacture this product', '[BB-T01] Bahan A', 250, 'g']);
  const parsedDupXlsx = await parseXlsxBufferServer(Buffer.from(await wbDup.xlsx.writeBuffer()));
  assert.equal(parsedDupXlsx.headers.filter((h) => h.toLowerCase() === 'id').length, 1);
  assert.equal(parsedDupXlsx.rows[0].id, 'ext_xlsx_FIRST');
  console.log('PASS: Step 3 duplicate "id","id" header keeps FIRST column in CSV & XLSX');

  // 14. Step 3 BoM hierarchical grouping (4 fictional BoMs incl. single-row BoM with NO extra rows)
  const fourBomCsv = [
    '"id","id","product_tmpl_id","product_qty","product_uom_id","type","bom_line_ids/product_id","bom_line_ids/product_qty","bom_line_ids/product_uom_id"',
    // BoM 1: 3 components (1 header + 2 continuation)
    '"__export__.mrp_bom_f1","__export__.mrp_bom_f1","[FG-F01] Herbal Satu 1Kg","10.0","Pcs","Manufacture this product","[BB-F01] Ekstrak Satu","10050.0","g"',
    '"","","","","","","[BK-F01] Jerigen 1L","10.0","Pcs"',
    '"","","","","","","[BK-F02] Stiker Label Satu","10.0","Pcs"',
    // BoM 2: single row (NO extra component rows)
    '"__export__.mrp_bom_f2","__export__.mrp_bom_f2","[FG-F02] Paket Kit Dua","1.0","Box","Kit","[FG-F01] Herbal Satu 1Kg","2.0","Pcs"',
    // BoM 3: 2 components (same FG as BoM 1 -> tests 2nd BoM code "-2" & draft rule)
    '"__export__.mrp_bom_f3","__export__.mrp_bom_f3","[FG-F01] Herbal Satu 1Kg","20.0","Pcs","Manufacture this product","[BB-F01] Ekstrak Satu","20100.0","g"',
    '"","","","","","","[BK-F01] Jerigen 1L","20.0","Pcs"',
    // BoM 4: 4 components
    '"__export__.mrp_bom_f4","__export__.mrp_bom_f4","[FG-F04] Teh Herbal Empat","50.0","Pcs","Manufacture this product","[BB-F02] Daun Teh","2500.0","g"',
    '"","","","","","","[BK-F03] Kantong Celup","50.0","Pcs"',
    '"","","","","","","[BK-F04] Kotak Dus","50.0","Pcs"',
    '"","","","","","","[BK-F05] Plastik Wrap","50.0","Pcs"',
  ].join('\n');
  const parsedFour = parseCsvText(fourBomCsv);
  const groupedFour = groupRawBomRows(parsedFour.rows);
  assert.equal(groupedFour.length, 4);
  assert.equal(groupedFour[0].lines.length, 3);
  assert.equal(groupedFour[1].lines.length, 1);
  assert.equal(groupedFour[2].lines.length, 2);
  assert.equal(groupedFour[3].lines.length, 4);
  assert.equal(groupedFour[1].externalId, '__export__.mrp_bom_f2');
  assert.equal(groupedFour[3].rowNumber, 8);

  // Verify UI label headers work identically
  const uiLabelCsv = [
    '"External ID","Product","Quantity","Unit of Measure","BoM Type","Components/Component","Components/Quantity","Components/Unit of Measure"',
    '"ext_ui_1","[FG-U01] Produk Label UI","5","Pcs","Manufacture this product","[BB-U01] Bahan UI","100.5","g"',
    '"","","","","","[BK-U01] Tutup Botol","5","Pcs"',
  ].join('\n');
  const groupedUi = groupRawBomRows(parseCsvText(uiLabelCsv).rows);
  assert.equal(groupedUi.length, 1);
  assert.equal(groupedUi[0].lines.length, 2);
  const uiValid = validateBomImportObject(groupedUi[0], { dosageForm: 'Sirup', bpomStatus: 'Draft R&D' });
  assert.equal(uiValid.ok, true);
  assert.equal(uiValid.data?.productSku, 'FG-U01');
  assert.equal(uiValid.data?.uom, 'pcs');
  assert.equal(uiValid.data?.lines[0].uom, 'gram');
  assert.equal(uiValid.data?.dosageForm, 'Sirup');
  assert.equal(uiValid.data?.bpomStatus, 'Draft R&D');
  console.log('PASS: Step 3 hierarchical BoM grouping (4 BoMs incl. single-row) & UI header aliases');

  // 15. Step 3 chunking per BoM (never splits a BoM across chunks)
  const bomChunks = chunkImportItems(groupedFour, 2);
  assert.equal(bomChunks.length, 2);
  assert.equal(bomChunks[0].length, 2);
  assert.equal(bomChunks[1].length, 2);
  assert.equal(bomChunks[0][0].lines.length, 3);
  assert.equal(bomChunks[1][1].lines.length, 4);
  const oddChunks = chunkImportItems(groupedFour, 3);
  assert.equal(oddChunks.length, 2);
  assert.equal(oddChunks[0].length, 3);
  assert.equal(oddChunks[1].length, 1);
  assert.equal(oddChunks[1][0].lines.length, 4);
  console.log('PASS: Step 3 chunking per BoM keeps every BoM with all component rows intact');

  // 16. Step 3 SKU bracket extraction & validation errors
  assert.deepEqual(extractSkuFromBracketRef('[FG580] Madu An Nahl Hutan 1Kg'), {
    ok: true,
    sku: 'FG580',
    label: '[FG580] Madu An Nahl Hutan 1Kg',
  });
  const missingBracket = extractSkuFromBracketRef('Madu Tanpa Kurung Siku');
  assert.equal(missingBracket.ok, false);
  assert.ok(!missingBracket.ok && missingBracket.reason.includes('referensi produk tanpa kode SKU'));

  // Subcontracting rejected
  const subRes = validateBomImportObject({
    rowNumber: 2,
    externalId: 'ext_sub_1',
    productRef: '[FG-01] Produk Subkon',
    qty: '10',
    uom: 'Pcs',
    type: 'Subcontracting',
    lines: [{ rowNumber: 2, componentRef: '[BB-01] Bahan', qty: '5', uom: 'kg' }],
  });
  assert.equal(subRes.ok, false);
  assert.ok(subRes.issues.some((i) => i.code === 'SUBCONTRACT_NOT_SUPPORTED' && i.message.includes('subkontrak belum didukung impor')));

  // Duplicate component in same BoM rejected
  const dupCompRes = validateBomImportObject({
    rowNumber: 2,
    externalId: 'ext_dup_comp',
    productRef: '[FG-01] Produk',
    qty: '10',
    uom: 'Pcs',
    type: 'Manufacture this product',
    lines: [
      { rowNumber: 2, componentRef: '[BB-01] Bahan A', qty: '5', uom: 'g' },
      { rowNumber: 3, componentRef: '[bb-01] Bahan A Duplicate', qty: '3', uom: 'g' },
    ],
  });
  assert.equal(dupCompRes.ok, false);
  assert.ok(dupCompRes.issues.some((i) => i.code === 'DUPLICATE_COMPONENT'));

  // Self-component rejected
  const selfCompRes = validateBomImportObject({
    rowNumber: 2,
    externalId: 'ext_self',
    productRef: '[FG-01] Produk',
    qty: '10',
    uom: 'Pcs',
    type: 'Manufacture this product',
    lines: [{ rowNumber: 2, componentRef: '[FG-01] Produk Sendiri', qty: '1', uom: 'Pcs' }],
  });
  assert.equal(selfCompRes.ok, false);
  assert.ok(selfCompRes.issues.some((i) => i.code === 'SELF_COMPONENT'));

  // Zero-component BoM rejected
  const noCompRes = validateBomImportObject({
    rowNumber: 2,
    externalId: 'ext_empty',
    productRef: '[FG-01] Produk',
    qty: '10',
    uom: 'Pcs',
    type: 'Kit',
    lines: [],
  });
  assert.equal(noCompRes.ok, false);
  assert.ok(noCompRes.issues.some((i) => i.code === 'NO_COMPONENTS'));

  // Missing brackets on BoM product rejected
  const noSkuRes = validateBomImportObject({
    rowNumber: 2,
    externalId: 'ext_nosku',
    productRef: 'Produk Tanpa SKU',
    qty: '10',
    uom: 'Pcs',
    type: 'Manufacture this product',
    lines: [{ rowNumber: 2, componentRef: '[BB-01] Bahan', qty: '1', uom: 'g' }],
  });
  assert.equal(noSkuRes.ok, false);
  assert.ok(noSkuRes.issues.some((i) => i.code === 'MISSING_PRODUCT_SKU' && i.message.includes('referensi produk tanpa kode SKU')));

  // Code allocation for 1st, 2nd, 3rd BoM of same product
  const usedCodes = new Set<string>();
  const c1 = allocateBomCode('fg580', usedCodes);
  assert.equal(c1, 'BOM-FG580');
  usedCodes.add(c1.toLowerCase());
  const c2 = allocateBomCode('FG580', usedCodes);
  assert.equal(c2, 'BOM-FG580-2');
  usedCodes.add(c2.toLowerCase());
  const c3 = allocateBomCode('FG580', usedCodes);
  assert.equal(c3, 'BOM-FG580-3');

  // UoM mismatch guard (no automatic unit conversion)
  assert.equal(normalizedUomMatchesProduct('g', 'gram'), true);
  assert.equal(normalizedUomMatchesProduct('Pcs', 'Unit(s)'), true);
  assert.equal(normalizedUomMatchesProduct('kg', 'gram'), false);
  assert.equal(normalizedUomMatchesProduct('liter', 'ml'), false);

  // BoM CSV template round-trip (1 fictional BoM + 3 components)
  const bomTpl = buildCsvTemplateString('boms');
  const parsedBomTpl = parseCsvText(bomTpl);
  const groupedBomTpl = groupRawBomRows(parsedBomTpl.rows);
  assert.equal(groupedBomTpl.length, 1);
  assert.equal(groupedBomTpl[0].lines.length, 3);
  const validBomTpl = validateBomImportObject(groupedBomTpl[0]);
  assert.equal(validBomTpl.ok, true, `BoM template must be valid: ${JSON.stringify(validBomTpl.issues)}`);
  console.log('PASS: Step 3 BoM SKU extraction, validation guards, code allocation (-2/-3), and CSV template round-trip');

  // 17. Step 3 Static checks (migration 034, bootstrap, vercel.json, service, routes, dialog, manufacturing view)
  const mig034 = fs.readFileSync(path.resolve('src/db/migrations/034_boms_external_id.sql'), 'utf8');
  assert.ok(mig034.includes('ADD COLUMN IF NOT EXISTS external_source TEXT'));
  assert.ok(mig034.includes('ADD COLUMN IF NOT EXISTS external_id TEXT'));
  assert.ok(mig034.includes('CREATE UNIQUE INDEX IF NOT EXISTS idx_boms_external_uq'));
  assert.ok(!/ALTER TABLE (?!boms\b)\w+/i.test(mig034), 'Migration 034 must only alter boms table');
  assert.ok(bootstrap.includes('034_boms_external_id.sql'));
  assert.ok(bootstrap.includes('boms_external_id_ready'));

  const vercelJson = JSON.parse(fs.readFileSync(path.resolve('vercel.json'), 'utf8'));
  const includeFiles = String(vercelJson?.functions?.['api/index.ts']?.includeFiles || '');
  assert.ok(includeFiles.includes('src/db/migrations/**'), 'vercel.json must include src/db/migrations/**');
  assert.ok(includeFiles.includes('node_modules/pdfkit/**'), 'vercel.json must keep pdfkit/**');

  assert.ok(importRoutes.includes("raw === 'boms' || raw === 'bom'"));
  assert.ok(importRoutes.includes('groupRawBomRows(parsed.rows)'));
  assert.ok(importService.includes('previewBomsImport'));
  assert.ok(importService.includes('commitBomsImportBatch'));
  assert.ok(importService.includes('UOM_MISMATCH'));
  assert.ok(importService.includes('PRODUCT_INACTIVE'));
  assert.ok(importService.includes('dilewati: BoM sudah dipakai MO'));
  assert.ok(!/\bcreateBom\(/.test(importService), 'BoM import must NEVER call createBom()');
  assert.ok(importService.includes('countBomReferences'));

  assert.ok(dialog.includes("BOM_BPOM_STATUS_OPTIONS"));
  assert.ok(dialog.includes("BOM_DOSAGE_FORM_OPTIONS"));
  assert.ok(dialog.includes("'Draft R&D'"));

  const mfgView = fs.readFileSync(path.resolve('src/components/odoo/OdooManufacturingView.tsx'), 'utf8');
  assert.ok(mfgView.includes('entity="bom"'));
  assert.ok(mfgView.includes("t('manufacturing.bom.importBtn')"));
  console.log('PASS: Step 3 static checks (migration 034, bootstrap, vercel.json, no createBom, UoM/inactive/MO guards, UI wired)');

  // 18. Step 3B BoM optional per-BoM dosage_form & bpom_status
  // 18a. Original Odoo export without optional columns stays clean (zero ignored cols, *FromFile = false)
  const odooOrigRes = parseCsvText(fourBomCsv);
  assert.deepEqual(findIgnoredImportHeaders('boms', odooOrigRes.headers), []);
  const odooOrigGrouped = groupRawBomRows(odooOrigRes.rows);
  const odooOrigValid = validateBomImportObject(odooOrigGrouped[0], {
    dosageForm: 'Sirup',
    bpomStatus: 'Uji Stabilitas',
  });
  assert.equal(odooOrigValid.ok, true);
  assert.equal(odooOrigValid.data?.dosageForm, 'Sirup');
  assert.equal(odooOrigValid.data?.dosageFormFromFile, false);
  assert.equal(odooOrigValid.data?.bpomStatus, 'Uji Stabilitas');
  assert.equal(odooOrigValid.data?.bpomStatusFromFile, false);

  // 18b. Filled columns override dialog dropdowns; aliases work; case-insensitive + extra whitespace
  const optCsv = [
    '"id","product_tmpl_id","product_qty","product_uom_id","type","Bentuk Sediaan","BPOM Status","bom_line_ids/product_id","bom_line_ids/product_qty","bom_line_ids/product_uom_id"',
    '"ext_opt_1","[FG-O01] Serbuk A","10","Pcs","Manufacture this product","  serbuk   instan  ","  uji   stabilitas  ","[BB-O01] Bahan A","100","g"',
    '"","","","","","SALAH DI BARIS KOMPONEN","TIDAK VALID","[BK-O01] Kemas A","10","Pcs"',
    '"ext_opt_2","[FG-O02] Teh B","5","Pcs","Manufacture this product","","","[BB-O02] Bahan B","50","g"',
    '"ext_opt_3","[FG-O03] Minyak C","2","Pcs","Manufacture this product","minyak balur","TERDAFTAR","[BB-O03] Bahan C","20","ml"',
    '"ext_opt_4","[FG-O04] Invalid D","1","Pcs","Manufacture this product","Salep","Terdaftar","[BB-O04] Bahan D","10","g"',
    '"ext_opt_5","[FG-O05] Invalid E","1","Pcs","Manufacture this product","Kapsul","Menunggu","[BB-O05] Bahan E","10","g"',
  ].join('\n');
  const parsedOpt = parseCsvText(optCsv);
  assert.deepEqual(findIgnoredImportHeaders('boms', parsedOpt.headers), []);
  const groupedOpt = groupRawBomRows(parsedOpt.rows);
  assert.equal(groupedOpt.length, 5, 'Continuation row with stray dosage_form/bpom_status must NOT start a new BoM');
  assert.equal(groupedOpt[0].lines.length, 2);

  // Row 1: filled overrides dropdown (dropdown Kapsul / Draft R&D)
  const opt1 = validateBomImportObject(groupedOpt[0], { dosageForm: 'Kapsul', bpomStatus: 'Draft R&D' });
  assert.equal(opt1.ok, true);
  assert.equal(opt1.data?.dosageForm, 'Serbuk Instan');
  assert.equal(opt1.data?.dosageFormFromFile, true);
  assert.equal(opt1.data?.bpomStatus, 'Uji Stabilitas');
  assert.equal(opt1.data?.bpomStatusFromFile, true);

  // Row 2: blank falls back to dropdown (Sirup / Terdaftar)
  const opt2 = validateBomImportObject(groupedOpt[1], { dosageForm: 'Sirup', bpomStatus: 'Terdaftar' });
  assert.equal(opt2.ok, true);
  assert.equal(opt2.data?.dosageForm, 'Sirup');
  assert.equal(opt2.data?.dosageFormFromFile, false);
  assert.equal(opt2.data?.bpomStatus, 'Terdaftar');
  assert.equal(opt2.data?.bpomStatusFromFile, false);

  // Row 3: lowercase / uppercase canonicalized
  const opt3 = validateBomImportObject(groupedOpt[2], { dosageForm: 'Kapsul', bpomStatus: 'Draft R&D' });
  assert.equal(opt3.ok, true);
  assert.equal(opt3.data?.dosageForm, 'Minyak Balur');
  assert.equal(opt3.data?.bpomStatus, 'Terdaftar');

  // Row 4: invalid dosage_form = ERROR listing valid options
  const opt4 = validateBomImportObject(groupedOpt[3], { dosageForm: 'Kapsul', bpomStatus: 'Draft R&D' });
  assert.equal(opt4.ok, false);
  const dErr = opt4.issues.find((i) => i.field === 'dosage_form' && i.code === 'INVALID_ENUM');
  assert.ok(dErr, 'Invalid dosage_form must return INVALID_ENUM error');
  assert.ok(dErr!.message.includes('Kapsul') && dErr!.message.includes('Sirup') && dErr!.message.includes('Minyak Balur'));

  // Row 5: invalid bpom_status = ERROR listing valid options
  const opt5 = validateBomImportObject(groupedOpt[4], { dosageForm: 'Kapsul', bpomStatus: 'Draft R&D' });
  assert.equal(opt5.ok, false);
  const bErr = opt5.issues.find((i) => i.field === 'bpom_status' && i.code === 'INVALID_ENUM');
  assert.ok(bErr, 'Invalid bpom_status must return INVALID_ENUM error');
  assert.ok(bErr!.message.includes('Draft R&D') && bErr!.message.includes('Uji Stabilitas') && bErr!.message.includes('Terdaftar'));

  // English alias "Dosage Form"
  const enAliasCsv = [
    '"id","product_tmpl_id","product_qty","product_uom_id","type","Dosage Form","bom_line_ids/product_id","bom_line_ids/product_qty","bom_line_ids/product_uom_id"',
    '"ext_en_1","[FG-E01] Teh Celup","10","Pcs","Manufacture this product","teh celup","[BB-E01] Teh","100","g"',
  ].join('\n');
  const enGrouped = groupRawBomRows(parseCsvText(enAliasCsv).rows);
  const enValid = validateBomImportObject(enGrouped[0], { dosageForm: 'Kapsul' });
  assert.equal(enValid.ok, true);
  assert.equal(enValid.data?.dosageForm, 'Teh Celup');
  assert.equal(enValid.data?.dosageFormFromFile, true);
  assert.equal(enValid.data?.bpomStatusFromFile, false);

  // normalizeBomOption helper & summarizeBomDosageForms
  assert.equal(normalizeBomOption('  KAPSUL  ', ['Kapsul', 'Sirup']), 'Kapsul');
  assert.equal(normalizeBomOption('lainnya', ['Kapsul', 'Sirup']), null);
  assert.deepEqual(
    summarizeBomDosageForms(['Teh Celup', 'Kapsul', 'Sirup', 'Kapsul', 'Kapsul', 'Teh Celup']),
    { Kapsul: 3, Sirup: 1, 'Teh Celup': 2 }
  );

  // Template includes dosage_form & bpom_status (blank) and round-trips cleanly
  assert.ok(parsedBomTpl.headers.includes('dosage_form'));
  assert.ok(parsedBomTpl.headers.includes('bpom_status'));
  assert.equal(validBomTpl.data?.dosageFormFromFile, false);
  assert.equal(validBomTpl.data?.bpomStatusFromFile, false);

  // Static check: commit update preserves existing DB dosageForm/bpomStatus when *FromFile is false
  assert.ok(importService.includes('dosageForm: bom.dosageFormFromFile ? bom.dosageForm : existing.dosageForm'));
  assert.ok(importService.includes('bpomStatus: bom.bpomStatusFromFile ? bom.bpomStatus : existing.bpomStatus'));
  assert.ok(importService.includes('dosageFormCounts: summarizeBomDosageForms(effectiveDosageForms)'));
  assert.ok(dialog.includes("t('import.bom.dosageFormSummary'"));
  console.log('PASS: Step 3B optional per-BoM dosage_form & bpom_status (aliases, priority, errors, whitespace, summary, template, update preserve)');

  console.log('[DB-SKIP]: previewProductsImport duplicate SKU vs live DB & empty external_id SKU fallback lookup require PostgreSQL.');
  console.log('[DB-SKIP]: previewProductsImport & commitProductsImportBatch rejecting SKU collision against shared product (company_id NULL, is_shared=true) even with allowSkuFallback=true require PostgreSQL.');
  console.log('[DB-SKIP]: previewProductsImport & commitProductsImportBatch with shareToAllCompanies=true rejecting SKU collision across all companies require PostgreSQL.');
  console.log('[DB-SKIP]: commitProductsImportBatch idempotent re-import & cross-company isolation require PostgreSQL.');
  console.log('[DB-SKIP]: rollbackImportBatch rejecting older batch when newer active batch touched overlapping rows requires PostgreSQL + audit_logs.');
  console.log('[DB-SKIP]: FK-guarded rollback when product is referenced by BoM/stock_lots/SO/PO requires PostgreSQL.');
  console.log('[DB-SKIP]: previewBomsImport & commitBomsImportBatch live SKU lookup (shared visible, inactive rejected), UoM mismatch vs ERP products.uom, and 2nd BoM same product draft status require PostgreSQL.');
  console.log('[DB-SKIP]: commitBomsImportBatch idempotent re-import replacing bom_lines & skipping BoM already referenced by manufacturing_orders require PostgreSQL.');
  console.log('[DB-SKIP]: commitBomsImportBatch preserving existing DB dosage_form/bpom_status when optional columns are blank on update requires PostgreSQL.');
  console.log('[DB-SKIP]: rollbackImportBatch deleting imported boms/bom_lines & rejecting when referenced by MO/SO/Unbuild or newer overlapping batch require PostgreSQL.');
  console.log('ALL ODOO IMPORT CHECKS PASSED');
}

main().catch((err) => {
  console.error('FAILED:', err);
  process.exit(1);
});
