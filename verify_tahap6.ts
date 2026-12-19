import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Response } from 'express';
import { createApiApp } from './src/server/createApp.ts';
import {
  computeBomYieldSummary,
  computeReorderSuggestion,
  filterMoReportRows,
} from './src/db/erp.ts';
import {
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
      manufacturing: ['view', 'create_mo', 'produce', 'complete_output', 'validate_mo', 'cancel_mo'],
      inventory: ['view', 'adjust_stock'],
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
    email: 'ppic@sentraherbal.co.id',
    displayName: 'PPIC SHI',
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
  const sql020 = readText('src/db/migrations/020_scrap_unbuild_reorder_scheduler.sql');
  const schemaTs = readText('src/db/schema.ts');
  const typesTs = readText('src/types/erp.ts');
  const bootstrapTs = readText('src/db/bootstrap.ts');
  const erpTs = readText('src/db/erp.ts');
  const invViewTs = readText('src/components/odoo/OdooInventoryView.tsx');
  const mfgOpsViewTs = readText('src/components/odoo/OdooInventoryMfgOpsView.tsx');
  const mfgViewTs = readText('src/components/odoo/OdooManufacturingView.tsx');
  const moDetailTs = readText('src/components/odoo/ManufacturingOrderDetailView.tsx');
  const appTs = readText('src/App.tsx');

  // T6.1: Migration 020 idempotency, tables, constraints, backfill, RLS & schema/types/bootstrap sync
  record('T6.1', 'Migration 020 idempoten, stock_scraps/mo_unbuilds/reorder_rules, RLS & sinkronisasi', () => {
    assert.match(sql020, /^[\s\S]*BEGIN;[\s\S]*COMMIT;\s*$/);
    assert.doesNotMatch(sql020, /\b(DROP\s+TABLE|TRUNCATE)\b/i);

    assert.match(sql020, /CREATE TABLE IF NOT EXISTS stock_scraps/i);
    assert.match(sql020, /CREATE TABLE IF NOT EXISTS mo_unbuilds/i);
    assert.match(sql020, /CREATE TABLE IF NOT EXISTS reorder_rules/i);
    assert.match(sql020, /idx_stock_scraps_company_number_uq/i);
    assert.match(sql020, /idx_mo_unbuilds_company_number_uq/i);
    assert.match(sql020, /idx_reorder_rules_company_product_uq/i);
    assert.match(sql020, /INSERT INTO reorder_rules/i);
    assert.match(sql020, /ON CONFLICT \(company_id, product_id\) DO NOTHING/i);

    // Multi-company RLS
    assert.match(sql020, /ALTER TABLE stock_scraps ENABLE ROW LEVEL SECURITY/i);
    assert.match(sql020, /ALTER TABLE mo_unbuilds ENABLE ROW LEVEL SECURITY/i);
    assert.match(sql020, /ALTER TABLE reorder_rules ENABLE ROW LEVEL SECURITY/i);
    assert.match(sql020, /CREATE POLICY rls_stock_scraps_insert ON stock_scraps/i);
    assert.match(sql020, /CREATE POLICY rls_mo_unbuilds_insert ON mo_unbuilds/i);
    assert.match(sql020, /CREATE POLICY rls_reorder_rules_insert ON reorder_rules/i);

    // Sync schema.ts, types/erp.ts, bootstrap.ts
    assert.match(schemaTs, /export const stockScraps = pgTable\('stock_scraps'/);
    assert.match(schemaTs, /export const moUnbuilds = pgTable\('mo_unbuilds'/);
    assert.match(schemaTs, /export const reorderRules = pgTable\('reorder_rules'/);
    assert.match(typesTs, /export interface StockScrap/);
    assert.match(typesTs, /export interface MoUnbuild/);
    assert.match(typesTs, /export interface ReorderRule/);
    assert.match(typesTs, /stockScraps\?:\s*StockScrap\[\]/);
    assert.match(typesTs, /moUnbuilds\?:\s*MoUnbuild\[\]/);
    assert.match(typesTs, /reorderRules\?:\s*ReorderRule\[\]/);
    assert.match(bootstrapTs, /hasMissingTahap6ScrapUnbuildReorder/);
    assert.match(bootstrapTs, /020_scrap_unbuild_reorder_scheduler\.sql/);
  });

  // T6.2: Direct runtime unit tests on pure helpers
  record('T6.2', 'Helper murni computeReorderSuggestion, filterMoReportRows & computeBomYieldSummary', () => {
    const below = computeReorderSuggestion({ onHand: 15, incomingQty: 10, minQty: 50, maxQty: 100 });
    assert.equal(below.needOrder, true);
    assert.equal(below.projectedQty, 25);
    assert.equal(below.suggestedQty, 75);

    const covered = computeReorderSuggestion({ onHand: 30, incomingQty: 30, minQty: 50, maxQty: 100 });
    assert.equal(covered.needOrder, false);
    assert.equal(covered.suggestedQty, 0);

    const zeroMin = computeReorderSuggestion({ onHand: 0, incomingQty: 0, minQty: 0, maxQty: 0 });
    assert.equal(zeroMin.needOrder, false);

    const sampleMos = [
      { id: 1, bomId: 10, productId: 100, stage: 'material_check', scheduledDate: '2026-12-01', materialStatus: 'shortage_pr', qtyToProduce: 100, qtyProduced: 0 },
      { id: 2, bomId: 10, productId: 100, stage: 'done', scheduledDate: '2026-12-01', materialStatus: 'ready', qtyToProduce: 100, qtyProduced: 92 },
      { id: 3, bomId: 11, productId: 101, stage: 'weighing_mixing', scheduledDate: '2026-12-25', materialStatus: 'ready', qtyToProduce: 200, qtyProduced: 190 },
    ];
    assert.equal(filterMoReportRows(sampleMos, 'all', '2026-12-18').length, 3);
    assert.deepEqual(filterMoReportRows(sampleMos, 'late', '2026-12-18').map((m) => m.id), [1]);
    assert.deepEqual(filterMoReportRows(sampleMos, 'material_ready', '2026-12-18').map((m) => m.id), [3]);
    assert.deepEqual(filterMoReportRows(sampleMos, 'material_shortage', '2026-12-18').map((m) => m.id), [1]);

    const yields = computeBomYieldSummary(
      sampleMos,
      [
        { id: 10, code: 'BOM-A', productId: 100 },
        { id: 11, code: 'BOM-B', productId: 101 },
      ],
      [{ moId: 2, actualQtyProduced: 95, rejectQty: 3, wasteQty: 2 }]
    );
    assert.equal(yields.length, 2);
    const bomA = yields.find((y) => y.bomCode === 'BOM-A')!;
    assert.equal(bomA.plannedQty, 200);
    assert.equal(bomA.producedQty, 95);
    assert.equal(bomA.rejectQty, 3);
    assert.equal(bomA.wasteQty, 2);
    assert.equal(bomA.yieldPct, 47.5);
    const bomB = yields.find((y) => y.bomCode === 'BOM-B')!;
    assert.equal(bomB.yieldPct, 95);
  });

  // T6.3: Express routes registered + PT SHI isolation / Trading 403 / Viewer 403
  await recordAsync('T6.3', 'Endpoint Tahap 4 terdaftar dengan isolasi PT SHI, RBAC & blokir Trading/Viewer', async () => {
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

    const expectedRoutes: Array<[string, string]> = [
      ['/api/stock-scraps', 'post'],
      ['/api/mo-unbuilds', 'post'],
      ['/api/reorder-rules', 'put'],
      ['/api/reorder-rules/:id', 'delete'],
      ['/api/replenishment/run-scheduler', 'post'],
    ];
    for (const [p, m] of expectedRoutes) {
      assert.ok(
        routes.some((r) => r.path === p && r.methods.includes(m)),
        `Missing route ${m.toUpperCase()} ${p}`
      );
    }

    const shiPpic = makeCompany({ id: 1, companyRole: 'manufacturer_maklon', role: 'ppic_shi' });
    const shiViewer = makeCompany({
      id: 1,
      companyRole: 'manufacturer_maklon',
      role: 'viewer',
      allowedActions: { inventory: ['view'], manufacturing: ['view'] },
    });
    const trdCo = makeCompany({ id: 2, code: 'TRD', companyRole: 'trading' });

    const resPpic = await runExpressMw(
      [
        requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
        requirePermission('inventory', 'adjust_stock', 1),
      ],
      {
        dbUser: makeUser(),
        activeCompany: shiPpic,
        activeCompanyId: 1,
        allowedCompanyIds: [1],
        allowedCompanies: [shiPpic],
      }
    );
    assert.equal(resPpic.nextCalled, true);

    const resViewer = await runExpressMw(
      [
        requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
        requirePermission('inventory', 'adjust_stock', 1),
      ],
      {
        dbUser: makeUser({ role: 'viewer' }),
        activeCompany: shiViewer,
        activeCompanyId: 1,
        allowedCompanyIds: [1],
        allowedCompanies: [shiViewer],
      }
    );
    assert.equal(resViewer.status, 403);

    const resTrading = await runExpressMw(
      [
        requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
        requirePermission('manufacturing', 'produce', 1),
      ],
      {
        dbUser: makeUser(),
        activeCompany: trdCo,
        activeCompanyId: 2,
        allowedCompanyIds: [1, 2],
        allowedCompanies: [shiPpic, trdCo],
      }
    );
    assert.equal(resTrading.status, 403);
    assert.equal((resTrading.body as { code?: string })?.code, 'COMPANY_ROLE_MISMATCH');
  });

  // T6.4: Server business logic verification
  record('T6.4', 'Logika server: scrap mengubah lot+jurnal stok, unbuild kembalikan komponen, scheduler buat Draft MO/PR', () => {
    const scrapBlock = extractBlock(erpTs, 'export async function createStockScrap(');
    assert.match(scrapBlock, /stockLots/);
    assert.match(scrapBlock, /stockMoves/);
    assert.match(scrapBlock, /stockScraps/);
    assert.match(scrapBlock, /sourceDocType:\s*'scrap'/);
    assert.match(scrapBlock, /WH-SHI\/Scrap/);

    const unbuildBlock = extractBlock(erpTs, 'export async function createMoUnbuild(');
    assert.match(unbuildBlock, /stockLots/);
    assert.match(unbuildBlock, /stockMoves/);
    assert.match(unbuildBlock, /moUnbuilds/);
    assert.match(unbuildBlock, /sourceDocType:\s*'unbuild'/);
    assert.match(unbuildBlock, /WH-SHI\/RM/);
    assert.match(unbuildBlock, /bomLines/);

    const reorderBlock = extractBlock(erpTs, 'export async function upsertReorderRule(');
    assert.match(reorderBlock, /reorderRules/);
    assert.match(reorderBlock, /leadTimeDays/);
    assert.match(reorderBlock, /minStock/);

    const schedBlock = extractBlock(erpTs, 'export async function runReplenishmentScheduler(');
    assert.match(schedBlock, /computeReorderSuggestion/);
    assert.match(schedBlock, /manufacturingOrders/);
    assert.match(schedBlock, /purchaseRequests/);
    assert.match(schedBlock, /stage:\s*'draft'/);
  });

  // T6.5: UI wiring & legacy MO stage preservation
  record('T6.5', 'UI Pembuangan, Dibongkar, Reorder/Scheduler, Laporan MO (filter+yield) & stage lama utuh', () => {
    for (const st of ['draft', 'material_check', 'weighing_mixing', 'filling_packaging', 'qc_passed', 'done', 'cancelled']) {
      assert.ok(moDetailTs.includes(st), `Missing legacy stage ${st} in ManufacturingOrderDetailView`);
    }

    assert.match(invViewTs, /onCreateStockScrap/);
    assert.match(invViewTs, /stockScraps/);
    assert.match(invViewTs, /Riwayat Pembuangan/);
    assert.match(invViewTs, /onRunScheduler/);
    assert.match(invViewTs, /Jalankan Scheduler/);
    assert.match(invViewTs, /onUpsertReorderRule/);
    assert.match(invViewTs, /Lead \(Hari\)/);

    assert.match(mfgOpsViewTs, /onCreateMoUnbuild/);
    assert.match(mfgOpsViewTs, /moUnbuilds/);
    assert.match(mfgOpsViewTs, /Bongkar Produk \(Unbuild\)/);

    assert.match(mfgViewTs, /reportFilter/);
    assert.match(mfgViewTs, /material_ready/);
    assert.match(mfgViewTs, /material_shortage/);
    assert.match(mfgViewTs, /Hitungan Yield per BoM/);

    assert.match(appTs, /'stockScraps'/);
    assert.match(appTs, /'moUnbuilds'/);
    assert.match(appTs, /'reorderRules'/);
    assert.match(appTs, /\/api\/stock-scraps/);
    assert.match(appTs, /\/api\/mo-unbuilds/);
    assert.match(appTs, /\/api\/reorder-rules/);
    assert.match(appTs, /\/api\/replenishment\/run-scheduler/);
  });

  console.log('\n=== TAHAP 4 / VERIFY_TAHAP6 (SCRAP, UNBUILD, REORDER SCHEDULER & LAPORAN MO) RESULTS ===');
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
