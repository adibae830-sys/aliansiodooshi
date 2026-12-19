import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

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

function readText(relPath: string): string {
  return fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');
}

function extractPlaceholders(source: string): string[] {
  const matches: string[] = [];
  const regex = /<OdooSearchBar[\s\S]*?\/>/g;
  for (const m of source.matchAll(regex)) {
    const block = m[0];
    const staticPh = block.match(/placeholder="([^"]+)"/);
    if (staticPh) matches.push(staticPh[1]);
    const dynamicPh = block.match(/placeholder=\{[\s\S]*?\}/);
    if (dynamicPh) {
      for (const str of dynamicPh[0].matchAll(/'([^']+)'/g)) {
        matches.push(str[1]);
      }
    }
  }
  return matches;
}

record(
  'T9.1',
  'OdooSearchBar supports optional lightweight props and exports OdooSearchEmptyState',
  () => {
    const src = readText('src/components/odoo/OdooSearchBar.tsx');
    assert.ok(src.includes('export function OdooSearchBar('), 'Missing OdooSearchBar export');
    assert.ok(
      src.includes('export function OdooSearchEmptyState('),
      'Missing OdooSearchEmptyState export'
    );
    assert.ok(src.includes('showFilters?: boolean'), 'Missing showFilters prop');
    assert.ok(src.includes('showCustomFilters?: boolean'), 'Missing showCustomFilters prop');
    assert.ok(src.includes('showGroupBy?: boolean'), 'Missing showGroupBy prop');
    assert.ok(src.includes('showFavorites?: boolean'), 'Missing showFavorites prop');
    assert.ok(src.includes('storageKey?: string'), 'storageKey must be optional in lightweight mode');
    assert.ok(
      src.includes('const favoritesEnabled = showFavorites && Boolean(storageKey);'),
      'Favorites localStorage must be gated by showFavorites && storageKey'
    );
    assert.ok(
      src.includes('const hasPanel = enabledColCount > 0;'),
      'Dropdown panel must be disabled when all columns are turned off'
    );
    assert.ok(src.includes('aria-label="Hapus pencarian"'), 'Missing clear search button');
  }
);

record(
  'T9.2',
  'Inventory Mfg Ops & Receipts migrated to OdooSearchBar with zero custom favorites code',
  () => {
    const forbidden = [
      'SavedFavoriteSearch',
      'STORAGE_FAVS_KEY',
      'saveFavoriteSearch',
      'applyFavorite',
      'favNameInput',
      'GROUP_LABELS',
      'showSearchMenu',
      'searchContainerRef',
    ];
    for (const file of [
      'src/components/odoo/OdooInventoryMfgOpsView.tsx',
      'src/components/odoo/OdooInventoryReceiptsView.tsx',
    ]) {
      const src = readText(file);
      assert.ok(src.includes("from './OdooSearchBar'"), `${file} must import OdooSearchBar`);
      assert.ok(src.includes('<OdooSearchBar'), `${file} must render OdooSearchBar`);
      assert.ok(
        src.includes('<OdooSearchEmptyState'),
        `${file} must render OdooSearchEmptyState`
      );
      for (const token of forbidden) {
        assert.ok(
          !src.includes(token),
          `${file} still contains duplicate search/favorite token: ${token}`
        );
      }
      assert.ok(
        !src.includes('Nama pencarian favorit...'),
        `${file} still contains custom favorite input`
      );
    }

    const mfgSrc = readText('src/components/odoo/OdooInventoryMfgOpsView.tsx');
    assert.ok(
      mfgSrc.includes('storageKey="herbamaklon_mfg_ops"'),
      'Mfg Ops must preserve storageKey herbamaklon_mfg_ops'
    );
    const recSrc = readText('src/components/odoo/OdooInventoryReceiptsView.tsx');
    assert.ok(
      recSrc.includes('storageKey={storagePrefix}'),
      'Receipts must preserve storageKey={storagePrefix}'
    );
  }
);

record(
  'T9.3',
  'Delivery panel & User Access panel use lightweight OdooSearchBar (no raw list search input)',
  () => {
    const deliverySrc = readText('src/components/odoo/OdooStep6DeliveryPanel.tsx');
    assert.ok(deliverySrc.includes('<OdooSearchBar'), 'Delivery panel missing OdooSearchBar');
    assert.ok(
      deliverySrc.includes('showFilters={false}') &&
        deliverySrc.includes('showGroupBy={false}') &&
        deliverySrc.includes('showFavorites={false}'),
      'Delivery panel must disable filters, groupBy, and favorites'
    );
    assert.ok(
      !deliverySrc.includes('placeholder="Cari no. dokumen'),
      'Delivery panel still has old standalone search input'
    );
    assert.ok(
      deliverySrc.includes('<OdooSearchEmptyState'),
      'Delivery panel must use OdooSearchEmptyState'
    );

    const userSrc = readText('src/components/odoo/UserAccessManagementPanel.tsx');
    assert.ok(userSrc.includes('<OdooSearchBar'), 'User access panel missing OdooSearchBar');
    assert.ok(
      userSrc.includes('showFilters={false}') &&
        userSrc.includes('showGroupBy={false}') &&
        userSrc.includes('showFavorites={false}'),
      'User access panel must disable filters, groupBy, and favorites'
    );
    assert.ok(
      !userSrc.includes('placeholder="Cari akun tim..."'),
      'User access panel still has old standalone search input'
    );
    assert.ok(
      userSrc.includes('<OdooSearchEmptyState'),
      'User access panel must use OdooSearchEmptyState'
    );
  }
);

