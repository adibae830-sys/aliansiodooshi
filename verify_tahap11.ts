import fs from 'fs';
import path from 'path';

function read(rel: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
}

function assert(cond: boolean, label: string, detail?: string) {
  if (!cond) {
    console.error(`FAIL: ${label}${detail ? ` — ${detail}` : ''}`);
    process.exitCode = 1;
  } else {
    console.log(`PASS: ${label}`);
  }
}

/**
 * Checks whether every JSX occurrence of "Tidak ada" inside a component file
 * appears inside a branch guarded by `isLoading` (either inside a ternary
 * `isLoading ? ... : (...)` else-branch, or preceded by `!isLoading`).
 * Ignores JS comments, non-empty-state validation messages/toasts/alerts, and
 * modal/form labels where a list skeleton does not apply.
 */
function findUnguardedEmptyStates(src: string): Array<{ line: number; text: string }> {
  const lines = src.split(/\r?\n/);
  const hits: Array<{ line: number; text: string }> = [];

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    if (!raw.includes('Tidak ada')) continue;
    const trimmed = raw.trim();
    // Skip comments and JS strings in imperative handlers / alerts / toasts / throw
    if (
      trimmed.startsWith('//') ||
      trimmed.startsWith('*') ||
      trimmed.includes('throw ') ||
      trimmed.includes('setError(') ||
      trimmed.includes('showToast(') ||
      trimmed.includes('onNotify(') ||
      trimmed.includes('alert(') ||
      trimmed.includes('console.') ||
      trimmed.includes('placeholder=') ||
      trimmed.includes('title="') ||
      trimmed.includes('return \'') ||
      trimmed.includes('return "') ||
      trimmed.startsWith('<option')
    ) {
      continue;
    }

    // Look backwards up to 320 lines to see if this JSX line sits inside an isLoading guard
    const windowStart = Math.max(0, i - 320);
    const prevBlock = lines.slice(windowStart, i + 1).join('\n');
    const hasGuard =
      prevBlock.includes('isLoading ?') ||
      prevBlock.includes('if (isLoading)') ||
      prevBlock.includes('!isLoading') ||
      prevBlock.includes('isLoading ||') ||
      prevBlock.includes('loadingSequences') ||
      prevBlock.includes('loadingIntegrity');

    if (!hasGuard) {
      hits.push({ line: i + 1, text: trimmed.slice(0, 120) });
    }
  }
  return hits;
}

// T11.1: Shared Skeleton UI component exports and accessibility/motion handling
const skeletonSrc = read('src/components/ui/Skeleton.tsx');
assert(
  /export function SkeletonTable\b/.test(skeletonSrc) &&
    /export function SkeletonCards\b/.test(skeletonSrc) &&
    /export function SkeletonForm\b/.test(skeletonSrc) &&
    /export function SkeletonStat\b/.test(skeletonSrc) &&
    /export function SkeletonAppShell\b/.test(skeletonSrc),
  'T11.1a Skeleton.tsx exports SkeletonTable, SkeletonCards, SkeletonForm, SkeletonStat, SkeletonAppShell'
);
assert(
  skeletonSrc.includes('animate-pulse') &&
    skeletonSrc.includes('motion-reduce:animate-none') &&
    skeletonSrc.includes('bodyOnly'),
  'T11.1b Skeleton.tsx uses animate-pulse, respects prefers-reduced-motion, and supports bodyOnly table mode'
);

// T11.2: App.tsx decoupled moduleLoading state, pill guard, initial shell skeleton, and 9 view props
const appSrc = read('src/App.tsx');
assert(
  !appSrc.includes('setBusyId(`load-${activeApp}`)') &&
    !appSrc.includes("setBusyId('load-"),
  'T11.2a App.tsx no longer uses setBusyId("load-...") for module loading'
);
assert(
  appSrc.includes('moduleLoading') && appSrc.includes('isModuleLoading'),
  'T11.2b App.tsx tracks moduleLoading separately via isModuleLoading'
);
assert(
  appSrc.includes("busyId !== null && !busyId.startsWith('load-')"),
  'T11.2c Processing pill & top green bar exclude busyId starting with "load-"'
);
assert(
  appSrc.includes('<SkeletonAppShell') && appSrc.includes('<SkeletonTable'),
  'T11.2d App.tsx renders SkeletonAppShell and SkeletonTable for initial loading states'
);

const NINE_VIEWS = [
  { tag: 'OdooSalesView', mod: 'sales' },
  { tag: 'OdooManufacturingView', mod: 'manufacturing' },
  { tag: 'OdooQualityView', mod: 'quality' },
  { tag: 'OdooShopFloorView', mod: 'shopfloor' },
  { tag: 'OdooInventoryView', mod: 'inventory' },
  { tag: 'OdooPurchaseView', mod: 'purchase' },
  { tag: 'OdooAccountingView', mod: 'invoicing' },
  { tag: 'OdooContactsView', mod: 'contacts' },
  { tag: 'OdooSettingsView', mod: 'settings' },
];
const missingViewProps = NINE_VIEWS.filter((v) => {
  const re = new RegExp(`<${v.tag}[\\s\\S]*?isLoading=\\{isModuleLoading\\('${v.mod}'\\)\\}`);
  return !re.test(appSrc);
});
assert(
  missingViewProps.length === 0,
  'T11.2e All 9 main module views receive isLoading={isModuleLoading(...)} in App.tsx',
  missingViewProps.map((v) => v.tag).join(', ')
);

// T11.3: All 9 main views + key sub-views guard "Tidak ada" empty states behind isLoading
const CHECKED_FILES = [
  'src/components/odoo/OdooManufacturingView.tsx',
  'src/components/odoo/OdooSalesView.tsx',
  'src/components/odoo/OdooPurchaseView.tsx',
  'src/components/odoo/OdooQualityView.tsx',
  'src/components/odoo/OdooShopFloorView.tsx',
  'src/components/odoo/OdooContactsView.tsx',
  'src/components/odoo/OdooInventoryView.tsx',
  'src/components/odoo/OdooAccountingView.tsx',
  'src/components/odoo/OdooSettingsView.tsx',
  'src/components/odoo/ManufacturingSubViews.tsx',
  'src/components/odoo/OdooInventoryMfgOpsView.tsx',
  'src/components/odoo/OdooInventoryReceiptsView.tsx',
  'src/components/odoo/OdooWarehouseQuarantineRejectView.tsx',
  'src/components/odoo/OdooStep6DeliveryPanel.tsx',
  'src/components/odoo/OdooChartOfAccountsView.tsx',
  'src/components/odoo/UserAccessManagementPanel.tsx',
];

const unguardedSummary: string[] = [];
for (const file of CHECKED_FILES) {
  const src = read(file);
  const hits = findUnguardedEmptyStates(src);
  if (hits.length > 0) {
    for (const h of hits) {
      unguardedSummary.push(`${file}:${h.line} -> ${h.text}`);
    }
  }
}
assert(
  unguardedSummary.length === 0,
  'T11.3 Every "Tidak ada" empty state in checked views is guarded by isLoading',
  unguardedSummary.join(' | ')
);

// T11.4: OdooManufacturingView renders SkeletonForm only when !selectedMo && isLoading
const mfgSrc = read('src/components/odoo/OdooManufacturingView.tsx');
assert(
  mfgSrc.includes('!selectedMo && isLoading') && mfgSrc.includes('<SkeletonForm'),
  'T11.4 Manufacturing form view shows SkeletonForm only when !selectedMo && isLoading'
);

if (!process.exitCode) {
  console.log('\nALL TAHAP UX LOADING CHECKS PASSED.');
}
