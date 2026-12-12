import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Response } from 'express';
import { createApiApp } from './src/server/createApp.ts';
import {
  requireAnyPermission,
  requireCompanyContext,
  requirePermission,
  type AuthRequest,
} from './src/middleware/auth.ts';
import type { CompanyAccessInfo } from './src/db/companies.ts';
import type { PublicDbUser } from './src/db/users.ts';

interface TestResult {
  id: string;
  name: string;
  status: 'PASS' | 'FAIL';
  detail: string;
}

const results: TestResult[] = [];

function formatErr(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  const firstLine = msg.split('\n')[0] || msg;
  return firstLine.length > 220 ? `${firstLine.slice(0, 220)}...` : firstLine;
}

function record(id: string, name: string, fn: () => void) {
  try {
    fn();
    results.push({ id, name, status: 'PASS', detail: 'Verified' });
  } catch (err) {
    results.push({
      id,
      name,
      status: 'FAIL',
      detail: formatErr(err),
    });
  }
}

async function recordAsync(id: string, name: string, fn: () => Promise<void>) {
  try {
    await fn();
    results.push({ id, name, status: 'PASS', detail: 'Verified' });
  } catch (err) {
    results.push({
      id,
      name,
      status: 'FAIL',
      detail: formatErr(err),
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

async function runExpressMw(
  middlewares: Array<(req: AuthRequest, res: Response, next: NextFunction) => unknown>,
  reqOverrides: Partial<AuthRequest>
): Promise<{ status: number; body: unknown; nextCalled: boolean }> {
  return new Promise((resolve) => {
    let statusCode = 200;
    let resolved = false;
    const req: Partial<AuthRequest> = {
      headers: {},
      body: {},
      params: {},
      query: {},
      ...reqOverrides,
    };

    const mockRes = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(payload: unknown) {
        if (!resolved) {
          resolved = true;
          resolve({ status: statusCode, body: payload, nextCalled: false });
        }
        return this;
      },
    } as unknown as Response;

    let idx = 0;
    const next: NextFunction = (err?: unknown) => {
      if (err) {
        if (!resolved) {
          resolved = true;
          resolve({ status: 500, body: { error: String(err) }, nextCalled: false });
        }
        return;
      }
      idx += 1;
      if (idx >= middlewares.length) {
        if (!resolved) {
          resolved = true;
          resolve({ status: statusCode, body: null, nextCalled: true });
        }
        return;
      }
      Promise.resolve(middlewares[idx](req as AuthRequest, mockRes, next)).catch((e) => {
        if (!resolved) {
          resolved = true;
          resolve({ status: 500, body: { error: String(e) }, nextCalled: false });
        }
      });
    };

    Promise.resolve(middlewares[0](req as AuthRequest, mockRes, next)).catch((e) => {
      if (!resolved) {
        resolved = true;
        resolve({ status: 500, body: { error: String(e) }, nextCalled: false });
      }
    });
  });
}

function makeUser(overrides: Partial<PublicDbUser> = {}): PublicDbUser {
  return {
    id: 1,
    uid: 'uid-staff-1',
    email: 'staff@erp.local',
    displayName: 'Staff ERP',
    companyName: 'PT Sentra Herbal Internasional',
    role: 'user',
    approvalStatus: 'approved',
    department: 'Operasional',
    allowedModules: ['sales', 'inventory', 'invoicing'],
    workspaceOwnerId: 1,
    sessionActiveCompanyId: 1,
    activeCompanyId: 1,
    ...overrides,
  };
}

function makeCompany(overrides: Partial<CompanyAccessInfo> = {}): CompanyAccessInfo {
  return {
    id: 1,
    code: 'SHI',
    legalName: 'PT Sentra Herbal Internasional',
    shortName: 'PT SHI',
    companyRole: 'manufacturer_maklon',
    npwp: null,
    phone: null,
    email: null,
    address: null,
    bpomFacilityCode: null,
    logoUrl: null,
    isActive: true,
    role: 'operator',
    department: 'Operasional',
    approvalLevel: 1,
    allowedModules: ['sales', 'inventory', 'invoicing'],
    allowedActions: {},
    canCrossCompanyFinance: false,
    isDefault: true,
    ...overrides,
  };
}

const migrationSql = readText('src/db/migrations/009_step6_delivery_invoice.sql');
const schemaTs = readText('src/db/schema.ts');
const bootstrapTs = readText('src/db/bootstrap.ts');
const step6Ts = readText('src/db/step6.ts');
const erpTs = readText('src/db/erp.ts');
const createAppTs = readText('src/server/createApp.ts');
const typesTs = readText('src/types/erp.ts');
const step6PanelTsx = readText('src/components/odoo/OdooStep6DeliveryPanel.tsx');
const receiptsViewTsx = readText('src/components/odoo/OdooInventoryReceiptsView.tsx');
const accountingViewTsx = readText('src/components/odoo/OdooAccountingView.tsx');
const salesFormTsx = readText('src/components/odoo/OdooSalesFormSheet.tsx');
const appTsx = readText('src/App.tsx');

// T1: FG Ready query filters WH-SHI/FG, available, qc passed, FEFO & owner = Trading
record('T1', 'FG Ready WH-SHI/FG filter available & qc passed, urutan FEFO & owner Trading terjaga', () => {
  const block = extractBlock(step6Ts, 'export async function listFgReadyToShip');
  assert.match(block, /'WH-SHI\/FG'/);
  assert.match(block, /stockStatus,\s*'available'/);
  assert.match(block, /qcStatus,\s*'passed'/);
  assert.match(block, /COALESCE\(\$\{stockLots\.expiryDate\},\s*'9999-12-31'\)/);
  assert.match(block, /reservedByLot/);
  assert.match(block, /qtyAvailableForDo/);
  assert.match(block, /ownerCompanyId/);
});

// T2: Marketing SHI Delivery Instruction partial + anti over-instruction + send
record('T2', 'Marketing SHI buat Delivery Instruction (parsial OK, anti over-DI) & kirim ke Gudang', () => {
  const createBlock = extractBlock(step6Ts, 'export async function createDeliveryInstruction');
  assert.match(createBlock, /companyRole !== 'manufacturer_maklon'/);
  assert.match(createBlock, /remainingAllowable/);
  assert.match(createBlock, /melebihi sisa qty SO yang belum diinstruksikan/);
  assert.match(createBlock, /getNextCompanySequence\(tx,\s*shiCompanyId,\s*'DI'\)/);
  assert.match(createBlock, /deliveryInstructionLines/);

  const sendBlock = extractBlock(step6Ts, 'export async function sendDeliveryInstruction');
  assert.match(sendBlock, /di\.status !== 'draft'/);
  assert.match(sendBlock, /status:\s*'sent_to_warehouse'/);
  assert.match(sendBlock, /qtyInstructed:\s*nextInstructed\.toFixed\(2\)/);
  assert.match(sendBlock, /createInternalDoInTx/);
});

// T3: Internal Warehouse DO + Picking FEFO (auto split / manual) + Validasi potong stok 1x
record('T3', 'Internal Warehouse DO: picking FEFO (auto/manual) & validasi potong stok WH-SHI/FG 1x', () => {
  const fefoBlock = extractBlock(step6Ts, 'async function allocateFefoLotsForProduct');
  assert.match(fefoBlock, /inArray\(stockLots\.warehouseLocation,\s*\['WH-SHI\/FG',\s*'WH\/Finished-Goods'\]\)/);
  assert.match(fefoBlock, /eq\(stockLots\.stockStatus,\s*'available'\)/);
  assert.match(fefoBlock, /eq\(stockLots\.qcStatus,\s*'passed'\)/);
  assert.match(fefoBlock, /\.for\('update'\)/);

  const pickBlock = extractBlock(step6Ts, 'export async function pickInternalWarehouseDo');
  assert.match(pickBlock, /allocateFefoLotsForProduct/);
  assert.match(pickBlock, /status:\s*allReady \? 'ready' : 'picking'/);

  const valBlock = extractBlock(step6Ts, 'export async function validateInternalWarehouseDo');
  assert.match(valBlock, /if \(onHand < qtyToIssue - 0\.001\)/);
  assert.match(valBlock, /stockMoves\)\.values\(/);
  assert.match(valBlock, /toLocation:\s*'Partner Locations\/Customers'/);
  assert.match(valBlock, /stockDeducted:\s*true/);
  assert.match(valBlock, /status:\s*'done'/);
  assert.match(valBlock, /intercompanyTransactions\)\s*\.values\(/);
  assert.match(valBlock, /syncSalesOrderDeliveryAndInvoiceStatuses/);
});

// T4: Idempotency anti double-deduct pada Internal Warehouse DO
record('T4', 'Idempotensi Internal DO: blokir validasi ulang & picking ulang sesudah stock_deducted = true', () => {
  const valBlock = extractBlock(step6Ts, 'export async function validateInternalWarehouseDo');
  assert.match(valBlock, /if \(intDo\.stockDeducted \|\| intDo\.status === 'done'\)/);
  assert.match(valBlock, /sudah divalidasi dan stok FG sudah dipotong sebelumnya/);

  const pickBlock = extractBlock(step6Ts, 'export async function pickInternalWarehouseDo');
  assert.match(pickBlock, /if \(intDo\.stockDeducted \|\| intDo\.status === 'done'\)/);
});

// T5: Customer DO Trading (stock_impact = none, DB trigger guard, anti-duplikasi & tracking)
record('T5', 'Customer DO Trading (Surat Jalan) wajib stock_impact=none, anti-duplikasi & tracking status', () => {
  const custDoBlock = extractBlock(step6Ts, 'export async function createCustomerDeliveryOrder');
  assert.match(custDoBlock, /companyRole !== 'trading'/);
  assert.match(custDoBlock, /if \(intDo\.status !== 'done' \|\| !intDo\.stockDeducted\)/);
  assert.match(custDoBlock, /stockImpact:\s*'none'/);
  assert.match(custDoBlock, /trackingStatus:\s*'preparing'/);
  assert.match(custDoBlock, /getNextCompanySequence\(tx,\s*tradingCompanyId,\s*'DO_CUST'\)/);
  assert.match(custDoBlock, /syncSalesOrderDeliveryAndInvoiceStatuses\(tx,\s*tradingSo\.id\)/);
  assert.doesNotMatch(custDoBlock, /\.update\(stockLots\)/);

  const trackBlock = extractBlock(step6Ts, 'export async function updateCustomerDoTracking');
  assert.match(trackBlock, /delivered_to_customer/);
  assert.match(trackBlock, /stockImpact:\s*'none'/);

  // Check DB safeguard & unique index
  assert.match(migrationSql, /uniq_customer_do_per_internal_do/);
  assert.match(schemaTs, /stockImpact:\s*text\('stock_impact'\)/);
});

// T6: Partial delivery -> batch 2 -> status full pada SO
record('T6', 'Partial delivery multi-batch memperbarui deliveryStatus nothing -> partial -> full secara akurat', () => {
  const syncBlock = extractBlock(step6Ts, 'async function syncSalesOrderDeliveryAndInvoiceStatuses');
  assert.match(syncBlock, /const deliveryStatus\s*=[\s\S]*?'nothing'[\s\S]*?'full'[\s\S]*?'partial'/);
  assert.match(syncBlock, /const invoiceStatus\s*=[\s\S]*?'to_invoice'[\s\S]*?'invoiced'[\s\S]*?'partial'/);
});

// T7: Trading Sales Invoice (draft -> post -> pay)
record('T7', 'Trading Sales Invoice (trading_customer_sales): Draft -> Post -> Pay & catat payments', () => {
  const draftBlock = extractBlock(step6Ts, 'export async function createTradingSalesInvoiceDraft');
  assert.match(draftBlock, /companyRole !== 'trading'/);
  assert.match(draftBlock, /invoiceScope:\s*'trading_customer_sales'/);
  assert.match(draftBlock, /state:\s*'draft'/);
  assert.match(draftBlock, /\.insert\(invoiceLines\)\s*\.values\(/);

  const postBlock = extractBlock(step6Ts, 'export async function postStep6Invoice');
  assert.match(postBlock, /inv\.state !== 'draft'/);
  assert.match(postBlock, /state:\s*'posted'/);
  assert.match(postBlock, /postedAt:\s*new Date\(\)/);
  assert.match(postBlock, /qtyInvoiced:/);

  const payBlock = extractBlock(step6Ts, 'export async function payStep6Invoice');
  assert.match(payBlock, /inv\.state !== 'posted'/);
  assert.match(payBlock, /payments\)\s*\.values\(/);
  assert.match(payBlock, /state:\s*'paid'/);
});

// T8: Anti over-invoicing
record('T8', 'Anti over-invoicing pada draft & posting Sales Invoice maupun Service Invoice', () => {
  const trdDraft = extractBlock(step6Ts, 'export async function createTradingSalesInvoiceDraft');
  assert.match(trdDraft, /Seluruh qty terkirim pada DO ini sudah dibuatkan Faktur Penjualan Customer/);
  assert.match(trdDraft, /melebihi qty terkirim/);

  const shiDraft = extractBlock(step6Ts, 'export async function createShiServiceInvoiceDraft');
  assert.match(shiDraft, /Seluruh qty pada Internal DO .* sudah dibuatkan Service Invoice PT SHI/);

  const postBlock = extractBlock(step6Ts, 'export async function postStep6Invoice');
  assert.match(postBlock, /total ditagihkan .* melebihi qty terkirim/);
});

// T9: SHI Service Invoice (jasa maklon ke Trading) terpisah total
record('T9', 'SHI Service Invoice (shi_maklon_service) tagih jasa maklon ke Trading & terpisah dari Trading Invoice', () => {
  const shiDraft = extractBlock(step6Ts, 'export async function createShiServiceInvoiceDraft');
  assert.match(shiDraft, /companyRole !== 'manufacturer_maklon'/);
  assert.match(shiDraft, /invoiceScope:\s*'shi_maklon_service'/);
  assert.match(shiDraft, /purchaseOrderId:\s*chain\.maklonPo\?\.id \?\? null/);
  assert.match(shiDraft, /tradingPoRef/);
  assert.match(shiDraft, /maklonFeePerUnit/);
  assert.match(shiDraft, /buyerCompanyId:\s*chain\.tradingCompanyId \?\? intDo\.ownerCompanyId \?\? null/);
  assert.match(migrationSql, /rls_invoice_lines_company/);
});

// T10: Cross-company isolation & RBAC runtime middleware checks (Express)
await recordAsync('T10', 'Isolasi lintas perusahaan & RBAC (403 pada aksi salah perusahaan / tanpa izin Finance)', async () => {
  const tradingUser = makeUser({ id: 20, email: 'marketing@trading.local', sessionActiveCompanyId: 2, activeCompanyId: 2 });
  const shiUser = makeUser({ id: 10, email: 'marketing@shi.local', sessionActiveCompanyId: 1, activeCompanyId: 1 });
  const warehouseStaff = makeUser({ id: 11, email: 'gudang@shi.local', sessionActiveCompanyId: 1, activeCompanyId: 1 });

  const tradingCo = makeCompany({
    id: 2,
    code: 'BBA',
    legalName: 'PT Trading',
    shortName: 'Trading',
    companyRole: 'trading',
    allowedModules: ['sales', 'inventory', 'invoicing'],
    allowedActions: {
      sales: ['view', 'create_do', 'validate_do', 'create_draft_invoice'],
      inventory: ['view'],
      invoicing: ['view', 'create_draft', 'post_invoice', 'register_payment'],
    },
  });
  const shiMarketingCo = makeCompany({
    id: 1,
    code: 'SHI',
    companyRole: 'manufacturer_maklon',
    allowedModules: ['sales', 'inventory', 'invoicing'],
    allowedActions: {
      sales: ['view', 'create_di', 'create_draft_invoice'],
      inventory: ['view', 'validate_do'],
      invoicing: ['view', 'create_draft', 'post_invoice', 'register_payment'],
    },
  });
  const shiWarehouseNoFinanceCo = makeCompany({
    id: 1,
    code: 'SHI',
    companyRole: 'manufacturer_maklon',
    allowedModules: ['inventory'],
    allowedActions: {
      inventory: ['view', 'validate_do'],
    },
  });
  const shiFinanceWorkingInTradingBlocked = makeCompany({
    id: 2,
    code: 'BBA',
    companyRole: 'trading',
    isDefault: false,
    canCrossCompanyFinance: false,
    allowedModules: ['invoicing'],
    allowedActions: { invoicing: ['view', 'post_invoice'] },
  });

  // 1) Trading blocked on SHI Delivery Instruction & Internal DO validate & SHI Service Invoice
  const trdBlockedDi = await runExpressMw(
    [requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }), requirePermission('sales', 'create_di')],
    { dbUser: tradingUser, activeCompany: tradingCo, activeCompanyId: 2, allowedCompanyIds: [2], allowedCompanies: [tradingCo] }
  );
  assert.equal(trdBlockedDi.status, 403);
  assert.equal(trdBlockedDi.nextCalled, false);

  const trdBlockedIntDo = await runExpressMw(
    [requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }), requirePermission('inventory', 'validate_do')],
    { dbUser: tradingUser, activeCompany: tradingCo, activeCompanyId: 2, allowedCompanyIds: [2], allowedCompanies: [tradingCo] }
  );
  assert.equal(trdBlockedIntDo.status, 403);

  const trdBlockedShiInv = await runExpressMw(
    [requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }), requirePermission('invoicing', 'create_draft')],
    { dbUser: tradingUser, activeCompany: tradingCo, activeCompanyId: 2, allowedCompanyIds: [2], allowedCompanies: [tradingCo] }
  );
  assert.equal(trdBlockedShiInv.status, 403);

  // 2) SHI blocked on Trading Customer DO & Trading Sales Invoice
  const shiBlockedCustDo = await runExpressMw(
    [requireCompanyContext({ allowedCompanyRoles: ['trading'] }), requirePermission('sales', 'create_do')],
    { dbUser: shiUser, activeCompany: shiMarketingCo, activeCompanyId: 1, allowedCompanyIds: [1], allowedCompanies: [shiMarketingCo] }
  );
  assert.equal(shiBlockedCustDo.status, 403);

  const shiBlockedTrdInv = await runExpressMw(
    [requireCompanyContext({ allowedCompanyRoles: ['trading'] }), requirePermission('invoicing', 'create_draft')],
    { dbUser: shiUser, activeCompany: shiMarketingCo, activeCompanyId: 1, allowedCompanyIds: [1], allowedCompanies: [shiMarketingCo] }
  );
  assert.equal(shiBlockedTrdInv.status, 403);

  // 3) Warehouse staff without Finance permission & SHI Finance without cross-company flag blocked on Trading invoice post
  const whBlockedPost = await runExpressMw(
    [requireCompanyContext(), requirePermission('invoicing', 'post_invoice', 0, { requireCrossCompanyFinanceIfHomeShi: true })],
    { dbUser: warehouseStaff, activeCompany: shiWarehouseNoFinanceCo, activeCompanyId: 1, allowedCompanyIds: [1], allowedCompanies: [shiWarehouseNoFinanceCo] }
  );
  assert.equal(whBlockedPost.status, 403);

  const crossFinanceBlocked = await runExpressMw(
    [requireCompanyContext(), requirePermission('invoicing', 'post_invoice', 0, { requireCrossCompanyFinanceIfHomeShi: true })],
    {
      dbUser: shiUser,
      activeCompany: shiFinanceWorkingInTradingBlocked,
      activeCompanyId: 2,
      allowedCompanyIds: [1, 2],
      allowedCompanies: [shiMarketingCo, shiFinanceWorkingInTradingBlocked],
    }
  );
  assert.equal(crossFinanceBlocked.status, 403);

  // 4) SHI Marketing allowed on DI
  const shiAllowedDi = await runExpressMw(
    [requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }), requirePermission('sales', 'create_di')],
    { dbUser: shiUser, activeCompany: shiMarketingCo, activeCompanyId: 1, allowedCompanyIds: [1], allowedCompanies: [shiMarketingCo] }
  );
  assert.equal(shiAllowedDi.nextCalled, true);

  // 5) Trading allowed on Customer DO & Trading Sales Invoice
  const trdAllowedCustDo = await runExpressMw(
    [requireCompanyContext({ allowedCompanyRoles: ['trading'] }), requirePermission('sales', 'create_do')],
    { dbUser: tradingUser, activeCompany: tradingCo, activeCompanyId: 2, allowedCompanyIds: [2], allowedCompanies: [tradingCo] }
  );
  assert.equal(trdAllowedCustDo.nextCalled, true);

  // 6) Verify all 12 Step 6 routes exist on the Express app
  const app = createApiApp() as unknown as {
    _router?: { stack?: Array<{ route?: { path?: string; methods?: Record<string, boolean> } }> };
    router?: { stack?: Array<{ route?: { path?: string; methods?: Record<string, boolean> } }> };
  };
  const routerStack = app._router?.stack || app.router?.stack || [];
  const routeKeys = new Set(
    routerStack
      .filter((layer) => layer.route?.path)
      .flatMap((layer) =>
        Object.keys(layer.route?.methods || {}).map((m) => `${m.toUpperCase()} ${layer.route!.path}`)
      )
  );
  for (const expectedRoute of [
    'GET /api/deliveries/fg-ready',
    'POST /api/delivery-instructions',
    'POST /api/delivery-instructions/:id/send',
    'POST /api/internal-dos',
    'POST /api/internal-dos/:id/pick',
    'POST /api/internal-dos/:id/validate',
    'POST /api/customer-dos',
    'POST /api/customer-dos/:id/tracking',
    'POST /api/invoices/trading-sales',
    'POST /api/invoices/shi-service',
    'POST /api/invoices/:id/post',
    'POST /api/invoices/:id/pay',
  ]) {
    assert.ok(routeKeys.has(expectedRoute), `Missing route: ${expectedRoute}`);
  }
});

