import type { SalesOrder } from '../types/erp';

/**
 * Structural shape accepted by the single-source-of-truth trading maklon PO selectors.
 * Compatible with ERP `PurchaseOrder` as well as generic/mock PO objects using `status` or `linkedSoId`.
 */
export interface TradingMaklonPoLike {
  id: number;
  poNumber: string;
  poScope?: string | null;
  state?: string | null;
  status?: string | null;
  linkedSoId?: number | string | null;
  buyerCompanyId?: number | null;
  expectedDate?: string | null;
  totalCost?: number;
  qty?: string | number;
  productId?: number | null;
}

export interface LinkedSoLike {
  id: number;
  orderNumber: string;
  state?: string | null;
  sourceIntercompanyPoId?: number | null;
}

const UNPROCESSED_STATUSES = new Set(['pending', 'unprocessed', 'sent', 'ordered']);
const PROCESSED_OR_TERMINAL_PO_STATUSES = new Set([
  'received',
  'done',
  'completed',
  'processed',
  'confirmed',
  'in_progress',
]);

function normalizePoStatus(po: TradingMaklonPoLike): string {
  return String(po.status ?? po.state ?? '').trim().toLowerCase();
}

function hasExplicitLinkedSoId(po: TradingMaklonPoLike): boolean {
  if (po.linkedSoId === null || po.linkedSoId === undefined) return false;
  if (typeof po.linkedSoId === 'number') return Number.isFinite(po.linkedSoId) && po.linkedSoId > 0;
  return String(po.linkedSoId).trim().length > 0;
}

function toIdSet(ids?: ReadonlySet<number> | ReadonlyArray<number>): Set<number> {
  if (!ids) return new Set();
  return ids instanceof Set ? new Set(ids) : new Set(ids);
}

/**
 * Finds the active (non-cancelled) Sales Order created from a given intercompany PO.
 */
export function findLinkedSoForPo<TSo extends LinkedSoLike>(
  poId: number,
  salesOrders: ReadonlyArray<TSo> = []
): TSo | undefined {
  return salesOrders.find(
    (so) =>
      so.sourceIntercompanyPoId === poId &&
      String(so.state ?? '').trim().toLowerCase() !== 'cancelled'
  );
}

/**
 * Strict Single Source of Truth selector for incoming Trading -> PT SHI maklon POs
 * that are genuinely unprocessed and still need a Draft SO created.
 *
 * Excludes:
 * - POs with a scope other than `'intercompany_maklon'` (when `poScope` is present)
 * - POs with status other than `'pending' | 'unprocessed' | 'sent' | 'ordered'`
 * - POs that already have a `linkedSoId` or an active (non-cancelled) linked SO
 * - POs present in `processedPoIds` (optimistic removal immediately after creation)
 */
export function getUnprocessedTradingPOs<T extends TradingMaklonPoLike>(
  pos: ReadonlyArray<T>,
  salesOrders: ReadonlyArray<LinkedSoLike> = [],
  processedPoIds?: ReadonlySet<number> | ReadonlyArray<number>
): T[] {
  const optimisticIds = toIdSet(processedPoIds);

  return pos.filter((po) => {
    if (po.poScope !== undefined && po.poScope !== null && po.poScope !== 'intercompany_maklon') {
      return false;
    }

    const status = normalizePoStatus(po);
    if (!UNPROCESSED_STATUSES.has(status)) {
      return false;
    }

    if (optimisticIds.has(po.id)) {
      return false;
    }

    if (hasExplicitLinkedSoId(po)) {
      return false;
    }

    if (findLinkedSoForPo(po.id, salesOrders)) {
      return false;
    }

    return true;
  });
}

/**
 * Secondary selector returning intercompany maklon POs that have already been processed
 * (linked Draft/Confirmed/Done SO, completed/received PO status, or optimistically processed)
 * for the "Riwayat PO Maklon" audit tab inside the drawer.
 */
export function getProcessedTradingPOs<T extends TradingMaklonPoLike>(
  pos: ReadonlyArray<T>,
  salesOrders: ReadonlyArray<LinkedSoLike> = [],
  processedPoIds?: ReadonlySet<number> | ReadonlyArray<number>
): T[] {
  const optimisticIds = toIdSet(processedPoIds);

  return pos.filter((po) => {
    if (po.poScope !== undefined && po.poScope !== null && po.poScope !== 'intercompany_maklon') {
      return false;
    }

    const status = normalizePoStatus(po);
    if (status === 'cancelled') return false;

    return (
      optimisticIds.has(po.id) ||
      hasExplicitLinkedSoId(po) ||
      Boolean(findLinkedSoForPo(po.id, salesOrders)) ||
      PROCESSED_OR_TERMINAL_PO_STATUSES.has(status)
    );
  });
}

export function getMaklonQueueSummary<T extends TradingMaklonPoLike>(
  pos: ReadonlyArray<T>,
  salesOrders: ReadonlyArray<SalesOrder | LinkedSoLike> = [],
  processedPoIds?: ReadonlySet<number> | ReadonlyArray<number>
): {
  unprocessed: T[];
  processed: T[];
  unprocessedCount: number;
  processedCount: number;
} {
  const unprocessed = getUnprocessedTradingPOs(pos, salesOrders, processedPoIds);
  const processed = getProcessedTradingPOs(pos, salesOrders, processedPoIds);
  return {
    unprocessed,
    processed,
    unprocessedCount: unprocessed.length,
    processedCount: processed.length,
  };
}
