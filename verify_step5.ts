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

function extractBlock(content: string, marker: string, maxLen = 45000): string {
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
    role: 'warehouse_shi',
    department: 'Gudang & Logistik',
    allowedModules: ['inventory', 'manufacturing'],
    allowedActions: {
      inventory: ['view', 'receive', 'qc_quarantine_move', 'validate_do'],
      manufacturing: ['view', 'produce'],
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
    uid: 'test-uid-step5',
    email: 'tester@sentraherbal.co.id',
    displayName: 'Tester Step 5',
    companyName: 'PT Sentra Herbal Internasional',
    role: 'warehouse_shi',
    department: 'Gudang & Logistik',
    allowedModules: ['inventory', 'manufacturing'],
    approvalStatus: 'approved',
    workspaceOwnerId: 1,
    activeCompanyId: 1,
    sessionActiveCompanyId: 1,
    ...overrides,
  };
}

async function main() {
  const sql007 = readText('src/db/migrations/007_step5_gr_qc_reject_return.sql');
  const schemaTs = readText('src/db/schema.ts');
  const bootstrapTs = readText('src/db/bootstrap.ts');
  const companiesTs = readText('src/db/companies.ts');
  const erpTs = readText('src/db/erp.ts');
  const createAppTs = readText('src/server/createApp.ts');
  const formatTs = readText('src/lib/format.ts');
  const typesTs = readText('src/types/erp.ts');
  const whViewTs = readText('src/components/odoo/OdooWarehouseQuarantineRejectView.tsx');
  const invViewTs = readText('src/components/odoo/OdooInventoryView.tsx');
  const qcViewTs = readText('src/components/odoo/OdooQualityView.tsx');
  const poViewTs = readText('src/components/odoo/OdooPurchaseView.tsx');
  const appTs = readText('src/App.tsx');

  const app = createApiApp();
  const routerStack =
    (
      app as unknown as {
        _router?: { stack?: Array<{ route?: { path?: string; methods?: Record<string, boolean> } }> };
      }
    )._router?.stack || [];
  const routes = routerStack
    .filter((layer) => layer.route?.path)
    .map((layer) => ({
      path: layer.route!.path!,
      methods: Object.keys(layer.route!.methods || {}),
    }));

  // T1: Migration 007 + Goods Receipt (parsial/multi-GR) masuk WH-SHI/Quarantine, belum available, tidak auto-bill / auto-MO recalc
  record('T1', 'Migration 007 non-destruktif & Goods Receipt (parsial/multi-GR) masuk WH-SHI/Quarantine', () => {
    assert.match(sql007, /^[\s\S]*BEGIN;[\s\S]*COMMIT;\s*$/);
    assert.doesNotMatch(sql007, /\b(DROP\s+TABLE|TRUNCATE|DELETE\s+FROM)\b/i);
    assert.match(sql007, /'WH-SHI\/Reject'/);
    assert.match(sql007, /\('GR'\),\s*\('QC'\),\s*\('SORT'\),\s*\('REJ'\),\s*\('RET'\)/);
    assert.match(sql007, /CREATE TABLE IF NOT EXISTS goods_receipts/i);
    assert.match(sql007, /CREATE TABLE IF NOT EXISTS goods_receipt_lines/i);
    assert.match(sql007, /CREATE TABLE IF NOT EXISTS qc_sorting_records/i);
    assert.match(sql007, /CREATE TABLE IF NOT EXISTS reject_records/i);
    assert.match(sql007, /CREATE TABLE IF NOT EXISTS vendor_returns/i);
    assert.match(sql007, /CREATE TABLE IF NOT EXISTS vendor_return_lines/i);

    assert.match(schemaTs, /goodsReceipts\s*=\s*pgTable\('goods_receipts'/);
    assert.match(schemaTs, /goodsReceiptLines\s*=\s*pgTable\('goods_receipt_lines'/);
    assert.match(schemaTs, /qcSortingRecords\s*=\s*pgTable\('qc_sorting_records'/);
    assert.match(schemaTs, /rejectRecords\s*=\s*pgTable\('reject_records'/);
    assert.match(schemaTs, /vendorReturns\s*=\s*pgTable\('vendor_returns'/);
    assert.match(schemaTs, /vendorReturnLines\s*=\s*pgTable\('vendor_return_lines'/);
    assert.match(bootstrapTs, /readMigrationSqlFile\('007_step5_gr_qc_reject_return\.sql'\)/);
    assert.match(companiesTs, /manage_return/);

    const grBlock = extractBlock(erpTs, 'export async function createGoodsReceipt(');
    assert.match(grBlock, /prevGrLines/);
    assert.match(grBlock, /qtyRec > remaining \+ 0\.001/);
    assert.match(grBlock, /locationCode:\s*'WH-SHI\/Quarantine'/);
    assert.match(grBlock, /stockStatus:\s*'quarantine'/);
    assert.match(grBlock, /qcStatus:\s*'pending'/);
    assert.match(grBlock, /warehouseLocation:\s*'WH-SHI\/Quarantine'/);
    assert.match(grBlock, /isFullyReceived\s*\?\s*await tx\s*\.update\(purchaseOrders\)/);
    // T1 guarantees GR never makes stock available, never recalculates MO, and never auto-creates Vendor Bill
    assert.doesNotMatch(grBlock, /stockStatus:\s*'available'/);
    assert.doesNotMatch(grBlock, /recalculateWaitingMosForProduct/);
    assert.doesNotMatch(grBlock, /insert\(invoices\)/);

    assert.ok(routes.some((r) => r.path === '/api/goods-receipts' && r.methods.includes('post')));
  });

  // T2: Form QC Incoming dibuat dari GR & anti-duplikasi
  record('T2', 'Gudang membuat Form QC Incoming dari GR & anti-duplikasi', () => {
    const qcCreateBlock = extractBlock(erpTs, 'export async function createQcIncomingFromGoodsReceipt(');
    assert.match(qcCreateBlock, /existingLineIds/);
    assert.match(qcCreateBlock, /qcStage:\s*'incoming'/);
    assert.match(qcCreateBlock, /workflowStatus:\s*'pending'/);
    assert.match(qcCreateBlock, /decisionLocked:\s*false/);
    assert.match(qcCreateBlock, /if \(created\.length === 0\)/);
    assert.match(qcCreateBlock, /status:\s*'qc_pending'/);
    assert.doesNotMatch(qcCreateBlock, /insert\(stockLots\)|update\(stockLots\)/);

    assert.ok(routes.some((r) => r.path === '/api/goods-receipts/:id/create-qc' && r.methods.includes('post')));
  });

  // T3: Keputusan QC Lulus 100% -> decisionLocked = true, stok masih di Karantina sampai Validasi Gudang
  record('T3', 'Keputusan QC Lulus 100% mengunci keputusan & stok tetap di Karantina sebelum Validasi Gudang', () => {
    const decideBlock = extractBlock(erpTs, 'export async function decideQcIncoming(');
    assert.match(decideBlock, /if \(decision === 'passed_full'\)/);
    assert.match(decideBlock, /qtyPassed = qtyInspected;\s*qtyRejected = 0;/);
    assert.match(decideBlock, /workflowStatus:\s*'finalized'/);
    assert.match(decideBlock, /decisionLocked:\s*true/);
    assert.match(decideBlock, /if \(qc\.decisionLocked \|\| qc\.workflowStatus === 'finalized' \|\| qc\.workflowStatus === 'stock_validated'\)/);
    assert.doesNotMatch(decideBlock, /update\(stockLots\)|insert\(stockLots\)|insert\(stockMoves\)/);

    assert.ok(routes.some((r) => r.path === '/api/qc-inspections/:id/decide' && r.methods.includes('post')));
  });

  // T4: Keputusan QC Lulus Sebagian -> validasi qtyPassed + qtyRejected === qtyInspected & pemecahan lot RM vs Reject
  record('T4', 'Keputusan QC Lulus Sebagian memvalidasi qty split & Validasi Gudang memecah ke RM + Reject', () => {
    const decideBlock = extractBlock(erpTs, 'export async function decideQcIncoming(');
    assert.match(decideBlock, /qtyPassed <= 0 \|\| qtyRejected <= 0/);
    assert.match(decideBlock, /Math\.abs\(qtyPassed \+ qtyRejected - qtyInspected\) > 0\.01/);

    const validateBlock = extractBlock(erpTs, 'export async function validateQcIncomingStockMove(');
    assert.match(validateBlock, /warehouseLocation:\s*'WH-SHI\/RM'/);
    assert.match(validateBlock, /stockStatus:\s*'available'/);
    assert.match(validateBlock, /\$\{quarantineLot\.lotNumber\}-REJ/);
    assert.match(validateBlock, /warehouseLocation:\s*'WH-SHI\/Reject'/);
    assert.match(validateBlock, /stockStatus:\s*'rejected'/);
    assert.match(validateBlock, /rejectSource:\s*'incoming'/);
    assert.match(validateBlock, /insert\(rejectRecords\)/);
    assert.match(validateBlock, /insert\(vendorReturns\)/);
  });

  // T5: Keputusan QC Lulus Bersyarat -> Alur Sortir Gudang -> Konfirmasi QC -> Validasi Gudang
  record('T5', 'Keputusan QC Lulus Bersyarat -> Sortir Gudang (OK + NG = qtyToSort) -> Konfirmasi QC', () => {
    const decideBlock = extractBlock(erpTs, 'export async function decideQcIncoming(');
    assert.match(decideBlock, /if \(decision === 'conditional_sort'\)/);
    assert.match(decideBlock, /insert\(qcSortingRecords\)/);
    assert.match(decideBlock, /workflowStatus:\s*'sorting_requested'/);
    assert.match(decideBlock, /decisionLocked:\s*false/);

    const submitSortBlock = extractBlock(erpTs, 'export async function submitWarehouseSorting(');
    assert.match(submitSortBlock, /if \(sortRec\.status !== 'requested'\)/);
    assert.match(submitSortBlock, /if \(qtyOk < 0 \|\| qtyNg < 0\)/);
    assert.match(submitSortBlock, /Math\.abs\(qtyOk \+ qtyNg - qtyToSort\) > 0\.01/);
    assert.match(submitSortBlock, /status:\s*'sorted_by_warehouse'/);
    assert.match(submitSortBlock, /workflowStatus:\s*'sorted_by_warehouse'/);

    const confirmSortBlock = extractBlock(erpTs, 'export async function confirmQcSorting(');
    assert.match(confirmSortBlock, /if \(sortRec\.status !== 'sorted_by_warehouse'\)/);
    assert.match(confirmSortBlock, /status:\s*'qc_confirmed'/);
    assert.match(confirmSortBlock, /workflowStatus:\s*'finalized'/);
    assert.match(confirmSortBlock, /decisionLocked:\s*true/);

    assert.ok(routes.some((r) => r.path === '/api/qc-sorting/:id/submit-warehouse' && r.methods.includes('post')));
    assert.ok(routes.some((r) => r.path === '/api/qc-sorting/:id/confirm-qc' && r.methods.includes('post')));
  });

  // T6: Keputusan QC Reject 100% -> Validasi Gudang -> WH-SHI/Reject + Vendor Return waiting_purchasing (tanpa MO recalc)
  record('T6', 'Keputusan QC Reject 100% -> WH-SHI/Reject (incoming) & otomatis membuat Retur Vendor waiting_purchasing', () => {
    const decideBlock = extractBlock(erpTs, 'export async function decideQcIncoming(');
    assert.match(decideBlock, /else if \(decision === 'rejected_full'\)/);
    assert.match(decideBlock, /qtyPassed = 0;\s*qtyRejected = qtyInspected;/);

    const validateBlock = extractBlock(erpTs, 'export async function validateQcIncomingStockMove(');
    assert.match(validateBlock, /else if \(qtyPassed === 0 && qtyRejected > 0\)/);
    assert.match(validateBlock, /status:\s*'open_for_return'/);
    assert.match(validateBlock, /status:\s*'waiting_purchasing'/);
    assert.match(validateBlock, /if \(qtyPassed > 0\)\s*\{\s*await recalculateWaitingMosForProduct\(/);
  });

  // T7: Pemisahan wewenang ketat QC vs Gudang (backend, RBAC middleware & UI)
  await recordAsync('T7', 'Pemisahan wewenang ketat: QC putuskan mutu, Gudang validasi perpindahan stok', async () => {
    const decideBlock = extractBlock(erpTs, 'export async function decideQcIncoming(');
    const confirmSortBlock = extractBlock(erpTs, 'export async function confirmQcSorting(');
    assert.doesNotMatch(decideBlock, /stockLots|stockMoves|recalculateWaitingMosForProduct/);
    assert.doesNotMatch(confirmSortBlock, /stockLots|stockMoves|recalculateWaitingMosForProduct/);

    const validateBlock = extractBlock(erpTs, 'export async function validateQcIncomingStockMove(');
    assert.match(validateBlock, /if \(qc\.workflowStatus === 'stock_validated'\)/);
    assert.match(validateBlock, /if \(qc\.workflowStatus !== 'finalized'\)/);
    assert.doesNotMatch(validateBlock, /\.update\(qcInspections\)[\s\S]*?\.set\(\{[^}]*\b(qtyPassed|qtyRejected)\b/);

    // Warehouse user without quality.decide is 403 on QC decision
    const shiWarehouseCo = makeCompany({
      id: 1,
      role: 'warehouse_shi',
      allowedModules: ['inventory'],
      allowedActions: { inventory: ['view', 'receive', 'qc_quarantine_move'] },
    });
    const resWhOnQc = await runExpressMw(
      [
        requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
        requirePermission('quality', 'decide'),
      ],
      { dbUser: makeUser(), activeCompany: shiWarehouseCo, activeCompanyId: 1, allowedCompanyIds: [1], allowedCompanies: [shiWarehouseCo] }
    );
    assert.equal(resWhOnQc.status, 403);

    // QC user without inventory permissions is 403 on validate-stock & validate-pickup
    const shiQcCo = makeCompany({
      id: 1,
      role: 'qc_shi',
      allowedModules: ['quality'],
      allowedActions: { quality: ['view', 'inspect_incoming', 'decide'] },
    });
    const resQcOnStock = await runExpressMw(
      [
        requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
        requireAnyPermission([
          { module: 'inventory', action: 'qc_quarantine_move' },
          { module: 'inventory', action: 'receive' },
        ]),
      ],
      { dbUser: makeUser({ role: 'qc_shi' }), activeCompany: shiQcCo, activeCompanyId: 1, allowedCompanyIds: [1], allowedCompanies: [shiQcCo] }
    );
    assert.equal(resQcOnStock.status, 403);

    // UI verification: OdooQualityView must NOT have stock validation calls
    assert.doesNotMatch(qcViewTs, /validate-stock|onValidateQcStockMove|Validasi Pindah Stok/);
    assert.match(whViewTs, /Validasi Pindah Stok/);
  });

  // T8: Trigger recalculateWaitingMosForProduct hanya sesudah Gudang validasi stok Lulus ke WH-SHI/RM
  record('T8', 'Recalculate kesiapan MO berjalan hanya sesudah Gudang memvalidasi stok Lulus ke WH-SHI/RM', () => {
    const grBlock = extractBlock(erpTs, 'export async function createGoodsReceipt(');
    const qcCreateBlock = extractBlock(erpTs, 'export async function createQcIncomingFromGoodsReceipt(');
    const decideBlock = extractBlock(erpTs, 'export async function decideQcIncoming(');
    const submitSortBlock = extractBlock(erpTs, 'export async function submitWarehouseSorting(');
    const confirmSortBlock = extractBlock(erpTs, 'export async function confirmQcSorting(');
    const validateBlock = extractBlock(erpTs, 'export async function validateQcIncomingStockMove(');

    assert.doesNotMatch(grBlock, /recalculateWaitingMosForProduct/);
    assert.doesNotMatch(qcCreateBlock, /recalculateWaitingMosForProduct/);
    assert.doesNotMatch(decideBlock, /recalculateWaitingMosForProduct/);
    assert.doesNotMatch(submitSortBlock, /recalculateWaitingMosForProduct/);
    assert.doesNotMatch(confirmSortBlock, /recalculateWaitingMosForProduct/);

    const rmUpdateIdx = validateBlock.indexOf("warehouseLocation: 'WH-SHI/RM'");
    const recalcIdx = validateBlock.indexOf('recalculateWaitingMosForProduct(tx, userId, qc.productId)');
    assert.notEqual(rmUpdateIdx, -1);
    assert.notEqual(recalcIdx, -1);
    assert.ok(recalcIdx > rmUpdateIdx, 'recalculateWaitingMosForProduct must execute AFTER moving stock to WH-SHI/RM');

    assert.ok(routes.some((r) => r.path === '/api/qc-inspections/:id/validate-stock' && r.methods.includes('post')));
  });

  // T9: Alur Retur Vendor Purchasing (waiting_purchasing -> contacted -> waiting_pickup), tidak bisa lompat ke completed
  await recordAsync('T9', 'Purchasing kelola tahap Retur Vendor (waiting_purchasing -> contacted -> waiting_pickup)', async () => {
    const purBlock = extractBlock(erpTs, 'export async function updateVendorReturnPurchasingStage(');
    assert.match(purBlock, /if \(nextStatus !== 'contacted' && nextStatus !== 'waiting_pickup' && nextStatus !== 'cancelled'\)/);
    assert.match(purBlock, /if \(lines\.some\(\(l\) => Number\(l\.qtyPickedUp \|\| 0\) > 0\)\)/);
    assert.doesNotMatch(purBlock, /stockLots|stockMoves/);

    assert.ok(routes.some((r) => r.path === '/api/vendor-returns/:id/purchasing-stage' && r.methods.includes('patch')));

    const trdPurCo = makeCompany({
      id: 2,
      code: 'TRD',
      companyRole: 'trading',
      role: 'purchasing',
      allowedModules: ['purchase'],
      allowedActions: { purchase: ['view', 'manage_return', 'create_po'] },
    });
    const resPurOk = await runExpressMw(
      [
        requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon', 'trading'] }),
        requireAnyPermission([
          { module: 'purchase', action: 'manage_return' },
          { module: 'purchase', action: 'create_po' },
        ]),
      ],
      { dbUser: makeUser({ role: 'purchasing', activeCompanyId: 2 }), activeCompany: trdPurCo, activeCompanyId: 2, allowedCompanyIds: [1, 2], allowedCompanies: [trdPurCo] }
    );
    assert.equal(resPurOk.nextCalled, true);

    assert.match(poViewTs, /vendor_returns/);
    assert.match(poViewTs, /Tandai Dihubungi/);
    assert.match(poViewTs, /Jadwalkan Pickup/);
  });

  // T10: Pickup Retur Vendor parsial & pelunasan di Gudang SHI (WH-SHI/Reject berkurang bertahap)
  record('T10', 'Pickup Retur Vendor parsial & selesai di Gudang SHI mengurangi stok WH-SHI/Reject secara akurat', () => {
    const pickupBlock = extractBlock(erpTs, 'export async function validateVendorReturnPickup(');
    assert.match(pickupBlock, /if \(vr\.status !== 'waiting_pickup' && vr\.status !== 'partially_returned'\)/);
    assert.match(pickupBlock, /if \(qtyPickup > remainingLine \+ 0\.001\)/);
    assert.match(pickupBlock, /const nextRejRemaining = Number\(Math\.max\(0, Number\(rej\.qtyRemaining\) - qtyPickup\)\.toFixed\(3\)\)/);
    assert.match(pickupBlock, /status:\s*nextRejRemaining <= 0\.001 \? 'returned_to_vendor' : 'partially_returned'/);
    assert.match(pickupBlock, /fromLocation:\s*'WH-SHI\/Reject'/);
    assert.match(pickupBlock, /toLocation:\s*'Partner Locations\/Vendors'/);
    assert.match(pickupBlock, /const nextVrStatus = totalRemainingAll <= 0\.001 \? 'completed' : 'partially_returned'/);

    assert.ok(routes.some((r) => r.path === '/api/vendor-returns/:id/validate-pickup' && r.methods.includes('post')));
  });

  // T11: Multi-company ownership (owner = Trading) terjaga & Trading read-only pada mutasi fisik SHI
  await recordAsync('T11', 'Kepemilikan owner = Trading terjaga & Trading diblokir (403) pada seluruh mutasi fisik SHI', async () => {
    const grBlock = extractBlock(erpTs, 'export async function createGoodsReceipt(');
    const validateBlock = extractBlock(erpTs, 'export async function validateQcIncomingStockMove(');
    assert.match(grBlock, /ownerCompanyId:\s*ownerCoId/);
    assert.match(validateBlock, /ownerCompanyId:\s*ownerCoId/);
    assert.match(validateBlock, /buyerCompanyId:\s*po\.buyerCompanyId \?\? ownerCoId/);

    // Check RLS policies in 007
    assert.match(sql007, /CREATE POLICY rls_goods_receipts_select[\s\S]*owner_company_id = ANY\(app_selected_company_ids\(\)\)/);
    assert.match(sql007, /CREATE POLICY rls_goods_receipts_write[\s\S]*app_active_company_role\(\) = 'manufacturer_maklon'/);
    assert.match(sql007, /CREATE POLICY rls_qc_sorting_write[\s\S]*app_active_company_role\(\) = 'manufacturer_maklon'/);
    assert.match(sql007, /CREATE POLICY rls_reject_records_write[\s\S]*app_active_company_role\(\) = 'manufacturer_maklon'/);

    // Check Express routes enforce allowedCompanyRoles: ['manufacturer_maklon'] for Trading 403 block
    const shiMutRoutes = [
      '/api/goods-receipts',
      '/api/goods-receipts/:id/create-qc',
      '/api/qc-inspections/:id/decide',
      '/api/qc-sorting/:id/submit-warehouse',
      '/api/qc-sorting/:id/confirm-qc',
      '/api/qc-inspections/:id/validate-stock',
      '/api/vendor-returns/:id/validate-pickup',
      '/api/reject-records',
    ];
    for (const rp of shiMutRoutes) {
      const idx = createAppTs.indexOf(`'${rp}'`);
      assert.notEqual(idx, -1, `Route missing in createApp.ts: ${rp}`);
      const snippet = createAppTs.slice(idx, idx + 300);
      assert.match(snippet, /allowedCompanyRoles:\s*\['manufacturer_maklon'\]/, `${rp} must block Trading`);
    }

    const trdCo = makeCompany({ id: 2, code: 'TRD', companyRole: 'trading', role: 'admin' });
    const shiCo = makeCompany({ id: 1, companyRole: 'manufacturer_maklon' });
    const resTradingPhysicalBlocked = await runExpressMw(
      [requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] })],
      { dbUser: makeUser({ activeCompanyId: 2 }), activeCompany: trdCo, activeCompanyId: 2, allowedCompanyIds: [1, 2], allowedCompanies: [shiCo, trdCo] }
    );
    assert.equal(resTradingPhysicalBlocked.status, 403);
    assert.equal((resTradingPhysicalBlocked.body as { code?: string })?.code, 'COMPANY_ROLE_MISMATCH');
  });

  // T12: Klasifikasi Gudang Reject (incoming / production / internal) + UI antrean terintegrasi & label lengkap
  record('T12', 'Klasifikasi Gudang Reject (incoming/production/internal) & UI antrean Gudang, QC, Purchasing lengkap', () => {
    const rejectManualBlock = extractBlock(erpTs, 'export async function createRejectRecordManual(');
    assert.match(rejectManualBlock, /if \(input\.rejectSource !== 'production' && input\.rejectSource !== 'internal'\)/);
    assert.match(rejectManualBlock, /locationCode:\s*'WH-SHI\/Reject'/);
    assert.match(rejectManualBlock, /stockStatus:\s*'rejected'/);
    assert.match(rejectManualBlock, /rejectSource:\s*input\.rejectSource/);
    assert.ok(routes.some((r) => r.path === '/api/reject-records' && r.methods.includes('post')));

    assert.match(typesTs, /export interface GoodsReceipt/);
    assert.match(typesTs, /export interface QcSortingRecord/);
    assert.match(typesTs, /export interface RejectRecord/);
    assert.match(typesTs, /export interface VendorReturn/);
    assert.match(formatTs, /QC_INCOMING_DECISION_LABEL/);
    assert.match(formatTs, /REJECT_SOURCE_LABEL/);
    assert.match(formatTs, /VENDOR_RETURN_STATUS_LABEL/);

    assert.match(invViewTs, /qc_reject_warehouse/);
    assert.match(invViewTs, /OdooWarehouseQuarantineRejectView/);
    assert.match(whViewTs, /k:\s*'incoming',\s*label:\s*'Incoming'/);
    assert.match(whViewTs, /k:\s*'production',\s*label:\s*'Produksi'/);
    assert.match(whViewTs, /k:\s*'internal',\s*label:\s*'Internal'/);
    assert.match(whViewTs, /WH-SHI\/Reject/);
    assert.match(qcViewTs, /incoming_qc/);
    assert.match(qcViewTs, /Konfirmasi Hasil Sortir Gudang/);
    assert.match(appTs, /\/api\/goods-receipts/);
    assert.match(appTs, /\/api\/qc-inspections\/\$\{qcId\}\/validate-stock/);
    assert.match(appTs, /\/api\/vendor-returns\/\$\{returnId\}\/validate-pickup/);
  });

  console.log('\n=== STEP 5 VERIFICATION RESULTS (T1 - T12) ===');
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
