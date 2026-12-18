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
    email: 'leader@sentraherbal.co.id',
    displayName: 'Leader Produksi',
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
  const sql016 = readText('src/db/migrations/016_mo_backorder.sql');
  const schemaTs = readText('src/db/schema.ts');
  const typesTs = readText('src/types/erp.ts');
  const legacyTs = readText('src/db/legacyColumns.ts');
  const bootstrapTs = readText('src/db/bootstrap.ts');
  const erpTs = readText('src/db/erp.ts');
  const createAppTs = readText('src/server/createApp.ts');
  const moDetailTs = readText('src/components/odoo/ManufacturingOrderDetailView.tsx');
  const mfgViewTs = readText('src/components/odoo/OdooManufacturingView.tsx');
  const appTs = readText('src/App.tsx');

  // T2.1: Migration 016 idempotent + RLS + schema/bootstrap/legacy sync
  record('T2.1', 'Migration 016 idempotent/non-destruktif, RLS multi-company & sync schema/bootstrap', () => {
    assert.match(sql016, /^[\s\S]*BEGIN;[\s\S]*COMMIT;\s*$/);
    assert.doesNotMatch(sql016, /\b(DROP\s+TABLE|TRUNCATE|DELETE\s+FROM)\b/i);
    assert.match(sql016, /ADD COLUMN IF NOT EXISTS parent_mo_id INTEGER REFERENCES manufacturing_orders\(id\) ON DELETE SET NULL/i);
    assert.match(sql016, /ADD COLUMN IF NOT EXISTS backorder_sequence INTEGER NOT NULL DEFAULT 0/i);
    assert.match(sql016, /CREATE INDEX IF NOT EXISTS idx_mo_parent_mo_id/i);
    assert.match(sql016, /ALTER TABLE manufacturing_orders ENABLE ROW LEVEL SECURITY/i);
    assert.match(sql016, /CREATE POLICY rls_mo_select ON manufacturing_orders/i);
    assert.match(sql016, /CREATE POLICY rls_mo_insert ON manufacturing_orders/i);
    assert.match(sql016, /CREATE POLICY rls_mo_update ON manufacturing_orders/i);
    assert.match(sql016, /CREATE POLICY rls_mo_delete ON manufacturing_orders/i);

    assert.match(schemaTs, /parentMoId:\s*integer\('parent_mo_id'\)/);
    assert.match(schemaTs, /backorderSequence:\s*integer\('backorder_sequence'\)/);
    assert.match(typesTs, /parentMoId\?:\s*number \| null/);
    assert.match(typesTs, /backorderSequence\?:\s*number/);
    assert.match(legacyTs, /parentMoId:\s*null/);
    assert.match(legacyTs, /backorderSequence:\s*0/);
    assert.match(bootstrapTs, /hasMissingMoBackorder/);
    assert.match(bootstrapTs, /readMigrationSqlFile\('016_mo_backorder\.sql'\)/);
  });

  // T2.2: Existing MO stage values & workflow Step 1-8 preserved
  record('T2.2', 'Nilai stage MO lama tetap utuh & alur FG staging/FGT/konsumsi komponen terjaga', () => {
    for (const st of ['draft', 'material_check', 'weighing_mixing', 'filling_packaging', 'qc_passed', 'done', 'cancelled']) {
      assert.ok(moDetailTs.includes(st), `Missing MO stage ${st}`);
    }
    const validateBlock = extractBlock(erpTs, 'export async function validateMoCompletion(');
    assert.match(validateBlock, /WH-SHI\/FG-Production/);
    assert.match(validateBlock, /pending_warehouse/);
    assert.match(validateBlock, /status:\s*'consumed'/);
  });

  // T2.3: RBAC & Multi-Company Role Guard on validate-completion
  await recordAsync('T2.3', 'RBAC validate_mo & isolasi PT SHI pada endpoint validate-completion', async () => {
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
    assert.ok(
      routes.some(
        (r) => r.path === '/api/manufacturing-orders/:id/validate-completion' && r.methods.includes('post')
      )
    );
    assert.match(createAppTs, /createBackorder:\s*rawBody\.createBackorder === true/);

    const shiLeader = makeCompany({ id: 1, companyRole: 'manufacturer_maklon' });
    const shiOperator = makeCompany({
      id: 1,
      companyRole: 'manufacturer_maklon',
      role: 'operator_shi',
      allowedActions: {
        manufacturing: ['view', 'produce', 'complete_output'],
      },
    });
    const trdCo = makeCompany({ id: 2, code: 'TRD', companyRole: 'trading' });

    const resLeader = await runExpressMw(
      [
        requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
        requirePermission('manufacturing', 'validate_mo', 1),
      ],
      {
        dbUser: makeUser(),
        activeCompany: shiLeader,
        activeCompanyId: 1,
        allowedCompanyIds: [1, 2],
        allowedCompanies: [shiLeader, trdCo],
      }
    );
    assert.equal(resLeader.nextCalled, true);

    const resOperator = await runExpressMw(
      [
        requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
        requirePermission('manufacturing', 'validate_mo', 1),
      ],
      {
        dbUser: makeUser({ role: 'operator_shi' }),
        activeCompany: shiOperator,
        activeCompanyId: 1,
        allowedCompanyIds: [1],
        allowedCompanies: [shiOperator],
      }
    );
    assert.equal(resOperator.status, 403);

    const resTrading = await runExpressMw(
      [
        requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
        requirePermission('manufacturing', 'validate_mo', 1),
      ],
      {
        dbUser: makeUser(),
        activeCompany: trdCo,
        activeCompanyId: 2,
        allowedCompanyIds: [1, 2],
        allowedCompanies: [shiLeader, trdCo],
      }
    );
    assert.equal(resTrading.status, 403);
    assert.equal((resTrading.body as { code?: string })?.code, 'COMPANY_ROLE_MISMATCH');
  });

  // T2.4: Backend Partial Done + Backorder Creation Rules
  record('T2.4', 'Logika backend partial Done: Buat Backorder vs Tidak (anti-duplikasi SO & copy owner/BoM)', () => {
    const validateBlock = extractBlock(erpTs, 'export async function validateMoCompletion(');
    assert.match(validateBlock, /createBackorder\?:\s*boolean/);
    assert.match(validateBlock, /remainingForBackorder\s*>\s*0\.001/);
    assert.match(validateBlock, /shouldCreateBackorder/);
    assert.match(validateBlock, /autoCreatedFromSo:\s*false/);
    assert.match(validateBlock, /parentMoId:\s*mo\.id/);
    assert.match(validateBlock, /backorderSequence:\s*nextBackorderSeq/);
    assert.match(validateBlock, /ownerCompanyId:\s*mo\.ownerCompanyId \?\? shiCompanyId/);
    assert.match(validateBlock, /salesOrderId:\s*mo\.salesOrderId/);
    assert.match(validateBlock, /bomId:\s*mo\.bomId/);
    assert.match(validateBlock, /stage:\s*'draft'/);
    assert.match(validateBlock, /action:\s*'create_mo_backorder'/);
    assert.match(validateBlock, /backorderMo,/);
  });

  // T2.5: Frontend Backorder Dialog, Smart Button Count & Navigation
  record('T2.5', 'UI Dialog Backorder (Opsi A/B), smart button Backorders akurat & navigasi lintas MO', () => {
    assert.match(moDetailTs, /actualQty < targetQty - 0\.001/);
    assert.match(moDetailTs, /setBackorderDialogOpen\(true\)/);
    assert.match(moDetailTs, /Buat Backorder untuk Sisa Produksi\?/);
    assert.match(moDetailTs, /Tidak, tutup MO ini saja/);
    assert.match(moDetailTs, /createBackorder:\s*true/);
    assert.match(moDetailTs, /createBackorder:\s*false/);
    assert.match(moDetailTs, /childBackorders\.length/);
    assert.match(moDetailTs, /setDetailSubView\('backorders'\)/);
    assert.match(moDetailTs, /Backorder dari \{parentBackorderMo\.moNumber\}/);
    // Ensure WO-05 Done also triggers executeValidateWithShortageCheck (not direct bypass)
    assert.match(moDetailTs, /row\.id === 'WO-05'[\s\S]{0,350}executeValidateWithShortageCheck/);

    assert.match(mfgViewTs, /mo\.parentMoId/);
    assert.match(appTs, /res\?\.backorderMo/);
  });

  console.log('\n=== TAHAP 2 (MO BACKORDER) VERIFICATION RESULTS (T2.1 - T2.5) ===');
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
