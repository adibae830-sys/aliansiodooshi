import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { allocateDuplicateBomCode } from './src/server/workspaceLite.ts';

let passed = 0;
let skipped = 0;

function check(label: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`[PASS] ${label}`);
}

function skip(label: string, reason: string) {
  skipped += 1;
  console.log(`[DB-SKIP] ${label}: ${reason}`);
}

// 1. Unit tests for allocateDuplicateBomCode
check('allocateDuplicateBomCode appends -COPY when free', () => {
  const existing = new Set(['bom-fg-100']);
  assert.equal(allocateDuplicateBomCode('BOM-FG-100', existing), 'BOM-FG-100-COPY');
});

check('allocateDuplicateBomCode increments suffix on collision (case-insensitive)', () => {
  const existing = new Set(['bom-fg-100', 'bom-fg-100-copy', 'bom-fg-100-copy-2']);
  assert.equal(allocateDuplicateBomCode('BOM-FG-100', existing), 'BOM-FG-100-COPY-3');
});

check('allocateDuplicateBomCode avoids -COPY-COPY when duplicating a copy', () => {
  const existing = new Set(['bom-fg-100', 'bom-fg-100-copy']);
  assert.equal(allocateDuplicateBomCode('BOM-FG-100-COPY', existing), 'BOM-FG-100-COPY-2');
  assert.equal(allocateDuplicateBomCode('BOM-FG-100-COPY-2', existing), 'BOM-FG-100-COPY-2');
});

check('allocateDuplicateBomCode handles blank input safely', () => {
  assert.equal(allocateDuplicateBomCode('   ', new Set()), 'BOM-COPY');
});

// 2. Static checks on OdooManufacturingView.tsx
const mfgSrc = fs.readFileSync(
  path.resolve('src/components/odoo/OdooManufacturingView.tsx'),
  'utf8'
);

check('BoM detail has all 4 Odoo notebook tabs via i18n', () => {
  assert.ok(mfgSrc.includes("t('bom.detail.tabComponents')"), 'Missing Components tab label');
  assert.ok(mfgSrc.includes("t('bom.detail.tabOperations')"), 'Missing Operations tab label');
  assert.ok(mfgSrc.includes("t('bom.detail.tabByproducts')"), 'Missing By-products tab label');
  assert.ok(mfgSrc.includes("t('bom.detail.tabMiscellaneous')"), 'Missing Miscellaneous tab label');
  assert.ok(mfgSrc.includes('role="tablist"'), 'Missing tablist role');
  assert.ok(mfgSrc.includes('role="tab"'), 'Missing tab role');
  assert.ok(mfgSrc.includes('role="tabpanel"'), 'Missing tabpanel role');
});

check('BoM detail defaults to components tab and guards sessionStorage with try/catch', () => {
  assert.ok(
    mfgSrc.includes("STORAGE_BOM_DETAIL_TAB_KEY = 'shi_bom_detail_tab_session'"),
    'Missing sessionStorage key'
  );
  assert.ok(mfgSrc.includes("return 'components';"), 'Default tab must be components');
  assert.ok(
    /function readSavedBomDetailTab[\s\S]*?try\s*\{[\s\S]*?sessionStorage\.getItem[\s\S]*?\}\s*catch/.test(
      mfgSrc
    ),
    'readSavedBomDetailTab must wrap sessionStorage in try/catch'
  );
  assert.ok(
    /function saveBomDetailTab[\s\S]*?try\s*\{[\s\S]*?sessionStorage\.setItem[\s\S]*?\}\s*catch/.test(
      mfgSrc
    ),
    'saveBomDetailTab must wrap sessionStorage in try/catch'
  );
});

check('BoM detail has Print button with window.print() and clean print classes', () => {
  assert.ok(mfgSrc.includes('onClick={() => window.print()}'), 'Missing window.print handler');
  assert.ok(mfgSrc.includes("t('bom.detail.print')"), 'Missing Print button label');
  assert.ok(mfgSrc.includes('print:hidden'), 'Missing print:hidden classes');
  assert.ok(mfgSrc.includes('print:block'), 'Missing print:block classes for print sections');
});

