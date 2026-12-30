import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildPaginatedResponse,
  isWorkspaceLiteModeEnabled,
  normalizePageLimit,
  parseListPaginationParams,
  shouldUseWorkspaceShell,
  WORKSPACE_PAGE_SIZE_DEFAULT,
  WORKSPACE_PAGE_SIZE_OPTIONS,
  WORKSPACE_SHELL_TABLES,
} from './src/server/workspaceLite.ts';
import {
  assertSafeStagingTarget,
  buildStagingBomCode,
  buildStagingLotNumber,
  buildStagingPartnerName,
  buildStagingSku,
  SEED_COUNTS,
} from './scripts/seed-staging.ts';
import {
  computeBenchStats,
  DEFAULT_BENCH_TARGETS,
  formatBenchTable,
  formatBytes,
  summarizeTopKeys,
} from './scripts/bench-workspace.ts';

let passed = 0;

function check(label: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`  PASS  ${label}`);
}

const root = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

console.log('=== VERIFY WORKSPACE LITE (FASE 6 LANGKAH 2 TAHAP A: STATIC + PURE UNIT TESTS) ===');

// 1. Feature flag tests
check('WORKSPACE_LITE_MODE defaults OFF and only activates shell mode when explicitly enabled', () => {
  assert.equal(isWorkspaceLiteModeEnabled({}), false);
  assert.equal(isWorkspaceLiteModeEnabled({ WORKSPACE_LITE_MODE: 'off' }), false);
  assert.equal(isWorkspaceLiteModeEnabled({ WORKSPACE_LITE_MODE: 'false' }), false);
  assert.equal(isWorkspaceLiteModeEnabled({ WORKSPACE_LITE_MODE: '0' }), false);
  assert.equal(isWorkspaceLiteModeEnabled({ WORKSPACE_LITE_MODE: 'on' }), true);
  assert.equal(isWorkspaceLiteModeEnabled({ WORKSPACE_LITE_MODE: 'true' }), true);
  assert.equal(isWorkspaceLiteModeEnabled({ WORKSPACE_LITE_MODE: '1' }), true);

  assert.equal(shouldUseWorkspaceShell('shell', {}), false);
  assert.equal(shouldUseWorkspaceShell('shell', { WORKSPACE_LITE_MODE: 'off' }), false);
  assert.equal(shouldUseWorkspaceShell('full', { WORKSPACE_LITE_MODE: 'on' }), false);
  assert.equal(shouldUseWorkspaceShell('shell', { WORKSPACE_LITE_MODE: 'on' }), true);
});

// 2. Pagination & zero-lot hiding tests
check('Pagination defaults to 30, allows 30/50/100 options, clamps max 100, and hides zero lots by default', () => {
  assert.equal(WORKSPACE_PAGE_SIZE_DEFAULT, 30);
  assert.deepEqual([...WORKSPACE_PAGE_SIZE_OPTIONS], [30, 50, 100]);
  assert.equal(normalizePageLimit(undefined), 30);
  assert.equal(normalizePageLimit('50'), 50);
  assert.equal(normalizePageLimit('100'), 100);
  assert.equal(normalizePageLimit('999'), 100);
  assert.equal(normalizePageLimit('-5'), 30);

  const defaults = parseListPaginationParams({});
  assert.equal(defaults.limit, 30);
  assert.equal(defaults.offset, 0);
  assert.equal(defaults.includeZero, false);
  assert.equal(defaults.category, '');
  assert.equal(defaults.stockStatus, '');

  const showZero = parseListPaginationParams({
    includeZero: '1',
    limit: '50',
    offset: '60',
    category: 'raw_material',
    stockStatus: 'available',
    qcStatus: 'passed',
    sort: 'fefo',
  });
  assert.equal(showZero.includeZero, true);
  assert.equal(showZero.limit, 50);
  assert.equal(showZero.offset, 60);
  assert.equal(showZero.category, 'raw_material');
  assert.equal(showZero.sort, 'fefo');

  const showZeroAlias = parseListPaginationParams({ showZero: 'true', category: 'invalid' });
  assert.equal(showZeroAlias.includeZero, true);
  assert.equal(showZeroAlias.category, '');

  const page = buildPaginatedResponse([{ id: 1 }, { id: 2 }], 62, 30, 0, { includeZero: false });
  assert.equal(page.hasMore, true);
  assert.equal(page.total, 62);
  assert.deepEqual(page.pageSizeOptions, [30, 50, 100]);
  assert.equal(page.includeZero, false);
});

