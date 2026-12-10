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

function readText(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

function extractBlock(content: string, marker: string, maxLen = 40000): string {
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
    role: 'ppic_shi',
    department: 'PPIC & Produksi',
    allowedModules: ['sales', 'purchase', 'inventory', 'manufacturing', 'invoicing'],
    allowedActions: {
      sales: ['view', 'create', 'edit', 'confirm'],
      purchase: ['view', 'create_po', 'create_pr', 'consolidate_pr', 'approve_pr'],
      inventory: ['view', 'pick_component', 'receive'],
      manufacturing: ['view', 'create_mo', 'produce', 'cancel_mo'],
      invoicing: ['view', 'create_draft', 'post_invoice'],
    },
    approvalLevel: 1,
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
    displayName: 'Tester ERP',
    companyName: 'PT Sentra Herbal Internasional',
    role: 'ppic_shi',
    department: 'PPIC & Produksi',
    allowedModules: ['sales', 'purchase', 'inventory', 'manufacturing', 'invoicing'],
    approvalStatus: 'approved',
    workspaceOwnerId: 1,
    activeCompanyId: 1,
    sessionActiveCompanyId: 1,
    ...overrides,
  };
}

async function main() {
  const sql006 = readText('src/db/migrations/006_tahap1_so_mo_procurement.sql');
  const schemaTs = readText('src/db/schema.ts');
  const bootstrapTs = readText('src/db/bootstrap.ts');
  const erpTs = readText('src/db/erp.ts');
  const createAppTs = readText('src/server/createApp.ts');
  const mfgViewTs = readText('src/components/odoo/OdooManufacturingView.tsx');
  const poFormTs = readText('src/components/odoo/OdooPurchaseFormSheet.tsx');
  const poViewTs = readText('src/components/odoo/OdooPurchaseView.tsx');
  const accViewTs = readText('src/components/odoo/OdooAccountingView.tsx');
  const salesFormTs = readText('src/components/odoo/OdooSalesFormSheet.tsx');

  // T1.1: Migration 006 Idempotent & Non-Destructive + Schema/Bootstrap Sync
  record('T1.1', 'Migration 006 idempotent/non-destruktif, unique index anti-duplikasi & schema sync', () => {
    assert.match(sql006, /^[\s\S]*BEGIN;[\s\S]*COMMIT;\s*$/);
    assert.doesNotMatch(sql006, /\b(DROP\s+TABLE|TRUNCATE|DELETE\s+FROM)\b/i);
    assert.match(sql006, /ADD COLUMN IF NOT EXISTS auto_created_from_so BOOLEAN NOT NULL DEFAULT FALSE/i);
    assert.match(sql006, /CREATE UNIQUE INDEX IF NOT EXISTS uniq_auto_draft_mo_per_so_line/i);
    assert.match(sql006, /ALTER TABLE purchase_requests[\s\S]*ADD COLUMN IF NOT EXISTS buyer_company_id/i);
    assert.match(sql006, /ALTER TABLE purchase_requests[\s\S]*ADD COLUMN IF NOT EXISTS physical_company_id/i);
    assert.match(sql006, /ALTER TABLE purchase_orders[\s\S]*ADD COLUMN IF NOT EXISTS delivery_warehouse_id/i);
    assert.match(sql006, /ALTER TABLE purchase_orders[\s\S]*ADD COLUMN IF NOT EXISTS delivery_location_code/i);
    assert.match(sql006, /ALTER TABLE purchase_orders[\s\S]*ADD COLUMN IF NOT EXISTS shipping_address/i);
    assert.match(sql006, /ALTER TABLE invoices[\s\S]*ADD COLUMN IF NOT EXISTS buyer_company_id/i);
    assert.match(sql006, /ALTER TABLE invoices[\s\S]*ADD COLUMN IF NOT EXISTS physical_company_id/i);
    assert.match(sql006, /ALTER TABLE invoices[\s\S]*ADD COLUMN IF NOT EXISTS shipping_address/i);
    assert.match(sql006, /CREATE POLICY rls_pr_select ON purchase_requests/i);
    assert.match(sql006, /CREATE POLICY rls_pr_write ON purchase_requests/i);
    assert.match(sql006, /CREATE POLICY rls_company_sequences_write ON company_sequences/i);

    assert.match(schemaTs, /autoCreatedFromSo:\s*boolean\('auto_created_from_so'\)/);
    assert.match(schemaTs, /buyerCompanyId:\s*integer\('buyer_company_id'\)/);
    assert.match(schemaTs, /deliveryLocationCode:\s*text\('delivery_location_code'\)/);
    assert.match(schemaTs, /shippingAddress:\s*text\('shipping_address'\)/);
    assert.match(bootstrapTs, /readMigrationSqlFile\('006_tahap1_so_mo_procurement\.sql'\)/);
    assert.match(bootstrapTs, /hasMissingTahap1/);
  });

  // T1.2: Confirm SO SHI -> Auto Draft MO (Anti-Duplikasi) & Trading SO tetap 0 MO
  record('T1.2', 'Confirm SO SHI otomatis buat Draft MO anti-duplikasi & Trading SO tidak buat MO', () => {
    const confirmBlock = extractBlock(erpTs, 'export async function confirmSalesOrder(');
    assert.match(confirmBlock, /so\.soScope !== 'trading_customer_so' && ctx\?\.companyRole !== 'trading'/);
    assert.match(confirmBlock, /await ensureAutoDraftMosForShiSo\(/);
    assert.match(confirmBlock, /planningStatus:\s*autoDraft\.salesOrder\.planningStatus/);
    // Verify Trading SO confirm never calls MO insert directly
    assert.doesNotMatch(confirmBlock, /insert\(manufacturingOrders\)/);

    const autoDraftBlock = extractBlock(erpTs, 'async function ensureAutoDraftMosForShiSo(');
    assert.match(autoDraftBlock, /stage:\s*'draft'/);
    assert.match(autoDraftBlock, /autoCreatedFromSo:\s*true/);
    assert.match(autoDraftBlock, /hasAutoDraftForLine/);
    assert.match(autoDraftBlock, /tx\.transaction\(async \(sp\)/);
    assert.match(autoDraftBlock, /pgCode === '23505'/);
    assert.match(autoDraftBlock, /action:\s*'auto_draft_mo_from_so'/);
    assert.doesNotMatch(autoDraftBlock, /insert\(purchaseOrders\)/);

    assert.match(salesFormTs, /Draft PPIC/);
  });

  // T1.3: PPIC Can Schedule Draft MO Even With Material Shortage
  await recordAsync('T1.3', 'PPIC dapat menjadwalkan & konfirmasi Draft MO meski bahan kurang', async () => {
    const schedBlock = extractBlock(erpTs, 'export async function scheduleManufacturingOrder(');
    assert.match(schedBlock, /if \(ctx\.companyRole === 'trading'\)/);
    assert.match(schedBlock, /if \(mo\.stage !== 'draft' && mo\.stage !== 'material_check'\)/);
    assert.match(schedBlock, /const nextStage =\s*input\.confirmSchedule && mo\.stage === 'draft' \? 'material_check' : mo\.stage/);
    assert.doesNotMatch(schedBlock, /shortage/i); // Does not block on material shortage!
    assert.match(schedBlock, /action:\s*'schedule_mo'/);

    const advBlock = extractBlock(erpTs, 'export async function advanceManufacturingStage(');
    assert.match(advBlock, /if \(mo\.stage === 'draft' && nextStage !== 'material_check' && nextStage !== 'draft'\)/);

    const cancelBlock = extractBlock(erpTs, 'export async function cancelManufacturingOrder(');
    assert.match(cancelBlock, /if \(mo\.stage !== 'draft' && mo\.stage !== 'material_check'\)/);

    // Express route & RBAC middleware check
    const app = createApiApp();
    const routerStack = (app as unknown as { _router?: { stack?: Array<{ route?: { path?: string; methods?: Record<string, boolean> } }> } })._router?.stack || [];
    const routes = routerStack
      .filter((layer) => layer.route?.path)
      .map((layer) => ({
        path: layer.route!.path!,
        methods: Object.keys(layer.route!.methods || {}),
      }));
    assert.ok(routes.some((r) => r.path === '/api/manufacturing-orders/:id/schedule' && r.methods.includes('patch')));

    const shiCo = makeCompany({ id: 1, companyRole: 'manufacturer_maklon' });
    const trdCo = makeCompany({ id: 2, code: 'TRD', companyRole: 'trading' });
    const resTradingBlocked = await runExpressMw(
      [
        requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
        requireAnyPermission([
          { module: 'manufacturing', action: 'create_mo' },
          { module: 'manufacturing', action: 'produce' },
        ]),
      ],
      { dbUser: makeUser(), activeCompany: trdCo, activeCompanyId: 2, allowedCompanyIds: [1, 2], allowedCompanies: [shiCo, trdCo] }
    );
    assert.equal(resTradingBlocked.status, 403);
    assert.equal((resTradingBlocked.body as { code?: string })?.code, 'COMPANY_ROLE_MISMATCH');

    const resPpicAllowed = await runExpressMw(
      [
        requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
        requireAnyPermission([
          { module: 'manufacturing', action: 'create_mo' },
          { module: 'manufacturing', action: 'produce' },
        ]),
      ],
      { dbUser: makeUser(), activeCompany: shiCo, activeCompanyId: 1, allowedCompanyIds: [1, 2], allowedCompanies: [shiCo, trdCo] }
    );
    assert.equal(resPpicAllowed.nextCalled, true);

    assert.match(mfgViewTs, /Draft \(PPIC\)/);
    assert.match(mfgViewTs, /Penjadwalan Produksi PPIC/);
    assert.match(mfgViewTs, /Konfirmasi Jadwal PPIC → Cek Bahan/);
  });

  // T1.4: Shortage PR sets buyerCompanyId & tradingOwnerId = Trading, physicalCompanyId = SHI
  record('T1.4', 'Shortage PR menetapkan buyerCompanyId & owner = Trading serta physicalCompanyId = SHI', () => {
    const autoDraftBlock = extractBlock(erpTs, 'async function ensureAutoDraftMosForShiSo(');
    assert.match(autoDraftBlock, /tradingOwnerId:\s*tradingBuyerId/);
    assert.match(autoDraftBlock, /buyerCompanyId:\s*tradingBuyerId/);
    assert.match(autoDraftBlock, /physicalCompanyId:\s*shiCompanyId/);
    assert.match(autoDraftBlock, /approvalStatus:\s*'pending_approval'/);

    const createMoBlock = extractBlock(erpTs, 'export async function createManufacturingOrdersFromSalesOrder(');
    assert.match(createMoBlock, /tradingOwnerId:\s*tradingBuyerId/);
    assert.match(createMoBlock, /buyerCompanyId:\s*tradingBuyerId/);
    assert.match(createMoBlock, /physicalCompanyId:\s*shiCompanyId/);

    assert.match(createAppTs, /app\.get\(\s*'\/api\/purchase-requests'[\s\S]*purchaseRequests\.buyerCompanyId/);
  });

  // T1.5: Convert Approved PR -> PO atas nama Trading, Ship-To Gudang PT SHI (WH-SHI/RM)
  await recordAsync('T1.5', 'Konversi PR Approved -> PO atas nama Trading & kirim fisik ke Gudang PT SHI', async () => {
    const createPoBlock = extractBlock(erpTs, 'export async function createPurchaseOrder(');
    assert.match(createPoBlock, /if \(pr\.approvalStatus === 'converted_to_po' \|\| pr\.convertedPoId\)/);
    assert.match(createPoBlock, /if \(pr\.approvalStatus !== 'approved'\)/);
    assert.match(createPoBlock, /if \(prBuyerIds\.size > 1\)/);
    assert.match(createPoBlock, /normalizedPrIds\.length > 0\s*\?\s*'trading_procurement'/);
    assert.match(createPoBlock, /companyId:\s*buyerCompanyId/);
    assert.match(createPoBlock, /buyerCompanyId,/);
    assert.match(createPoBlock, /ownerCompanyId:\s*buyerCompanyId/);
    assert.match(createPoBlock, /physicalCompanyId,/);
    assert.match(createPoBlock, /deliveryWarehouseId,/);
    assert.match(createPoBlock, /deliveryLocationCode,/);
    assert.match(createPoBlock, /shippingAddress,/);
    assert.match(createPoBlock, /approvalStatus:\s*'converted_to_po'/);
    assert.match(createPoBlock, /convertedPoId:\s*created\.id/);

    const convertPrBlock = extractBlock(erpTs, 'export async function convertPurchaseRequestsToPo(');
    assert.match(convertPrBlock, /poScope:\s*'trading_procurement'/);
    assert.match(convertPrBlock, /sourcePrIds:\s*prIds/);

    // Check route mounted
    const app = createApiApp();
    const routerStack = (app as unknown as { _router?: { stack?: Array<{ route?: { path?: string; methods?: Record<string, boolean> } }> } })._router?.stack || [];
    const routes = routerStack
      .filter((layer) => layer.route?.path)
      .map((layer) => ({
        path: layer.route!.path!,
        methods: Object.keys(layer.route!.methods || {}),
      }));
    assert.ok(routes.some((r) => r.path === '/api/purchase-requests/convert-to-po' && r.methods.includes('post')));

    assert.match(poViewTs, /Gabung &amp; Konversi/);
    assert.match(poViewTs, /Buat RFQ \/ PO Trading/);
    assert.match(poFormTs, /Pembeli Resmi \(Legal Buyer\)/);
    assert.match(poFormTs, /WH-SHI\/RM/);
  });

  // T1.6: Vendor Bill atas nama Trading (Ship-To Gudang SHI) + Anti-Duplicate + RBAC
  await recordAsync('T1.6', 'Vendor Bill atas nama Trading (Ship-To Gudang SHI), anti-duplikasi & RBAC', async () => {
    const billBlock = extractBlock(erpTs, 'export async function createVendorBillFromPurchaseOrder(');
    assert.match(billBlock, /if \(ctx\.companyRole !== 'trading'\)/);
    assert.match(billBlock, /if \(po\.poScope === 'intercompany_maklon'\)/);
    assert.match(billBlock, /if \(po\.state !== 'ordered' && po\.state !== 'received'\)/);
    assert.match(billBlock, /if \(existingBill\)/);
    assert.match(billBlock, /getNextCompanySequence\(tx,\s*billCompanyId,\s*'BILL'\)/);
    assert.match(billBlock, /buyerCompanyId:\s*billCompanyId/);
    assert.match(billBlock, /physicalCompanyId:\s*po\.physicalCompanyId \?\? null/);
    assert.match(billBlock, /shippingAddress:\s*shipToAddress/);
    assert.match(billBlock, /invoiceScope:\s*'trading_vendor_bill'/);

    const app = createApiApp();
    const routerStack = (app as unknown as { _router?: { stack?: Array<{ route?: { path?: string; methods?: Record<string, boolean> } }> } })._router?.stack || [];
    const routes = routerStack
      .filter((layer) => layer.route?.path)
      .map((layer) => ({
        path: layer.route!.path!,
        methods: Object.keys(layer.route!.methods || {}),
      }));
    assert.ok(routes.some((r) => r.path === '/api/purchase-orders/:id/create-bill' && r.methods.includes('post')));

    const shiCo = makeCompany({ id: 1, companyRole: 'manufacturer_maklon', isDefault: true });
    const trdCo = makeCompany({
      id: 2,
      code: 'TRD',
      companyRole: 'trading',
      isDefault: false,
      canCrossCompanyFinance: false,
      allowedActions: { invoicing: ['view', 'create_draft', 'post_invoice'] },
    });
    const resShiBlocked = await runExpressMw(
      [
        requireCompanyContext({ allowedCompanyRoles: ['trading'] }),
        requirePermission('invoicing', 'create_draft', 0, { requireCrossCompanyFinanceIfHomeShi: true }),
      ],
      { dbUser: makeUser(), activeCompany: shiCo, activeCompanyId: 1, allowedCompanyIds: [1, 2], allowedCompanies: [shiCo, trdCo] }
    );
    assert.equal(resShiBlocked.status, 403);

    const resCrossFinDenied = await runExpressMw(
      [
        requireCompanyContext({ allowedCompanyRoles: ['trading'] }),
        requirePermission('invoicing', 'create_draft', 0, { requireCrossCompanyFinanceIfHomeShi: true }),
      ],
      { dbUser: makeUser(), activeCompany: trdCo, activeCompanyId: 2, allowedCompanyIds: [1, 2], allowedCompanies: [shiCo, trdCo] }
    );
    assert.equal(resCrossFinDenied.status, 403);

    const trdCrossFinAllowed = makeCompany({
      id: 2,
      code: 'TRD',
      companyRole: 'trading',
      isDefault: false,
      canCrossCompanyFinance: true,
      allowedActions: { invoicing: ['view', 'create_draft', 'post_invoice'] },
    });
    const resCrossFinOk = await runExpressMw(
      [
        requireCompanyContext({ allowedCompanyRoles: ['trading'] }),
        requirePermission('invoicing', 'create_draft', 0, { requireCrossCompanyFinanceIfHomeShi: true }),
      ],
      { dbUser: makeUser(), activeCompany: trdCrossFinAllowed, activeCompanyId: 2, allowedCompanyIds: [1, 2], allowedCompanies: [shiCo, trdCrossFinAllowed] }
    );
    assert.equal(resCrossFinOk.nextCalled, true);

    assert.match(poFormTs, /Buat Vendor Bill \(Trading\)/);
    assert.match(accViewTs, /Buat Vendor Bill/);
    assert.match(accViewTs, /Tujuan Ship-To/);
  });

  // T1.7: Scope Boundary — Goods Receipt / QC Incoming / Reject / Retur Vendor Untouched
  record('T1.7', 'Batas ruang lingkup: alur Goods Receipt, QC Incoming, Reject & Retur Vendor tidak disentuh', () => {
    const rcvPoBlock = extractBlock(erpTs, 'export async function receivePurchaseOrder(');
    assert.doesNotMatch(rcvPoBlock, /WH-SHI\/Quarantine|qc_pending_incoming|vendor_return/i);
  });

  console.log('\n=== TAHAP 1 VERIFICATION RESULTS (T1.1 - T1.7) ===');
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