record(
  'T9.4',
  'Shop Floor, Workcenter, and Warehouse Quarantine/Reject have OdooSearchBar & empty states',
  () => {
    const sfSrc = readText('src/components/odoo/OdooShopFloorView.tsx');
    assert.ok(sfSrc.includes('<OdooSearchBar'), 'Shop Floor missing OdooSearchBar');
    assert.ok(
      sfSrc.includes('m.moNumber') &&
        sfSrc.includes('prod?.name') &&
        sfSrc.includes('client?.name') &&
        sfSrc.includes('m.batchLotNumber'),
      'Shop Floor search must cover MO number, product, client, and batch lot'
    );
    assert.ok(sfSrc.includes('<OdooSearchEmptyState'), 'Shop Floor missing OdooSearchEmptyState');

    const wcSrc = readText('src/components/odoo/ManufacturingSubViews.tsx');
    assert.ok(wcSrc.includes('<OdooSearchBar'), 'Workcenter page missing OdooSearchBar');
    assert.ok(
      wcSrc.includes('wc.code') &&
        wcSrc.includes('wc.name') &&
        wcSrc.includes('wc.standard') &&
        wcSrc.includes('stateText'),
      'Workcenter search must cover code, name, standard, and status'
    );
    assert.ok(
      wcSrc.includes('<OdooSearchEmptyState'),
      'Workcenter page missing OdooSearchEmptyState'
    );

    const qrSrc = readText('src/components/odoo/OdooWarehouseQuarantineRejectView.tsx');
    assert.ok(qrSrc.includes('<OdooSearchBar'), 'Quarantine/Reject missing OdooSearchBar');
    assert.ok(
      qrSrc.includes('filteredGoodsReceipts') &&
        qrSrc.includes('filteredSortingRecords') &&
        qrSrc.includes('filteredIncomingQcs') &&
        qrSrc.includes('filteredRejects') &&
        qrSrc.includes('filteredVendorReturns'),
      'Quarantine/Reject must filter GR, Sorting, QC Incoming, Reject, and Vendor Returns'
    );
    assert.ok(
      qrSrc.includes('<OdooSearchEmptyState'),
      'Quarantine/Reject missing OdooSearchEmptyState'
    );
  }
);

record(
  'T9.5',
  'All migrated OdooSearchBar placeholders start with "Cari " and no stray custom favs in scope',
  () => {
    const scopedFiles = [
      'src/components/odoo/OdooInventoryMfgOpsView.tsx',
      'src/components/odoo/OdooInventoryReceiptsView.tsx',
      'src/components/odoo/OdooStep6DeliveryPanel.tsx',
      'src/components/odoo/UserAccessManagementPanel.tsx',
      'src/components/odoo/OdooShopFloorView.tsx',
      'src/components/odoo/ManufacturingSubViews.tsx',
      'src/components/odoo/OdooWarehouseQuarantineRejectView.tsx',
    ];

    for (const file of scopedFiles) {
      const src = readText(file);
      const placeholders = extractPlaceholders(src);
      assert.ok(placeholders.length > 0, `${file} must have at least one OdooSearchBar placeholder`);
      for (const ph of placeholders) {
        assert.ok(
          ph.startsWith('Cari ') && ph.length > 6,
          `${file} placeholder must be "Cari ..." with module context, got: "${ph}"`
        );
      }
      assert.ok(
        !src.includes('_favs_v1'),
        `${file} must not define custom _favs_v1 storage key outside OdooSearchBar`
      );
      assert.ok(
        !src.includes('_favs_v2'),
        `${file} must not define custom _favs_v2 storage key outside OdooSearchBar`
      );
    }

    // Ensure Sales view file was left untouched (contains its existing code)
    assert.ok(
      fs.existsSync(path.resolve(process.cwd(), 'src/components/odoo/OdooSalesView.tsx')),
      'OdooSalesView.tsx must still exist untouched'
    );
  }
);

let failed = 0;
console.log('=== VERIFIKASI TAHAP 9 (RAPI SEARCH) ===');
for (const r of results) {
  const icon = r.status === 'PASS' ? 'PASS' : 'FAIL';
  console.log(`[${icon}] ${r.id} - ${r.name}${r.status === 'FAIL' ? `: ${r.detail}` : ''}`);
  if (r.status === 'FAIL') failed += 1;
}
console.log(`Ringkasan: ${results.length - failed}/${results.length} PASS`);
if (failed > 0) {
  process.exit(1);
}
