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
  buildCsvTemplateString,
  checkTextFormulaInjection,
  normalizeImportProductCategory,
  normalizeImportUom,
  parseCsvText,
  parseImportNumber,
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

  // 4. UoM & Product Category normalization (Decision #2)
  assert.equal(normalizeImportUom('Pcs'), 'Unit');
  assert.equal(normalizeImportUom('kg'), 'Kg');
  assert.equal(normalizeImportUom('gram'), 'Gram');
  assert.equal(normalizeImportUom('bottle'), 'Botol');
  assert.equal(normalizeImportProductCategory('All / Saleable / Finished Goods'), 'finished_good');
  assert.equal(normalizeImportProductCategory('Bahan Baku'), 'raw_material');
  assert.equal(normalizeImportProductCategory('kemasan'), 'packaging');
  assert.equal(normalizeImportProductCategory('Unknown Category'), null);
  console.log('PASS: UoM & Product Category normalization dictionaries');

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

  // 8. Product validation (Decision #2, #3, #4, #5)
  const validProd = validateProductImportRow(
    {
      external_id: 'odoo_prod_1',
      sku: 'FG-001',
      name: 'Kapsul Herbal',
      category: 'finished_good',
      ownership: 'factory',
      uom: 'bottle',
      unit_cost: '25000',
      sale_price: '45000',
      currency: 'IDR',
      sales_tax_rate: '11.50',
      purchase_tax_rate: '11.25',
    },
    2,
    { numberFormat: 'en-US', shareToAllCompanies: false }
  );
  assert.equal(validProd.ok, true);
  assert.equal(validProd.data?.uom, 'Botol');
  assert.equal(validProd.data?.salesTaxRate, 11.5);
  assert.equal(validProd.data?.purchaseTaxRate, 11.25);

  const usdProd = validateProductImportRow(
    {
      external_id: 'odoo_prod_2',
      sku: 'RM-002',
      name: 'Import Extract',
      category: 'raw_material',
      currency: 'USD',
    },
    3
  );
  assert.equal(usdProd.ok, false);
  assert.ok(usdProd.issues.some((i) => i.code === 'CURRENCY_NOT_IDR'));

  const consignedMissingOwner = validateProductImportRow(
    {
      external_id: 'odoo_prod_3',
      sku: 'RM-003',
      name: 'Titipan Klien',
      category: 'raw_material',
      ownership: 'client_consigned',
    },
    4
  );
  assert.equal(consignedMissingOwner.ok, false);
  assert.ok(consignedMissingOwner.issues.some((i) => i.code === 'REQUIRED_FOR_CONSIGNED'));
  console.log('PASS: Product row validator (decimal tax, IDR only, consigned owner check)');

  // 9. CSV template & parser round-trip
  const partnerTpl = buildCsvTemplateString('partners');
  const parsedTpl = parseCsvText(partnerTpl);
  assert.ok(parsedTpl.headers.includes('external_id'));
  assert.equal(parsedTpl.rows.length, 1);
  assert.equal(parsedTpl.rows[0].external_id, 'odoo_partner_101');
  const semiCsv = parseCsvText('external_id;name;partner_type\np1;"PT Satu; Jaya";client\n');
  assert.equal(semiCsv.rows[0].name, 'PT Satu; Jaya');
  console.log('PASS: CSV template & RFC-4180 parser (, and ;)');

  // 10. Server-only ExcelJS XLSX parser round-trip + formula cell preservation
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

  // 11. Static checks on migration 032, bootstrap, permissions, COA fix & bundle boundary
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

  const dialog = fs.readFileSync(path.resolve('src/components/odoo/OdooImportDialog.tsx'), 'utf8');
  assert.ok(!dialog.includes('exceljs'));

  console.log('PASS: Static checks (migration 032, no partners/products RLS, bootstrap, import_data perm, COA 500-row limit, exceljs server-only)');
  console.log('NOTE [NEEDS DB]: Live idempotent upsert, cross-company isolation, audit_logs rows, and FK-guarded rollback require staging PostgreSQL.');
  console.log('ALL ODOO IMPORT CHECKS PASSED');
}

main().catch((err) => {
  console.error('FAILED:', err);
  process.exit(1);
});
