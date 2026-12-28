/**
 * Static UI verification for Modul Repair (Langkah 3).
 * Runs without DATABASE_URL.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { getRepairPermissions } from './src/components/odoo/repair/repairTypes';
import { isExternalDocumentType } from './src/lib/documentLanguage';

const ROOT = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

let passed = 0;
function check(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

const repairView = read('src/components/odoo/OdooRepairView.tsx');
const repairForm = read('src/components/odoo/repair/OdooRepairFormSheet.tsx');
const repairChatter = read('src/components/odoo/repair/OdooRepairChatter.tsx');
const appSwitcher = read('src/components/odoo/OdooAppSwitcher.tsx');
const appTsx = read('src/App.tsx');
const settingsView = read('src/components/odoo/OdooSettingsView.tsx');
const accessPanel = read('src/components/odoo/UserAccessManagementPanel.tsx');
const pdfDocs = read('src/lib/pdfDocuments.ts');
const repairServer = read('src/server/repair.ts');
const createApp = read('src/server/createApp.ts');

check('Shared Odoo list components reused in OdooRepairView', () => {
  for (const comp of [
    'OdooListPage',
    'OdooSearchBar',
    'OdooSelectionBar',
    'OdooExportDialog',
    'useGroupedRows',
    'OdooGroupedRows',
    'OdooGroupExpandControls',
    'SkeletonTable',
  ]) {
    assert.ok(repairView.includes(comp), `OdooRepairView should reuse ${comp}`);
  }
  assert.ok(repairView.includes('extraChips'), 'OdooRepairView should pass extraChips to OdooSearchBar');
  assert.ok(repairView.includes("useState<'all'>('all')") || repairView.includes("useState<'all' |"), 'OdooRepairView period filter should default to all');
  assert.ok(repairView.includes("'all'"), 'Default period should be all');
});

check('KPI strip (Confirmed, Under Repair, Late) and Buat dari Reject present', () => {
  assert.ok(repairView.includes('repair.kpi.confirmed'));
  assert.ok(repairView.includes('repair.kpi.underRepair'));
  assert.ok(repairView.includes('repair.kpi.late'));
  assert.ok(repairView.includes('repair.action.fromReject'));
});

check('OdooRepairFormSheet has status pipeline, buttons, smart buttons, shortage dialog, and chatter', () => {
  for (const key of [
    'repair.action.confirm',
    'repair.action.start',
    'repair.action.end',
    'repair.action.createQuotation',
    'repair.action.cancel',
    'repair.action.setToDraft',
    'repair.action.printPdf',
    'repair.smart.saleOrder',
    'repair.smart.stockMoves',
    'repair.shortage.title',
    'repair.shortage.continue',
    'repair.field.underWarranty',
    'repair.err.lotRequiredForProduct',
    'OdooRepairChatter',
  ]) {
    assert.ok(repairForm.includes(key), `OdooRepairFormSheet should contain ${key}`);
  }
});

check('OdooRepairChatter decodes rep.msg.* tracking codes via t()', () => {
  assert.ok(repairChatter.includes('trackingJson'));
  assert.ok(repairChatter.includes('resolveRepairTrackingText'));
  for (const key of [
    'rep.msg.created',
    'rep.msg.createdFromSo',
    'rep.msg.createdFromReject',
    'rep.msg.updated',
    'rep.msg.stateChanged',
    'rep.msg.quotationCreated',
    'rep.msg.qcCreated',
  ]) {
    assert.ok(repairChatter.includes(`t('${key}'`), `OdooRepairChatter should render ${key} via t()`);
  }
});

check('App registered in OdooAppSwitcher and App.tsx with default-on __repair_off', () => {
  assert.ok(appSwitcher.includes("| 'repair'"));
  assert.ok(appSwitcher.includes("case 'repair':"));
  assert.ok(appSwitcher.includes("key: 'repair'"));
  assert.ok(appSwitcher.includes('__repair_off'));
  assert.ok(appTsx.includes('OdooRepairView'));
  assert.ok(appTsx.includes("activeApp === 'repair'"));
  assert.ok(appTsx.includes('__repair_off'));
});

check('Access matrix includes repair module and all 8 actions in Settings catalog', () => {
  assert.ok(accessPanel.includes("{ key: 'repair', labelKey: 'access.mod.repair' }"));
  assert.ok(accessPanel.includes('repair: {'));
  for (const act of ['view', 'create', 'confirm', 'start', 'end', 'cancel', 'create_quotation', 'configure']) {
    assert.ok(settingsView.includes(`key: '${act}'`), `CLIENT_ACTION_CATALOG.repair missing ${act}`);
  }
});

check('Repair permissions gate physical warehouse actions to manufacturer_maklon', () => {
  const adminUser = {
    id: 1,
    email: 'admin@example.com',
    displayName: 'Admin',
    role: 'admin',
    approvalStatus: 'approved',
    allowedModules: ['repair'],
  } as any;

  const tradingCompany = {
    id: 2,
    code: 'TRD',
    legalName: 'PT Trading',
    companyRole: 'trading',
    role: 'admin',
    allowedModules: ['repair'],
    allowedActions: {
      repair: ['view', 'create', 'confirm', 'start', 'end', 'cancel', 'create_quotation', 'configure'],
    },
  } as any;

  const mfgCompany = {
    ...tradingCompany,
    id: 1,
    code: 'SHI',
    legalName: 'PT SHI',
    companyRole: 'manufacturer_maklon',
  } as any;

  const trdPerms = getRepairPermissions(adminUser, tradingCompany);
  assert.equal(trdPerms.isPhysicalCompany, false);
  assert.equal(trdPerms.canView, true);
  assert.equal(trdPerms.canCreate, true);
  assert.equal(trdPerms.canCreateQuotation, true);
  assert.equal(trdPerms.canConfirm, false, 'Trading must NOT confirm physical repair');
  assert.equal(trdPerms.canStart, false, 'Trading must NOT start physical repair');
  assert.equal(trdPerms.canEnd, false, 'Trading must NOT end physical repair');

  const mfgPerms = getRepairPermissions(adminUser, mfgCompany);
  assert.equal(mfgPerms.isPhysicalCompany, true);
  assert.equal(mfgPerms.canConfirm, true);
  assert.equal(mfgPerms.canStart, true);
  assert.equal(mfgPerms.canEnd, true);

  const noPermUser = {
    ...adminUser,
    role: 'staff',
  } as any;
  const limitedCompany = {
    ...mfgCompany,
    role: 'staff',
    allowedModules: ['repair'],
    allowedActions: { repair: ['view'] },
  } as any;
  const limitedPerms = getRepairPermissions(noPermUser, limitedCompany);
  assert.equal(limitedPerms.canView, true);
  assert.equal(limitedPerms.canCreate, false);
  assert.equal(limitedPerms.canConfirm, false);
  assert.equal(limitedPerms.canConfigure, false);
});

check('Repair settings integrated into SettingsSaveProvider without standalone Save button', () => {
  assert.ok(settingsView.includes("id: 'repairSettings'"));
  assert.ok(settingsView.includes("subMenus: ['repair']"));
  assert.ok(settingsView.includes('onSaveRepairSettings'));
  assert.ok(settingsView.includes('repairRequireQc'));

  const startIdx = settingsView.indexOf("{effectiveSubMenu === 'repair' && canConfigureRepair && (");
  const endIdx = settingsView.indexOf("{effectiveSubMenu === 'personal' && (");
  assert.ok(startIdx > 0 && endIdx > startIdx, 'Could not locate Repair Settings JSX block');
  const block = settingsView.slice(startIdx, endIdx);
  assert.ok(!block.includes('settings.save.button'), 'Repair Settings block must NOT render a standalone Save button');
  assert.ok(!block.includes('onClick={() => void onSaveRepairSettings'), 'Repair Settings must NOT call save directly from a button');
});

check('PDF Repair Order registered with X-Document-Language support', () => {
  const docPrint = read('src/lib/documentPrint.ts');
  assert.ok(isExternalDocumentType('repair_order'), 'repair_order should be an external document type');
  assert.ok(pdfDocs.includes("'repair_order'"));
  assert.ok(pdfDocs.includes('buildRepairOrderPayload'));
  assert.ok(createApp.includes('X-Document-Language'));
  assert.ok(docPrint.includes("case 'repair_order':"), 'documentPrint.ts should handle repair_order');
  assert.ok(docPrint.includes('/api/documents/'), 'documentPrint.ts should call /api/documents/ endpoint');
  assert.ok(repairView.includes("fetchDocumentPdfBlob(\n        'repair_order'") || repairView.includes("fetchDocumentPdfBlob('repair_order'") || repairView.includes("'repair_order'"), 'OdooRepairView should call fetchDocumentPdfBlob for repair_order');
});

check('Server supports /lookups and /set-to-draft routes plus tags persistence', () => {
  assert.ok(repairServer.includes("'/lookups'"));
  assert.ok(repairServer.includes("'/:id/set-to-draft'"));
  assert.ok(repairServer.includes('set_to_draft'));
  assert.ok(repairServer.includes('tags'));
});

console.log(`\nALL ${passed} REPAIR UI CHECKS PASSED`);