check('BoM detail Action menu has Archive/Unarchive, Duplicate, and Delete', () => {
  assert.ok(mfgSrc.includes("t('bom.detail.actionMenu')"), 'Missing Action menu button');
  assert.ok(mfgSrc.includes("t('bom.detail.archive')"), 'Missing Archive menu item');
  assert.ok(mfgSrc.includes("t('bom.detail.unarchive')"), 'Missing Unarchive menu item');
  assert.ok(mfgSrc.includes("t('bom.detail.duplicate')"), 'Missing Duplicate menu item');
  assert.ok(mfgSrc.includes("t('bom.detail.delete')"), 'Missing Delete menu item');
  assert.ok(mfgSrc.includes('/api/boms/bulk-archive'), 'Must reuse /api/boms/bulk-archive');
  assert.ok(mfgSrc.includes('/api/boms/bulk-unarchive'), 'Must reuse /api/boms/bulk-unarchive');
  assert.ok(mfgSrc.includes('/api/boms/bulk-delete'), 'Must reuse /api/boms/bulk-delete');
  assert.ok(
    mfgSrc.includes('`/api/boms/${selectedBom.id}/duplicate`'),
    'Must call POST /api/boms/:id/duplicate'
  );
});

check('BoM detail pager shows n / total only when list context exists', () => {
  assert.ok(
    mfgSrc.includes('bomNavContext &&') && mfgSrc.includes('bomNavIndex >= 0'),
    'Pager must hide when list context is absent'
  );
  assert.ok(
    mfgSrc.includes('{bomNavContext.offset + bomNavIndex + 1} / {bomNavContext.total}'),
    'Pager must render n / total label'
  );
  assert.ok(mfgSrc.includes("t('bom.detail.prevRecord')"), 'Missing prev record button');
  assert.ok(mfgSrc.includes("t('bom.detail.nextRecord')"), 'Missing next record button');
});

check('BoM detail top header retains all Odoo header fields', () => {
  assert.ok(mfgSrc.includes("t('manufacturing.view.colProduct')"), 'Missing Product field');
  assert.ok(
    mfgSrc.includes("t('manufacturing.view.bomColBatchBasis')"),
    'Missing Quantity (Batch Basis) field'
  );
  assert.ok(mfgSrc.includes("t('bom.detail.reference')"), 'Missing Reference field');
  assert.ok(mfgSrc.includes("t('bom.detail.company')"), 'Missing Company field');
  assert.ok(mfgSrc.includes("t('manufacturing.view.bomTypeLabel')"), 'Missing BoM Type field');
  assert.ok(mfgSrc.includes("t('manufacturing.bom.ownerClient')"), 'Missing Client Owner field');
  assert.ok(
    mfgSrc.includes("t('manufacturing.view.bomDosageAndBpom')"),
    'Missing Dosage Form & BPOM field'
  );
  assert.ok(mfgSrc.includes("t('manufacturing.view.bomActiveVersion')"), 'Missing version badge');
  assert.ok(
    mfgSrc.includes("t('manufacturing.view.bomNewVerBtn')"),
    'Missing Create New BoM Version button'
  );
  assert.ok(mfgSrc.includes("t('manufacturing.view.backToList')"), 'Missing Back to List button');
});

check('Material Composition table preserves all 6 existing columns unchanged', () => {
  const requiredCols = [
    "t('manufacturing.bom.component')",
    "t('manufacturing.view.bomSupplySource')",
    "t('manufacturing.view.bomAltGroup')",
    "t('manufacturing.view.bomDosageAmount')",
    "t('manufacturing.view.bomAllowancePct')",
    "t('manufacturing.view.bomFactoryCost')",
  ];
  for (const col of requiredCols) {
    assert.ok(mfgSrc.includes(col), `Missing Material Composition column: ${col}`);
  }
});

check('Miscellaneous tab renders Consumption Control as 3 radio options mapped to existing DB values', () => {
  assert.ok(mfgSrc.includes('role="radiogroup"'), 'Missing radiogroup');
  assert.ok(mfgSrc.includes('type="radio"'), 'Missing radio inputs');
  assert.ok(mfgSrc.includes("value: 'flexible'"), 'Missing flexible radio value');
  assert.ok(mfgSrc.includes("value: 'warning'"), 'Missing warning radio value');
  assert.ok(mfgSrc.includes("value: 'strict'"), 'Missing strict radio value');
  assert.ok(mfgSrc.includes("t('bom.detail.consAllowed')"), 'Missing Allowed label');
  assert.ok(mfgSrc.includes("t('bom.detail.consWarning')"), 'Missing Allowed with warning label');
  assert.ok(mfgSrc.includes("t('bom.detail.consBlocked')"), 'Missing Blocked label');
  assert.ok(
    !mfgSrc.includes("selectedBom.consumption === 'allowed'"),
    'Must NOT introduce new DB values for consumption'
  );
});

