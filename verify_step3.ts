import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';
import {
  requireAnyPermission,
  requireCompanyContext,
  requirePermission,
  type AuthRequest,
} from './src/middleware/auth.ts';
import { createApiApp } from './src/server/createApp.ts';
import type { CompanyAccessInfo } from './src/db/companies.ts';
import type { PublicDbUser } from './src/db/users.ts';

type TestResult = { id: string; name: string; status: 'PASS' | 'FAIL'; detail: string };
const results: TestResult[] = [];

function record(id: string, name: string, fn: () => void) {
  try {
    fn();
    results.push({ id, name, status: 'PASS', detail: 'Verified' });
  } catch (err) {
    results.push({
      id,
      name,
      status: 'FAIL',
      detail: err instanceof Error ? err.message : String(err),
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
      detail: err instanceof Error ? err.message : String(err),
    });
  }
}

const sql004 = fs.readFileSync(
  path.resolve('src/db/migrations/004_step3_intercompany_so_po.sql'),
  'utf8'
);
const erpTs = fs.readFileSync(path.resolve('src/db/erp.ts'), 'utf8');
const createAppTs = fs.readFileSync(path.resolve('src/server/createApp.ts'), 'utf8');
const schemaTs = fs.readFileSync(path.resolve('src/db/schema.ts'), 'utf8');
const salesFormTs = fs.readFileSync(path.resolve('src/components/odoo/OdooSalesFormSheet.tsx'), 'utf8');
const salesViewTs = fs.readFileSync(path.resolve('src/components/odoo/OdooSalesView.tsx'), 'utf8');
const poFormTs = fs.readFileSync(path.resolve('src/components/odoo/OdooPurchaseFormSheet.tsx'), 'utf8');
const poViewTs = fs.readFileSync(path.resolve('src/components/odoo/OdooPurchaseView.tsx'), 'utf8');

function extractBlock(source: string, signature: string): string {
  const idx = source.indexOf(signature);
  assert.notEqual(idx, -1, `Missing block: ${signature}`);
  const rest = source.slice(idx);
  const nextExport = rest.indexOf('\nexport ', signature.length);
  return nextExport === -1 ? rest : rest.slice(0, nextExport);
}

function runExpressMw(
  middlewares: Array<(req: AuthRequest, res: Response, next: NextFunction) => unknown>,
  req: Partial<AuthRequest>
): Promise<{ status: number; body: unknown; nextCalled: boolean }> {
  return new Promise((resolve) => {
    let idx = 0;
    let statusCode = 200;
    const mockRes = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      json(payload: unknown) {
        resolve({ status: statusCode, body: payload, nextCalled: false });
        return this;
      },
    } as unknown as Response;

    const next: NextFunction = () => {
      idx += 1;
      if (idx >= middlewares.length) {
        resolve({ status: 200, body: null, nextCalled: true });
        return;
      }
      Promise.resolve(middlewares[idx](req as AuthRequest, mockRes, next)).catch((err) => {
        resolve({ status: 500, body: { error: String(err) }, nextCalled: false });
      });
    };

    Promise.resolve(middlewares[0](req as AuthRequest, mockRes, next)).catch((err) => {
      resolve({ status: 500, body: { error: String(err) }, nextCalled: false });
    });
  });
}

function makeCompany(overrides: Partial<CompanyAccessInfo>): CompanyAccessInfo {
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
    role: 'sales_maklon',
    department: 'Marketing',
    allowedModules: ['sales', 'purchase', 'inventory', 'manufacturing'],
    allowedActions: {
      sales: ['view', 'create', 'edit', 'confirm'],
      purchase: ['view'],
      inventory: ['view'],
      manufacturing: ['view', 'create_mo'],
    },
    approvalLevel: 2,
    canCrossCompanyFinance: false,
    isDefault: true,
    isActive: true,
    ...overrides,
  };
}

function makeUser(overrides: Partial<PublicDbUser> = {}): PublicDbUser {
  return {
    id: 10,
    uid: 'test-uid-10',
    email: 'tester@sentraherbal.co.id',
    displayName: 'Tester',
    companyName: 'PT Sentra Herbal Internasional',
    role: 'sales_maklon',
    department: 'Marketing',
    allowedModules: ['sales', 'purchase'],
    approvalStatus: 'approved',
    workspaceOwnerId: 1,
    activeCompanyId: 1,
    sessionActiveCompanyId: 1,
    ...overrides,
  };
}

