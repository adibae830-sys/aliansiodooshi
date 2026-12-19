import 'dotenv/config';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  getErpWorkspace,
  resolveWorkspaceDataNeeds,
  VALID_WORKSPACE_TABLES,
} from './src/db/erp.ts';
import { runWithPerfTracker } from './src/server/perfTiming.ts';
import { pool } from './src/db/index.ts';

interface TestResult {
  id: string;
  name: string;
  status: 'PASS' | 'FAIL';
  detail: string;
}

const results: TestResult[] = [];

async function record(id: string, name: string, fn: () => void | Promise<void>) {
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

function countEnabledSlots(need: Record<string, unknown>): number {
  return Object.entries(need).filter(
    ([k, v]) =>
      !['full', 'useTables', 'loadedTables', 'allCompanies', 'settingsBundle', 'qualityBundle'].includes(
        k
      ) && v === true
  ).length;
}

async function main() {
  await pool.query('SELECT 1');

  await record(
    'T10.1',
    '?tables= whitelist rejects empty/invalid names with 400 and never falls back to full=true',
    () => {
      assert.ok(VALID_WORKSPACE_TABLES.size >= 60, 'Expected >= 60 whitelisted workspace tables');
      assert.ok(VALID_WORKSPACE_TABLES.has('manufacturingOrders'));
      assert.ok(VALID_WORKSPACE_TABLES.has('moWorkorders'));
      assert.ok(!VALID_WORKSPACE_TABLES.has('users'));
      assert.ok(!VALID_WORKSPACE_TABLES.has('invalid_foo'));

      // resolveWorkspaceDataNeeds must never set full=true when explicit tables array is given
      const invalidNeed = resolveWorkspaceDataNeeds(undefined, ['invalid_foo']);
      assert.equal(invalidNeed.full, false, 'invalid tables must not fall back to full=true');
      assert.equal(invalidNeed.useTables, true);
      assert.equal(countEnabledSlots(invalidNeed as unknown as Record<string, unknown>), 0);

      const emptyNeed = resolveWorkspaceDataNeeds(undefined, []);
      assert.equal(emptyNeed.full, false, 'empty tables array must not fall back to full=true');
      assert.equal(countEnabledSlots(emptyNeed as unknown as Record<string, unknown>), 0);

      // Verify Express route enforces 400 INVALID_WORKSPACE_TABLES
      const serverSrc = readText('src/server/createApp.ts');
      assert.ok(serverSrc.includes("const hasTablesParam = typeof req.query.tables === 'string';"));
      assert.ok(serverSrc.includes("const invalidTables = rawList.filter((t) => !VALID_WORKSPACE_TABLES.has(t));"));
      assert.ok(serverSrc.includes('if (rawList.length === 0 || invalidTables.length > 0)'));
      assert.ok(serverSrc.includes("return res.status(400).json({"));
      assert.ok(serverSrc.includes("code: 'INVALID_WORKSPACE_TABLES'"));
    }
  );

  await record(
    'T10.2',
    '?tables= returns identical data to ?modules= for the same tables and runs far fewer queries',
    async () => {
      // Case A: contacts (partners)
      const modContacts = await getErpWorkspace(1, false, null, null, ['contacts']);
      const tblPartners = await getErpWorkspace(1, false, null, null, undefined, ['partners']);
      assert.deepEqual(
        tblPartners.partners,
        modContacts.partners,
        'partners slice must match identically between ?tables= and ?modules='
      );
      assert.deepEqual(tblPartners.loadedTables, ['partners']);

      // Case B: manufacturing MO core slice
      const moTables = [
        'manufacturingOrders',
        'moMaterialMoves',
        'moWorkorders',
        'componentPickingRequests',
        'productionOutputs',
        'fgReceiptTransfers',
        'stockLots',
      ];
      const { tracker: modTracker, result: modMfg } = await runWithPerfTracker(() =>
        getErpWorkspace(1, false, null, null, ['manufacturing'])
      );
      const { tracker: tblTracker, result: tblMo } = await runWithPerfTracker(() =>
        getErpWorkspace(1, false, null, null, undefined, moTables)
      );

      for (const key of moTables as Array<keyof typeof tblMo>) {
        assert.deepEqual(
          tblMo[key],
          modMfg[key],
          `Slice "${String(key)}" must be identical between ?tables= and ?modules=manufacturing`
        );
      }

      const modQueries = modTracker.entries.filter((e) => e.name.startsWith('q_')).length;
      const tblQueries = tblTracker.entries.filter((e) => e.name.startsWith('q_')).length;
      assert.ok(
        tblQueries < modQueries,
        `Expected ?tables= MO query count (${tblQueries}) < ?modules=manufacturing (${modQueries})`
      );

      const modSlots = countEnabledSlots(
        resolveWorkspaceDataNeeds(['manufacturing']) as unknown as Record<string, unknown>
      );
      const tblSlots = countEnabledSlots(
        resolveWorkspaceDataNeeds(undefined, moTables) as unknown as Record<string, unknown>
      );
      assert.equal(tblSlots, moTables.length);
      assert.ok(tblSlots < modSlots, `Expected MC slots (${tblSlots}) < manufacturing (${modSlots})`);
    }
  );

  await record(
    'T10.3',
    '?skipPrefs=1 skips getUserPreferences and omits userPreferences from response',
    () => {
      const serverSrc = readText('src/server/createApp.ts');
      assert.ok(
        serverSrc.includes("const skipPrefs = req.query.skipPrefs === '1' || req.query.skipPrefs === 'true';"),
        'Missing skipPrefs query parsing'
      );
      assert.ok(
        serverSrc.includes('skipPrefs\n              ? Promise.resolve(undefined)\n              : timeAsync(\'user_preferences\', () => getUserPreferences(req.dbUser!.id))') ||
          (serverSrc.includes('? Promise.resolve(undefined)') && serverSrc.includes('getUserPreferences(req.dbUser!.id)')),
        'getUserPreferences must be skipped when skipPrefs is true'
      );
      assert.ok(
        serverSrc.includes('...(skipPrefs ? {} : { userPreferences })'),
        'userPreferences field must be omitted when skipPrefs=1'
      );

      const appSrc = readText('src/App.tsx');
      assert.ok(
        appSrc.includes("skipPrefs: true") && appSrc.includes("background: true"),
        'refreshAfterMutation must pass skipPrefs: true and background: true'
      );
    }
  );

  await record(
    'T10.4',
    'No refreshAfterMutation is awaited in App.tsx; REFRESH_SETS, 300ms coalescing, and sync UI exist',
    () => {
      const appSrc = readText('src/App.tsx');
      const awaitMatches = appSrc.match(/await\s+refreshAfterMutation\s*\(/g) || [];
      assert.equal(
        awaitMatches.length,
        0,
        `Found ${awaitMatches.length} awaited refreshAfterMutation call(s) in src/App.tsx`
      );

      assert.ok(appSrc.includes('const REFRESH_SETS = {'), 'Missing REFRESH_SETS constant');
      assert.ok(appSrc.includes('const REFRESH_COALESCE_MS = 300;'), 'Missing 300ms coalesce window');
      assert.ok(appSrc.includes('fetchSeqRef'), 'Missing fetchSeqRef race guard');
      assert.ok(appSrc.includes('Menyinkronkan...'), 'Missing Menyinkronkan... indicator');
      assert.ok(
        appSrc.includes('Data belum tersinkron, klik untuk muat ulang'),
        'Missing sync error retry banner'
      );

      // Ensure key MO actions use REFRESH_SETS + immediate patching
      assert.ok(appSrc.includes('{ tables: REFRESH_SETS.mo }'), 'Missing REFRESH_SETS.mo usage');
      assert.ok(
        appSrc.includes('{ tables: REFRESH_SETS.moValidate }'),
        'Missing REFRESH_SETS.moValidate usage'
      );
      assert.ok(
        appSrc.includes('{ tables: REFRESH_SETS.moWithPr }'),
        'Missing REFRESH_SETS.moWithPr usage'
      );
      assert.ok(
        appSrc.includes('{ tables: REFRESH_SETS.moWithPickLines }'),
        'Missing REFRESH_SETS.moWithPickLines usage'
      );
      assert.ok(appSrc.includes('{ tables: REFRESH_SETS.bom }'), 'Missing REFRESH_SETS.bom usage');
      assert.ok(
        appSrc.includes('{ tables: REFRESH_SETS.workcenter }'),
        'Missing REFRESH_SETS.workcenter usage'
      );
      const patchCalls = (appSrc.match(/patchManufacturingOrders/g) || []).length;
      assert.ok(patchCalls >= 12, `Expected >= 12 patchManufacturingOrders references, found ${patchCalls}`);
    }
  );

  await record(
    'T10.5',
    'MO mutation endpoints return latest MO payload for immediate client patching',
    () => {
      const erpSrc = readText('src/db/erp.ts');
      const pauseIdx = erpSrc.indexOf('export async function pauseMoWorkorder');
      assert.ok(pauseIdx !== -1, 'Missing pauseMoWorkorder');
      const pauseSnippet = erpSrc.slice(pauseIdx, pauseIdx + 2500);
      assert.ok(
        pauseSnippet.includes('manufacturingOrder:'),
        'pauseMoWorkorder must return manufacturingOrder for immediate UI patching'
      );

      const appSrc = readText('src/App.tsx');
      assert.ok(appSrc.includes('function extractMoRecordsFromResponse('));
      assert.ok(appSrc.includes('pushIfMo(obj.manufacturingOrder);'));
      assert.ok(appSrc.includes('pushIfMo(obj.originalMo);'));
      assert.ok(appSrc.includes('pushIfMo(obj.backorderMo);'));
      assert.ok(appSrc.includes('if (Array.isArray(obj.createdMos))'));
    }
  );

  let failed = 0;
  console.log('=== VERIFIKASI TAHAP 10 (PERFORMA 2) ===');
  for (const r of results) {
    console.log(`[${r.status}] ${r.id} - ${r.name}${r.status === 'FAIL' ? `: ${r.detail}` : ''}`);
    if (r.status === 'FAIL') failed += 1;
  }
  console.log(`Ringkasan: ${results.length - failed}/${results.length} PASS`);

  await pool.end();
  if (failed > 0) {
    process.exit(1);
  }
}

main().catch(async (err) => {
  console.error(err);
  await pool.end().catch(() => {});
  process.exit(1);
});
