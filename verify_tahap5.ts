import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Response } from 'express';
import { createApiApp } from './src/server/createApp.ts';
import {
  explodeKitComponents,
  normalizeBomType,
  validateByproductsCostShare,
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
      purchase: ['view', 'create_po'],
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
  const sql019 = readText('src/db/migrations/019_bom_kit_byproduct_subcontract.sql');
  const schemaTs = readText('src/db/schema.ts');
  const legacyTs = readText('src/db/legacyColumns.ts');
  const typesTs = readText('src/types/erp.ts');
  const bootstrapTs = readText('src/db/bootstrap.ts');
  const erpTs = readText('src/db/erp.ts');
  const step6Ts = readText('src/db/step6.ts');
  const modalsTs = readText('src/components/ErpModals.tsx');
  const bomSubViewTs = readText('src/components/odoo/OdooProductBomSubView.tsx');
  const pickingSheetTs = readText('src/components/odoo/OdooComponentPickingSheet.tsx');
  const moDetailTs = readText('src/components/odoo/ManufacturingOrderDetailView.tsx');
  const mfgViewTs = readText('src/components/odoo/OdooManufacturingView.tsx');
  const appTs = readText('src/App.tsx');

  // T5.1: Migration 019 idempotency, constraints, backfill, RLS & schema/types/legacy/bootstrap sync
  record('T5.1', 'Migration 019 idempoten, bom_type/subcontract/byproduct/alt/change_log, RLS & sinkronisasi', () => {
    assert.match(sql019, /^[\s\S]*BEGIN;[\s\S]*COMMIT;\s*$/);
    assert.doesNotMatch(sql019, /\b(DROP\s+TABLE|TRUNCATE)\b/i);

    // boms.bom_type & subcontract_vendor_id
    assert.match(sql019, /ALTER TABLE boms[\s\S]*ADD COLUMN IF NOT EXISTS bom_type TEXT NOT NULL DEFAULT 'manufacture'/i);
    assert.match(sql019, /chk_boms_bom_type/);
    assert.match(sql019, /'manufacture',\s*'kit',\s*'subcontract'/);
    assert.match(sql019, /ADD COLUMN IF NOT EXISTS subcontract_vendor_id[\s\S]*REFERENCES partners\(id\)/i);

    // Backfill from legacy notes
    assert.match(sql019, /UPDATE boms[\s\S]*SET bom_type = CASE/i);
    assert.match(sql019, /THEN 'kit'/i);
    assert.match(sql019, /THEN 'subcontract'/i);
    assert.match(sql019, /phantom/i);
    assert.match(sql019, /subkontrak/i);

    // bom_lines.alternative_group
    assert.match(sql019, /ALTER TABLE bom_lines[\s\S]*ADD COLUMN IF NOT EXISTS alternative_group/i);
    assert.match(sql019, /idx_bom_lines_bom_alt_group/i);

    // bom_byproducts & bom_change_log
    assert.match(sql019, /CREATE TABLE IF NOT EXISTS bom_byproducts/i);
    assert.match(sql019, /chk_bom_byproducts_cost_share/i);
    assert.match(sql019, /CREATE TABLE IF NOT EXISTS bom_change_log/i);

    // Multi-company RLS
    assert.match(sql019, /ALTER TABLE bom_byproducts ENABLE ROW LEVEL SECURITY/i);
    assert.match(sql019, /ALTER TABLE bom_change_log ENABLE ROW LEVEL SECURITY/i);
    assert.match(sql019, /CREATE POLICY rls_bom_byproducts_select ON bom_byproducts/i);
    assert.match(sql019, /CREATE POLICY rls_bom_byproducts_insert ON bom_byproducts/i);
    assert.match(sql019, /CREATE POLICY rls_bom_change_log_select ON bom_change_log/i);
    assert.match(sql019, /CREATE POLICY rls_bom_change_log_insert ON bom_change_log/i);

    // Sync schema.ts, legacyColumns.ts, types/erp.ts, bootstrap.ts
    assert.match(schemaTs, /bomType:\s*text\('bom_type'\)/);
    assert.match(schemaTs, /subcontractVendorId:\s*integer\('subcontract_vendor_id'\)/);
    assert.match(schemaTs, /alternativeGroup:\s*text\('alternative_group'\)/);
    assert.match(schemaTs, /export const bomByproducts = pgTable\('bom_byproducts'/);
    assert.match(schemaTs, /export const bomChangeLog = pgTable\('bom_change_log'/);
    assert.match(legacyTs, /bomType:\s*'manufacture'/);
    assert.match(legacyTs, /subcontractVendorId:\s*null/);
    assert.match(legacyTs, /alternativeGroup:\s*null/);
    assert.match(typesTs, /export interface BomByproduct/);
    assert.match(typesTs, /export interface BomChangeLogEntry/);
    assert.match(typesTs, /bomByproducts\?:\s*BomByproduct\[\]/);
    assert.match(typesTs, /bomChangeLogs\?:\s*BomChangeLogEntry\[\]/);
    assert.match(bootstrapTs, /hasMissingTahap5BomTypes/);
    assert.match(bootstrapTs, /019_bom_kit_byproduct_subcontract\.sql/);
  });

  // T5.2: Direct unit tests on normalizeBomType, validateByproductsCostShare, explodeKitComponents
  record('T5.2', 'Helper murni normalizeBomType, validateByproductsCostShare & explodeKitComponents (rekursif + anti-siklus)', () => {
    assert.equal(normalizeBomType('manufacture'), 'manufacture');
    assert.equal(normalizeBomType('kit'), 'kit');
    assert.equal(normalizeBomType('phantom'), 'kit');
    assert.equal(normalizeBomType('subcontract'), 'subcontract');
    assert.equal(normalizeBomType('subkontrak'), 'subcontract');
    assert.equal(normalizeBomType('unknown'), 'manufacture');
    assert.equal(normalizeBomType(null), 'manufacture');

    assert.equal(validateByproductsCostShare([{ costSharePct: 30 }, { costSharePct: 70 }]), 100);
    assert.equal(validateByproductsCostShare([{ costSharePct: 12.5 }, { costSharePct: 2.5 }]), 15);
    assert.throws(() => validateByproductsCostShare([{ costSharePct: 60 }, { costSharePct: 45 }]), /melebihi 100%/i);
    assert.throws(() => validateByproductsCostShare([{ costSharePct: -1 }]), /tidak boleh negatif/i);

    // Single-level kit explosion
    const singleExploded = explodeKitComponents(
      100, // Kit SKU
      4,
      [{ id: 1, productId: 100, bomType: 'kit', isActive: true, batchSize: 2 }],
      [
        { bomId: 1, componentId: 201, qtyPerBatch: 3, supplySource: 'factory_stock', allowancePct: 0, alternativeGroup: 'HERB-A' },
        { bomId: 1, componentId: 202, qtyPerBatch: 1, supplySource: 'trading_owned', allowancePct: 5, alternativeGroup: null },
      ]
    );
    assert.equal(singleExploded.length, 2);
    assert.equal(singleExploded[0].componentId, 201);
    assert.equal(singleExploded[0].qty, 6);
    assert.equal(singleExploded[0].alternativeGroup, 'HERB-A');
    assert.equal(singleExploded[0].fromKitBomId, 1);
    assert.equal(singleExploded[1].componentId, 202);
    assert.equal(singleExploded[1].qty, 2);

    // Multi-level nested kit explosion
    const nestedExploded = explodeKitComponents(
      100,
      2,
      [
        { id: 1, productId: 100, bomType: 'kit', isActive: true, batchSize: 1 },
        { id: 2, productId: 200, bomType: 'kit', isActive: true, batchSize: 1 },
      ],
      [
        { bomId: 1, componentId: 200, qtyPerBatch: 3, supplySource: 'factory_stock' },
        { bomId: 2, componentId: 301, qtyPerBatch: 5, supplySource: 'factory_stock' },
        { bomId: 2, componentId: 302, qtyPerBatch: 2, supplySource: 'client_provided' },
      ]
    );
    assert.equal(nestedExploded.length, 2);
    assert.equal(nestedExploded[0].componentId, 301);
    assert.equal(nestedExploded[0].qty, 30);
    assert.equal(nestedExploded[1].componentId, 302);
    assert.equal(nestedExploded[1].qty, 12);

    // Cycle protection (100 -> 200 -> 100) must terminate safely
    const cyclicExploded = explodeKitComponents(
      100,
      1,
      [
        { id: 1, productId: 100, bomType: 'kit', isActive: true, batchSize: 1 },
        { id: 2, productId: 200, bomType: 'kit', isActive: true, batchSize: 1 },
      ],
      [
        { bomId: 1, componentId: 200, qtyPerBatch: 1, supplySource: 'factory_stock' },
        { bomId: 2, componentId: 100, qtyPerBatch: 1, supplySource: 'factory_stock' },
      ]
    );
    assert.ok(Array.isArray(cyclicExploded) && cyclicExploded.length >= 1);
  });

  // T5.3: Express routes registered + PT SHI isolation / Trading 403 / Viewer 403
  await recordAsync('T5.3', 'Seluruh endpoint Tahap 3 terdaftar dengan isolasi PT SHI, RBAC & blokir Trading/Viewer', async () => {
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
      ['/api/boms/bulk-replace-component', 'post'],
      ['/api/boms/:id/type', 'patch'],
      ['/api/boms/:id/byproducts', 'put'],
      ['/api/bom-lines/:id/alternative-group', 'patch'],
      ['/api/boms/:id/subcontract-po', 'post'],
      ['/api/purchase-orders/:id/subcontract-resupply', 'post'],
      ['/api/purchase-orders/:id/subcontract-receive', 'post'],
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

  // T5.4: Server business logic verification (kit explosion, byproduct, alt group, change log, bulk replace, subcontract)
  record('T5.4', 'Logika server: ledakan kit, byproduct MO, alternatif picking, log perubahan BoM, ganti massal & subkontrak', () => {
    const createMoFromSoBlock = extractBlock(erpTs, 'export async function createManufacturingOrdersFromSalesOrder(');
    assert.match(createMoFromSoBlock, /explodeKitComponents/);

    const deliverSoBlock = extractBlock(erpTs, 'export async function deliverSalesOrder(');
    assert.match(deliverSoBlock, /explodeKitComponents/);

    const internalDoBlock = extractBlock(step6Ts, 'export async function validateInternalWarehouseDo(');
    assert.match(internalDoBlock, /activeKitByProduct|explodeKitComponents/);
    assert.match(internalDoBlock, /kitChildren/);

    const validateMoBlock = extractBlock(erpTs, 'export async function validateMoCompletion(');
    assert.match(validateMoBlock, /bomByproducts/);
    assert.match(validateMoBlock, /validateByproductsCostShare/);
    assert.match(validateMoBlock, /production_byproduct/);

    const pickBlock = extractBlock(erpTs, 'export async function pickComponentRequest(');
    assert.match(pickBlock, /substituteComponentId/);
    assert.match(pickBlock, /alternativeGroup/);
    assert.match(pickBlock, /effectiveComponentId/);

    const updateTypeBlock = extractBlock(erpTs, 'export async function updateBomType(');
    assert.match(updateTypeBlock, /logBomChange/);

    const saveByprodBlock = extractBlock(erpTs, 'export async function saveBomByproducts(');
    assert.match(saveByprodBlock, /validateByproductsCostShare/);
    assert.match(saveByprodBlock, /logBomChange/);

    const updateAltBlock = extractBlock(erpTs, 'export async function updateBomLineAlternativeGroup(');
    assert.match(updateAltBlock, /logBomChange/);

    const subPoBlock = extractBlock(erpTs, 'export async function createSubcontractPoFromBom(');
    assert.match(subPoBlock, /poScope:\s*'subcontract'/);

    const resupplyBlock = extractBlock(erpTs, 'export async function resupplySubcontractPo(');
    assert.match(resupplyBlock, /subcontract/);

    const receiveBlock = extractBlock(erpTs, 'export async function receiveSubcontractPo(');
    assert.match(receiveBlock, /stockLots/);

    const bulkBlock = extractBlock(erpTs, 'export async function bulkReplaceBomComponent(');
    assert.match(bulkBlock, /logBomChange/);
    assert.match(bulkBlock, /bomLines/);
  });

  // T5.5: UI wiring & legacy MO stage preservation
  record('T5.5', 'UI Tahap 3 terhubung lengkap (bomType, byproduct, subkontrak, alternatif, log, ganti massal) & stage lama utuh', () => {
    for (const st of ['draft', 'material_check', 'weighing_mixing', 'filling_packaging', 'qc_passed', 'done', 'cancelled']) {
      assert.ok(moDetailTs.includes(st), `Missing legacy stage ${st} in ManufacturingOrderDetailView`);
    }

    assert.match(bomSubViewTs, /bomType/);
    assert.doesNotMatch(bomSubViewTs, /Jenis BoM:\s*\$\{bomType\}/);

    assert.match(modalsTs, /bomType/);
    assert.match(modalsTs, /bomSubcontractVendorId/);
    assert.match(pickingSheetTs, /substituteComponentId/);
    assert.match(pickingSheetTs, /altCandidatesByComp/);

    assert.match(mfgViewTs, /Ganti Komponen Massal/);
    assert.match(mfgViewTs, /onUpdateBomType/);
    assert.match(mfgViewTs, /onSaveBomByproducts/);
    assert.match(mfgViewTs, /onUpdateBomLineAlternativeGroup/);
    assert.match(mfgViewTs, /onCreateSubcontractPo/);
    assert.match(mfgViewTs, /onResupplySubcontractPo/);
    assert.match(mfgViewTs, /onReceiveSubcontractPo/);
    assert.match(mfgViewTs, /onBulkReplaceBomComponent/);
    assert.match(mfgViewTs, /bomChangeLogs/);

    assert.match(appTs, /'bomByproducts'/);
    assert.match(appTs, /'bomChangeLogs'/);
    assert.match(appTs, /\/api\/boms\/\$\{bomId\}\/type/);
    assert.match(appTs, /\/api\/boms\/\$\{bomId\}\/byproducts/);
    assert.match(appTs, /\/api\/bom-lines\/\$\{bomLineId\}\/alternative-group/);
    assert.match(appTs, /\/api\/boms\/\$\{bomId\}\/subcontract-po/);
    assert.match(appTs, /\/api\/purchase-orders\/\$\{poId\}\/subcontract-resupply/);
    assert.match(appTs, /\/api\/purchase-orders\/\$\{poId\}\/subcontract-receive/);
    assert.match(appTs, /\/api\/boms\/bulk-replace-component/);
  });

  console.log('\n=== TAHAP 3 / VERIFY_TAHAP5 (BoM KIT, BYPRODUCT, SUBKONTRAK & ALTERNATIF) RESULTS ===');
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