async function main() {
  // T1: Trading SO Customer Multi-line tanpa BoM + total akurat
  record('T1', 'Trading SO Customer multi-line tanpa BoM & total akurat', () => {
    assert.match(sql004, /ALTER TABLE sales_orders\s+ALTER COLUMN product_id DROP NOT NULL/s);
    assert.match(sql004, /ALTER TABLE sales_orders\s+ALTER COLUMN bom_id DROP NOT NULL/s);
    const fnBlock = extractBlock(erpTs, 'async function resolveNormalizedSalesOrderLines');
    assert.match(fnBlock, /isTrading:\s*boolean/);
    assert.match(fnBlock, /bomId:\s*bom \? bom\.id : null/);
    assert.match(fnBlock, /if \(!resolvedProductId && !bom\)/);
    assert.match(fnBlock, /const baseSubtotal = Math\.round\(qty \* unitPrice\)/);
    assert.match(fnBlock, /const totalAmount = productLines\.reduce\(\(sum, l\) => sum \+ l\.subtotal, 0\)/);
    // Verify UI allows Trading SO without BoM and supports multi-line editing
    assert.match(salesFormTs, /bomId:\s*isTradingRole \? null : matchingBom\?\.id \|\| null/);
    assert.match(salesFormTs, /Tambahkan produk/);
  });

  // T2: Trading SO Confirm -> state confirmed tanpa auto-MO/PO/CMR/Stock/Invoice
  record('T2', 'Confirm Trading SO tidak memicu auto-MTO/MO/PO/CMR/Stock/Invoice', () => {
    const confirmBlock = extractBlock(erpTs, 'export async function confirmSalesOrder(');
    assert.match(confirmBlock, /state:\s*'confirmed'/);
    assert.match(confirmBlock, /planningStatus:\s*nextPlanningStatus/);
    assert.match(confirmBlock, /so\.soScope === 'trading_customer_so' \|\| ctx\?\.companyRole === 'trading'\s*\?\s*'not_applicable'\s*:\s*'ready_for_mo'/);
    assert.doesNotMatch(confirmBlock, /insert\(manufacturingOrders\)/);
    assert.doesNotMatch(confirmBlock, /insert\(purchaseOrders\)/);
    assert.doesNotMatch(confirmBlock, /insert\(clientMaterialReceipts\)/);
    assert.doesNotMatch(confirmBlock, /insert\(stockLots\)/);
    assert.doesNotMatch(confirmBlock, /insert\(invoices\)/);
    assert.match(createAppTs, /app\.post\(\s*'\/api\/sales-orders\/:id\/confirm'[\s\S]*confirmSalesOrder\(/);
  });

  // T3: Trading SO -> PO Jasa Maklon ke PT SHI (multi-line + source_so_line_id + icTx sync)
  record('T3', 'Trading SO ke PO Jasa Maklon (multi-line, sourceSalesOrderId, icTx)', () => {
    const maklonBlock = extractBlock(erpTs, 'export async function createMaklonPoFromTradingSo(');
    assert.match(maklonBlock, /if \(so\.state === 'draft' \|\| so\.state === 'cancelled'\)/);
    assert.match(maklonBlock, /poScope:\s*'intercompany_maklon'/);
    assert.match(maklonBlock, /intercompanyTargetCompanyId:\s*shiCompany\.id/);
    assert.match(maklonBlock, /sourceSalesOrderId:\s*so\.id/);
    assert.match(maklonBlock, /vendorRef:\s*so\.orderNumber/);
    assert.match(maklonBlock, /sourceSoLineId:\s*l\.sourceSoLineId/);
    assert.match(maklonBlock, /insert\(purchaseOrderLines\)/);
    assert.match(maklonBlock, /syncIntercompanyTxForMaklonPo/);
    const syncIcBlock = extractBlock(erpTs, 'async function syncIntercompanyTxForMaklonPo(');
    assert.match(syncIcBlock, /icNumber/);
    assert.match(syncIcBlock, /targetDocType:\s*'sales_order'/);
    assert.match(salesFormTs, /Buat PO Jasa Maklon ke SHI/);
    assert.match(poFormTs, /intercompany_maklon/);
  });

  // T4: Multi-Trading (HCS vs BBA) — dinamis pakai ctx.companyId, tanpa hardcode TRD
  record('T4', 'Multi-Trading entity (HCS vs BBA) dinamis tanpa hardcode TRD', () => {
    const maklonBlock = extractBlock(erpTs, 'export async function createMaklonPoFromTradingSo(');
    assert.match(maklonBlock, /const tradingCompanyId = ctx\.companyId;/);
    assert.match(maklonBlock, /eq\(salesOrders\.companyId,\s*tradingCompanyId\)/);
    assert.match(maklonBlock, /buyerCompanyId:\s*tradingCompanyId/);
    assert.doesNotMatch(maklonBlock, /'TRD'/);
    const createPoBlock = extractBlock(erpTs, 'export async function createPurchaseOrder(');
    assert.match(createPoBlock, /ctx\?\.companyRole === 'trading'\s*\?\s*companyId/);
    assert.doesNotMatch(createPoBlock, /'TRD'/);
    // Verify HCS SO cannot be seen or acted on by BBA via companyId scope
    const workspaceBlock = extractBlock(erpTs, 'export async function getErpWorkspace(');
    assert.match(workspaceBlock, /inScope\(salesOrders\.companyId\)/);
    assert.match(poViewTs, /companyMap/);
  });

  // T5: SHI Visibility atas PO Maklon Masuk
  record('T5', 'SHI dapat melihat PO Jasa Maklon Masuk dari Trading (antrean + RLS)', () => {
    assert.match(sql004, /CREATE POLICY rls_po_select ON purchase_orders FOR SELECT[\s\S]*intercompany_target_company_id = ANY\(app_selected_company_ids\(\)\)/);
    assert.match(sql004, /CREATE POLICY rls_po_lines_select ON purchase_order_lines FOR SELECT[\s\S]*po\.intercompany_target_company_id = ANY\(app_selected_company_ids\(\)\)/);
    const workspaceBlock = extractBlock(erpTs, 'export async function getErpWorkspace(');
    assert.match(workspaceBlock, /inScope\(purchaseOrders\.intercompanyTargetCompanyId\)/);
    assert.match(poViewTs, /Buat SO SHI|Buka SO SHI/);
    assert.match(salesViewTs, /incomingMaklonPos|Buat SO Maklon SHI/);
  });

  // T6: SHI Convert PO Maklon -> Draft SO Jasa Maklon SHI
  record('T6', 'SHI konversi PO Maklon ke Draft SO Jasa Maklon SHI dengan relasi lengkap', () => {
    const convBlock = extractBlock(erpTs, 'export async function createShiSalesOrderFromIntercompanyPo(');
    assert.match(convBlock, /if \(ctx\.companyRole !== 'manufacturer_maklon'\)/);
    assert.match(convBlock, /if \(po\.state !== 'sent' && po\.state !== 'ordered'\)/);
    assert.match(convBlock, /companyId:\s*shiCompanyId/);
    assert.match(convBlock, /tradingCompanyId:\s*buyerCompany\.id/);
    assert.match(convBlock, /finalCustomerId:\s*sourceTradingSo\?\.clientId \?\? null/);
    assert.match(convBlock, /tradingPoRef:\s*po\.poNumber/);
    assert.match(convBlock, /customerOrderRef:/);
    assert.match(convBlock, /sourceIntercompanyPoId:\s*po\.id/);
    assert.match(convBlock, /soScope:\s*'shi_maklon_service'/);
    assert.match(convBlock, /planningStatus:\s*'not_started'/);
    assert.match(convBlock, /state:\s*'draft'/);
    assert.match(convBlock, /sourcePoLineId:\s*l\.id > 0 \? l\.id : null/);
    assert.match(convBlock, /targetDocType:\s*'sales_order'/);
    assert.match(convBlock, /status:\s*'so_draft'/);
  });

  // T7: Anti-duplikasi konversi PO -> SO SHI
  record('T7', 'Anti-duplikasi konversi PO Maklon -> SO Jasa Maklon SHI', () => {
    assert.match(sql004, /CREATE UNIQUE INDEX IF NOT EXISTS uniq_shi_so_per_intercompany_po\s+ON sales_orders \(company_id, source_intercompany_po_id\)\s+WHERE source_intercompany_po_id IS NOT NULL AND state <> 'cancelled'/);
    const convBlock = extractBlock(erpTs, 'export async function createShiSalesOrderFromIntercompanyPo(');
    assert.match(convBlock, /if \(existingShiSo\)/);
    assert.match(convBlock, /pgCode === '23505'/);
    assert.match(poFormTs, /linkedShiSo|Buka SO Maklon SHI/);
  });

  // T8: Security & Read-Only PO Maklon di SHI + Endpoint Company Role Enforcement
  await recordAsync('T8', 'Security & Read-Only PO Maklon di SHI serta role boundary endpoint', async () => {
    // 1. Check Express router has Step 3 routes mounted
    const app = createApiApp();
    const routerStack = (app as unknown as { _router?: { stack?: Array<{ route?: { path?: string; methods?: Record<string, boolean> } }> } })._router?.stack || [];
    const routes = routerStack
      .filter((layer) => layer.route?.path)
      .map((layer) => ({
        path: layer.route!.path!,
        methods: Object.keys(layer.route!.methods || {}),
      }));
    assert.ok(routes.some((r) => r.path === '/api/trading/sales-orders/:id/create-maklon-po' && r.methods.includes('post')));
    assert.ok(routes.some((r) => r.path === '/api/shi/intercompany-pos/:poId/create-sales-order' && r.methods.includes('post')));
    assert.ok(routes.some((r) => r.path === '/api/sales-orders/:id/confirm' && r.methods.includes('post')));
    assert.ok(routes.some((r) => r.path === '/api/manufacturing-orders/from-sales-order' && r.methods.includes('post')));

    // 2. Test SHI company context CANNOT call Trading-only route middleware
    const shiCo = makeCompany({ id: 1, code: 'SHI', companyRole: 'manufacturer_maklon' });
    const hcsCo = makeCompany({ id: 2, code: 'HCS', companyRole: 'trading' });
    const resShiCallingTrading = await runExpressMw(
      [
        requireCompanyContext({ allowedCompanyRoles: ['trading'] }),
        requireAnyPermission([
          { module: 'purchase', action: 'create_po' },
          { module: 'sales', action: 'confirm' },
        ]),
      ],
      {
        dbUser: makeUser(),
        activeCompany: shiCo,
        activeCompanyId: 1,
        allowedCompanyIds: [1, 2],
        allowedCompanies: [shiCo, hcsCo],
      }
    );
    assert.equal(resShiCallingTrading.status, 403);
    assert.equal((resShiCallingTrading.body as { code?: string })?.code, 'COMPANY_ROLE_MISMATCH');

    // 3. Test Trading company context CANNOT call SHI-only route middleware
    const resTradingCallingShi = await runExpressMw(
      [
        requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
        requirePermission('sales', 'create'),
      ],
      {
        dbUser: makeUser(),
        activeCompany: hcsCo,
        activeCompanyId: 2,
        allowedCompanyIds: [1, 2],
        allowedCompanies: [shiCo, hcsCo],
      }
    );
    assert.equal(resTradingCallingShi.status, 403);
    assert.equal((resTradingCallingShi.body as { code?: string })?.code, 'COMPANY_ROLE_MISMATCH');

    // 4. Test Trading company context CANNOT call /api/manufacturing-orders/from-sales-order
    const resTradingCallingMo = await runExpressMw(
      [
        requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
        requirePermission('manufacturing', 'create_mo'),
      ],
      {
        dbUser: makeUser(),
        activeCompany: hcsCo,
        activeCompanyId: 2,
        allowedCompanyIds: [1, 2],
        allowedCompanies: [shiCo, hcsCo],
      }
    );
    assert.equal(resTradingCallingMo.status, 403);
    assert.equal((resTradingCallingMo.body as { code?: string })?.code, 'COMPANY_ROLE_MISMATCH');

    // 5. Verify service-layer read-only locks & RLS write restrictions for SHI on Trading intercompany PO
    const updPoBlock = extractBlock(erpTs, 'export async function updatePurchaseOrder(');
    const updPoStateBlock = extractBlock(erpTs, 'export async function updatePurchaseOrderState(');
    const rcvPoBlock = extractBlock(erpTs, 'export async function receivePurchaseOrder(');
    assert.match(updPoBlock, /existing\.poScope === 'intercompany_maklon'[\s\S]*ctx\?\.companyRole === 'manufacturer_maklon'/);
    assert.match(updPoStateBlock, /existing\.poScope === 'intercompany_maklon'[\s\S]*ctx\?\.companyRole === 'manufacturer_maklon'/);
    assert.match(rcvPoBlock, /if \(po\.poScope === 'intercompany_maklon'\)/);
    assert.match(sql004, /CREATE POLICY rls_po_lines_update ON purchase_order_lines[\s\S]*po\.buyer_company_id = app_active_company_id\(\)/);
    assert.doesNotMatch(
      sql004.slice(sql004.indexOf('CREATE POLICY rls_po_lines_update')),
      /intercompany_target_company_id = app_active_company_id/
    );
  });

  // T9: Confirm SO SHI -> state confirmed & planningStatus ready_for_mo (tanpa auto-MO) + from-sales-order compatibility
  record('T9', 'Confirm SO SHI -> ready_for_mo tanpa auto-MO, lalu compatible dengan from-sales-order', () => {
    const confirmBlock = extractBlock(erpTs, 'export async function confirmSalesOrder(');
    assert.match(confirmBlock, /planningStatus:\s*nextPlanningStatus/);
    assert.match(confirmBlock, /'ready_for_mo'/);
    assert.match(confirmBlock, /status:\s*'so_confirmed'/);
    const mtoBlock = extractBlock(erpTs, 'export async function confirmSalesOrderAndTriggerMto(');
    assert.match(mtoBlock, /if \(so\.state !== 'draft' && so\.state !== 'confirmed'\)/);
    assert.match(mtoBlock, /planningStatus:\s*'mo_created'/);
    assert.match(mtoBlock, /existingMo/);
  });

  // T10: Audit Trail & Idempotent Non-Destructive Migration 004
  record('T10', 'Audit trail Step 3 & validasi SQL migration 004 idempotent/non-destruktif', () => {
    assert.match(erpTs, /action:\s*'confirm_sales_order'/);
    assert.match(erpTs, /action:\s*'create_maklon_po_from_so'/);
    assert.match(erpTs, /action:\s*'create_shi_so_from_maklon_po'/);
    assert.match(erpTs, /action:\s*requestedScope === 'intercompany_maklon' \? 'create_maklon_po' : 'create_po'/);

    // SQL Migration 004 checks
    assert.match(sql004, /^[\s\S]*BEGIN;[\s\S]*COMMIT;\s*$/);
    assert.doesNotMatch(sql004, /\b(DROP\s+TABLE|TRUNCATE|DELETE\s+FROM)\b/i);
    assert.match(sql004, /CREATE TABLE IF NOT EXISTS purchase_order_lines/i);
    assert.match(sql004, /ADD COLUMN IF NOT EXISTS so_scope/i);
    assert.match(sql004, /ADD COLUMN IF NOT EXISTS planning_status/i);
    assert.match(sql004, /ADD COLUMN IF NOT EXISTS source_po_line_id/i);
    assert.match(sql004, /ADD COLUMN IF NOT EXISTS source_sales_order_id/i);
    assert.match(sql004, /ADD COLUMN IF NOT EXISTS vendor_ref/i);
    assert.match(sql004, /ADD COLUMN IF NOT EXISTS notes/i);
    assert.match(sql004, /AND NOT EXISTS \(\s*SELECT 1 FROM purchase_order_lines pol WHERE pol\.purchase_order_id = po\.id\s*\)/i);
    assert.match(schemaTs, /purchaseOrderLines = pgTable\('purchase_order_lines'/);
    assert.match(schemaTs, /soScope:\s*text\('so_scope'\)/);
    assert.match(schemaTs, /planningStatus:\s*text\('planning_status'\)/);
  });

  console.log('\n=== STEP 3 VERIFICATION RESULTS (T1 - T10) ===');
  for (const r of results) {
    console.log(`[${r.status}] ${r.id} - ${r.name}: ${r.detail}`);
  }
  const failed = results.filter((r) => r.status === 'FAIL');
  console.log(`\nSummary: ${results.length - failed.length}/${results.length} PASSED`);
  if (failed.length > 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
