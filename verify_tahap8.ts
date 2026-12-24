import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Response } from 'express';
import { createApiApp } from './src/server/createApp.ts';
import {
  allocateProportionalComponentMoves,
  computeInitialMoSplits,
  validateMoSplitLines,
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

async function main() {
  // T8.1 — Migration 022 idempotency, RLS, and schema/legacy/types/bootstrap sync
  record('T8.1', 'Migration 022 idempoten, responsible_name, RLS & sinkronisasi', () => {
    const mig = readText('src/db/migrations/022_mo_split_responsible.sql');
    assert.match(mig, /BEGIN;/i);
    assert.match(mig, /COMMIT;/i);
    assert.match(mig, /ADD COLUMN IF NOT EXISTS responsible_name TEXT/i);
    assert.match(mig, /idx_mo_parent_split_seq/i);
    assert.match(mig, /ENABLE ROW LEVEL SECURITY/i);

    const schema = readText('src/db/schema.ts');
    const moBlock = schema.slice(schema.indexOf('export const manufacturingOrders = pgTable'));
    assert.match(moBlock, /responsibleName:\s*text\('responsible_name'\)/);

    const legacy = readText('src/db/legacyColumns.ts');
    assert.match(legacy, /responsibleName:\s*null/);

    const types = readText('src/types/erp.ts');
    assert.match(types, /responsibleName\?:\s*string \| null;/);

    const bootstrap = readText('src/db/bootstrap.ts');
    assert.match(bootstrap, /022_mo_split_responsible\.sql/);
    assert.match(bootstrap, /hasMissingTahap8SplitMo/);
  });

  // T8.2 — Direct runtime tests: initial split, mismatch rejected, progress rejected, exact sum & proportional moves
  record('T8.2', 'Validasi split: total tidak sama ditolak, progress ditolak, qty & bahan proporsional', () => {
    // computeInitialMoSplits: ceil(qty / maxBatch) and min(maxBatch, remaining)
    const split3 = computeInitialMoSplits(250, 100);
    assert.equal(split3.splitCount, 3);
    assert.deepEqual(split3.qtys, [100, 100, 50]);

    const splitExact = computeInitialMoSplits(300, 150);
    assert.equal(splitExact.splitCount, 2);
    assert.deepEqual(splitExact.qtys, [150, 150]);

    // Total mismatch rejected
    assert.throws(
      () =>
        validateMoSplitLines(
          250,
          [
            { qty: 100, scheduledDate: '2026-12-20', batchLotNumber: 'LOT-A1' },
            { qty: 120, scheduledDate: '2026-12-21', batchLotNumber: 'LOT-A2' },
          ],
          { moState: 'confirmed', hasConsumptionOrOutput: false, requireManualLot: true }
        ),
      /harus sama persis/i
    );

    // MO in progress / to_close / done / cancel rejected
    for (const blockedState of ['progress', 'to_close', 'done', 'cancel']) {
      assert.throws(
        () =>
          validateMoSplitLines(
            200,
            [
              { qty: 100, scheduledDate: '2026-12-20', batchLotNumber: 'LOT-A1' },
              { qty: 100, scheduledDate: '2026-12-21', batchLotNumber: 'LOT-A2' },
            ],
            { moState: blockedState, hasConsumptionOrOutput: false, requireManualLot: true }
          ),
        /draft atau confirmed/i
      );
    }

    // Consumption / output present rejected
    assert.throws(
      () =>
        validateMoSplitLines(
          200,
          [
            { qty: 100, scheduledDate: '2026-12-20', batchLotNumber: 'LOT-A1' },
            { qty: 100, scheduledDate: '2026-12-21', batchLotNumber: 'LOT-A2' },
          ],
          { moState: 'confirmed', hasConsumptionOrOutput: true, requireManualLot: true }
        ),
      /konsumsi komponen|hasil produksi/i
    );

    // Manual lot rules honored (confirmed requires lot; draft allows empty; expiry <= schedule rejected)
    assert.throws(
      () =>
        validateMoSplitLines(
          200,
          [
            { qty: 100, scheduledDate: '2026-12-20', batchLotNumber: '' },
            { qty: 100, scheduledDate: '2026-12-21', batchLotNumber: 'LOT-A2' },
          ],
          { moState: 'confirmed', hasConsumptionOrOutput: false, requireManualLot: true }
        ),
      /wajib diisi secara manual/i
    );
    assert.throws(
      () =>
        validateMoSplitLines(
          200,
          [
            { qty: 100, scheduledDate: '2026-12-20', batchLotNumber: 'LOT-A1', expiryDate: '2026-12-20' },
            { qty: 100, scheduledDate: '2026-12-21', batchLotNumber: 'LOT-A2' },
          ],
          { moState: 'confirmed', hasConsumptionOrOutput: false, requireManualLot: true }
        ),
      /harus lebih besar dari tanggal produksi/i
    );
    // Inconsistent expiry for same lot across split rows rejected
    assert.throws(
      () =>
        validateMoSplitLines(
          200,
          [
            { qty: 100, scheduledDate: '2026-12-20', batchLotNumber: 'lot-same', expiryDate: '2028-01-01' },
            { qty: 100, scheduledDate: '2026-12-21', batchLotNumber: 'LOT-SAME', expiryDate: '2028-02-01' },
          ],
          { moState: 'confirmed', hasConsumptionOrOutput: false, requireManualLot: true }
        ),
      /tidak konsisten/i
    );

    // Valid split: total qty equals original qty exactly
    const valid = validateMoSplitLines(
      250,
      [
        { qty: 100, responsibleName: 'Andi', scheduledDate: '2026-12-20', batchLotNumber: '  lot  01 ', expiryDate: '2028-12-20' },
        { qty: 100, responsibleName: 'Budi', scheduledDate: '2026-12-21', batchLotNumber: 'lot 02', expiryDate: '2028-12-21' },
        { qty: 50, responsibleName: 'Citra', scheduledDate: '2026-12-22', batchLotNumber: 'lot 03', expiryDate: '2028-12-22' },
      ],
      { moState: 'confirmed', hasConsumptionOrOutput: false, requireManualLot: true }
    );
    const sumValid = Number(valid.reduce((acc, l) => acc + l.qty, 0).toFixed(2));
    assert.equal(sumValid, 250);
    assert.equal(valid[0].batchLotNumber, 'LOT 01');

    // Draft split allows empty lots
    const validDraft = validateMoSplitLines(
      200,
      [
        { qty: 120, scheduledDate: '2026-12-20', batchLotNumber: '' },
        { qty: 80, scheduledDate: '2026-12-21', batchLotNumber: '' },
      ],
      { moState: 'draft', hasConsumptionOrOutput: false, requireManualLot: false }
    );
    assert.equal(validDraft.length, 2);
    assert.equal(validDraft[0].qty + validDraft[1].qty, 200);

    // Proportional component moves preserve exact totals (including rounding residual)
    const allocated = allocateProportionalComponentMoves(
      [
        { componentId: 1, supplySource: 'factory_stock', qtyRequired: 10 },
        { componentId: 2, supplySource: 'client_provided', qtyRequired: 5.5 },
      ],
      300,
      [100, 100, 100]
    );
    assert.equal(allocated.length, 3);
    const comp1Sum = Number(allocated.reduce((s, part) => s + part[0].qtyRequired, 0).toFixed(3));
    const comp2Sum = Number(allocated.reduce((s, part) => s + part[1].qtyRequired, 0).toFixed(3));
    assert.equal(comp1Sum, 10);
    assert.equal(comp2Sum, 5.5);
    assert.equal(allocated[0][0].qtyRequired, 3.333);
    assert.equal(allocated[1][0].qtyRequired, 3.333);
    assert.equal(allocated[2][0].qtyRequired, 3.334);
  });

  // T8.3 — Express route exists with PT SHI isolation & RBAC blocking Trading and Viewer
  await recordAsync('T8.3', 'Endpoint POST /api/manufacturing-orders/:id/split blokir Trading & Viewer', async () => {
    const app = createApiApp();
    const router = (app as unknown as { _router?: { stack?: Array<{ route?: { path?: string; methods?: Record<string, boolean> } }> } })._router;
    const routes = (router?.stack ?? [])
      .filter((layer) => layer.route?.path)
      .map((layer) => ({
        path: layer.route!.path!,
        methods: layer.route!.methods ?? {},
      }));
    const splitRoute = routes.find((r) => r.path === '/api/manufacturing-orders/:id/split' && r.methods.post);
    assert.ok(splitRoute, 'POST /api/manufacturing-orders/:id/split route must be registered');

    const tradingCompany = {
      companyId: 2,
      companyCode: 'TRD',
      companyName: 'PT Trading',
      companyRole: 'trading',
      role: 'ppic',
      isActive: true,
    } as unknown as CompanyAccessInfo;
    const shiViewer = {
      companyId: 1,
      companyCode: 'SHI',
      companyName: 'PT SHI',
      companyRole: 'manufacturer_maklon',
      role: 'viewer',
      isActive: true,
    } as unknown as CompanyAccessInfo;
    const mockUser = { id: 10, role: 'staff', email: 'test@shi.id' } as unknown as PublicDbUser;

    const tradingCheck = await runExpressMw(
      [requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] })],
      { activeCompany: tradingCompany, dbUser: mockUser }
    );
    assert.equal(tradingCheck.status, 403, 'Trading company must receive HTTP 403');

    const viewerCheck = await runExpressMw(
      [requirePermission('manufacturing', 'create_mo')],
      { activeCompany: shiViewer, dbUser: mockUser }
    );
    assert.equal(viewerCheck.status, 403, 'Viewer must receive HTTP 403');
  });

  // T8.4 — Server transaction logic updates original MO, creates children, reallocates moves, creates workorders, writes audit log
  record('T8.4', 'Transaksi splitManufacturingOrder: MO asal, child MO, material moves, workorders & audit log', () => {
    const erp = readText('src/db/erp.ts');
    const fnBlock = extractBlock(erp, 'export async function splitManufacturingOrder(');
    assert.match(fnBlock, /db\.transaction\(/);
    assert.match(fnBlock, /ctx\.companyRole === 'trading'/);
    assert.match(fnBlock, /validateMoSplitLines\(/);
    assert.match(fnBlock, /assertUniqueBatchLot\(/);
    assert.match(fnBlock, /assertConsistentLotExpiry\(/);
    assert.match(fnBlock, /allocateProportionalComponentMoves\(/);
    assert.match(fnBlock, /parentMoId:\s*mo\.id/);
    assert.match(fnBlock, /splitSequence:\s*nextSplitSeq/);
    assert.match(fnBlock, /getNextCompanySequence\(tx,\s*shiCompanyId,\s*'MO'\)/);
    assert.match(fnBlock, /bomVersionSnapshot:/);
    assert.match(fnBlock, /bomBatchSizeSnapshot:/);
    assert.match(fnBlock, /clientId:\s*mo\.clientId/);
    assert.match(fnBlock, /reserveFromLots\(/);
    assert.match(fnBlock, /syncMoWorkordersFromBom\(/);
    assert.match(fnBlock, /action:\s*'split_mo'/);
  });

  // T8.5 — UI Pecah Produksi button, dialog fields, editable table, exact-sum gate & diff display
  record('T8.5', 'UI Pecah Produksi lengkap dengan Ukuran Batch Maksimum, Jumlah Split, tabel baris & sisa selisih', () => {
    const view = readText('src/components/odoo/ManufacturingOrderDetailView.tsx');
    assert.match(view, /t\('manufacturing\.detail\.btnSplitMo'\)/);
    assert.match(view, /t\('manufacturing\.detail\.spMaxBatch'\)/);
    assert.match(view, /t\('manufacturing\.detail\.spCountLabel'\)/);
    assert.match(view, /t\('manufacturing\.detail\.spColResp'\)/);
    assert.match(view, /t\('manufacturing\.detail\.spColSched'\)/);
    assert.match(view, /t\('manufacturing\.detail\.spColLot'\)/);
    assert.match(view, /t\('manufacturing\.detail\.spColExp'\)/);
    assert.match(view, /t\('manufacturing\.detail\.spAddRow'\)/);
    assert.match(view, /t\('manufacturing\.detail\.spDiffLabel'/);
    assert.match(view, /disabled=\{!splitCanSubmit\}/);
    assert.match(view, /Math\.abs\(splitDiff\) <= 0\.001/);
    assert.match(view, /canSplitMo =/);
    assert.match(view, /!isTradingCompany/);

    const app = readText('src/App.tsx');
    assert.match(app, /\/api\/manufacturing-orders\/\$\{moId\}\/split/);
  });

  let passed = 0;
  let failed = 0;
  for (const r of results) {
    if (r.status === 'PASS') passed += 1;
    else failed += 1;
    console.log(`[${r.status}] ${r.id} - ${r.name}${r.status === 'FAIL' ? `: ${r.detail}` : ''}`);
  }
  console.log(`\nTahap Split MO (verify_tahap8) summary: ${passed}/${results.length} PASSED, ${failed} FAILED`);
  if (failed > 0) process.exit(1);
}

main();