// 3. Static checks on server routes
const wsLiteSrc = read('src/server/workspaceLite.ts');
const createAppSrc = read('src/server/createApp.ts');
const lookupSrc = read('src/server/lookup.ts');
const envExample = read('.env.example');

check('GET /api/workspace?mode=shell is gated by WORKSPACE_LITE_MODE and keeps small tables only', () => {
  assert.match(createAppSrc, /shouldUseWorkspaceShell\(req\.query\.mode\)/);
  assert.match(createAppSrc, /getWorkspaceShellCounts\(/);
  assert.match(createAppSrc, /registerPaginatedListRoutes\(app\)/);
  assert.match(envExample, /WORKSPACE_LITE_MODE="off"/);
  assert.ok(!(WORKSPACE_SHELL_TABLES as readonly string[]).includes('products'));
  assert.ok(!(WORKSPACE_SHELL_TABLES as readonly string[]).includes('partners'));
  assert.ok(!(WORKSPACE_SHELL_TABLES as readonly string[]).includes('boms'));
  assert.ok(!(WORKSPACE_SHELL_TABLES as readonly string[]).includes('stockLots'));
});

check('Paginated routes enforce strict auth, company context, source permissions, RLS tx, and default hide-zero on lots only', () => {
  for (const routePath of ['/api/products', '/api/partners', '/api/boms', '/api/inventory/lots']) {
    const pattern = new RegExp(
      `app\\.get\\(\\s*'${routePath.replace(/\//g, '\\/')}'[\\s\\S]{0,200}requireAuth[\\s\\S]{0,120}requireCompanyContext\\(\\)[\\s\\S]{0,140}requireStrictEntitySourcePermission[\\s\\S]{0,120}withCompanyContext`
    );
    assert.match(wsLiteSrc, pattern, `Missing guards on ${routePath}`);
  }
  assert.doesNotMatch(wsLiteSrc, /requireAnyPermission/);
  assert.match(wsLiteSrc, /if \(!params\.includeZero\)/);
  // /api/lookup/lots must remain unaffected by hide-zero default
  assert.doesNotMatch(lookupSrc, /includeZero/);
});

// 4. Staging seed safety guards
check('seed-staging.ts enforces STAGING_CONFIRM=yes, staging marker, and blocks production targets', () => {
  assert.equal(SEED_COUNTS.products, 10_000);
  assert.equal(SEED_COUNTS.partners, 5_000);

  // Missing confirm
  assert.equal(
    assertSafeStagingTarget({
      DATABASE_URL: 'postgresql://u:p@db.herbal-staging.supabase.co:5432/postgres',
    }).ok,
    false
  );
  // Missing URL
  assert.equal(assertSafeStagingTarget({ STAGING_CONFIRM: 'yes' }).ok, false);
  // Malformed URL
  assert.equal(
    assertSafeStagingTarget({ STAGING_CONFIRM: 'yes', DATABASE_URL: 'not-a-url' }).ok,
    false
  );
  // Missing PROD_PROJECT_REF and PROD_DB_REFS -> rejected with clear message
  const missingProdRef = assertSafeStagingTarget({
    STAGING_CONFIRM: 'yes',
    STAGING_PROJECT_REF: 'abcdefghij',
    DATABASE_URL: 'postgresql://postgres.abcdefghij:secret@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres',
  });
  assert.equal(missingProdRef.ok, false);
  if (!missingProdRef.ok) {
    assert.match(missingProdRef.reason, /isi PROD_PROJECT_REF dengan kode project produksi agar bisa diblokir/i);
  }
  // Whitespace / empty-comma PROD_PROJECT_REF and PROD_DB_REFS -> rejected
  assert.equal(
    assertSafeStagingTarget({
      STAGING_CONFIRM: 'yes',
      STAGING_PROJECT_REF: 'abcdefghij',
      PROD_PROJECT_REF: '   ',
      PROD_DB_REFS: ' , ',
      DATABASE_URL: 'postgresql://postgres.abcdefghij:secret@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres',
    }).ok,
    false
  );
  // No staging marker
  assert.equal(
    assertSafeStagingTarget({
      STAGING_CONFIRM: 'yes',
      PROD_PROJECT_REF: 'zyxwvutsrq',
      DATABASE_URL: 'postgresql://postgres:secret@db.abc123xyz.supabase.co:5432/postgres',
    }).ok,
    false
  );
  // Production marker rejected even if staging word also appears
  assert.equal(
    assertSafeStagingTarget({
      STAGING_CONFIRM: 'yes',
      PROD_PROJECT_REF: 'zyxwvutsrq',
      DATABASE_URL: 'postgresql://postgres:secret@db-prod-staging.supabase.co:5432/postgres',
    }).ok,
    false
  );
  // Explicit PROD_PROJECT_REF blocklist rejected
  assert.equal(
    assertSafeStagingTarget({
      STAGING_CONFIRM: 'yes',
      PROD_PROJECT_REF: 'xyzprodref',
      DATABASE_URL: 'postgresql://postgres.xyzprodref:secret@staging.pooler.supabase.com:5432/postgres',
    }).ok,
    false
  );
  // Query-string trick cannot bypass missing staging marker on host/db/user
  assert.equal(
    assertSafeStagingTarget({
      STAGING_CONFIRM: 'yes',
      PROD_PROJECT_REF: 'zyxwvutsrq',
      DATABASE_URL: 'postgresql://postgres:secret@db.realapp.supabase.co:5432/postgres?app=staging',
    }).ok,
    false
  );

  // STAGING_PROJECT_REF matches random Supabase pooler user -> ok
  const okPoolerRef = assertSafeStagingTarget({
    STAGING_CONFIRM: 'yes',
    STAGING_PROJECT_REF: 'abcdefghij',
    PROD_PROJECT_REF: 'zyxwvutsrq',
    DATABASE_URL: 'postgresql://postgres.abcdefghij:supersecret@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres',
  });
  assert.equal(okPoolerRef.ok, true);
  if (okPoolerRef.ok) {
    assert.doesNotMatch(okPoolerRef.sanitizedTarget, /supersecret/);
  }

  // PROD_DB_REFS alone (without PROD_PROJECT_REF) also satisfies mandatory blocklist -> ok
  assert.equal(
    assertSafeStagingTarget({
      STAGING_CONFIRM: 'yes',
      STAGING_PROJECT_REF: 'abcdefghij',
      PROD_DB_REFS: 'zyxwvutsrq, otherprodref',
      DATABASE_URL: 'postgresql://postgres.abcdefghij:supersecret@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres',
    }).ok,
    true
  );

  // STAGING_PROJECT_REF matches direct Supabase host -> ok
  const okDirectRef = assertSafeStagingTarget({
    STAGING_CONFIRM: 'yes',
    STAGING_PROJECT_REF: 'abcdefghij',
    PROD_PROJECT_REF: 'zyxwvutsrq',
    DATABASE_URL: 'postgresql://postgres:supersecret@db.abcdefghij.supabase.co:5432/postgres',
  });
  assert.equal(okDirectRef.ok, true);

  // STAGING_PROJECT_REF mismatch -> rejected
  assert.equal(
    assertSafeStagingTarget({
      STAGING_CONFIRM: 'yes',
      STAGING_PROJECT_REF: 'abcdefghij',
      PROD_PROJECT_REF: 'zyxwvutsrq',
      DATABASE_URL: 'postgresql://postgres.otherproject:secret@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres',
    }).ok,
    false
  );

  // STAGING_PROJECT_REF === PROD_PROJECT_REF -> rejected
  assert.equal(
    assertSafeStagingTarget({
      STAGING_CONFIRM: 'yes',
      STAGING_PROJECT_REF: 'abcdefghij',
      PROD_PROJECT_REF: 'ABCDEFGHIJ',
      DATABASE_URL: 'postgresql://postgres.abcdefghij:secret@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres',
    }).ok,
    false
  );

  // STAGING_PROJECT_REF inside PROD_DB_REFS -> rejected
  assert.equal(
    assertSafeStagingTarget({
      STAGING_CONFIRM: 'yes',
      STAGING_PROJECT_REF: 'abcdefghij',
      PROD_DB_REFS: 'otherprod, abcdefghij',
      DATABASE_URL: 'postgresql://postgres.abcdefghij:secret@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres',
    }).ok,
    false
  );

  // Valid legacy staging word markers still accepted
  const okSupa = assertSafeStagingTarget({
    STAGING_CONFIRM: 'yes',
    PROD_PROJECT_REF: 'zyxwvutsrq',
    DATABASE_URL: 'postgresql://postgres.herbal-stg:supersecret@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres',
  });
  assert.equal(okSupa.ok, true);
  if (okSupa.ok) {
    assert.doesNotMatch(okSupa.sanitizedTarget, /supersecret/);
  }

  const okLocal = assertSafeStagingTarget({
    STAGING_CONFIRM: 'yes',
    PROD_PROJECT_REF: 'zyxwvutsrq',
    DATABASE_URL: 'postgresql://dev:dev@localhost:5432/herbal_erp',
  });
  assert.equal(okLocal.ok, true);

  // Deterministic idempotent identifiers
  assert.equal(buildStagingSku(1), 'STG-PRD-00001');
  assert.equal(buildStagingSku(10_000), 'STG-PRD-10000');
  assert.equal(buildStagingLotNumber(25), 'STG-LOT-00025');
  assert.equal(buildStagingBomCode(7), 'STG-BOM-00007');
  assert.match(buildStagingPartnerName(3), /^\[STG-00003\]/);
});

// 5. Benchmark helpers & target coverage
check('bench-workspace.ts covers full, modules, shell, and paginated endpoints with clean table output', () => {
  const paths = DEFAULT_BENCH_TARGETS.map((t) => t.path);
  assert.ok(paths.includes('/api/workspace'));
  assert.ok(paths.includes('/api/workspace?modules=inventory'));
  assert.ok(paths.includes('/api/workspace?mode=shell'));
  assert.ok(paths.includes('/api/products?limit=30&offset=0'));
  assert.ok(paths.includes('/api/partners?limit=30&offset=0'));
  assert.ok(paths.includes('/api/boms?limit=30&offset=0'));
  assert.ok(paths.includes('/api/inventory/lots?limit=30&offset=0'));

  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(2048), '2.0 KB');
  assert.equal(formatBytes(2 * 1024 * 1024), '2.00 MB');
  assert.deepEqual(computeBenchStats([120, 80, 100]), { minMs: 80, avgMs: 100, maxMs: 120 });
  assert.match(summarizeTopKeys(JSON.stringify({ small: [1], big: 'x'.repeat(200) })), /big:/);

  const table = formatBenchTable([
    {
      label: 'workspace (full)',
      status: 200,
      rawBytes: 1024,
      gzipBytes: 256,
      minMs: 10,
      avgMs: 20,
      maxMs: 30,
      heaviest: 'products:800 B',
    },
  ]);
  assert.match(table, /workspace \(full\)/);
  assert.match(table, /Heaviest Keys/);
});