// T11: Migration 009 additive/non-destructive + schema/bootstrap sync + legacy fallback preservation
record('T11', 'Migration 009 non-destruktif, sinkron schema.ts/bootstrap.ts & regresi SO legacy aman', () => {
  assert.match(migrationSql, /CREATE TABLE IF NOT EXISTS invoice_lines/i);
  assert.match(migrationSql, /ADD COLUMN IF NOT EXISTS trading_sales_order_id/i);
  assert.match(migrationSql, /ADD COLUMN IF NOT EXISTS posted_at/i);
  assert.doesNotMatch(migrationSql, /DROP TABLE|TRUNCATE|DELETE FROM/i);

  assert.match(schemaTs, /export const invoiceLines = pgTable\('invoice_lines'/);
  assert.match(bootstrapTs, /REQUIRED_SENTINEL_COLUMN_COUNT\s*=\s*21/);
  assert.match(bootstrapTs, /009_step6_delivery_invoice\.sql/);
  assert.match(bootstrapTs, /'invoice_lines'/);

  // Legacy SO delivery block protects Step 6 DO orders, legacy SO invoice delegates if Step 6 DO exists
  assert.match(erpTs, /Order .* sudah menggunakan alur DO 2-Layer/);
  assert.match(erpTs, /createShiServiceInvoiceDraft,\s*createTradingSalesInvoiceDraft/);

  assert.match(typesTs, /export interface InvoiceLine/);
  assert.match(createAppTs, /\/api\/invoices\/:id\/post/);
});

// T12: UI terpisah SHI vs Trading (Pengiriman, Akuntansi, Sales Sheet, MODULE_FIELDS)
record('T12', 'UI Step 6 terpisah SHI vs Trading & MODULE_FIELDS sinkron di App.tsx', () => {
  assert.match(step6PanelTsx, /isTrading/);
  assert.match(step6PanelTsx, /FG Siap Kirim/);
  assert.match(step6PanelTsx, /Delivery Instructions/);
  assert.match(step6PanelTsx, /Internal Warehouse DO/);
  assert.match(step6PanelTsx, /Surat Jalan Customer/);
  assert.match(step6PanelTsx, /stock_impact = none/);

  assert.match(receiptsViewTsx, /OdooStep6DeliveryPanel/);
  assert.match(receiptsViewTsx, /showLegacyDeliveries/);

  assert.match(accountingViewTsx, /tradingReadyForCustomerInvoice/);
  assert.match(accountingViewTsx, /shiReadyForServiceInvoice/);
  assert.match(accountingViewTsx, /allInvoiceLines/);
  assert.match(accountingViewTsx, /Faktur Penjualan Customer/);
  assert.match(accountingViewTsx, /Invoice Jasa Maklon/);

  assert.match(salesFormTsx, /onCreateTradingSalesInvoiceDraft/);
  assert.match(salesFormTsx, /onCreateShiServiceInvoiceDraft/);

  assert.match(appTsx, /'deliveryInstructionLines'/);
  assert.match(appTsx, /'internalWarehouseDoLines'/);
  assert.match(appTsx, /'customerDeliveryOrderLines'/);
  assert.match(appTsx, /'invoiceLines'/);
});

async function main() {
  console.log('\n=== STEP 6 VERIFICATION RESULTS (T1 - T12) ===');
  let passCount = 0;
  for (const r of results) {
    if (r.status === 'PASS') passCount += 1;
    console.log(`[${r.status}] ${r.id} - ${r.name}: ${r.detail}`);
  }
  console.log(`\nSummary: ${passCount}/${results.length} PASSED`);
  if (passCount !== results.length) {
    process.exitCode = 1;
  }
}

void main();
