import fs from 'fs';
import path from 'path';
import {
  getMaklonQueueSummary,
  getProcessedTradingPOs,
  getUnprocessedTradingPOs,
  type LinkedSoLike,
  type TradingMaklonPoLike,
} from './src/lib/tradingMaklonPos';

function assert(cond: boolean, label: string, detail?: string) {
  if (!cond) {
    console.error(`FAIL: ${label}${detail ? ` — ${detail}` : ''}`);
    process.exitCode = 1;
  } else {
    console.log(`PASS: ${label}`);
  }
}

// Mock dataset: mixed pending, unprocessed, sent, ordered, draft SO linked, confirmed SO linked,
// received/done, cancelled SO link (eligible again), and non-maklon PO.
const mockPos: TradingMaklonPoLike[] = [
  { id: 101, poNumber: 'TRD/PO/0101', poScope: 'intercompany_maklon', status: 'pending', totalCost: 12000000 },
  { id: 102, poNumber: 'TRD/PO/0102', poScope: 'intercompany_maklon', status: 'unprocessed', totalCost: 8500000 },
  { id: 103, poNumber: 'TRD/PO/0103', poScope: 'intercompany_maklon', state: 'sent', totalCost: 15000000 },
  { id: 104, poNumber: 'TRD/PO/0104', poScope: 'intercompany_maklon', state: 'ordered', linkedSoId: 901, totalCost: 7000000 },
  { id: 105, poNumber: 'TRD/PO/0105', poScope: 'intercompany_maklon', state: 'sent', totalCost: 9000000 },
  { id: 106, poNumber: 'TRD/PO/0106', poScope: 'intercompany_maklon', state: 'received', totalCost: 11000000 },
  { id: 107, poNumber: 'TRD/PO/0107', poScope: 'intercompany_maklon', status: 'done', totalCost: 6000000 },
  { id: 108, poNumber: 'TRD/PO/0108', poScope: 'intercompany_maklon', state: 'ordered', totalCost: 10000000 },
  { id: 109, poNumber: 'TRD/PO/0109', poScope: 'trading_procurement', status: 'pending', totalCost: 5000000 },
  { id: 110, poNumber: 'TRD/PO/0110', poScope: 'intercompany_maklon', state: 'cancelled', totalCost: 4000000 },
];

const mockSalesOrders: LinkedSoLike[] = [
  // PO 105 already has a Draft SO
  { id: 902, orderNumber: 'SHI/SO/0902', state: 'draft', sourceIntercompanyPoId: 105 },
  // PO 108 only has a CANCELLED SO -> still eligible for unprocessed queue
  { id: 903, orderNumber: 'SHI/SO/0903', state: 'cancelled', sourceIntercompanyPoId: 108 },
];

// T1: Strict unprocessed filtering
const unprocessed = getUnprocessedTradingPOs(mockPos, mockSalesOrders);
assert(
  unprocessed.map((p) => p.id).join(',') === '101,102,103,108',
  'M1 Strict unprocessed filter only returns pending/unprocessed/sent/ordered without active linked SO',
  `got [${unprocessed.map((p) => p.id).join(',')}]`
);

// T2: Processed / history selector captures linked + received/done (and excludes cancelled & non-maklon)
const processed = getProcessedTradingPOs(mockPos, mockSalesOrders);
assert(
  processed.map((p) => p.id).join(',') === '104,105,106,107',
  'M2 Processed selector returns POs with linked SO or received/done status only',
  `got [${processed.map((p) => p.id).join(',')}]`
);

// T3: Real-time optimistic removal after creating Draft SO for PO 101
const afterOneProcessed = getMaklonQueueSummary(mockPos, mockSalesOrders, [101]);
assert(
  afterOneProcessed.unprocessedCount === 3 &&
    !afterOneProcessed.unprocessed.some((p) => p.id === 101) &&
    afterOneProcessed.processed.some((p) => p.id === 101),
  'M3 Optimistic processedPoIds removes PO 101 immediately from queue and adds it to history',
  `unprocessed=${afterOneProcessed.unprocessedCount}, processed=${afterOneProcessed.processedCount}`
);

// T4: Auto-hide condition when all unprocessed POs are processed
const afterAllProcessed = getMaklonQueueSummary(mockPos, mockSalesOrders, [101, 102, 103, 108]);
assert(
  afterAllProcessed.unprocessedCount === 0 && afterAllProcessed.unprocessed.length === 0,
  'M4 Auto-hide condition triggers cleanly when unprocessedCount === 0'
);

// T5: Single-source-of-truth wiring checks in OdooSalesView.tsx & TradingMaklonPoQueue.tsx
const salesSrc = fs.readFileSync(
  path.resolve(process.cwd(), 'src/components/odoo/OdooSalesView.tsx'),
  'utf8'
);
const queueSrc = fs.readFileSync(
  path.resolve(process.cwd(), 'src/components/odoo/TradingMaklonPoQueue.tsx'),
  'utf8'
);
assert(
  salesSrc.includes('getMaklonQueueSummary') &&
    salesSrc.includes('<TradingMaklonPoQueue') &&
    !salesSrc.includes('incomingMaklonPos'),
  'M5 OdooSalesView uses getMaklonQueueSummary + TradingMaklonPoQueue (old expanded incomingMaklonPos grid removed)'
);
assert(
  queueSrc.includes('const shouldShowBanner = unprocessedCount > 0 && !dismissed;') &&
    queueSrc.includes("t('sales.maklon.bannerTitle', { n: unprocessedCount })") &&
    queueSrc.includes("t('sales.maklon.reviewPos', { n: unprocessedCount })") &&
    queueSrc.includes("t('sales.maklon.tabHistory')") &&
    queueSrc.includes("t('sales.maklon.openCreateDraft')"),
  'M6 TradingMaklonPoQueue implements auto-hide banner, single-row copy, review button, drawer, and history tab'
);

if (!process.exitCode) {
  console.log('\nALL MAKLON PO QUEUE CHECKS PASSED.');
}
