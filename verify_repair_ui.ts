/**
 * Static UI verification for Modul Repair (Langkah 3 — Odoo RO/2026/00017 Parity).
 * Runs without DATABASE_URL.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeClientLineAmounts,
  computeClientWarrantyActive,
  getRepairPermissions,
  getRepairStateLabelKey,
  normalizeRepairUiState,
} from './src/components/odoo/repair/repairTypes';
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

check('Shared Odoo list components reused in OdooRepairView with new columns & state filters', () => {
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
  assert.ok(repairView.includes("useState<'all'>('all')"), 'OdooRepairView period filter should default to all');
  for (const col of [
    'repair.col.ref',
    'repair.col.product',
    'repair.col.partner',
    'repair.col.scheduledDate',
    'repair.col.responsible',
    'repair.col.status',
    'repair.col.total',
  ]) {
    assert.ok(repairView.includes(col), `OdooRepairView missing column key ${col}`);
  }
  for (const st of ['quotation', 'confirmed', 'under_repair', 'to_be_invoiced', 'done', 'cancel']) {
    assert.ok(repairView.includes(`state:${st}`), `OdooRepairView missing state filter ${st}`);
  }
});

check('KPI strip (Confirmed, Under Repair, Late) and Buat dari Reject present', () => {
  assert.ok(repairView.includes('repair.kpi.confirmed'));
  assert.ok(repairView.includes('repair.kpi.underRepair'));
  assert.ok(repairView.includes('repair.kpi.late'));
  assert.ok(repairView.includes('repair.action.fromReject'));
});

check('OdooRepairFormSheet matches Odoo RO/2026/00017 status bar, header fields, tabs, footer & menus', () => {
  // Status pipeline order
  assert.ok(
    repairForm.includes("'quotation'") &&
      repairForm.includes("'confirmed'") &&
      repairForm.includes("'under_repair'") &&
      repairForm.includes("'to_be_invoiced'") &&
      repairForm.includes("'done'"),
    'Status flow must include all 5 Odoo states'
  );
  for (const key of [
    // Header fields
    'repair.field.description',
    'repair.field.product',
    'repair.field.qty',
    'repair.field.partner',
    'repair.field.deliveryAddress',
    'repair.field.saleOrder',
    'repair.field.return',
    'repair.field.scheduledDate',
    'repair.field.responsible',
    'repair.field.location',
    'repair.field.company',
    'repair.field.warrantyExpiration',
    'repair.field.invoiceMethod',
    'repair.field.invoiceAddress',
    'repair.field.pricelist',
    'repair.field.tags',
    // Tabs & table columns
    'repair.tab.parts',
    'repair.tab.operations',
    'repair.tab.notes',
    'repair.tab.quotationNotes',
    'repair.parts.type',
    'repair.parts.product',
    'repair.parts.description',
    'repair.parts.lot',
    'repair.parts.srcLocation',
    'repair.parts.destLocation',
    'repair.parts.qty',
    'repair.parts.price',
    'repair.parts.taxes',
    'repair.parts.subtotal',
    // Footer totals
    'repair.total.untaxed',
    'repair.total.taxes',
    'repair.total.total',
    // Actions & dropdowns
    'repair.action.confirm',
    'repair.action.start',
    'repair.action.end',
    'repair.action.print',
    'repair.action.printPdf',
    'repair.action.menu',
    'repair.action.createQuotation',
    'repair.action.createInvoice',
    'repair.action.setToQuotation',
    'repair.action.cancel',
    // Notices & smart buttons
    'repair.notice.beforeRepairBlocked',
    'repair.smart.saleOrder',
    'repair.smart.invoices',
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

check('Client warranty & tax helpers mirror server rules', () => {
  assert.equal(normalizeRepairUiState('draft'), 'quotation');
  assert.equal(getRepairStateLabelKey('draft'), 'repair.state.quotation');
  assert.equal(getRepairStateLabelKey('to_be_invoiced'), 'repair.state.to_be_invoiced');

  assert.equal(
    computeClientWarrantyActive({ warrantyExpiryDate: '2026-12-31', scheduledDate: '2026-12-28', underWarranty: false }),
    true
  );
  assert.equal(
    computeClientWarrantyActive({ warrantyExpiryDate: '2026-12-20', scheduledDate: '2026-12-28', underWarranty: true }),
    false
  );
  assert.equal(
    computeClientWarrantyActive({ warrantyExpiryDate: '', underWarranty: true }),
    true
  );

  assert.deepEqual(
    computeClientLineAmounts({ qty: 2, unitPrice: 100000, taxRate: 11, priceInclude: false, underWarranty: false }),
    { subtotal: 200000, tax: 22000, total: 222000 }
  );
  assert.deepEqual(
    computeClientLineAmounts({ qty: 1, unitPrice: 111000, taxRate: 11, priceInclude: true, underWarranty: false }),
    { subtotal: 100000, tax: 11000, total: 111000 }
  );
  assert.deepEqual(
    computeClientLineAmounts({ qty: 2, unitPrice: 100000, taxRate: 11, priceInclude: false, underWarranty: true }),
    { subtotal: 0, tax: 0, total: 0 }
  );
});

check('OdooRepairChatter decodes all rep.msg.* tracking codes including Inventory Move & Invoice', () => {
  assert.ok(repairChatter.includes('trackingJson'));
  assert.ok(repairChatter.includes('resolveRepairTrackingText'));
  for (const key of [
    'rep.msg.created',
    'rep.msg.createdFromSo',
    'rep.msg.createdFromReject',
    'rep.msg.updated',
    'rep.msg.stateChanged',
    'rep.msg.quotationCreated',
    'rep.msg.invoiceCreated',
    'rep.msg.inventoryMove',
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
  assert.equal(trdPerms.canConfirm, false, 'Trading must NOT confirm physical repair');
  assert.equal(trdPerms.canStart, false, 'Trading must NOT start physical repair');
  assert.equal(trdPerms.canEnd, false, 'Trading must NOT end physical repair');

  const mfgPerms = getRepairPermissions(adminUser, mfgCompany);
  assert.equal(mfgPerms.isPhysicalCompany, true);
  assert.equal(mfgPerms.canConfirm, true);
  assert.equal(mfgPerms.canStart, true);
  assert.equal(mfgPerms.canEnd, true);
});

check('Repair settings & pricelists integrated into SettingsSaveProvider without standalone Save button', () => {
  assert.ok(settingsView.includes("id: 'repairSettings'"));
  assert.ok(settingsView.includes("id: 'repairPricelists'"));
  assert.ok(settingsView.includes("subMenus: ['repair']"));
  assert.ok(settingsView.includes('onSaveRepairSettings'));
  assert.ok(settingsView.includes('onUpdateRepairPricelist'));
  assert.ok(settingsView.includes('repairRequireQc'));

  const startIdx = settingsView.indexOf("{effectiveSubMenu === 'repair' && canConfigureRepair && (");
  const endIdx = settingsView.indexOf("{effectiveSubMenu === 'personal' && (");
  assert.ok(startIdx > 0 && endIdx > startIdx, 'Could not locate Repair Settings JSX block');
  const block = settingsView.slice(startIdx, endIdx);
  assert.ok(!block.includes('settings.save.button'), 'Repair Settings block must NOT render a standalone Save button');
  assert.ok(!block.includes('onClick={() => void onSaveRepairSettings'), 'Repair Settings must NOT call save directly from a button');
  assert.ok(block.includes('repair.pricelist.title'), 'Repair Settings must include Pricelists management card');
});

check('PDF Repair Order includes Parts, Operations, Untaxed/Taxes/Total & X-Document-Language support', () => {
  const docPrint = read('src/lib/documentPrint.ts');
  assert.ok(isExternalDocumentType('repair_order'), 'repair_order should be an external document type');
  assert.ok(pdfDocs.includes("'repair_order'"));
  assert.ok(pdfDocs.includes('buildRepairOrderPayload'));
  assert.ok(pdfDocs.includes('repairOrderOperations'));
  assert.ok(pdfDocs.includes('Suku Cadang (Parts)'));
  assert.ok(pdfDocs.includes('Operasi / Jasa (Operations)'));
  assert.ok(pdfDocs.includes('Untaxed Amount'));
  assert.ok(pdfDocs.includes('Taxes'));
  assert.ok(createApp.includes('X-Document-Language'));
  assert.ok(docPrint.includes("case 'repair_order':"), 'documentPrint.ts should handle repair_order');
  assert.ok(repairView.includes("'repair_order'"), 'OdooRepairView should call fetchDocumentPdfBlob for repair_order');
});

check('Server supports /lookups, /pricelists, /create-invoice, /set-to-quotation and /set-to-draft routes', () => {
  assert.ok(repairServer.includes("'/lookups'"));
  assert.ok(repairServer.includes("'/pricelists'"));
  assert.ok(repairServer.includes("'/:id/create-invoice'"));
  assert.ok(repairServer.includes("'/:id/set-to-quotation'"));
  assert.ok(repairServer.includes("'/:id/set-to-draft'"));
  assert.ok(repairServer.includes('tags'));
});

check('Global passive wheel listener in App.tsx blurs focused number inputs and cleans up', () => {
  assert.match(appTsx, /document\.addEventListener\(\s*'wheel',\s*handleWheel,\s*\{\s*passive:\s*true\s*\}\s*\)/);
  assert.match(appTsx, /document\.removeEventListener\(\s*'wheel',\s*handleWheel\s*\)/);
  assert.match(appTsx, /el instanceof HTMLInputElement && el\.type === 'number' && el === e\.target/);
  assert.match(appTsx, /el\.blur\(\)/);
  assert.doesNotMatch(
    appTsx.slice(appTsx.indexOf('const handleWheel ='), appTsx.indexOf('removeEventListener(\'wheel\'')),
    /preventDefault/
  );
  // Ensure custom text/decimal inputs are untouched by el.type === 'number' guard
  assert.ok(!appTsx.includes("el.inputMode === 'decimal'"));
});

check('OdooRepairView reset effect only depends on [activeCompanyId], never loadList/onToast/t', () => {
  assert.match(repairView, /const onToastRef = useRef\(onToast\);/);
  assert.match(repairView, /const tRef = useRef\(t\);/);
  // Reset effect must depend ONLY on [activeCompanyId] and must NOT call loadList
  const resetEffectMatch = repairView.match(
    /useEffect\(\(\)\s*=>\s*\{([\s\S]*?)\},\s*\[([^\]]*)\]\);/
  );
  assert.ok(resetEffectMatch, 'Could not find reset useEffect in OdooRepairView');
  const resetBody = resetEffectMatch[1];
  const resetDeps = resetEffectMatch[2].split(',').map((s) => s.trim()).filter(Boolean);
  assert.ok(resetBody.includes("setMode('list')"), 'Reset effect should reset mode to list');
  assert.ok(resetBody.includes('setSelectedDetail(null)'), 'Reset effect should clear selectedDetail');
  assert.ok(resetBody.includes('setSelectedIds(new Set())'), 'Reset effect should clear selectedIds');
  assert.ok(!resetBody.includes('loadList'), 'Reset effect must NOT call loadList');
  assert.deepEqual(resetDeps, ['activeCompanyId'], 'Reset effect must depend only on [activeCompanyId]');

  // loadList and loadDetail must NOT depend on onToast or t
  const loadListMatch = repairView.match(/const loadList = useCallback\([\s\S]*?\},\s*\[([^\]]*)\]\);/);
  assert.ok(loadListMatch, 'Could not find loadList useCallback');
  const loadListDeps = loadListMatch[1].split(',').map((s) => s.trim()).filter(Boolean);
  assert.ok(!loadListDeps.includes('onToast') && !loadListDeps.includes('t'), 'loadList must not depend on onToast or t');
  assert.deepEqual(loadListDeps, ['activeCompanyId']);

  const loadDetailMatch = repairView.match(/const loadDetail = useCallback\([\s\S]*?\},\s*\[([^\]]*)\]\);/);
  assert.ok(loadDetailMatch, 'Could not find loadDetail useCallback');
  assert.equal(loadDetailMatch[1].trim(), '', 'loadDetail deps should be empty');

  // Separate load effect calls loadList
  assert.match(repairView, /useEffect\(\(\)\s*=>\s*\{\s*void loadList\(\);\s*\},\s*\[activeCompanyId,\s*loadList\]\);/);

  // Workflow action stays in form (never calls setMode('list')); only handleDelete calls setMode('list')
  const wfStart = repairView.indexOf('const handleWorkflowAction');
  const wfEnd = repairView.indexOf('const handleDelete');
  assert.ok(wfStart > 0 && wfEnd > wfStart, 'Could not slice handleWorkflowAction');
  assert.ok(!repairView.slice(wfStart, wfEnd).includes("setMode('list')"), 'handleWorkflowAction must stay in form');
  const delEnd = repairView.indexOf('const handlePrintPdf');
  assert.ok(repairView.slice(wfEnd, delEnd).includes("setMode('list')"), 'handleDelete should return to list');
});

check('OdooExpensesView loaders keep onToast/t in refs so toast renders do not refetch lists', () => {
  const expensesView = read('src/components/odoo/OdooExpensesView.tsx');
  assert.match(expensesView, /const onToastRef = useRef\(onToast\);/);
  assert.match(expensesView, /const tRef = useRef\(t\);/);
  const block = expensesView.slice(
    expensesView.indexOf('const loadListAndKpi ='),
    expensesView.indexOf('useEffect(() => {\n    if (effectiveSubMenu === \'categories\')')
  );
  assert.ok(block.length > 100, 'Could not slice OdooExpensesView loader callbacks');
  assert.doesNotMatch(block, /\[[^\]]*\b(onToast|t)\b[^\]]*\]/, 'OdooExpensesView loaders must not depend on onToast or t');
});

check('lotRequired highlights missing-lot Parts rows with red border and shows product names', () => {
  assert.ok(repairForm.includes('highlightMissingLot'), 'Form should track highlightMissingLot state');
  assert.ok(repairForm.includes('missingLotLineIndices'), 'Form should compute missingLotLineIndices');
  assert.ok(repairForm.includes('data-missing-lot='), 'Parts row should expose missing-lot marker');
  assert.ok(repairForm.includes('border-rose-500'), 'Missing lot cell should highlight with red border');
  assert.ok(repairForm.includes("t('err.repair.lotRequired', { product:"), 'Form should pass product names to err.repair.lotRequired');
  assert.ok(repairServer.includes('{ product: missingNames.join'), 'Server should include missing product names in err.repair.lotRequired');
});

check('Parts Dest. Location for add rows is read-only Repair/Consumed while remove/recycle stay editable', () => {
  const repairTypes = read('src/components/odoo/repair/repairTypes.ts');
  assert.ok(repairTypes.includes("REPAIR_CONSUMPTION_LOCATION = 'Repair/Consumed'"));
  assert.match(repairForm, /line\.lineType === 'add' \?\s*\(\s*<input[\s\S]{0,180}readOnly[\s\S]{0,120}value=\{REPAIR_CONSUMPTION_LOCATION\}/);
});

check('Auto-save runs before ALL Repair workflow actions including Parts/Operations changes', () => {
  assert.ok(repairForm.includes('savedSnapshotRef'), 'Form should track saved snapshot ref');
  assert.ok(repairForm.includes('const isDirty ='), 'Form should compute isDirty');
  assert.ok(repairForm.includes('const runWithAutoSave ='), 'Form should wrap workflow actions with runWithAutoSave');
  for (const act of ['confirm', 'start', 'end', 'create_quotation', 'create_invoice', 'set_to_quotation', 'cancel']) {
    assert.ok(repairForm.includes(`runWithAutoSave('${act}'`), `Action '${act}' must go through runWithAutoSave`);
  }
  assert.ok(repairForm.includes('showEmptyEndModal'), 'Form should show confirmation modal on emptyEndWarning');
  assert.ok(repairForm.includes('err.repair.emptyEndWarning'), 'Form should handle err.repair.emptyEndWarning');
  assert.ok(repairForm.includes('confirmEmpty: true'), 'Confirmed empty end should pass confirmEmpty: true');
  assert.ok(repairView.includes('confirmEmpty'), 'OdooRepairView should forward confirmEmpty to API');
  assert.ok(repairView.includes("action === 'create_invoice' && res?.invoice?.id && onJumpToInvoice"), 'Create Invoice should jump straight to draft invoice');
  assert.ok(repairForm.includes('repair.smart.invoiceSingle'), 'Smart button should show single invoice number');
});

check('Sales UI hides MO/DI/DO buttons and shows Repair origin badge + multi-item count', () => {
  const salesForm = read('src/components/odoo/OdooSalesFormSheet.tsx');
  const salesView = read('src/components/odoo/OdooSalesView.tsx');
  const acctView = read('src/components/odoo/OdooAccountingView.tsx');

  assert.ok(salesForm.includes('const isRepairSo = !isNew && Boolean(selectedSo?.sourceRepairOrderId);'));
  assert.ok(salesForm.includes('!isRepairSo &&'), 'Sales form must gate MO/DI/DO/delivery behind !isRepairSo');
  assert.ok(salesForm.includes('sales.form.scopeRepairBadge'), 'Sales form must render Repair origin badge');
  assert.ok(salesForm.includes('onJumpToRepairOrder?.(selectedSo.sourceRepairOrderId!)'), 'Repair badge must link back to RO');
  assert.doesNotMatch(salesForm, /Math\.round\(l\.taxRate \|\| 0\)/, 'Sales form must preserve decimal taxRate');

  assert.ok(salesView.includes('productLineCountBySoId'), 'Sales list/kanban must track line count per SO');
  assert.ok(salesView.includes('sales.view.multiItemsCount'), 'Sales list/kanban must indicate multi-item SOs');
  assert.ok(salesView.includes('sales.form.scopeRepairBadge'), 'Sales list/kanban must show Repair origin badge');

  assert.ok(acctView.includes('jumpInvoiceId?: number | null;'), 'OdooAccountingView must accept jumpInvoiceId');
  assert.ok(appTsx.includes('onJumpToInvoice='), 'App.tsx must wire onJumpToInvoice to OdooRepairView');
  assert.ok(appTsx.includes('onJumpToRepairOrder='), 'App.tsx must wire onJumpToRepairOrder to OdooSalesView');
  assert.ok(appTsx.includes('jumpInvoiceId={jumpInvoiceId}'), 'App.tsx must pass jumpInvoiceId to OdooAccountingView');
});

console.log(`\nALL ${passed} REPAIR UI CHECKS PASSED`);
