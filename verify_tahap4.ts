import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Response } from 'express';
import { createApiApp } from './src/server/createApp.ts';
import { computeMoState } from './src/db/erp.ts';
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
  const sql018 = readText('src/db/migrations/018_mo_state_consumption_lot_unique.sql');
  const schemaTs = readText('src/db/schema.ts');
  const legacyTs = readText('src/db/legacyColumns.ts');
  const typesTs = readText('src/types/erp.ts');
  const bootstrapTs = readText('src/db/bootstrap.ts');
  const erpTs = readText('src/db/erp.ts');
  const createAppTs = readText('src/server/createApp.ts');
  const modalsTs = readText('src/components/ErpModals.tsx');
  const mfgViewTs = readText('src/components/odoo/OdooManufacturingView.tsx');
  const moDetailTs = readText('src/components/odoo/ManufacturingOrderDetailView.tsx');
  const appTs = readText('src/App.tsx');

  // T4.1: Migration 018 idempotency, constraints, backfill, dedup unique lot index, RLS, & schema/types/legacy/bootstrap sync
  record('T4.1', 'Migration 018 idempoten, constraint state/consumption, unique lot index, RLS & sinkronisasi', () => {
    assert.match(sql018, /^[\s\S]*BEGIN;[\s\S]*COMMIT;\s*$/);
    assert.doesNotMatch(sql018, /\b(DROP\s+TABLE|TRUNCATE)\b/i);

    // Columns & check constraints
    assert.match(sql018, /ALTER TABLE manufacturing_orders[\s\S]*ADD COLUMN IF NOT EXISTS state TEXT NOT NULL DEFAULT 'confirmed'/i);
    assert.match(sql018, /chk_manufacturing_orders_state/);
    assert.match(sql018, /'draft',\s*'confirmed',\s*'progress',\s*'to_close',\s*'done',\s*'cancel'/);
    assert.match(sql018, /ALTER TABLE boms[\s\S]*ADD COLUMN IF NOT EXISTS consumption TEXT NOT NULL DEFAULT 'flexible'/i);
    assert.match(sql018, /chk_boms_consumption/);
    assert.match(sql018, /'flexible',\s*'warning',\s*'strict'/);

    // Backfill & index
    assert.match(sql018, /UPDATE manufacturing_orders mo[\s\S]*SET state = CASE/i);
    assert.match(sql018, /CREATE INDEX IF NOT EXISTS idx_mo_company_state/i);

    // Non-destructive dedup + partial unique index on (company_id, batch_lot_number)
    assert.match(sql018, /'-DUP-'\s*\|\|\s*mo\.id::text/i);
    assert.match(sql018, /CREATE UNIQUE INDEX IF NOT EXISTS idx_mo_company_batch_lot_uq/i);
    assert.match(sql018, /ON manufacturing_orders \(company_id, batch_lot_number\)/i);

    // Multi-company RLS
    assert.match(sql018, /ALTER TABLE manufacturing_orders ENABLE ROW LEVEL SECURITY/i);
    assert.match(sql018, /ALTER TABLE boms ENABLE ROW LEVEL SECURITY/i);
    assert.match(sql018, /CREATE POLICY rls_mo_select ON manufacturing_orders/i);
    assert.match(sql018, /CREATE POLICY rls_mo_insert ON manufacturing_orders/i);
    assert.match(sql018, /CREATE POLICY rls_mo_update ON manufacturing_orders/i);
    assert.match(sql018, /CREATE POLICY rls_mo_delete ON manufacturing_orders/i);

    // Sync schema.ts, legacyColumns.ts, types/erp.ts, bootstrap.ts
    assert.match(schemaTs, /consumption:\s*text\('consumption'\)\.notNull\(\)\.default\('flexible'\)/);
    assert.match(schemaTs, /state:\s*text\('state'\)\.notNull\(\)\.default\('confirmed'\)/);
    assert.match(legacyTs, /consumption:\s*'flexible'/);
    assert.match(legacyTs, /state/);
    assert.match(typesTs, /consumption\?:\s*'flexible'\s*\|\s*'warning'\s*\|\s*'strict'/);
    assert.match(typesTs, /state\?:\s*'draft'\s*\|\s*'confirmed'\s*\|\s*'progress'\s*\|\s*'to_close'\s*\|\s*'done'\s*\|\s*'cancel'/);
    assert.match(bootstrapTs, /hasMissingTahap4StateConsumption/);
    assert.match(bootstrapTs, /018_mo_state_consumption_lot_unique\.sql/);
  });

  // T4.2: Direct unit tests on exported computeMoState(stage, workorders)
  record('T4.2', 'Fungsi tunggal computeMoState menghitung 6 state ala Odoo dari stage & workorders', () => {
    // Terminal / explicit stages
    assert.equal(computeMoState('cancelled', []), 'cancel');
    assert.equal(computeMoState('cancelled', [{ state: 'progress' }]), 'cancel');
    assert.equal(computeMoState('done', []), 'done');
    assert.equal(computeMoState('done', [{ state: 'ready' }]), 'done');
    assert.equal(computeMoState('draft', []), 'draft');
    assert.equal(computeMoState('qc_passed', []), 'to_close');

    // material_check without active WOs -> confirmed
    assert.equal(computeMoState('material_check', []), 'confirmed');
    assert.equal(computeMoState('material_check', [{ state: 'ready' }, { state: 'pending' }]), 'confirmed');
    // Cancelled WOs ignored
    assert.equal(computeMoState('material_check', [{ state: 'cancel' }]), 'confirmed');

    // Progress from stage or WOs
    assert.equal(computeMoState('weighing_mixing', []), 'progress');
    assert.equal(computeMoState('filling_packaging', []), 'progress');
    assert.equal(computeMoState('material_check', [{ state: 'progress' }, { state: 'pending' }]), 'progress');
    assert.equal(computeMoState('material_check', [{ state: 'done' }, { state: 'ready' }]), 'progress');

    // All non-cancel WOs done -> to_close
    assert.equal(computeMoState('material_check', [{ state: 'done' }, { state: 'done' }]), 'to_close');
    assert.equal(computeMoState('weighing_mixing', [{ state: 'done' }, { state: 'cancel' }]), 'to_close');
    assert.equal(computeMoState('filling_packaging', [{ state: 'done' }]), 'to_close');
  });

  // T4.3: Express routes, RBAC, Trading isolation & 409/403 status mapping
  await recordAsync('T4.3', 'Endpoint consumption/qty-to-produce/reset-to-draft terdaftar, RBAC & isolasi Trading + HTTP 409/403', async () => {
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
      ['/api/boms/:id/consumption', 'patch'],
      ['/api/manufacturing-orders/:id/qty-to-produce', 'patch'],
      ['/api/manufacturing-orders/:id/reset-to-draft', 'post'],
      ['/api/manufacturing-orders/:id/validate-completion', 'post'],
    ];
    for (const [p, m] of expectedRoutes) {
      assert.ok(
        routes.some((r) => r.path === p && r.methods.includes(m)),
        `Missing route ${m.toUpperCase()} ${p}`
      );
    }

    // Status code mapping in createApp.ts
    assert.match(createAppTs, /CONSUMPTION_VARIANCE_CONFIRMATION_REQUIRED/);
    assert.match(createAppTs, /status\(409\)/);
    assert.match(createAppTs, /CONSUMPTION_STRICT_BLOCKED/);
    assert.match(createAppTs, /status\(403\)/);
    assert.match(createAppTs, /confirmConsumptionVariance/);
    assert.match(createAppTs, /backorderLotNumber/);

    const shiPpic = makeCompany({ id: 1, companyRole: 'manufacturer_maklon', role: 'ppic_shi' });
    const shiViewer = makeCompany({
      id: 1,
      companyRole: 'manufacturer_maklon',
      role: 'viewer',
      allowedActions: { manufacturing: ['view'] },
    });
    const trdCo = makeCompany({ id: 2, code: 'TRD', companyRole: 'trading' });

    const resPpic = await runExpressMw(
      [
        requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
        requirePermission('manufacturing', 'create_mo', 1),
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
        requirePermission('manufacturing', 'create_mo', 1),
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
        requirePermission('manufacturing', 'create_mo', 1),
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

  // T4.4: Server consumption policy, manager override, backorder unique lot, update qty & reset draft guards
  record('T4.4', 'Logika server kontrol konsumsi (flexible/warning/strict), backorder lot unik, ubah qty & reset draft', () => {
    assert.match(erpTs, /MANAGER_OVERRIDE_ROLES = new Set<string>\(\['admin', 'manager'\]\)/);
    assert.match(erpTs, /ctx\.approvalLevel >= 2/);
    assert.match(erpTs, /async function assertUniqueBatchLot\(/);
    assert.match(erpTs, /async function generateUniqueBackorderLot\(/);

    const validateBlock = extractBlock(erpTs, 'export async function validateMoCompletion(');
    assert.match(validateBlock, /normalizeBomConsumption/);
    assert.match(validateBlock, /CONSUMPTION_STRICT_BLOCKED/);
    assert.match(validateBlock, /CONSUMPTION_VARIANCE_CONFIRMATION_REQUIRED/);
    assert.match(validateBlock, /isManagerOverrideAllowed/);
    assert.match(validateBlock, /generateUniqueBackorderLot/);
    assert.match(validateBlock, /assertUniqueBatchLot/);
    assert.match(validateBlock, /splitSequence/);
    assert.match(validateBlock, /computeMoState\('done', \[\]\)/);
    assert.match(validateBlock, /computeMoState\('draft', \[\]\)/);

    const updateBomConsBlock = extractBlock(erpTs, 'export async function updateBomConsumption(');
    assert.match(updateBomConsBlock, /VALID_BOM_CONSUMPTION_MODES|normalizeBomConsumption/);

    const updateQtyBlock = extractBlock(erpTs, 'export async function updateMoQtyToProduce(');
    assert.match(updateQtyBlock, /moMaterialMoves/);
    assert.match(updateQtyBlock, /computeMoState\(mo\.stage, existingWos\)/);

    const resetDraftBlock = extractBlock(erpTs, 'export async function resetMoToDraft(');
    assert.match(resetDraftBlock, /stage:\s*'draft'/);
    assert.match(resetDraftBlock, /computeMoState\('draft', \[\]\)/);
    assert.match(resetDraftBlock, /qtyConsumed/);

    const scheduleBlock = extractBlock(erpTs, 'export async function scheduleManufacturingOrder(');
    assert.match(scheduleBlock, /syncMoState\(tx, mo\.id\)/);
    assert.match(scheduleBlock, /assertUniqueBatchLot/);

    const doneWoBlock = extractBlock(erpTs, 'export async function doneMoWorkorder(');
    assert.match(doneWoBlock, /syncMoState\(tx, mo\.id\)/);
  });

  // T4.5: Frontend UI wiring & legacy stage preservation
  record('T4.5', 'UI state bar 5-tahap, stage lama utuh, kebijakan konsumsi, ubah qty, reset draft & lot backorder', () => {
    // All 7 legacy stages preserved
    for (const st of ['draft', 'material_check', 'weighing_mixing', 'filling_packaging', 'qc_passed', 'done', 'cancelled']) {
      assert.ok(moDetailTs.includes(st), `Missing legacy stage ${st} in ManufacturingOrderDetailView`);
    }

    // 5-step Odoo state bar + consumption badge & variance dialog
    assert.match(moDetailTs, /to_close/);
    assert.match(moDetailTs, /Konsumsi:/);
    assert.match(moDetailTs, /consumptionWarnOpen/);
    assert.match(moDetailTs, /confirmConsumptionVariance/);
    assert.match(moDetailTs, /Ubah qty produksi/);
    assert.match(moDetailTs, /Kembali ke Draft/);
    assert.match(moDetailTs, /backorderLotInput/);
    assert.match(moDetailTs, /backorderLotNumber/);

    // BoM modal & detail form
    assert.match(modalsTs, /bomConsumption/);
    assert.match(modalsTs, /consumption\?:\s*'flexible'\s*\|\s*'warning'\s*\|\s*'strict'/);
    assert.match(mfgViewTs, /onUpdateBomConsumption/);
    assert.match(mfgViewTs, /Kontrol Konsumsi/);
    assert.match(mfgViewTs, /onUpdateMoQtyToProduce/);
    assert.match(mfgViewTs, /onResetMoToDraft/);

    // App.tsx wiring
    assert.match(appTs, /onUpdateBomConsumption=/);
    assert.match(appTs, /onUpdateMoQtyToProduce=/);
    assert.match(appTs, /onResetMoToDraft=/);
    assert.match(appTs, /\/api\/boms\/\$\{bomId\}\/consumption/);
    assert.match(appTs, /\/api\/manufacturing-orders\/\$\{moId\}\/qty-to-produce/);
    assert.match(appTs, /\/api\/manufacturing-orders\/\$\{moId\}\/reset-to-draft/);
  });

  console.log('\n=== TAHAP 2 / VERIFY_TAHAP4 (STATE MO ALA ODOO & KONTROL KONSUMSI) RESULTS ===');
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