// 3. Static checks on OdooBomsBrowser.tsx
const browserSrc = fs.readFileSync(path.resolve('src/components/odoo/OdooBomsBrowser.tsx'), 'utf8');
check('OdooBomsBrowser passes list navContext when opening BoM detail', () => {
  assert.ok(
    browserSrc.includes('ids: items.map((x) => x.id)'),
    'Must pass current page ids to onOpenBom'
  );
  assert.ok(browserSrc.includes('offset,') && browserSrc.includes('total,'), 'Must pass offset and total');
});

// 4. Static checks on server workspaceLite.ts duplicate route
const serverSrc = fs.readFileSync(path.resolve('src/server/workspaceLite.ts'), 'utf8');
check('Server exposes POST /api/boms/:id/duplicate with proper guards and full copy', () => {
  assert.ok(serverSrc.includes("'/api/boms/:id/duplicate'"), 'Missing duplicate route');
  const routeIdx = serverSrc.indexOf("'/api/boms/:id/duplicate'");
  const routeBlock = serverSrc.slice(routeIdx, routeIdx + 5500);
  assert.ok(
    routeBlock.includes("allowedCompanyRoles: ['manufacturer_maklon']"),
    'Route must restrict to manufacturer_maklon'
  );
  assert.ok(
    routeBlock.includes("requirePermission('manufacturing', 'create_mo')"),
    'Route must require manufacturing:create_mo'
  );
  assert.ok(routeBlock.includes("versionStatus: 'draft'"), 'Duplicated BoM must be draft');
  assert.ok(routeBlock.includes('isActive: false'), 'Duplicated BoM must be inactive');
  assert.ok(routeBlock.includes('externalSource: null'), 'Must clear externalSource on copy');
  assert.ok(routeBlock.includes('externalId: null'), 'Must clear externalId on copy');
  assert.ok(routeBlock.includes('tx.insert(bomLines)'), 'Must copy bomLines');
  assert.ok(routeBlock.includes('tx.insert(bomOperations)'), 'Must copy bomOperations');
  assert.ok(routeBlock.includes('tx.insert(bomByproducts)'), 'Must copy bomByproducts');
  assert.ok(routeBlock.includes("action: 'duplicate_bom'"), 'Must write duplicate_bom audit log');
});

// 5. Static checks on i18n keys
const i18nSrc = fs.readFileSync(path.resolve('src/lib/i18n.tsx'), 'utf8');
check('All bom.detail.* keys exist in i18n.tsx with id and en', () => {
  const keys = [
    'bom.detail.print',
    'bom.detail.actionMenu',
    'bom.detail.archive',
    'bom.detail.unarchive',
    'bom.detail.duplicate',
    'bom.detail.delete',
    'bom.detail.prevRecord',
    'bom.detail.nextRecord',
    'bom.detail.reference',
    'bom.detail.company',
    'bom.detail.tabComponents',
    'bom.detail.tabOperations',
    'bom.detail.tabByproducts',
    'bom.detail.tabMiscellaneous',
    'bom.detail.consAllowed',
    'bom.detail.consWarning',
    'bom.detail.consBlocked',
  ];
  for (const key of keys) {
    assert.ok(i18nSrc.includes(`'${key}':`), `Missing i18n key ${key}`);
  }
});

// 6. Live DB integration checks
if (!process.env.DATABASE_URL) {
  skip('Live PG duplicate BoM round-trip', 'DATABASE_URL not configured in environment');
  skip('Live PG delete BoM 409 BOM_IN_USE guard', 'DATABASE_URL not configured in environment');
  skip('Live PG archive/unarchive BoM from detail', 'DATABASE_URL not configured in environment');
}

console.log(`\nSummary: ${passed} passed, ${skipped} [DB-SKIP]`);
