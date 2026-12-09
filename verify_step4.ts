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

function extractBlock(content: string, marker: string, maxLen = 35000): string {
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
    allowedModules: ['sales', 'purchase', 'inventory', 'manufacturing', 'shopfloor', 'quality'],
    allowedActions: {
      sales: ['view', 'create', 'edit', 'confirm'],
      purchase: ['view', 'create_po'],
      inventory: ['view', 'pick_component', 'receive_fg', 'receive'],
      manufacturing: ['view', 'create_mo', 'produce', 'complete_output', 'cancel_mo'],
      shopfloor: ['view', 'produce'],
      quality: ['view', 'inspect_ipc', 'decide'],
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
    email: 'operator@sentraherbal.co.id',
    displayName: 'Operator SHI',
    companyName: 'PT Sentra Herbal Internasional',
    role: 'ppic_shi',
    department: 'PPIC & Produksi',
    allowedModules: ['sales', 'purchase', 'inventory', 'manufacturing', 'shopfloor'],
    approvalStatus: 'approved',
    workspaceOwnerId: 1,
    activeCompanyId: 1,
    sessionActiveCompanyId: 1,
    ...overrides,
  };
}

async function main() {
  const erpTs = readText('src/db/erp.ts');
  const schemaTs = readText('src/db/schema.ts');
  const bootstrapTs = readText('src/db/bootstrap.ts');
  const createAppTs = readText('src/server/createApp.ts');
  const sql005 = readText('src/db/migrations/005_step4_manufacturing_inventory.sql');
  const salesFormTs = readText('src/components/odoo/OdooSalesFormSheet.tsx');
  const mfgViewTs = readText('src/components/odoo/OdooManufacturingView.tsx');
  const shopFloorTs = readText('src/components/odoo/OdooShopFloorView.tsx');
  const purchaseViewTs = readText('src/components/odoo/OdooPurchaseView.tsx');
  const purchaseFormTs = readText('src/components/odoo/OdooPurchaseFormSheet.tsx');
  const inventoryViewTs = readText('src/components/odoo/OdooInventoryView.tsx');
  const productMovesTs = readText('src/components/odoo/OdooProductMovesSubView.tsx');

  // S1: BOM Versioning & Allowance Calculation + BOM Snapshot on MO
  record('S1', 'BOM Versioning (draft/active/archived), Allowance % & MO BOM Snapshot', () => {
    assert.match(sql005, /ALTER TABLE boms[\s\S]*ADD COLUMN IF NOT EXISTS version_status/i);
    assert.match(sql005, /ALTER TABLE boms[\s\S]*ADD COLUMN IF NOT EXISTS is_active/i);
    assert.match(sql005, /ALTER TABLE bom_lines[\s\S]*ADD COLUMN IF NOT EXISTS allowance_pct/i);

    const createVerBlock = extractBlock(erpTs, 'export async function createBomVersion(');
    assert.match(createVerBlock, /versionStatus:\s*activate \? 'active' : 'draft'/);
    assert.match(createVerBlock, /isActive:\s*activate/);
    assert.match(createVerBlock, /versionStatus:\s*'archived'/);
    assert.match(createVerBlock, /allowancePct:/);

    const activateVerBlock = extractBlock(erpTs, 'export async function activateBomVersion(');
    assert.match(activateVerBlock, /isActive:\s*false[\s\S]*versionStatus:\s*'archived'/);
    assert.match(activateVerBlock, /isActive:\s*true[\s\S]*versionStatus:\s*'active'/);

    const moFromSoBlock = extractBlock(erpTs, 'export async function createManufacturingOrdersFromSalesOrder(');
    assert.match(moFromSoBlock, /bomVersionSnapshot:\s*bom\.version \|\| 'v1\.0'/);
    assert.match(moFromSoBlock, /bomBatchSizeSnapshot:\s*bom\.batchSize/);
    assert.match(moFromSoBlock, /const allowanceFactor = 1 \+ Math\.max\(0, Number\(line\.allowancePct \|\| 0\)\) \/ 100/);

    assert.match(mfgViewTs, /Buat Versi Baru BoM|Aktifkan Versi Ini/);
    assert.match(mfgViewTs, /allowancePct/);
  });

  // S2: SO SHI Multi-Line & Split Batch MO (without affecting Trading SO)
  record('S2', 'SO SHI Multi-line & Split Batch MO tanpa mengubah Trading SO', () => {
    const moFromSoBlock = extractBlock(erpTs, 'export async function createManufacturingOrdersFromSalesOrder(');
    assert.match(moFromSoBlock, /if \(so\.soScope === 'trading_customer_so'\)/);
    assert.match(moFromSoBlock, /if \(alreadyScheduled \+ plannedSum > Number\(soLine\.qtyOrdered\) \+ 0\.01\)/);
    assert.match(moFromSoBlock, /const splitSeq = existingLineSplitCount \+ batchIdx \+ 1/);
    assert.match(moFromSoBlock, /const nextPlanningStatus = allLinesCovered \? 'mo_created' : 'partial_mo'/);
    assert.match(salesFormTs, /Buat MO \/ Jadwal Batch/);
    assert.match(salesFormTs, /Split Tambah Batch Produksi/);
  });

  // S3: Cek Stok + PR Hanya Kekurangan (No Auto-PO, No Negative Stock)
  record('S3', 'PR Shortage hanya untuk selisih kurang (tanpa Auto-PO & stok negatif)', () => {
    const moFromSoBlock = extractBlock(erpTs, 'export async function createManufacturingOrdersFromSalesOrder(');
    assert.match(moFromSoBlock, /const shortage = Number\(Math\.max\(0, qtyRequired - reserved\)\.toFixed\(3\)\)/);
    assert.match(moFromSoBlock, /insert\(purchaseRequests\)/);
    assert.match(moFromSoBlock, /shortageQty:\s*shortage\.toFixed\(3\)/);
    assert.match(moFromSoBlock, /approvalStatus:\s*'pending_approval'/);
    assert.doesNotMatch(moFromSoBlock, /insert\(purchaseOrders\)/);

    const reserveBlock = extractBlock(erpTs, 'async function reserveFromLots(');
    assert.match(reserveBlock, /const avail = Math\.max\(0, Number\(lot\.qtyOnHand\) - Number\(lot\.qtyReserved\)\)/);
    assert.match(reserveBlock, /const take = Number\(Math\.min\(avail, remaining\)\.toFixed\(3\)\)/);
  });

  // S4: PR Approval / Reject Flow & Konversi PR -> RFQ/PO
  await recordAsync('S4', 'PR Approve/Reject RBAC & Prefill Konversi PR menjadi RFQ/PO', async () => {
    const approveBlock = extractBlock(erpTs, 'export async function approvePurchaseRequest(');
    assert.match(approveBlock, /approvalStatus:\s*'approved'/);
    const rejectBlock = extractBlock(erpTs, 'export async function rejectPurchaseRequest(');
    assert.match(rejectBlock, /approvalStatus:\s*'rejected'/);

    assert.match(purchaseViewTs, /pr_shortage/);
    assert.match(purchaseViewTs, /Setujui PR/);
    assert.match(purchaseViewTs, /Buat RFQ \/ PO/);
    assert.match(purchaseFormTs, /initialDraft/);

    // Verify staff with approvalLevel=0 is blocked from approving PR, while level=1 passes
    const shiLowApproval = makeCompany({ id: 1, companyRole: 'manufacturer_maklon', approvalLevel: 0, allowedActions: { purchase: ['view', 'approve_pr'] } });
    const shiLeader = makeCompany({ id: 1, companyRole: 'manufacturer_maklon', approvalLevel: 1, allowedActions: { purchase: ['view', 'approve_pr'] } });
    const resLow = await runExpressMw(
      [
        requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
        requirePermission('purchase', 'approve_pr', 1),
      ],
      { dbUser: makeUser(), activeCompany: shiLowApproval, activeCompanyId: 1, allowedCompanyIds: [1], allowedCompanies: [shiLowApproval] }
    );
    assert.equal(resLow.status, 403);

    const resLeader = await runExpressMw(
      [
        requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
        requirePermission('purchase', 'approve_pr', 1),
      ],
      { dbUser: makeUser(), activeCompany: shiLeader, activeCompanyId: 1, allowedCompanyIds: [1], allowedCompanies: [shiLeader] }
    );
    assert.equal(resLeader.nextCalled, true);
  });

  // S5: FEFO Picking & 2-Step Serah Terima Gudang -> Produksi
  record('S5', 'FEFO Picking Gudang (WH-SHI/RM -> Production) & Konfirmasi Terima Produksi', () => {
    const lotsFn = extractBlock(erpTs, 'async function getAvailableLotsForComponent(');
    assert.match(lotsFn, /CASE WHEN \$\{stockLots\.expiryDate\} IS NULL OR \$\{stockLots\.expiryDate\} = '' THEN 1 ELSE 0 END ASC/);
    assert.match(lotsFn, /asc\(stockLots\.expiryDate\)/);

    const pickBlock = extractBlock(erpTs, 'export async function pickComponentRequest(');
    assert.match(pickBlock, /nextStatus = allLinesFulfilled \? 'picked_by_warehouse' : 'partially_picked'/);
    assert.match(pickBlock, /materialStatus:\s*'picked_waiting_production'/);
    assert.match(pickBlock, /toLocation:\s*'WH-SHI\/Production'/);
    assert.match(pickBlock, /sourceDocType:\s*'component_picking'/);

    const confirmPickBlock = extractBlock(erpTs, 'export async function confirmProductionComponentReceipt(');
    assert.match(confirmPickBlock, /status:\s*'received_by_production'/);
    assert.match(confirmPickBlock, /materialStatus:\s*'issued_to_production'/);

    const advBlock = extractBlock(erpTs, 'export async function advanceManufacturingStage(');
    assert.match(advBlock, /!hasProductionReceipt \|\| hasPendingPicking/);
  });

  // S6: MO Cancel Rules (Pre-Picking vs Post-Picking)
  record('S6', 'Cancel MO diizinkan sebelum picking (melepas reservasi) & diblokir sesudah picking', () => {
    const cancelBlock = extractBlock(erpTs, 'export async function cancelManufacturingOrder(');
    assert.match(cancelBlock, /if \(mo\.stage !== 'material_check'\)/);
    assert.match(cancelBlock, /p\.status === 'picked_by_warehouse' \|\|\s*p\.status === 'received_by_production' \|\|\s*p\.status === 'done'/);
    assert.match(cancelBlock, /qtyReserved:\s*nextRes\.toFixed\(2\)/);
    assert.match(cancelBlock, /approvalStatus:\s*'cancelled'/);
    assert.match(cancelBlock, /stage:\s*'cancelled'/);
  });

  // S7: Production Output, Reject, Waste & Leader Validate Completion (No Direct 'done' Bypass)
  record('S7', 'Output Aktual, Reject, Waste & Validasi Leader (blokir bypass stage=done)', () => {
    const outBlock = extractBlock(erpTs, 'export async function reportProductionOutput(');
    assert.match(outBlock, /if \(pickings\.length > 0 && !hasReceivedPicking\)/);
    assert.match(outBlock, /yieldPercent:\s*yieldPct\.toFixed\(2\)/);
    assert.match(outBlock, /status:\s*'reported'/);

    const valBlock = extractBlock(erpTs, 'export async function validateMoCompletion(');
    assert.match(valBlock, /status:\s*'validated'/);
    assert.match(valBlock, /sourceDocType:\s*'production_scrap'/);
    assert.match(valBlock, /toLocation:\s*'WH-SHI\/Scrap'/);
    assert.match(valBlock, /stage:\s*'qc_passed'/);
    assert.match(valBlock, /insert\(fgReceiptTransfers\)/);
    assert.match(valBlock, /toLocation:\s*'WH-SHI\/FG'/);

    const advBlock = extractBlock(erpTs, 'export async function advanceManufacturingStage(');
    assert.match(advBlock, /if \(mcReady && nextStage === 'done'\)/);
    assert.match(advBlock, /if \(mcReady && nextStage === 'qc_passed'\)/);

    assert.doesNotMatch(shopFloorTs, /advanceStage\(mo\.id,\s*'done'\)/);
    assert.match(mfgViewTs, /Leader Validasi Selesai MO/);
  });

  // S8: FG Receipt Transfer -> WH-SHI/FG Keeping Owner = Trading
  record('S8', 'Terima FG di WH-SHI/FG menjaga ownerCompanyId = Trading & menyelesaikan MO', () => {
    const fgBlock = extractBlock(erpTs, 'export async function receiveFgTransfer(');
    assert.match(fgBlock, /eq\(stockLots\.ownerCompanyId,\s*transfer\.ownerCompanyId\)/);
    assert.match(fgBlock, /ownerCompanyId:\s*transfer\.ownerCompanyId/);
    assert.match(fgBlock, /ownershipType:\s*transfer\.ownerCompanyId === shiCompanyId \? 'shi_owned' : 'trading_owned'/);
    assert.match(fgBlock, /warehouseLocation:\s*'WH-SHI\/FG'/);
    assert.match(fgBlock, /sourceDocType:\s*'fg_receipt_transfer'/);
    assert.match(fgBlock, /stage:\s*'done'/);
    assert.match(fgBlock, /state:\s*'ready'/);

    assert.match(inventoryViewTs, /picking_fg/);
    assert.match(inventoryViewTs, /Terima ke WH-SHI\/FG/);
  });

  // S9: Material Return -> WH-SHI/RM / Scrap Preserving Ownership
  record('S9', 'Retur Sisa Material (good -> WH-SHI/RM, damaged -> WH-SHI/Scrap, owner tetap Trading)', () => {
    const createRet = extractBlock(erpTs, 'export async function createMaterialReturn(');
    assert.match(createRet, /if \(picked > 0 && alreadyReturned \+ Number\(line\.qtyReturned\) > picked \+ 0\.001\)/);
    assert.match(createRet, /ownerCompanyId:\s*mo\.ownerCompanyId \?\? shiCompanyId/);
    assert.match(createRet, /status:\s*'requested'/);

    const recvRet = extractBlock(erpTs, 'export async function receiveMaterialReturn(');
    assert.match(recvRet, /const targetLocation = isGood \? 'WH-SHI\/RM' : 'WH-SHI\/Scrap'/);
    assert.match(recvRet, /ownerCompanyId:\s*mr\.ownerCompanyId/);
    assert.match(recvRet, /qtyReturned:\s*nextRet\.toFixed\(3\)/);
    assert.match(recvRet, /sourceDocType:\s*'material_return'/);
    assert.match(recvRet, /status:\s*'received_by_warehouse'/);

    assert.match(inventoryViewTs, /Terima Retur Material/);
    assert.match(mfgViewTs, /Ajukan Retur Material/);
  });

  // S10: Stock Moves Ledger & Audit Trail
  record('S10', 'Pencatatan Real Stock Moves & Audit Logs lengkap di semua tahap Step 4', () => {
    const moveTypes = ['po_receipt', 'component_picking', 'production_scrap', 'fg_receipt_transfer', 'material_return'];
    for (const mt of moveTypes) {
      assert.match(erpTs, new RegExp(`sourceDocType:\\s*'${mt}'`), `Missing stockMove ${mt}`);
    }
    const auditActions = [
      'create_bom_version',
      'activate_bom_version',
      'create_mo_from_sales_order',
      'approve_purchase_request',
      'reject_purchase_request',
      'recalculate_mo_materials',
      'create_component_picking',
      'pick_components',
      'confirm_production_material_receipt',
      'report_production_output',
      'validate_mo_completion',
      'receive_fg_transfer',
      'create_material_return',
      'receive_material_return',
      'cancel_mo',
    ];
    for (const act of auditActions) {
      assert.match(erpTs, new RegExp(`action:\\s*'${act}'`), `Missing auditLog ${act}`);
    }

    assert.match(inventoryViewTs, /Buku Besar Pergerakan Stok Multi-Company/);
    assert.match(productMovesTs, /data\.stockMoves/);
  });

  // S11: Multi-Company Security, Trading Isolation (HCS vs BBA), & Trading Read-Only UX
  await recordAsync('S11', 'Security & Isolasi Multi-Company (Trading Read-Only & HCS vs BBA Isolation)', async () => {
    const app = createApiApp();
    const routerStack = (app as unknown as { _router?: { stack?: Array<{ route?: { path?: string; methods?: Record<string, boolean> } }> } })._router?.stack || [];
    const routes = routerStack
      .filter((layer) => layer.route?.path)
      .map((layer) => ({ path: layer.route!.path!, methods: Object.keys(layer.route!.methods || {}) }));

    const expectedRoutes = [
      '/api/boms/:id/new-version',
      '/api/boms/:id/activate',
      '/api/manufacturing-orders/from-sales-order',
      '/api/manufacturing-orders/:id/recalculate-materials',
      '/api/manufacturing-orders/:id/cancel',
      '/api/manufacturing-orders/:id/create-picking',
      '/api/component-pickings/:id/pick',
      '/api/component-pickings/:id/confirm-receipt',
      '/api/manufacturing-orders/:id/outputs',
      '/api/manufacturing-orders/:id/validate-completion',
      '/api/fg-transfers/:id/receive',
      '/api/material-returns',
      '/api/material-returns/:id/receive',
      '/api/purchase-requests',
      '/api/purchase-requests/:id/approve',
      '/api/purchase-requests/:id/reject',
    ];
    for (const r of expectedRoutes) {
      assert.ok(routes.some((rt) => rt.path === r), `Route not registered: ${r}`);
    }

    // Trading user blocked from SHI Step 4 mutations
    const shiCo = makeCompany({ id: 1, code: 'SHI', companyRole: 'manufacturer_maklon' });
    const hcsCo = makeCompany({ id: 2, code: 'HCS', companyRole: 'trading' });
    const tradingChecks: Array<[string, ReturnType<typeof requirePermission>]> = [
      ['create_mo', requirePermission('manufacturing', 'create_mo')],
      ['pick_component', requirePermission('inventory', 'pick_component')],
      ['receive_fg', requirePermission('inventory', 'receive_fg')],
      ['approve_pr', requirePermission('purchase', 'approve_pr', 1)],
      ['validate_mo', requirePermission('manufacturing', 'validate_mo', 1)],
    ];
    for (const [label, permMw] of tradingChecks) {
      const res = await runExpressMw(
        [requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }), permMw],
        {
          dbUser: makeUser({ role: 'admin', allowedModules: ['sales', 'purchase', 'inventory', 'manufacturing'] }),
          activeCompany: hcsCo,
          activeCompanyId: 2,
          allowedCompanyIds: [1, 2],
          allowedCompanies: [shiCo, hcsCo],
        }
      );
      assert.equal(res.status, 403, `Trading should be blocked on ${label}`);
      assert.equal((res.body as { code?: string })?.code, 'COMPANY_ROLE_MISMATCH');
    }

    // Ownership isolation check in lot lookup & picking
    const lotsFn = extractBlock(erpTs, 'async function getAvailableLotsForComponent(');
    assert.match(lotsFn, /if \(lot\.ownerCompanyId !== ownerCompanyId\) return false/);
    const pickFn = extractBlock(erpTs, 'export async function pickComponentRequest(');
    assert.match(pickFn, /lot\.ownerCompanyId !== picking\.ownerCompanyId/);

    // UI Read-Only Guards
    assert.match(mfgViewTs, /isTradingCompany/);
    assert.match(shopFloorTs, /isTradingCompany/);
    assert.match(purchaseViewTs, /isTradingCompany/);
    assert.match(inventoryViewTs, /isTradingCompany/);
    assert.match(inventoryViewTs, /Mode Read-Only Trading/);
  });

  // S12: SQL Migration 005 Idempotent, Non-Destruktif & Siap Supabase
  record('S12', 'Migration 005 idempotent, non-destruktif, RLS lengkap & sinkron schema.ts', () => {
    assert.match(sql005, /^[\s\S]*BEGIN;[\s\S]*COMMIT;\s*$/);
    assert.doesNotMatch(sql005, /\b(DROP\s+TABLE|TRUNCATE|DELETE\s+FROM)\b/i);
    assert.match(sql005, /CREATE TABLE IF NOT EXISTS material_returns/i);
    assert.match(sql005, /CREATE TABLE IF NOT EXISTS material_return_lines/i);
    assert.match(sql005, /ENABLE ROW LEVEL SECURITY[\s\S]*rls_material_returns_select/i);
    assert.match(sql005, /CREATE POLICY rls_boms_write ON boms/i);
    assert.match(sql005, /CREATE POLICY rls_bom_lines_write ON bom_lines/i);
    assert.match(bootstrapTs, /005_step4_manufacturing_inventory\.sql/);

    assert.match(schemaTs, /materialReturns = pgTable\('material_returns'/);
    assert.match(schemaTs, /materialReturnLines = pgTable\('material_return_lines'/);
    assert.match(schemaTs, /versionStatus:\s*text\('version_status'\)/);
    assert.match(schemaTs, /allowancePct:\s*numeric\('allowance_pct'/);
    assert.match(schemaTs, /wasteQty:\s*numeric\('waste_qty'/);
  });

  console.log('\n=== STEP 4 VERIFICATION RESULTS (S1 - S12) ===');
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
  console.error('Verification fatal error:', err);
  process.exit(1);
});