// 6. Staging guide documentation & zero-secret check
const guide = read('docs/staging-guide.md');
check('docs/staging-guide.md covers Supabase staging, migrations 001-030, seed, Vercel preview, benchmark, rollback, and no secrets', () => {
  assert.match(guide, /001_multi_company_v2\.sql/);
  assert.match(guide, /030_lookup_trgm_indexes\.sql/);
  assert.match(guide, /STAGING_CONFIRM=yes/);
  assert.match(guide, /WORKSPACE_LITE_MODE/);
  assert.match(guide, /bench-workspace\.ts/);
  assert.match(guide, /Rollback/i);
  assert.doesNotMatch(guide, /(sk-|AIza|ghp_|eyJhbGciOi)/);
});

console.log(`\nALL ${passed} WORKSPACE LITE CHECKS PASSED`);

if (!process.env.DATABASE_URL) {
  console.log('[DB-SKIP] Live PostgreSQL integration tests skipped (DATABASE_URL not set):');
  console.log('  - Apply migrations 001-030 sequentially on Supabase staging');
  console.log('  - Run STAGING_CONFIRM=yes npx tsx scripts/seed-staging.ts twice (verify idempotency: 10k products, 5k partners, 25k lots, 1k BoMs)');
  console.log('  - Benchmark GET /api/workspace (full vs ?modules= vs ?mode=shell) with WORKSPACE_LITE_MODE=off and on');
  console.log('  - Verify GET /api/inventory/lots hides qty_on_hand=0 by default and returns all rows with includeZero=1');
  console.log('  - Verify GET /api/lookup/lots is unaffected by hide-zero default');
} else {
  console.log('[DB-NOTE] DATABASE_URL detected; execute staging migration, seed, and benchmark commands from docs/staging-guide.md.');
}
