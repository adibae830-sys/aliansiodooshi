import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Response } from 'express';
import { createApiApp } from './src/server/createApp.ts';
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
      manufacturing: ['view', 'create_mo', 'produce', 'complete_output', 'validate_mo', 'cancel_mo'],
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
    displayName: 'Operator Produksi',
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
  const sql017 = readText('src/db/migrations/017_workcenter_routing_workorder.sql');
  const schemaTs = readText('src/db/schema.ts');
  const typesTs = readText('src/types/erp.ts');
  const bootstrapTs = readText('src/db/bootstrap.ts');
  const erpTs = readText('src/db/erp.ts');
  const createAppTs = readText('src/server/createApp.ts');
  const subViewsTs = readText('src/components/odoo/ManufacturingSubViews.tsx');
  const moDetailTs = readText('src/components/odoo/ManufacturingOrderDetailView.tsx');
  const mfgViewTs = readText('src/components/odoo/OdooManufacturingView.tsx');
  const modalsTs = readText('src/components/ErpModals.tsx');
  const appTs = readText('src/App.tsx');

  // T3.1: Migration 017 idempotent, multi-company RLS, 3 seeded workcenters, & schema/types/bootstrap sync
  record('T3.1', 'Migration 017 idempoten, RLS multi-company, seed 3 workcenter & sinkronisasi schema/types/bootstrap', () => {
    assert.match(sql017, /^[\s\S]*BEGIN;[\s\S]*COMMIT;\s*$/);
    assert.doesNotMatch(sql017, /\b(DROP\s+TABLE|TRUNCATE)\b/i);

    for (const tbl of ['workcenters', 'bom_operations', 'mo_workorders']) {
      assert.match(sql017, new RegExp(`CREATE TABLE IF NOT EXISTS ${tbl}\\b`, 'i'));
      assert.match(sql017, new RegExp(`ALTER TABLE ${tbl} ENABLE ROW LEVEL SECURITY`, 'i'));
      assert.match(sql017, new RegExp(`CREATE POLICY rls_${tbl}_select ON ${tbl}`, 'i'));
      assert.match(sql017, new RegExp(`CREATE POLICY rls_${tbl}_insert ON ${tbl}`, 'i'));
      assert.match(sql017, new RegExp(`CREATE POLICY rls_${tbl}_update ON ${tbl}`, 'i'));
      assert.match(sql017, new RegExp(`CREATE POLICY rls_${tbl}_delete ON ${tbl}`, 'i'));
    }

    for (const code of ['WC-TIMBANG-01', 'WC-FILLING-02', 'WC-QC-LAB']) {
      assert.match(sql017, new RegExp(code));
    }

    assert.match(schemaTs, /export const workcenters = pgTable\(\s*'workcenters'/);
    assert.match(schemaTs, /export const bomOperations = pgTable\(\s*'bom_operations'/);
    assert.match(schemaTs, /export const moWorkorders = pgTable\(\s*'mo_workorders'/);

    assert.match(typesTs, /export interface Workcenter\b/);
    assert.match(typesTs, /export interface BomOperation\b/);
    assert.match(typesTs, /export interface MoWorkorder\b/);
    assert.match(typesTs, /workcenters\??:\s*Workcenter\[\]/);
    assert.match(typesTs, /bomOperations\??:\s*BomOperation\[\]/);
    assert.match(typesTs, /moWorkorders\??:\s*MoWorkorder\[\]/);

    assert.match(bootstrapTs, /hasMissingTahap3Workorders/);
    assert.match(bootstrapTs, /readMigrationSqlFile\('017_workcenter_routing_workorder\.sql'\)/);
    assert.match(bootstrapTs, /'workcenters'/);
    assert.match(bootstrapTs, /'bom_operations'/);
    assert.match(bootstrapTs, /'mo_workorders'/);
  });

  // T3.2: Existing MO stages & Maklon features preserved
  record('T3.2', 'Nilai stage MO lama, supply_source & fitur maklon tetap utuh', () => {
    for (const st of ['draft', 'material_check', 'weighing_mixing', 'filling_packaging', 'qc_passed', 'done', 'cancelled']) {
      assert.ok(moDetailTs.includes(st), `Missing MO stage ${st} in ManufacturingOrderDetailView`);
    }
    assert.match(erpTs, /assertMoMaterialsAndPickingReady/);
    assert.match(erpTs, /cancelManufacturingOrder/);
    const cancelBlock = extractBlock(erpTs, 'export async function cancelManufacturingOrder(');
    assert.match(cancelBlock, /moWorkorders/);
    assert.match(cancelBlock, /state:\s*'cancel'/);
  });

  // T3.3: Express API routes + PT SHI isolation & RBAC
  await recordAsync('T3.3', 'Endpoint Workcenter, BoM Operations & MO Workorders terdaftar dengan RBAC & isolasi PT SHI', async () => {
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
      ['/api/boms/:id/operations', 'get'],
      ['/api/boms/:id/operations', 'put'],
      ['/api/workcenters', 'get'],
      ['/api/workcenters', 'post'],
      ['/api/workcenters/:id', 'patch'],
      ['/api/manufacturing-orders/:id/workorders', 'post'],
      ['/api/mo-workorders/:id/start', 'post'],
      ['/api/mo-workorders/:id/pause', 'post'],
      ['/api/mo-workorders/:id/done', 'post'],
    ];

    for (const [p, m] of expectedRoutes) {
      assert.ok(
        routes.some((r) => r.path === p && r.methods.includes(m)),
        `Missing route ${m.toUpperCase()} ${p}`
      );
    }

    const shiOperator = makeCompany({
      id: 1,
      companyRole: 'manufacturer_maklon',
      role: 'operator_shi',
      allowedActions: {
        manufacturing: ['view', 'produce'],
      },
    });
    const shiViewer = makeCompany({
      id: 1,
      companyRole: 'manufacturer_maklon',
      role: 'viewer',
      allowedActions: {
        manufacturing: ['view'],
      },
    });
    const trdCo = makeCompany({ id: 2, code: 'TRD', companyRole: 'trading' });

    const resOperator = await runExpressMw(
      [
        requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
        requirePermission('manufacturing', 'produce', 1),
      ],
      {
        dbUser: makeUser({ role: 'operator_shi' }),
        activeCompany: shiOperator,
        activeCompanyId: 1,
        allowedCompanyIds: [1],
        allowedCompanies: [shiOperator],
      }
    );
    assert.equal(resOperator.nextCalled, true);

    const resViewer = await runExpressMw(
      [
        requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
        requirePermission('manufacturing', 'produce', 1),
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
        allowedCompanies: [shiOperator, trdCo],
      }
    );
    assert.equal(resTrading.status, 403);
    assert.equal((resTrading.body as { code?: string })?.code, 'COMPANY_ROLE_MISMATCH');
  });

  // T3.4: Backend routing -> auto mo_workorders -> sequential dependency -> timer & stage integration
  record('T3.4', 'Auto-generate mo_workorders dari bom_operations, dependency berurutan, durasi real & guard qc_passed', () => {
    const syncBlock = extractBlock(erpTs, 'export async function syncMoWorkordersFromBom(');
    assert.match(syncBlock, /from\(bomOperations\)/);
    assert.match(syncBlock, /isFirstWave \? 'ready' : 'pending'/);
    assert.match(syncBlock, /blockedByWorkorderId:\s*isFirstWave \? null : prevWoId/);

    const scheduleBlock = extractBlock(erpTs, 'export async function scheduleManufacturingOrder(');
    assert.match(scheduleBlock, /syncMoWorkordersFromBom/);

    const startBlock = extractBlock(erpTs, 'export async function startMoWorkorder(');
    assert.match(startBlock, /wc\.workingState === 'blocked'/);
    assert.match(startBlock, /unfinishedPredecessors/);
    assert.match(startBlock, /assertMoMaterialsAndPickingReady/);
    assert.match(startBlock, /state:\s*'progress'/);
    assert.match(startBlock, /nextMoStage = 'weighing_mixing'/);

    const pauseBlock = extractBlock(erpTs, 'export async function pauseMoWorkorder(');
    assert.match(pauseBlock, /state:\s*'ready'/);
    assert.match(pauseBlock, /startedAt:\s*null/);
    assert.match(pauseBlock, /durationRealMin:\s*totalRealMin\.toFixed\(4\)/);

    const doneBlock = extractBlock(erpTs, 'export async function doneMoWorkorder(');
    assert.match(doneBlock, /unfinishedPredecessors/);
    assert.match(doneBlock, /state:\s*'done'/);
    assert.match(doneBlock, /finishedAt:\s*now/);
    assert.match(doneBlock, /durationRealMin:\s*totalRealMin\.toFixed\(4\)/);
    assert.match(doneBlock, /blockedByWorkorderId:\s*null/);

    const advanceBlock = extractBlock(erpTs, 'export async function advanceManufacturingStage(');
    assert.match(advanceBlock, /nextStage === 'qc_passed'/);
    assert.match(advanceBlock, /from\(moWorkorders\)/);
  });

  // T3.5: Frontend replaces hardcoded workcenters & localStorage workorders with real API UI
  record('T3.5', 'UI Workcenter Config, BoM Routing & Tab Work Order MO membaca tabel DB nyata (tanpa hardcode/localStorage)', () => {
    // No hardcoded 3-workcenter array in ManufacturingSubViews.tsx
    assert.doesNotMatch(subViewsTs, /WC-TIMBANG-01/);
    assert.doesNotMatch(subViewsTs, /WC-FILLING-02/);
    assert.doesNotMatch(subViewsTs, /WC-QC-LAB/);
    assert.match(subViewsTs, /data\.workcenters/);
    assert.match(subViewsTs, /onCreateWorkcenter/);
    assert.match(subViewsTs, /onUpdateWorkcenter/);

    // No localStorage WO state in ManufacturingOrderDetailView.tsx
    assert.doesNotMatch(moDetailTs, /herbamaklon_mo_wo_state_v1_/);
    assert.doesNotMatch(moDetailTs, /EMPTY_WO_STATE/);
    assert.match(moDetailTs, /data\.moWorkorders/);
    assert.match(moDetailTs, /onStartMoWorkorder/);
    assert.match(moDetailTs, /onPauseMoWorkorder/);
    assert.match(moDetailTs, /onDoneMoWorkorder/);
    assert.match(moDetailTs, /onCreateMoWorkorder/);

    // BoM routing editor & App.tsx wiring
    assert.match(mfgViewTs, /onSaveBomOperations/);
    assert.match(mfgViewTs, /Operasi Routing \(Workcenter (?:&|&amp;) Durasi Work Order\)/);
    assert.match(modalsTs, /operations\?: Array/);
    assert.match(appTs, /'workcenters'/);
    assert.match(appTs, /'bomOperations'/);
    assert.match(appTs, /'moWorkorders'/);
    assert.match(appTs, /onCreateWorkcenter=/);
    assert.match(appTs, /onSaveBomOperations=/);
    assert.match(appTs, /onStartMoWorkorder=/);
    assert.match(appTs, /onPauseMoWorkorder=/);
    assert.match(appTs, /onDoneMoWorkorder=/);
  });

  console.log('\n=== TAHAP 1 / VERIFY_TAHAP3 (WORKCENTER, ROUTING & WORKORDER) RESULTS ===');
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
