import { and, asc, desc, eq, inArray, ne, or, sql } from 'drizzle-orm';
import { db } from './index.ts';
import { isMultiCompanySchemaReady } from './bootstrap.ts';
import { getNextCompanySequence, writeAuditLog } from './companies.ts';
import {
  appSettings,
  bomLines,
  boms,
  companies,
  customerDeliveryOrderLines,
  customerDeliveryOrders,
  deliveryInstructionLines,
  deliveryInstructions,
  intercompanyTransactions,
  internalWarehouseDoLines,
  internalWarehouseDos,
  invoiceLines,
  invoices,
  journalItems,
  partners,
  payments,
  products,
  purchaseOrderLines,
  purchaseOrders,
  repairMessages,
  repairOrders,
  salesOrderLines,
  salesOrders,
  stockLots,
  stockMoves,
} from './schema.ts';
import { createPaymentJournalInTx, generateJournalForInvoiceInTx } from './step7.ts';

export interface Step6Context {
  companyId?: number | null;
  companyCode?: string | null;
  companyRole?: string | null;
  actorUserId?: number | null;
  canCrossCompanyFinance?: boolean;
  isCrossCompanyFinanceSession?: boolean;
}

type DbTx = Parameters<Parameters<typeof db.transaction>[0]>[0];

function todayDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function addDaysDate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function roundQty(val: number): number {
  return Math.round(val * 100) / 100;
}

const LOCKED_SO_STATES = new Set(['locked', 'delivered', 'invoiced']);

async function getDefaultTaxRate(tx: DbTx, userId: number): Promise<number> {
  const [settings] = await tx
    .select({ defaultTaxRate: appSettings.defaultTaxRate })
    .from(appSettings)
    .where(eq(appSettings.userId, userId))
    .limit(1);
  return Number(settings?.defaultTaxRate ?? 11);
}

async function resolveTradingChainForShiSo(
  tx: DbTx,
  shiSo: typeof salesOrders.$inferSelect
): Promise<{
  tradingCompanyId: number | null;
  tradingSalesOrderId: number | null;
  tradingSo: typeof salesOrders.$inferSelect | null;
  maklonPo: typeof purchaseOrders.$inferSelect | null;
  finalCustomerId: number | null;
}> {
  let maklonPo: typeof purchaseOrders.$inferSelect | null = null;
  if (shiSo.sourceIntercompanyPoId) {
    const [po] = await tx
      .select()
      .from(purchaseOrders)
      .where(eq(purchaseOrders.id, shiSo.sourceIntercompanyPoId))
      .limit(1);
    maklonPo = po ?? null;
  } else {
    const [icPoLink] = await tx
      .select({ sourceDocId: intercompanyTransactions.sourceDocId })
      .from(intercompanyTransactions)
      .where(
        and(
          eq(intercompanyTransactions.targetDocType, 'sales_order'),
          eq(intercompanyTransactions.targetDocId, shiSo.id),
          eq(intercompanyTransactions.sourceDocType, 'purchase_order')
        )
      )
      .orderBy(desc(intercompanyTransactions.id))
      .limit(1);
    if (icPoLink?.sourceDocId) {
      const [po] = await tx
        .select()
        .from(purchaseOrders)
        .where(eq(purchaseOrders.id, icPoLink.sourceDocId))
        .limit(1);
      maklonPo = po ?? null;
    }
  }

  let tradingSalesOrderId = maklonPo?.sourceSalesOrderId ?? null;
  let tradingSo: typeof salesOrders.$inferSelect | null = null;
  if (tradingSalesOrderId) {
    const [trdSo] = await tx
      .select()
      .from(salesOrders)
      .where(eq(salesOrders.id, tradingSalesOrderId))
      .limit(1);
    tradingSo = trdSo ?? null;
  } else if (shiSo.customerOrderRef && shiSo.tradingCompanyId) {
    const [trdSo] = await tx
      .select()
      .from(salesOrders)
      .where(
        and(
          eq(salesOrders.companyId, shiSo.tradingCompanyId),
          eq(salesOrders.orderNumber, shiSo.customerOrderRef),
          ne(salesOrders.state, 'cancelled')
        )
      )
      .limit(1);
    if (trdSo) {
      tradingSo = trdSo;
      tradingSalesOrderId = trdSo.id;
    }
  }

  const tradingCompanyId =
    shiSo.tradingCompanyId ??
    maklonPo?.buyerCompanyId ??
    maklonPo?.companyId ??
    tradingSo?.companyId ??
    null;

  const finalCustomerId =
    tradingSo?.clientId ?? shiSo.finalCustomerId ?? shiSo.clientId ?? null;

  return {
    tradingCompanyId,
    tradingSalesOrderId: tradingSo?.id ?? null,
    tradingSo,
    maklonPo,
    finalCustomerId,
  };
}

async function ensureSoProductLines(
  tx: DbTx,
  so: typeof salesOrders.$inferSelect
): Promise<Array<typeof salesOrderLines.$inferSelect>> {
  const existing = await tx
    .select()
    .from(salesOrderLines)
    .where(and(eq(salesOrderLines.salesOrderId, so.id), eq(salesOrderLines.lineType, 'product')))
    .orderBy(asc(salesOrderLines.lineOrder), asc(salesOrderLines.id));

  if (existing.length > 0) return existing;

  if (!so.productId || !so.companyId) {
    return [];
  }

  const [prod] = await tx
    .select()
    .from(products)
    .where(eq(products.id, so.productId))
    .limit(1);

  const [inserted] = await tx
    .insert(salesOrderLines)
    .values({
      userId: so.userId,
      companyId: so.companyId,
      salesOrderId: so.id,
      lineOrder: 1,
      lineType: 'product',
      productId: so.productId,
      bomId: so.bomId ?? null,
      requiresManufacturing: so.soScope !== 'trading_customer_so',
      description: prod?.name || 'Produk Herbal',
      uom: prod?.uom || 'Unit',
      qtyOrdered: String(so.qtyOrdered),
      qtyInstructed: '0.00',
      qtyDelivered: '0.00',
      qtyInvoiced: '0.00',
      maklonFeePerUnit: so.soScope === 'shi_maklon_service' ? so.unitPrice : 0,
      unitPrice: so.unitPrice,
      taxRate: '0.00',
      subtotal: so.totalAmount,
    })
    .returning();

  return [inserted];
}

export interface SoLineStatusInput {
  qtyOrdered: number | string | null;
  qtyDelivered: number | string | null;
  qtyInvoiced: number | string | null;
  isRepairService?: boolean;
  isRepairFulfilled?: boolean;
  allowInvoiceBeforeDelivery?: boolean;
}

export function computeSoDeliveryAndInvoiceStatuses(
  lines: SoLineStatusInput[],
  currentState: string
): {
  deliveryStatus: 'nothing' | 'partial' | 'full';
  invoiceStatus: 'no' | 'to_invoice' | 'partial' | 'invoiced';
  nextState: string;
} {
  // Repair service lines and Repair-fulfilled parts/operations are fulfilled by Repair Orders,
  // not warehouse delivery orders. Exclude them from physical delivery denominator when regular
  // physical lines exist so they cannot stall physical SO delivery_status.
  const regularPhysicalLines = lines.filter((l) => !l.isRepairService && !l.isRepairFulfilled);
  const deliveryBasisLines = regularPhysicalLines.length > 0 ? regularPhysicalLines : lines;

  const totalOrderedDelivery = deliveryBasisLines.reduce((s, l) => s + Number(l.qtyOrdered || 0), 0);
  const totalDelivered = deliveryBasisLines.reduce((s, l) => s + Number(l.qtyDelivered || 0), 0);

  const totalOrderedInvoice = lines.reduce((s, l) => s + Number(l.qtyOrdered || 0), 0);
  const totalInvoiced = lines.reduce((s, l) => s + Number(l.qtyInvoiced || 0), 0);

  const deliveryStatus: 'nothing' | 'partial' | 'full' =
    totalDelivered <= 0.001
      ? 'nothing'
      : totalDelivered >= totalOrderedDelivery - 0.001
        ? 'full'
        : 'partial';

  const hasRepairOnly = regularPhysicalLines.length === 0 && lines.length > 0;
  const allowInvoiceBeforeDelivery = lines.some((l) => Boolean(l.allowInvoiceBeforeDelivery));

  const invoiceStatus: 'no' | 'to_invoice' | 'partial' | 'invoiced' =
    totalInvoiced >= totalOrderedInvoice - 0.001 && totalOrderedInvoice > 0.001
      ? 'invoiced'
      : totalInvoiced > 0.001
        ? 'partial'
        : allowInvoiceBeforeDelivery
          ? 'to_invoice'
          : !hasRepairOnly && totalDelivered <= 0.001
            ? 'no'
            : hasRepairOnly && totalDelivered <= 0.001
              ? 'no'
              : 'to_invoice';

  let nextState = currentState;
  const isLocked = LOCKED_SO_STATES.has(currentState);
  if (invoiceStatus === 'invoiced') {
    nextState = isLocked ? 'invoiced' : 'invoiced_unlocked';
  } else if (
    deliveryStatus === 'full' &&
    !['invoiced', 'invoiced_unlocked'].includes(currentState)
  ) {
    nextState = isLocked ? 'delivered' : 'delivered_unlocked';
  }

  return { deliveryStatus, invoiceStatus, nextState };
}

export function isRepairOrderFullyInvoiced(
  soLines: Array<{
    sourceRepairOrderId?: number | null;
    qtyOrdered: number | string | null;
    qtyInvoiced: number | string | null;
  }>,
  repairOrderId: number
): boolean {
  const roLines = soLines.filter(
    (l) => Number(l.sourceRepairOrderId) === Number(repairOrderId)
  );
  if (roLines.length === 0) return false;
  return roLines.every((l) => {
    const ordered = Number(l.qtyOrdered || 0);
    const invoiced = Number(l.qtyInvoiced || 0);
    if (ordered <= 0.001) return true;
    return invoiced >= ordered - 0.001;
  });
}

export async function syncSalesOrderDeliveryAndInvoiceStatuses(
  tx: DbTx,
  soId: number
): Promise<void> {
  const [so] = await tx
    .select()
    .from(salesOrders)
    .where(eq(salesOrders.id, soId))
    .limit(1);
  if (!so || so.state === 'cancelled') return;

  const rawLines = await tx
    .select({
      qtyOrdered: salesOrderLines.qtyOrdered,
      qtyDelivered: salesOrderLines.qtyDelivered,
      qtyInvoiced: salesOrderLines.qtyInvoiced,
      productId: salesOrderLines.productId,
      sourceRepairOrderId: salesOrderLines.sourceRepairOrderId,
    })
    .from(salesOrderLines)
    .where(and(eq(salesOrderLines.salesOrderId, soId), eq(salesOrderLines.lineType, 'product')));

  if (rawLines.length === 0) return;

  const prodIds = Array.from(
    new Set(rawLines.map((l) => l.productId).filter((id): id is number => typeof id === 'number'))
  );
  const repairServiceProdIds = new Set<number>();
  if (prodIds.length > 0) {
    const prodRows = await tx
      .select({
        id: products.id,
        productType: products.productType,
        createsRepairOrder: products.createsRepairOrder,
      })
      .from(products)
      .where(inArray(products.id, prodIds));
    for (const p of prodRows) {
      if (p.productType === 'service' && p.createsRepairOrder) {
        repairServiceProdIds.add(p.id);
      }
    }
  }

  const repairOrderIds = Array.from(
    new Set(
      [
        so.sourceRepairOrderId,
        ...rawLines.map((l) => l.sourceRepairOrderId),
      ].filter((id): id is number => typeof id === 'number' && id > 0)
    )
  );
  const beforeRepairRoIds = new Set<number>();
  if (repairOrderIds.length > 0) {
    const roRows = await tx
      .select({ id: repairOrders.id, invoiceMethod: repairOrders.invoiceMethod })
      .from(repairOrders)
      .where(inArray(repairOrders.id, repairOrderIds));
    for (const ro of roRows) {
      if (ro.invoiceMethod === 'before_repair') {
        beforeRepairRoIds.add(ro.id);
      }
    }
  }

  const { deliveryStatus, invoiceStatus, nextState } = computeSoDeliveryAndInvoiceStatuses(
    rawLines.map((l) => {
      const linkedRoId = l.sourceRepairOrderId ?? so.sourceRepairOrderId ?? null;
      return {
        qtyOrdered: l.qtyOrdered,
        qtyDelivered: l.qtyDelivered,
        qtyInvoiced: l.qtyInvoiced,
        isRepairService: l.productId ? repairServiceProdIds.has(l.productId) : false,
        isRepairFulfilled: linkedRoId !== null,
        allowInvoiceBeforeDelivery: linkedRoId !== null && beforeRepairRoIds.has(linkedRoId),
      };
    }),
    so.state
  );

  await tx
    .update(salesOrders)
    .set({
      deliveryStatus,
      invoiceStatus,
      ...(nextState !== so.state ? { state: nextState } : {}),
    })
    .where(eq(salesOrders.id, soId));
}

function allocateQtyAcrossSoLines(
  soLines: Array<typeof salesOrderLines.$inferSelect>,
  qtyByLineId: Map<number, number>,
  qtyByProductUnmatched: Map<number, number>
): Map<number, number> {
  const allocated = new Map<number, number>();
  for (const sl of soLines) {
    allocated.set(sl.id, roundQty(qtyByLineId.get(sl.id) || 0));
  }
  for (const [productId, rawQty] of qtyByProductUnmatched.entries()) {
    let remaining = roundQty(rawQty);
    if (remaining <= 0) continue;
    const matching = soLines.filter((sl) => sl.productId === productId);
    const targets = matching.length > 0 ? matching : soLines.length === 1 ? [soLines[0]] : [];
    if (targets.length === 0) continue;
    for (let i = 0; i < targets.length; i += 1) {
      const target = targets[i];
      const already = allocated.get(target.id) || 0;
      const cap = Math.max(0, roundQty(Number(target.qtyOrdered || 0) - already));
      const add = i === targets.length - 1 ? remaining : Math.min(remaining, cap);
      if (add > 0) {
        allocated.set(target.id, roundQty(already + add));
        remaining = roundQty(remaining - add);
      }
      if (remaining <= 0.001) break;
    }
  }
  return allocated;
}

export async function recomputeSoDeliveredAndSyncStatus(
  tx: DbTx,
  soId: number
): Promise<void> {
  const [so] = await tx
    .select()
    .from(salesOrders)
    .where(eq(salesOrders.id, soId))
    .limit(1);
  if (!so || so.state === 'cancelled') return;

  const soLines = await ensureSoProductLines(tx, so);
  if (soLines.length === 0) return;

  const validatedDos = await tx
    .select({ id: internalWarehouseDos.id })
    .from(internalWarehouseDos)
    .where(
      and(
        or(
          eq(internalWarehouseDos.salesOrderId, so.id),
          eq(internalWarehouseDos.tradingSalesOrderId, so.id)
        ),
        eq(internalWarehouseDos.status, 'done'),
        eq(internalWarehouseDos.stockDeducted, true)
      )
    );

  if (validatedDos.length > 0) {
    const validatedDoIds = validatedDos.map((d) => d.id);
    const validatedDoLines = await tx
      .select()
      .from(internalWarehouseDoLines)
      .where(inArray(internalWarehouseDoLines.internalDoId, validatedDoIds));

    const soLineIdSet = new Set(soLines.map((l) => l.id));
    const qtyByLineId = new Map<number, number>();
    const qtyByProductUnmatched = new Map<number, number>();

    for (const dl of validatedDoLines) {
      const qtyIssued =
        Number(dl.qtyIssuedActual || 0) > 0
          ? roundQty(Number(dl.qtyIssuedActual))
          : roundQty(Number(dl.qtyPlanned || 0));
      if (qtyIssued <= 0) continue;

      if (dl.soLineId && soLineIdSet.has(dl.soLineId)) {
        qtyByLineId.set(dl.soLineId, roundQty((qtyByLineId.get(dl.soLineId) || 0) + qtyIssued));
      } else {
        qtyByProductUnmatched.set(
          dl.productId,
          roundQty((qtyByProductUnmatched.get(dl.productId) || 0) + qtyIssued)
        );
      }
    }

    const finalByLineId = allocateQtyAcrossSoLines(soLines, qtyByLineId, qtyByProductUnmatched);
    for (const sl of soLines) {
      // Repair-fulfilled lines are completed by End Repair, never overwritten by warehouse DO counts.
      if (sl.sourceRepairOrderId || so.sourceRepairOrderId) continue;
      const nextDelivered = roundQty(finalByLineId.get(sl.id) || 0);
      await tx
        .update(salesOrderLines)
        .set({ qtyDelivered: nextDelivered.toFixed(2) })
        .where(eq(salesOrderLines.id, sl.id));
    }
  }

  await syncSalesOrderDeliveryAndInvoiceStatuses(tx, so.id);
}

export async function recomputeSoInvoicedAndSyncStatus(
  tx: DbTx,
  soId: number
): Promise<void> {
  const [so] = await tx
    .select()
    .from(salesOrders)
    .where(eq(salesOrders.id, soId))
    .limit(1);
  if (!so || so.state === 'cancelled') return;

  const soLines = await ensureSoProductLines(tx, so);
  if (soLines.length === 0) return;

  const postedInvs = await tx
    .select()
    .from(invoices)
    .where(
      and(
        eq(invoices.salesOrderId, so.id),
        eq(invoices.moveType, 'out_invoice'),
        inArray(invoices.state, ['posted', 'paid'])
      )
    );

  if (postedInvs.length > 0) {
    const invIds = postedInvs.map((i) => i.id);
    const invLineRows = await tx
      .select()
      .from(invoiceLines)
      .where(inArray(invoiceLines.invoiceId, invIds));

    const linesByInvId = new Map<number, Array<typeof invoiceLines.$inferSelect>>();
    for (const il of invLineRows) {
      const arr = linesByInvId.get(il.invoiceId) || [];
      arr.push(il);
      linesByInvId.set(il.invoiceId, arr);
    }

    const soLineIdSet = new Set(soLines.map((l) => l.id));
    const qtyByLineId = new Map<number, number>();
    const qtyByProductUnmatched = new Map<number, number>();

    for (const inv of postedInvs) {
      const ilRows = linesByInvId.get(inv.id) || [];
      if (ilRows.length > 0) {
        for (const il of ilRows) {
          const qty = roundQty(Number(il.qty || 0));
          if (qty <= 0) continue;
          if (il.soLineId && soLineIdSet.has(il.soLineId)) {
            qtyByLineId.set(il.soLineId, roundQty((qtyByLineId.get(il.soLineId) || 0) + qty));
          } else if (il.productId) {
            qtyByProductUnmatched.set(
              il.productId,
              roundQty((qtyByProductUnmatched.get(il.productId) || 0) + qty)
            );
          } else if (soLines[0]) {
            qtyByLineId.set(soLines[0].id, roundQty((qtyByLineId.get(soLines[0].id) || 0) + qty));
          }
        }
      } else {
        const primaryLine = soLines[0];
        const refUnitPrice = Number(primaryLine?.unitPrice || so.unitPrice || 0);
        const estQty =
          refUnitPrice > 0
            ? roundQty(Math.max(0, Number(inv.amount || 0) / refUnitPrice))
            : roundQty(Number(primaryLine?.qtyDelivered || so.qtyOrdered || 0));
        if (estQty > 0 && primaryLine) {
          const cap =
            Number(primaryLine.qtyDelivered || 0) > 0
              ? Number(primaryLine.qtyDelivered)
              : Number(primaryLine.qtyOrdered || 0);
          qtyByLineId.set(
            primaryLine.id,
            roundQty((qtyByLineId.get(primaryLine.id) || 0) + Math.min(estQty, cap || estQty))
          );
        }
      }
    }

    const finalByLineId = allocateQtyAcrossSoLines(soLines, qtyByLineId, qtyByProductUnmatched);
    for (const sl of soLines) {
      const nextInvoiced = roundQty(finalByLineId.get(sl.id) || 0);
      await tx
        .update(salesOrderLines)
        .set({ qtyInvoiced: nextInvoiced.toFixed(2) })
        .where(eq(salesOrderLines.id, sl.id));
    }
  } else {
    for (const sl of soLines) {
      if (Number(sl.qtyInvoiced || 0) !== 0) {
        await tx
          .update(salesOrderLines)
          .set({ qtyInvoiced: '0.00' })
          .where(eq(salesOrderLines.id, sl.id));
      }
    }
  }

  await syncSalesOrderDeliveryAndInvoiceStatuses(tx, so.id);
}

// ============================================================================
// 1. FG READY TO SHIP (WH-SHI/FG, OWNER = TRADING, FEFO/FIFO)
// ============================================================================

export async function listFgReadyToShip(userId: number, ctx?: Step6Context) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error('Skema Multi-Company & konteks perusahaan aktif diperlukan.');
  }
  const activeCompanyId = ctx.companyId;
  const isShi = ctx.companyRole === 'manufacturer_maklon';

  const lots = await db
    .select()
    .from(stockLots)
    .where(
      and(
        eq(stockLots.userId, userId),
        inArray(stockLots.warehouseLocation, ['WH-SHI/FG', 'WH/Finished-Goods']),
        eq(stockLots.stockStatus, 'available'),
        eq(stockLots.qcStatus, 'passed'),
        sql`CAST(${stockLots.qtyOnHand} AS NUMERIC) > 0`,
        isShi
          ? or(eq(stockLots.physicalCompanyId, activeCompanyId), eq(stockLots.companyId, activeCompanyId))
          : eq(stockLots.ownerCompanyId, activeCompanyId)
      )
    )
    .orderBy(asc(sql`COALESCE(${stockLots.expiryDate}, '9999-12-31')`), asc(stockLots.id));

  const openDos = await db
    .select({ id: internalWarehouseDos.id })
    .from(internalWarehouseDos)
    .where(
      and(
        isShi
          ? eq(internalWarehouseDos.companyId, activeCompanyId)
          : eq(internalWarehouseDos.ownerCompanyId, activeCompanyId),
        inArray(internalWarehouseDos.status, ['draft', 'picking', 'ready']),
        eq(internalWarehouseDos.stockDeducted, false)
      )
    );

  const openDoIds = openDos.map((d) => d.id);
  const openDoLines =
    openDoIds.length > 0
      ? await db
          .select()
          .from(internalWarehouseDoLines)
          .where(inArray(internalWarehouseDoLines.internalDoId, openDoIds))
      : [];

  const reservedByLot = new Map<number, number>();
  for (const line of openDoLines) {
    if (!line.lotId) continue;
    const qty = Number(line.qtyIssuedActual || 0) > 0 ? Number(line.qtyIssuedActual) : Number(line.qtyPlanned || 0);
    reservedByLot.set(line.lotId, (reservedByLot.get(line.lotId) || 0) + qty);
  }

  const prodIds = Array.from(new Set(lots.map((l) => l.productId)));
  const prodRows =
    prodIds.length > 0
      ? await db.select().from(products).where(inArray(products.id, prodIds))
      : [];
  const prodMap = new Map(prodRows.map((p) => [p.id, p]));

  const readyLots = lots.map((lot) => {
    const prod = prodMap.get(lot.productId);
    const onHand = Number(lot.qtyOnHand || 0);
    const doReserved = reservedByLot.get(lot.id) || 0;
    const lotReserved = Math.max(Number(lot.qtyReserved || 0), doReserved);
    const availableForDo = Math.max(0, roundQty(onHand - lotReserved));
    return {
      lotId: lot.id,
      lotNumber: lot.lotNumber,
      productId: lot.productId,
      productSku: prod?.sku || '',
      productName: prod?.name || 'Produk Jadi',
      uom: prod?.uom || 'Unit',
      warehouseLocation: lot.warehouseLocation,
      ownerCompanyId: lot.ownerCompanyId,
      physicalCompanyId: lot.physicalCompanyId,
      expiryDate: lot.expiryDate,
      qtyOnHand: onHand,
      qtyReserved: lotReserved,
      qtyAvailableForDo: availableForDo,
    };
  });

  const soRows = await db
    .select()
    .from(salesOrders)
    .where(
      and(
        eq(salesOrders.userId, userId),
        eq(salesOrders.companyId, activeCompanyId),
        ne(salesOrders.state, 'draft'),
        ne(salesOrders.state, 'cancelled')
      )
    )
    .orderBy(desc(salesOrders.id));

  const soIds = soRows.map((s) => s.id);
  const soLineRows =
    soIds.length > 0
      ? await db
          .select()
          .from(salesOrderLines)
          .where(and(inArray(salesOrderLines.salesOrderId, soIds), eq(salesOrderLines.lineType, 'product')))
      : [];

  const availableByProduct = new Map<number, number>();
  for (const l of readyLots) {
    availableByProduct.set(l.productId, (availableByProduct.get(l.productId) || 0) + l.qtyAvailableForDo);
  }

  const linesBySo = new Map<number, Array<typeof salesOrderLines.$inferSelect>>();
  for (const line of soLineRows) {
    const arr = linesBySo.get(line.salesOrderId) || [];
    arr.push(line);
    linesBySo.set(line.salesOrderId, arr);
  }

  const readyOrders = soRows
    .filter((so) => !so.sourceRepairOrderId)
    .map((so) => {
    const lines = linesBySo.get(so.id) || [];
    const totalOrdered = lines.length > 0
      ? lines.reduce((s, l) => s + Number(l.qtyOrdered || 0), 0)
      : Number(so.qtyOrdered || 0);
    const totalInstructed = lines.reduce((s, l) => s + Number(l.qtyInstructed || 0), 0);
    const totalDelivered = lines.reduce((s, l) => s + Number(l.qtyDelivered || 0), 0);
    const fgAvailable = lines.length > 0
      ? lines.reduce((s, l) => s + (l.productId ? availableByProduct.get(l.productId) || 0 : 0), 0)
      : so.productId
        ? availableByProduct.get(so.productId) || 0
        : 0;
    return {
      salesOrderId: so.id,
      orderNumber: so.orderNumber,
      state: so.state,
      deliveryStatus: so.deliveryStatus,
      commitmentDate: so.commitmentDate,
      totalOrdered: roundQty(totalOrdered),
      totalInstructed: roundQty(totalInstructed),
      totalDelivered: roundQty(totalDelivered),
      remainingToDeliver: Math.max(0, roundQty(totalOrdered - totalDelivered)),
      fgAvailable: roundQty(fgAvailable),
    };
  });

  return {
    lots: readyLots,
    orders: readyOrders,
  };
}

// ============================================================================
// 2. DELIVERY INSTRUCTION (MARKETING SHI)
// ============================================================================

export async function createDeliveryInstruction(
  userId: number,
  input: {
    salesOrderId: number;
    tradingSalesOrderId?: number | null;
    shippingAddress?: string;
    recipientName?: string;
    recipientPhone?: string;
    requestedShipDate?: string;
    instructionNotes?: string;
    autoSend?: boolean;
    autoCreateInternalDo?: boolean;
    lines?: Array<{
      soLineId?: number | null;
      productId?: number | null;
      preferredLotId?: number | null;
      preferredBatchNumber?: string | null;
      qtyInstructed: number;
    }>;
  },
  ctx?: Step6Context
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error('Skema Multi-Company & konteks perusahaan aktif diperlukan.');
  }
  if (ctx.companyRole !== 'manufacturer_maklon') {
    throw new Error('Hanya Marketing/Sales PT SHI yang dapat membuat Delivery Instruction.');
  }
  const shiCompanyId = ctx.companyId;

  return db.transaction(async (tx) => {
    const [so] = await tx
      .select()
      .from(salesOrders)
      .where(
        and(
          eq(salesOrders.id, input.salesOrderId),
          eq(salesOrders.userId, userId),
          eq(salesOrders.companyId, shiCompanyId)
        )
      )
      .for('update');

    if (!so) throw new Error('Sales Order SHI tidak ditemukan.');
    if (so.sourceRepairOrderId) {
      throw new Error(`SO ${so.orderNumber} berasal dari Repair Order dan tidak membuat Delivery Instruction / DO gudang.`);
    }
    if (so.state === 'draft' || so.state === 'cancelled') {
      throw new Error(`SO ${so.orderNumber} harus dikonfirmasi terlebih dahulu sebelum membuat Delivery Instruction.`);
    }

    const soLines = await ensureSoProductLines(tx, so);
    if (soLines.length === 0) {
      throw new Error(`SO ${so.orderNumber} tidak memiliki item produk.`);
    }

    const chain = await resolveTradingChainForShiSo(tx, so);
    const resolvedTradingSoId = input.tradingSalesOrderId ?? chain.tradingSalesOrderId;
    const customerId = chain.finalCustomerId ?? so.clientId;
    const [customer] = customerId
      ? await tx.select().from(partners).where(eq(partners.id, customerId)).limit(1)
      : [undefined];

    const shippingAddress =
      input.shippingAddress?.trim() ||
      customer?.address?.trim() ||
      customer?.city?.trim() ||
      'Alamat Customer (lihat profil mitra)';

    // Sum already open draft DI quantities per soLineId to prevent over-instructing across drafts
    const openDraftDis = await tx
      .select({ id: deliveryInstructions.id })
      .from(deliveryInstructions)
      .where(
        and(
          eq(deliveryInstructions.salesOrderId, so.id),
          eq(deliveryInstructions.status, 'draft')
        )
      );
    const draftDiIds = openDraftDis.map((d) => d.id);
    const openDraftLines =
      draftDiIds.length > 0
        ? await tx
            .select()
            .from(deliveryInstructionLines)
            .where(inArray(deliveryInstructionLines.deliveryInstructionId, draftDiIds))
        : [];
    const draftQtyBySoLine = new Map<number, number>();
    for (const dl of openDraftLines) {
      draftQtyBySoLine.set(
        dl.soLineId,
        (draftQtyBySoLine.get(dl.soLineId) || 0) + Number(dl.qtyInstructed || 0)
      );
    }

    const soLineMap = new Map(soLines.map((l) => [l.id, l]));
    const requestedLines: Array<{
      soLineId?: number | null;
      productId?: number | null;
      preferredLotId?: number | null;
      preferredBatchNumber?: string | null;
      qtyInstructed: number;
    }> =
      Array.isArray(input.lines) && input.lines.length > 0
        ? input.lines
        : soLines
            .map((l) => ({
              soLineId: l.id,
              productId: l.productId,
              preferredLotId: null,
              preferredBatchNumber: null,
              qtyInstructed: Math.max(
                0,
                roundQty(
                  Number(l.qtyOrdered || 0) -
                    Number(l.qtyInstructed || 0) -
                    (draftQtyBySoLine.get(l.id) || 0)
                )
              ),
            }))
            .filter((l) => l.qtyInstructed > 0);

    if (requestedLines.length === 0) {
      throw new Error(`Seluruh qty pada SO ${so.orderNumber} sudah masuk dalam Delivery Instruction.`);
    }

    const normalizedLines: Array<{
      soLine: typeof salesOrderLines.$inferSelect;
      productId: number;
      preferredLotId: number | null;
      preferredBatchNumber: string | null;
      qtyInstructed: number;
    }> = [];

    for (const reqLine of requestedLines) {
      const matchedSoLine =
        (reqLine.soLineId ? soLineMap.get(reqLine.soLineId) : undefined) ||
        soLines.find((l) => l.productId === reqLine.productId) ||
        (soLines.length === 1 ? soLines[0] : undefined);

      if (!matchedSoLine || !matchedSoLine.productId) {
        throw new Error('Baris produk SO untuk Delivery Instruction tidak valid.');
      }

      const qty = roundQty(Number(reqLine.qtyInstructed || 0));
      if (!Number.isFinite(qty) || qty <= 0) {
        throw new Error('Qty instruksi pengiriman harus lebih besar dari 0.');
      }

      const alreadyReserved =
        Number(matchedSoLine.qtyInstructed || 0) +
        (draftQtyBySoLine.get(matchedSoLine.id) || 0);
      const remainingAllowable = roundQty(Number(matchedSoLine.qtyOrdered || 0) - alreadyReserved);
      if (qty > remainingAllowable + 0.001) {
        throw new Error(
          `Qty instruksi (${qty}) melebihi sisa qty SO yang belum diinstruksikan (${Math.max(0, remainingAllowable)}).`
        );
      }

      let preferredLotId = reqLine.preferredLotId ?? null;
      let preferredBatchNumber = reqLine.preferredBatchNumber?.trim() || null;

      if (preferredLotId) {
        const [lot] = await tx
          .select()
          .from(stockLots)
          .where(
            and(
              eq(stockLots.id, preferredLotId),
              eq(stockLots.productId, matchedSoLine.productId),
              inArray(stockLots.warehouseLocation, ['WH-SHI/FG', 'WH/Finished-Goods']),
              eq(stockLots.stockStatus, 'available'),
              eq(stockLots.qcStatus, 'passed')
            )
          )
          .limit(1);
        if (!lot) {
          throw new Error('Lot FG pilihan tidak tersedia / belum lolos QC di WH-SHI/FG.');
        }
        preferredBatchNumber = lot.lotNumber;
      } else {
        // Suggest earliest FEFO available FG lot
        const [fefoLot] = await tx
          .select()
          .from(stockLots)
          .where(
            and(
              eq(stockLots.userId, userId),
              eq(stockLots.productId, matchedSoLine.productId),
              inArray(stockLots.warehouseLocation, ['WH-SHI/FG', 'WH/Finished-Goods']),
              eq(stockLots.stockStatus, 'available'),
              eq(stockLots.qcStatus, 'passed'),
              sql`CAST(${stockLots.qtyOnHand} AS NUMERIC) > 0`
            )
          )
          .orderBy(asc(sql`COALESCE(${stockLots.expiryDate}, '9999-12-31')`), asc(stockLots.id))
          .limit(1);
        if (fefoLot) {
          preferredLotId = fefoLot.id;
          preferredBatchNumber = fefoLot.lotNumber;
        }
      }

      normalizedLines.push({
        soLine: matchedSoLine,
        productId: matchedSoLine.productId,
        preferredLotId,
        preferredBatchNumber,
        qtyInstructed: qty,
      });
    }

    const diNumber = await getNextCompanySequence(tx, shiCompanyId, 'DI');
    const shouldSend = Boolean(input.autoSend);
    const [createdDi] = await tx
      .insert(deliveryInstructions)
      .values({
        companyId: shiCompanyId,
        diNumber,
        salesOrderId: so.id,
        tradingSalesOrderId: resolvedTradingSoId,
        tradingCompanyId: chain.tradingCompanyId,
        customerId,
        shippingAddress,
        recipientName: input.recipientName?.trim() || customer?.name || null,
        recipientPhone: input.recipientPhone?.trim() || customer?.phone || null,
        requestedShipDate: input.requestedShipDate || so.commitmentDate || todayDate(),
        status: shouldSend ? 'sent_to_warehouse' : 'draft',
        instructionNotes: input.instructionNotes?.trim() || null,
        createdByUserId: ctx.actorUserId ?? userId,
        sentAt: shouldSend ? new Date() : null,
      })
      .returning();

    const createdLines = await tx
      .insert(deliveryInstructionLines)
      .values(
        normalizedLines.map((l) => ({
          deliveryInstructionId: createdDi.id,
          soLineId: l.soLine.id,
          productId: l.productId,
          preferredLotId: l.preferredLotId,
          preferredBatchNumber: l.preferredBatchNumber,
          qtyInstructed: l.qtyInstructed.toFixed(2),
          qtyFulfilled: '0.00',
        }))
      )
      .returning();

    if (shouldSend) {
      for (const l of normalizedLines) {
        const nextInstructed = roundQty(Number(l.soLine.qtyInstructed || 0) + l.qtyInstructed);
        await tx
          .update(salesOrderLines)
          .set({ qtyInstructed: nextInstructed.toFixed(2) })
          .where(eq(salesOrderLines.id, l.soLine.id));
      }
    }

    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: 'create_delivery_instruction',
      entityType: 'delivery_instruction',
      entityId: createdDi.id,
      summary: `Membuat Delivery Instruction ${createdDi.diNumber} untuk ${so.orderNumber} (${createdDi.status})`,
      afterJson: JSON.stringify({
        diNumber: createdDi.diNumber,
        salesOrderId: so.id,
        tradingSalesOrderId: resolvedTradingSoId,
        status: createdDi.status,
        lineCount: createdLines.length,
      }),
    });

    let createdInternalDo: typeof internalWarehouseDos.$inferSelect | null = null;
    if (shouldSend && input.autoCreateInternalDo) {
      createdInternalDo = await createInternalDoInTx(
        tx,
        userId,
        shiCompanyId,
        { deliveryInstructionId: createdDi.id },
        ctx
      );
    }

    return {
      deliveryInstruction: createdDi,
      lines: createdLines,
      internalDo: createdInternalDo,
    };
  });
}

export async function sendDeliveryInstruction(
  userId: number,
  diId: number,
  input?: { autoCreateInternalDo?: boolean },
  ctx?: Step6Context
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error('Skema Multi-Company & konteks perusahaan aktif diperlukan.');
  }
  if (ctx.companyRole !== 'manufacturer_maklon') {
    throw new Error('Hanya PT SHI yang dapat mengirim Delivery Instruction ke Gudang.');
  }
  const shiCompanyId = ctx.companyId;

  return db.transaction(async (tx) => {
    const [di] = await tx
      .select()
      .from(deliveryInstructions)
      .where(and(eq(deliveryInstructions.id, diId), eq(deliveryInstructions.companyId, shiCompanyId)))
      .for('update');

    if (!di) throw new Error('Delivery Instruction tidak ditemukan.');
    if (di.status === 'cancelled') throw new Error('Delivery Instruction sudah dibatalkan.');
    if (di.status !== 'draft') {
      return { deliveryInstruction: di, internalDo: null };
    }

    const diLines = await tx
      .select()
      .from(deliveryInstructionLines)
      .where(eq(deliveryInstructionLines.deliveryInstructionId, di.id));

    for (const line of diLines) {
      const [soLine] = await tx
        .select()
        .from(salesOrderLines)
        .where(eq(salesOrderLines.id, line.soLineId))
        .for('update');
      if (soLine) {
        const nextInstructed = roundQty(
          Number(soLine.qtyInstructed || 0) + Number(line.qtyInstructed || 0)
        );
        if (nextInstructed > Number(soLine.qtyOrdered || 0) + 0.001) {
          throw new Error(`Total qty diinstruksikan melebihi qty order pada baris ${soLine.description}.`);
        }
        await tx
          .update(salesOrderLines)
          .set({ qtyInstructed: nextInstructed.toFixed(2) })
          .where(eq(salesOrderLines.id, soLine.id));
      }
    }

    const [updatedDi] = await tx
      .update(deliveryInstructions)
      .set({ status: 'sent_to_warehouse', sentAt: new Date() })
      .where(eq(deliveryInstructions.id, di.id))
      .returning();

    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: 'send_delivery_instruction',
      entityType: 'delivery_instruction',
      entityId: di.id,
      summary: `Mengirim Delivery Instruction ${di.diNumber} ke Gudang SHI`,
    });

    let createdInternalDo: typeof internalWarehouseDos.$inferSelect | null = null;
    if (input?.autoCreateInternalDo) {
      createdInternalDo = await createInternalDoInTx(
        tx,
        userId,
        shiCompanyId,
        { deliveryInstructionId: updatedDi.id },
        ctx
      );
    }

    return {
      deliveryInstruction: updatedDi,
      internalDo: createdInternalDo,
    };
  });
}

// ============================================================================
// 3. INTERNAL WAREHOUSE DO (SHI) — PICKING FEFO/FIFO + SINGLE PHYSICAL DEDUCT
// ============================================================================

async function createInternalDoInTx(
  tx: DbTx,
  userId: number,
  shiCompanyId: number,
  input: {
    deliveryInstructionId?: number | null;
    salesOrderId?: number | null;
    scheduledDate?: string;
    notes?: string;
  },
  ctx?: Step6Context
): Promise<typeof internalWarehouseDos.$inferSelect> {
  let di: typeof deliveryInstructions.$inferSelect | undefined;
  if (input.deliveryInstructionId) {
    const [foundDi] = await tx
      .select()
      .from(deliveryInstructions)
      .where(
        and(
          eq(deliveryInstructions.id, input.deliveryInstructionId),
          eq(deliveryInstructions.companyId, shiCompanyId)
        )
      )
      .for('update');
    if (!foundDi) throw new Error('Delivery Instruction tidak ditemukan.');
    if (foundDi.status === 'draft' || foundDi.status === 'cancelled') {
      throw new Error(
        `Delivery Instruction ${foundDi.diNumber} berstatus "${foundDi.status}". Kirim ke Gudang terlebih dahulu.`
      );
    }
    if (foundDi.status === 'completed') {
      throw new Error(`Delivery Instruction ${foundDi.diNumber} sudah selesai dipenuhi.`);
    }
    di = foundDi;
  }

  const targetSoId = di?.salesOrderId ?? input.salesOrderId;
  if (!targetSoId) {
    throw new Error('Delivery Instruction ID atau Sales Order ID diperlukan untuk membuat Internal DO.');
  }

  const [so] = await tx
    .select()
    .from(salesOrders)
    .where(and(eq(salesOrders.id, targetSoId), eq(salesOrders.companyId, shiCompanyId)));
  if (!so) throw new Error('Sales Order SHI tidak ditemukan.');
  if (so.state === 'draft' || so.state === 'cancelled') {
    throw new Error(`SO ${so.orderNumber} belum dikonfirmasi atau sudah dibatalkan.`);
  }

  const chain = await resolveTradingChainForShiSo(tx, so);
  const [fallbackTrading] = !chain.tradingCompanyId
    ? await tx
        .select({ id: companies.id })
        .from(companies)
        .where(and(eq(companies.workspaceOwnerId, userId), eq(companies.companyRole, 'trading')))
        .limit(1)
    : [undefined];

  const ownerCompanyId = chain.tradingCompanyId ?? fallbackTrading?.id ?? shiCompanyId;
  const tradingSalesOrderId = di?.tradingSalesOrderId ?? chain.tradingSalesOrderId;

  const lineValues: Array<{
    soLineId: number | null;
    diLineId: number | null;
    productId: number;
    lotId: number | null;
    batchNumber: string | null;
    expiryDate: string | null;
    warehouseLocation: string | null;
    qtyPlanned: string;
  }> = [];

  if (di) {
    const diLines = await tx
      .select()
      .from(deliveryInstructionLines)
      .where(eq(deliveryInstructionLines.deliveryInstructionId, di.id))
      .orderBy(asc(deliveryInstructionLines.id));

    for (const dl of diLines) {
      const remaining = roundQty(Number(dl.qtyInstructed || 0) - Number(dl.qtyFulfilled || 0));
      if (remaining <= 0) continue;
      let lotInfo: typeof stockLots.$inferSelect | undefined;
      if (dl.preferredLotId) {
        const [l] = await tx.select().from(stockLots).where(eq(stockLots.id, dl.preferredLotId)).limit(1);
        lotInfo = l;
      }
      lineValues.push({
        soLineId: dl.soLineId,
        diLineId: dl.id,
        productId: dl.productId,
        lotId: dl.preferredLotId ?? null,
        batchNumber: dl.preferredBatchNumber ?? lotInfo?.lotNumber ?? null,
        expiryDate: lotInfo?.expiryDate ?? null,
        warehouseLocation: lotInfo?.warehouseLocation ?? 'WH-SHI/FG',
        qtyPlanned: remaining.toFixed(2),
      });
    }
  } else {
    const soLines = await ensureSoProductLines(tx, so);
    for (const sl of soLines) {
      if (!sl.productId) continue;
      const remaining = roundQty(Number(sl.qtyOrdered || 0) - Number(sl.qtyDelivered || 0));
      if (remaining <= 0) continue;
      lineValues.push({
        soLineId: sl.id,
        diLineId: null,
        productId: sl.productId,
        lotId: null,
        batchNumber: null,
        expiryDate: null,
        warehouseLocation: 'WH-SHI/FG',
        qtyPlanned: remaining.toFixed(2),
      });
    }
  }

  if (lineValues.length === 0) {
    throw new Error('Tidak ada sisa qty yang perlu dikirim untuk membuat Internal Warehouse DO.');
  }

  const doNumber = await getNextCompanySequence(tx, shiCompanyId, 'DO_INT');
  const [createdDo] = await tx
    .insert(internalWarehouseDos)
    .values({
      companyId: shiCompanyId,
      ownerCompanyId,
      doNumber,
      salesOrderId: so.id,
      tradingSalesOrderId,
      deliveryInstructionId: di?.id ?? null,
      customerId: di?.customerId ?? chain.finalCustomerId ?? so.clientId,
      shippingAddress: di?.shippingAddress ?? null,
      status: 'draft',
      stockDeducted: false,
      scheduledDate: input.scheduledDate || di?.requestedShipDate || so.commitmentDate || todayDate(),
      notes: input.notes?.trim() || (di ? `Dari DI ${di.diNumber}` : `DO Internal dari ${so.orderNumber}`),
    })
    .returning();

  await tx.insert(internalWarehouseDoLines).values(
    lineValues.map((lv) => ({
      internalDoId: createdDo.id,
      soLineId: lv.soLineId,
      diLineId: lv.diLineId,
      productId: lv.productId,
      lotId: lv.lotId,
      batchNumber: lv.batchNumber,
      expiryDate: lv.expiryDate,
      warehouseLocation: lv.warehouseLocation,
      qtyPlanned: lv.qtyPlanned,
      qtyIssuedActual: '0.00',
    }))
  );

  if (di && di.status === 'sent_to_warehouse') {
    await tx
      .update(deliveryInstructions)
      .set({ status: 'in_progress' })
      .where(eq(deliveryInstructions.id, di.id));
  }

  await writeAuditLog(tx, {
    companyId: shiCompanyId,
    userId: ctx?.actorUserId ?? userId,
    action: 'create_internal_warehouse_do',
    entityType: 'internal_warehouse_do',
    entityId: createdDo.id,
    summary: `Membuat Internal Warehouse DO ${createdDo.doNumber} untuk ${so.orderNumber}`,
    afterJson: JSON.stringify({
      doNumber: createdDo.doNumber,
      deliveryInstructionId: di?.id ?? null,
      salesOrderId: so.id,
      tradingSalesOrderId,
      ownerCompanyId,
    }),
  });

  return createdDo;
}

export async function createInternalWarehouseDo(
  userId: number,
  input: {
    deliveryInstructionId?: number | null;
    salesOrderId?: number | null;
    scheduledDate?: string;
    notes?: string;
  },
  ctx?: Step6Context
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error('Skema Multi-Company & konteks perusahaan aktif diperlukan.');
  }
  if (ctx.companyRole !== 'manufacturer_maklon') {
    throw new Error('Hanya Gudang PT SHI yang dapat membuat Internal Warehouse DO.');
  }
  const shiCompanyId = ctx.companyId;
  return db.transaction(async (tx) => {
    const created = await createInternalDoInTx(tx, userId, shiCompanyId, input, ctx);
    const lines = await tx
      .select()
      .from(internalWarehouseDoLines)
      .where(eq(internalWarehouseDoLines.internalDoId, created.id))
      .orderBy(asc(internalWarehouseDoLines.id));
    return { internalDo: created, lines };
  });
}

async function allocateFefoLotsForProduct(
  tx: DbTx,
  userId: number,
  shiCompanyId: number,
  productId: number,
  qtyNeeded: number
): Promise<Array<{ lot: typeof stockLots.$inferSelect; qty: number }>> {
  const lots = await tx
    .select()
    .from(stockLots)
    .where(
      and(
        eq(stockLots.userId, userId),
        eq(stockLots.productId, productId),
        inArray(stockLots.warehouseLocation, ['WH-SHI/FG', 'WH/Finished-Goods']),
        eq(stockLots.stockStatus, 'available'),
        eq(stockLots.qcStatus, 'passed'),
        or(eq(stockLots.physicalCompanyId, shiCompanyId), eq(stockLots.companyId, shiCompanyId)),
        sql`CAST(${stockLots.qtyOnHand} AS NUMERIC) > 0`
      )
    )
    .orderBy(asc(sql`COALESCE(${stockLots.expiryDate}, '9999-12-31')`), asc(stockLots.id))
    .for('update');

  let remaining = roundQty(qtyNeeded);
  const picks: Array<{ lot: typeof stockLots.$inferSelect; qty: number }> = [];
  for (const lot of lots) {
    if (remaining <= 0.001) break;
    const onHand = Number(lot.qtyOnHand || 0);
    if (onHand <= 0) continue;
    const take = roundQty(Math.min(onHand, remaining));
    if (take > 0) {
      picks.push({ lot, qty: take });
      remaining = roundQty(remaining - take);
    }
  }

  if (remaining > 0.001) {
    const totalAvail = lots.reduce((s, l) => s + Number(l.qtyOnHand || 0), 0);
    throw new Error(
      `Stok FG tersedia di WH-SHI/FG untuk produk ID ${productId} tidak mencukupi (butuh ${qtyNeeded}, tersedia ${roundQty(totalAvail)}).`
    );
  }
  return picks;
}

export async function pickInternalWarehouseDo(
  userId: number,
  doId: number,
  input?: {
    autoFefo?: boolean;
    lines?: Array<{
      lineId?: number;
      productId?: number;
      lotId?: number | null;
      qtyIssuedActual: number;
    }>;
  },
  ctx?: Step6Context
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error('Skema Multi-Company & konteks perusahaan aktif diperlukan.');
  }
  if (ctx.companyRole !== 'manufacturer_maklon') {
    throw new Error('Hanya Gudang PT SHI yang dapat melakukan picking FG pada Internal Warehouse DO.');
  }
  const shiCompanyId = ctx.companyId;

  return db.transaction(async (tx) => {
    const [intDo] = await tx
      .select()
      .from(internalWarehouseDos)
      .where(and(eq(internalWarehouseDos.id, doId), eq(internalWarehouseDos.companyId, shiCompanyId)))
      .for('update');

    if (!intDo) throw new Error('Internal Warehouse DO tidak ditemukan.');
    if (intDo.stockDeducted || intDo.status === 'done') {
      throw new Error(`Internal DO ${intDo.doNumber} sudah selesai & stok sudah dipotong.`);
    }
    if (intDo.status === 'cancelled') {
      throw new Error(`Internal DO ${intDo.doNumber} sudah dibatalkan.`);
    }

    const existingLines = await tx
      .select()
      .from(internalWarehouseDoLines)
      .where(eq(internalWarehouseDoLines.internalDoId, intDo.id))
      .orderBy(asc(internalWarehouseDoLines.id));

    if (existingLines.length === 0) {
      throw new Error('Internal Warehouse DO tidak memiliki baris produk.');
    }

    const existingById = new Map(existingLines.map((l) => [l.id, l]));
    const updatedLineIds: number[] = [];

    if (Array.isArray(input?.lines) && input.lines.length > 0) {
      for (const reqLine of input.lines) {
        const target =
          (reqLine.lineId ? existingById.get(reqLine.lineId) : undefined) ||
          existingLines.find((l) => l.productId === reqLine.productId);
        if (!target) {
          throw new Error('Baris Internal DO yang dipilih tidak ditemukan.');
        }

        const qty = roundQty(Number(reqLine.qtyIssuedActual || 0));
        if (qty <= 0) {
          throw new Error('Qty picking FG harus lebih besar dari 0.');
        }

        if (reqLine.lotId) {
          const [lot] = await tx
            .select()
            .from(stockLots)
            .where(
              and(
                eq(stockLots.id, reqLine.lotId),
                eq(stockLots.productId, target.productId),
                inArray(stockLots.warehouseLocation, ['WH-SHI/FG', 'WH/Finished-Goods']),
                eq(stockLots.stockStatus, 'available'),
                eq(stockLots.qcStatus, 'passed')
              )
            )
            .for('update');
          if (!lot) {
            throw new Error('Lot FG tidak valid atau tidak berstatus available/passed di WH-SHI/FG.');
          }
          if (Number(lot.qtyOnHand || 0) < qty - 0.001) {
            throw new Error(
              `Stok lot ${lot.lotNumber} (${lot.qtyOnHand}) kurang dari qty picking (${qty}).`
            );
          }
          await tx
            .update(internalWarehouseDoLines)
            .set({
              lotId: lot.id,
              batchNumber: lot.lotNumber,
              expiryDate: lot.expiryDate,
              warehouseLocation: lot.warehouseLocation,
              qtyIssuedActual: qty.toFixed(2),
            })
            .where(eq(internalWarehouseDoLines.id, target.id));
          updatedLineIds.push(target.id);
        } else {
          // Auto FEFO allocation (may split into multiple lines if spanning batches)
          const picks = await allocateFefoLotsForProduct(tx, userId, shiCompanyId, target.productId, qty);
          const first = picks[0];
          await tx
            .update(internalWarehouseDoLines)
            .set({
              lotId: first.lot.id,
              batchNumber: first.lot.lotNumber,
              expiryDate: first.lot.expiryDate,
              warehouseLocation: first.lot.warehouseLocation,
              qtyPlanned: first.qty.toFixed(2),
              qtyIssuedActual: first.qty.toFixed(2),
            })
            .where(eq(internalWarehouseDoLines.id, target.id));
          updatedLineIds.push(target.id);

          for (let idx = 1; idx < picks.length; idx++) {
            const extra = picks[idx];
            const [insertedExtra] = await tx
              .insert(internalWarehouseDoLines)
              .values({
                internalDoId: intDo.id,
                soLineId: target.soLineId,
                diLineId: target.diLineId,
                productId: target.productId,
                lotId: extra.lot.id,
                batchNumber: extra.lot.lotNumber,
                expiryDate: extra.lot.expiryDate,
                warehouseLocation: extra.lot.warehouseLocation,
                qtyPlanned: extra.qty.toFixed(2),
                qtyIssuedActual: extra.qty.toFixed(2),
              })
              .returning();
            updatedLineIds.push(insertedExtra.id);
          }
        }
      }
    } else {
      // Auto FEFO for all lines
      for (const line of existingLines) {
        const qtyToPick =
          Number(line.qtyIssuedActual || 0) > 0
            ? Number(line.qtyIssuedActual)
            : Number(line.qtyPlanned || 0);
        if (qtyToPick <= 0) continue;
        const picks = await allocateFefoLotsForProduct(
          tx,
          userId,
          shiCompanyId,
          line.productId,
          qtyToPick
        );
        const first = picks[0];
        await tx
          .update(internalWarehouseDoLines)
          .set({
            lotId: first.lot.id,
            batchNumber: first.lot.lotNumber,
            expiryDate: first.lot.expiryDate,
            warehouseLocation: first.lot.warehouseLocation,
            qtyPlanned: first.qty.toFixed(2),
            qtyIssuedActual: first.qty.toFixed(2),
          })
          .where(eq(internalWarehouseDoLines.id, line.id));
        updatedLineIds.push(line.id);

        for (let idx = 1; idx < picks.length; idx++) {
          const extra = picks[idx];
          const [insertedExtra] = await tx
            .insert(internalWarehouseDoLines)
            .values({
              internalDoId: intDo.id,
              soLineId: line.soLineId,
              diLineId: line.diLineId,
              productId: line.productId,
              lotId: extra.lot.id,
              batchNumber: extra.lot.lotNumber,
              expiryDate: extra.lot.expiryDate,
              warehouseLocation: extra.lot.warehouseLocation,
              qtyPlanned: extra.qty.toFixed(2),
              qtyIssuedActual: extra.qty.toFixed(2),
            })
            .returning();
          updatedLineIds.push(insertedExtra.id);
        }
      }
    }

    const finalLines = await tx
      .select()
      .from(internalWarehouseDoLines)
      .where(eq(internalWarehouseDoLines.internalDoId, intDo.id))
      .orderBy(asc(internalWarehouseDoLines.id));

    const allReady = finalLines.every(
      (l) => Boolean(l.lotId) && Number(l.qtyIssuedActual || 0) > 0
    );

    const [updatedDo] = await tx
      .update(internalWarehouseDos)
      .set({ status: allReady ? 'ready' : 'picking' })
      .where(eq(internalWarehouseDos.id, intDo.id))
      .returning();

    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: 'pick_internal_do_fefo',
      entityType: 'internal_warehouse_do',
      entityId: intDo.id,
      summary: `Picking FG (FEFO/FIFO) pada Internal DO ${intDo.doNumber} (${updatedDo.status})`,
      afterJson: JSON.stringify({
        doNumber: intDo.doNumber,
        status: updatedDo.status,
        pickedLines: finalLines.map((l) => ({
          id: l.id,
          lotId: l.lotId,
          batchNumber: l.batchNumber,
          qtyIssuedActual: l.qtyIssuedActual,
        })),
      }),
    });

    return { internalDo: updatedDo, lines: finalLines };
  });
}

export async function validateInternalWarehouseDo(
  userId: number,
  doId: number,
  ctx?: Step6Context
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error('Skema Multi-Company & konteks perusahaan aktif diperlukan.');
  }
  if (ctx.companyRole !== 'manufacturer_maklon') {
    throw new Error('Hanya Gudang PT SHI yang dapat memvalidasi pengeluaran fisik Internal Warehouse DO.');
  }
  const shiCompanyId = ctx.companyId;

  return db.transaction(async (tx) => {
    const [intDo] = await tx
      .select()
      .from(internalWarehouseDos)
      .where(and(eq(internalWarehouseDos.id, doId), eq(internalWarehouseDos.companyId, shiCompanyId)))
      .for('update');

    if (!intDo) throw new Error('Internal Warehouse DO tidak ditemukan.');
    if (intDo.stockDeducted || intDo.status === 'done') {
      throw new Error(
        `Internal DO ${intDo.doNumber} sudah divalidasi dan stok FG sudah dipotong sebelumnya (anti double deduction).`
      );
    }
    if (intDo.status === 'cancelled') {
      throw new Error(`Internal DO ${intDo.doNumber} sudah dibatalkan.`);
    }

    const doLines = await tx
      .select()
      .from(internalWarehouseDoLines)
      .where(eq(internalWarehouseDoLines.internalDoId, intDo.id))
      .orderBy(asc(internalWarehouseDoLines.id));

    if (doLines.length === 0) {
      throw new Error(`Internal DO ${intDo.doNumber} tidak memiliki baris produk.`);
    }

    const [shiSo] = await tx
      .select()
      .from(salesOrders)
      .where(eq(salesOrders.id, intDo.salesOrderId))
      .limit(1);
    const chain = shiSo ? await resolveTradingChainForShiSo(tx, shiSo) : null;
    const resolvedTradingSoId = intDo.tradingSalesOrderId ?? chain?.tradingSalesOrderId ?? null;
    const ownerCompanyId = intDo.ownerCompanyId ?? chain?.tradingCompanyId ?? shiCompanyId;
    const shiSoLines = shiSo ? await ensureSoProductLines(tx, shiSo) : [];

    const deliveredByDiLine = new Map<number, number>();
    const allUserBomsForKit = await tx
      .select()
      .from(boms)
      .where(and(eq(boms.userId, userId), eq(boms.bomType, 'kit')));
    const allKitLines =
      allUserBomsForKit.length > 0
        ? await tx
            .select()
            .from(bomLines)
            .where(inArray(bomLines.bomId, allUserBomsForKit.map((b) => b.id)))
        : [];
    const activeKitByProduct = new Map<number, typeof allUserBomsForKit[number]>();
    for (const kb of [...allUserBomsForKit].sort(
      (a, b) => Number(b.isActive !== false) - Number(a.isActive !== false) || b.id - a.id
    )) {
      if (!activeKitByProduct.has(kb.productId)) activeKitByProduct.set(kb.productId, kb);
    }

    for (const line of doLines) {
      const qtyToIssue =
        Number(line.qtyIssuedActual || 0) > 0
          ? roundQty(Number(line.qtyIssuedActual))
          : roundQty(Number(line.qtyPlanned || 0));
      if (qtyToIssue <= 0) {
        throw new Error(`Qty pengeluaran pada baris produk ID ${line.productId} harus > 0.`);
      }

      const matchedShiSoLineId =
        line.soLineId ??
        shiSoLines.find((sl) => sl.productId === line.productId)?.id ??
        (shiSoLines.length === 1 ? shiSoLines[0].id : null);

      const kitBom = activeKitByProduct.get(line.productId);
      if (kitBom) {
        const kitChildren = allKitLines.filter((kl) => kl.bomId === kitBom.id);
        if (kitChildren.length > 0) {
          const kitBatch = Math.max(1e-6, Number(kitBom.batchSize || 1));
          for (const kl of kitChildren) {
            const childQty = roundQty((qtyToIssue / kitBatch) * Number(kl.qtyPerBatch || 0));
            if (childQty <= 0) continue;
            const childLots = await tx
              .select()
              .from(stockLots)
              .where(
                and(
                  eq(stockLots.userId, userId),
                  eq(stockLots.productId, kl.componentId),
                  eq(stockLots.stockStatus, 'available'),
                  eq(stockLots.qcStatus, 'passed')
                )
              )
              .orderBy(asc(sql`COALESCE(${stockLots.expiryDate}, '9999-12-31')`), asc(stockLots.id))
              .for('update');
            let rem = childQty;
            for (const cLot of childLots) {
              if (rem <= 0.001) break;
              const onHand = Number(cLot.qtyOnHand || 0);
              if (onHand <= 0) continue;
              const take = Math.min(onHand, rem);
              await tx
                .update(stockLots)
                .set({
                  qtyOnHand: Math.max(0, roundQty(onHand - take)).toFixed(2),
                  qtyReserved: Math.max(0, roundQty(Number(cLot.qtyReserved || 0) - take)).toFixed(2),
                })
                .where(eq(stockLots.id, cLot.id));
              await tx.insert(stockMoves).values({
                companyId: shiCompanyId,
                physicalCompanyId: shiCompanyId,
                ownerCompanyId: cLot.ownerCompanyId ?? ownerCompanyId,
                productId: kl.componentId,
                lotId: cLot.id,
                fromLocation: cLot.warehouseLocation || 'WH-SHI/RM',
                toLocation: 'Partner Locations/Customers',
                qty: take.toFixed(3),
                stockStatus: 'available',
                sourceDocType: 'internal_do',
                sourceDocId: intDo.id,
                sourceDocNumber: intDo.doNumber,
                actorUserId: ctx.actorUserId ?? userId,
                notes: `Validasi Internal DO Kit ${intDo.doNumber} (ledakan BoM ${kitBom.code}) | Batch ${cLot.lotNumber}`,
              });
              rem -= take;
            }
          }
          await tx
            .update(internalWarehouseDoLines)
            .set({
              ...(matchedShiSoLineId && !line.soLineId ? { soLineId: matchedShiSoLineId } : {}),
              qtyIssuedActual: qtyToIssue.toFixed(2),
            })
            .where(eq(internalWarehouseDoLines.id, line.id));
          if (line.diLineId) {
            deliveredByDiLine.set(
              line.diLineId,
              roundQty((deliveredByDiLine.get(line.diLineId) || 0) + qtyToIssue)
            );
          }
          continue;
        }
      }

      if (line.lotId) {
        const [lot] = await tx
          .select()
          .from(stockLots)
          .where(eq(stockLots.id, line.lotId))
          .for('update');
        if (!lot) throw new Error(`Lot ID ${line.lotId} tidak ditemukan.`);
        if (lot.stockStatus !== 'available' || lot.qcStatus !== 'passed') {
          throw new Error(`Lot ${lot.lotNumber} belum berstatus available / passed QC.`);
        }
        const onHand = Number(lot.qtyOnHand || 0);
        if (onHand < qtyToIssue - 0.001) {
          throw new Error(
            `Stok lot ${lot.lotNumber} (${onHand}) kurang dari qty DO (${qtyToIssue}).`
          );
        }
        const nextOnHand = Math.max(0, roundQty(onHand - qtyToIssue));
        const nextReserved = Math.max(0, roundQty(Number(lot.qtyReserved || 0) - qtyToIssue));
        await tx
          .update(stockLots)
          .set({
            qtyOnHand: nextOnHand.toFixed(2),
            qtyReserved: nextReserved.toFixed(2),
          })
          .where(eq(stockLots.id, lot.id));

        await tx
          .update(internalWarehouseDoLines)
          .set({
            ...(matchedShiSoLineId && !line.soLineId ? { soLineId: matchedShiSoLineId } : {}),
            batchNumber: lot.lotNumber,
            expiryDate: lot.expiryDate,
            warehouseLocation: lot.warehouseLocation,
            qtyIssuedActual: qtyToIssue.toFixed(2),
          })
          .where(eq(internalWarehouseDoLines.id, line.id));

        await tx.insert(stockMoves).values({
          companyId: shiCompanyId,
          physicalCompanyId: shiCompanyId,
          ownerCompanyId: lot.ownerCompanyId ?? ownerCompanyId,
          productId: line.productId,
          lotId: lot.id,
          fromLocation: lot.warehouseLocation || 'WH-SHI/FG',
          toLocation: 'Partner Locations/Customers',
          qty: qtyToIssue.toFixed(3),
          stockStatus: 'available',
          sourceDocType: 'internal_do',
          sourceDocId: intDo.id,
          sourceDocNumber: intDo.doNumber,
          actorUserId: ctx.actorUserId ?? userId,
          notes: `Validasi Internal DO ${intDo.doNumber} | Batch ${lot.lotNumber}`,
        });
      } else {
        // Auto-allocate FEFO at validation time if warehouse validated directly without pre-picking
        const picks = await allocateFefoLotsForProduct(
          tx,
          userId,
          shiCompanyId,
          line.productId,
          qtyToIssue
        );
        for (let idx = 0; idx < picks.length; idx++) {
          const { lot, qty } = picks[idx];
          const nextOnHand = Math.max(0, roundQty(Number(lot.qtyOnHand || 0) - qty));
          const nextReserved = Math.max(0, roundQty(Number(lot.qtyReserved || 0) - qty));
          await tx
            .update(stockLots)
            .set({
              qtyOnHand: nextOnHand.toFixed(2),
              qtyReserved: nextReserved.toFixed(2),
            })
            .where(eq(stockLots.id, lot.id));

          if (idx === 0) {
            await tx
              .update(internalWarehouseDoLines)
              .set({
                ...(matchedShiSoLineId && !line.soLineId ? { soLineId: matchedShiSoLineId } : {}),
                lotId: lot.id,
                batchNumber: lot.lotNumber,
                expiryDate: lot.expiryDate,
                warehouseLocation: lot.warehouseLocation,
                qtyPlanned: qty.toFixed(2),
                qtyIssuedActual: qty.toFixed(2),
              })
              .where(eq(internalWarehouseDoLines.id, line.id));
          } else {
            await tx.insert(internalWarehouseDoLines).values({
              internalDoId: intDo.id,
              soLineId: matchedShiSoLineId,
              diLineId: line.diLineId,
              productId: line.productId,
              lotId: lot.id,
              batchNumber: lot.lotNumber,
              expiryDate: lot.expiryDate,
              warehouseLocation: lot.warehouseLocation,
              qtyPlanned: qty.toFixed(2),
              qtyIssuedActual: qty.toFixed(2),
            });
          }

          await tx.insert(stockMoves).values({
            companyId: shiCompanyId,
            physicalCompanyId: shiCompanyId,
            ownerCompanyId: lot.ownerCompanyId ?? ownerCompanyId,
            productId: line.productId,
            lotId: lot.id,
            fromLocation: lot.warehouseLocation || 'WH-SHI/FG',
            toLocation: 'Partner Locations/Customers',
            qty: qty.toFixed(3),
            stockStatus: 'available',
            sourceDocType: 'internal_do',
            sourceDocId: intDo.id,
            sourceDocNumber: intDo.doNumber,
            actorUserId: ctx.actorUserId ?? userId,
            notes: `Validasi Internal DO ${intDo.doNumber} (Auto FEFO) | Batch ${lot.lotNumber}`,
          });
        }
      }

      if (line.diLineId) {
        deliveredByDiLine.set(
          line.diLineId,
          roundQty((deliveredByDiLine.get(line.diLineId) || 0) + qtyToIssue)
        );
      }
    }

    // Update Delivery Instruction fulfilled quantities & status
    for (const [diLineId, qtyDone] of deliveredByDiLine.entries()) {
      const [dl] = await tx
        .select()
        .from(deliveryInstructionLines)
        .where(eq(deliveryInstructionLines.id, diLineId))
        .limit(1);
      if (dl) {
        await tx
          .update(deliveryInstructionLines)
          .set({ qtyFulfilled: roundQty(Number(dl.qtyFulfilled || 0) + qtyDone).toFixed(2) })
          .where(eq(deliveryInstructionLines.id, dl.id));
      }
    }

    if (intDo.deliveryInstructionId) {
      const diLinesAll = await tx
        .select()
        .from(deliveryInstructionLines)
        .where(eq(deliveryInstructionLines.deliveryInstructionId, intDo.deliveryInstructionId));
      const diCompleted =
        diLinesAll.length > 0 &&
        diLinesAll.every(
          (l) => Number(l.qtyFulfilled || 0) >= Number(l.qtyInstructed || 0) - 0.001
        );
      await tx
        .update(deliveryInstructions)
        .set({ status: diCompleted ? 'completed' : 'in_progress' })
        .where(eq(deliveryInstructions.id, intDo.deliveryInstructionId));
    }

    // Create Intercompany handoff record for Trading Customer DO
    let icTxId = intDo.intercompanyTxId ?? null;
    if (ownerCompanyId && ownerCompanyId !== shiCompanyId) {
      const [icRow] = await tx
        .insert(intercompanyTransactions)
        .values({
          icNumber: `IC-DO-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`,
          sourceCompanyId: shiCompanyId,
          targetCompanyId: ownerCompanyId,
          sourceDocType: 'internal_do',
          sourceDocId: intDo.id,
          sourceDocNumber: intDo.doNumber,
          targetDocType: 'customer_do',
          amount: 0,
          status: 'ready_for_customer_do',
        })
        .returning();
      icTxId = icRow.id;
    }

    const [validatedDo] = await tx
      .update(internalWarehouseDos)
      .set({
        status: 'done',
        stockDeducted: true,
        tradingSalesOrderId: resolvedTradingSoId,
        ownerCompanyId,
        intercompanyTxId: icTxId,
        validatedByUserId: ctx.actorUserId ?? userId,
        validatedAt: new Date(),
      })
      .where(eq(internalWarehouseDos.id, intDo.id))
      .returning();

    // Update SHI SO lines qty_delivered + delivery_status & linked Trading SO qty_delivered + delivery_status
    if (shiSo) {
      await recomputeSoDeliveredAndSyncStatus(tx, shiSo.id);
    }
    if (resolvedTradingSoId && resolvedTradingSoId !== shiSo?.id) {
      await recomputeSoDeliveredAndSyncStatus(tx, resolvedTradingSoId);
    }

    const finalLines = await tx
      .select()
      .from(internalWarehouseDoLines)
      .where(eq(internalWarehouseDoLines.internalDoId, intDo.id))
      .orderBy(asc(internalWarehouseDoLines.id));

    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: 'validate_internal_do_stock_deduct',
      entityType: 'internal_warehouse_do',
      entityId: intDo.id,
      summary: `Validasi pengeluaran fisik Internal DO ${intDo.doNumber} (Potong Stok FG 1x di WH-SHI/FG)`,
      afterJson: JSON.stringify({
        doNumber: intDo.doNumber,
        stockDeducted: true,
        tradingSalesOrderId: resolvedTradingSoId,
        ownerCompanyId,
        lineCount: finalLines.length,
      }),
    });

    return { internalDo: validatedDo, lines: finalLines };
  });
}

// ============================================================================
// 4. CUSTOMER DELIVERY ORDER / SURAT JALAN (TRADING — stock_impact = 'none')
// ============================================================================

export async function createCustomerDeliveryOrder(
  userId: number,
  input: {
    internalWarehouseDoId: number;
    tradingSalesOrderId?: number | null;
    shippingAddress?: string;
    carrierName?: string;
    driverName?: string;
    vehiclePlate?: string;
    trackingNumber?: string;
    notes?: string;
  },
  ctx?: Step6Context
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error('Skema Multi-Company & konteks perusahaan aktif diperlukan.');
  }
  if (ctx.companyRole !== 'trading') {
    throw new Error('Hanya Trading Company yang dapat menerbitkan Surat Jalan Resmi (Customer DO).');
  }
  const tradingCompanyId = ctx.companyId;

  return db.transaction(async (tx) => {
    const [intDo] = await tx
      .select()
      .from(internalWarehouseDos)
      .where(eq(internalWarehouseDos.id, input.internalWarehouseDoId))
      .limit(1);

    if (!intDo) {
      throw new Error('Internal Warehouse DO PT SHI tidak ditemukan.');
    }
    if (intDo.ownerCompanyId && intDo.ownerCompanyId !== tradingCompanyId) {
      throw new Error('Internal Warehouse DO ini bukan milik entitas Trading aktif.');
    }
    if (intDo.status !== 'done' || !intDo.stockDeducted) {
      throw new Error(
        `Internal DO ${intDo.doNumber} belum divalidasi oleh Gudang PT SHI. Surat Jalan Customer hanya bisa terbit setelah pengeluaran fisik selesai.`
      );
    }

    const [existingCustDo] = await tx
      .select()
      .from(customerDeliveryOrders)
      .where(
        and(
          eq(customerDeliveryOrders.internalWarehouseDoId, intDo.id),
          ne(customerDeliveryOrders.trackingStatus, 'cancelled')
        )
      )
      .limit(1);
    if (existingCustDo) {
      throw new Error(
        `Internal DO ${intDo.doNumber} sudah memiliki Surat Jalan aktif (${existingCustDo.suratJalanNumber}).`
      );
    }

    // Resolve Trading Sales Order
    let resolvedTradingSoId = input.tradingSalesOrderId ?? intDo.tradingSalesOrderId ?? null;
    if (!resolvedTradingSoId && intDo.salesOrderId) {
      const [shiSo] = await tx
        .select()
        .from(salesOrders)
        .where(eq(salesOrders.id, intDo.salesOrderId))
        .limit(1);
      if (shiSo) {
        const chain = await resolveTradingChainForShiSo(tx, shiSo);
        resolvedTradingSoId = chain.tradingSalesOrderId;
      }
    }

    let tradingSo: typeof salesOrders.$inferSelect | undefined;
    if (resolvedTradingSoId) {
      const [foundTrdSo] = await tx
        .select()
        .from(salesOrders)
        .where(
          and(
            eq(salesOrders.id, resolvedTradingSoId),
            eq(salesOrders.userId, userId),
            eq(salesOrders.companyId, tradingCompanyId)
          )
        )
        .limit(1);
      if (!foundTrdSo) {
        throw new Error('Sales Order Trading yang ditautkan tidak ditemukan pada entitas aktif.');
      }
      tradingSo = foundTrdSo;
    }

    const customerId = tradingSo?.clientId ?? intDo.customerId ?? null;
    const [customer] = customerId
      ? await tx.select().from(partners).where(eq(partners.id, customerId)).limit(1)
      : [undefined];

    const shippingAddress =
      input.shippingAddress?.trim() ||
      intDo.shippingAddress?.trim() ||
      customer?.address?.trim() ||
      customer?.city?.trim() ||
      'Alamat Tujuan Customer';

    const intLines = await tx
      .select()
      .from(internalWarehouseDoLines)
      .where(eq(internalWarehouseDoLines.internalDoId, intDo.id))
      .orderBy(asc(internalWarehouseDoLines.id));

    if (intLines.length === 0) {
      throw new Error('Internal Warehouse DO tidak memiliki detail item pengiriman.');
    }

    const suratJalanNumber = await getNextCompanySequence(tx, tradingCompanyId, 'DO_CUST');
    const [createdCustDo] = await tx
      .insert(customerDeliveryOrders)
      .values({
        companyId: tradingCompanyId,
        suratJalanNumber,
        tradingSalesOrderId: tradingSo?.id ?? null,
        internalWarehouseDoId: intDo.id,
        customerId,
        shippingAddress,
        carrierName: input.carrierName?.trim() || null,
        driverName: input.driverName?.trim() || null,
        vehiclePlate: input.vehiclePlate?.trim() || null,
        trackingNumber: input.trackingNumber?.trim() || null,
        trackingStatus: 'preparing',
        stockImpact: 'none', // ENFORCED BY DB TRIGGER: NEVER DEDUCTS STOCK
        issuedByUserId: ctx.actorUserId ?? userId,
        notes: input.notes?.trim() || `Surat Jalan resmi ref ${intDo.doNumber}`,
      })
      .returning();

    const custLines = await tx
      .insert(customerDeliveryOrderLines)
      .values(
        intLines.map((il) => ({
          customerDoId: createdCustDo.id,
          internalDoLineId: il.id,
          productId: il.productId,
          batchNumber: il.batchNumber,
          qtyDelivered:
            Number(il.qtyIssuedActual || 0) > 0 ? il.qtyIssuedActual : il.qtyPlanned,
        }))
      )
      .returning();

    // Sync Trading SO delivered quantities idempotently (without touching stock!)
    if (tradingSo) {
      await recomputeSoDeliveredAndSyncStatus(tx, tradingSo.id);
    }

    if (intDo.intercompanyTxId) {
      await tx
        .update(intercompanyTransactions)
        .set({
          targetDocId: createdCustDo.id,
          targetDocNumber: createdCustDo.suratJalanNumber,
          status: 'customer_do_issued',
        })
        .where(eq(intercompanyTransactions.id, intDo.intercompanyTxId));
    }

    await writeAuditLog(tx, {
      companyId: tradingCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: 'create_customer_do_no_stock',
      entityType: 'customer_delivery_order',
      entityId: createdCustDo.id,
      summary: `Menerbitkan Surat Jalan Customer ${createdCustDo.suratJalanNumber} dari ${intDo.doNumber} (stock_impact=none)`,
      afterJson: JSON.stringify({
        suratJalanNumber: createdCustDo.suratJalanNumber,
        internalWarehouseDoId: intDo.id,
        tradingSalesOrderId: tradingSo?.id ?? null,
        stockImpact: 'none',
      }),
    });

    return { customerDo: createdCustDo, lines: custLines };
  });
}

export async function updateCustomerDoTracking(
  userId: number,
  custDoId: number,
  input: {
    carrierName?: string;
    driverName?: string;
    vehiclePlate?: string;
    trackingNumber?: string;
    trackingStatus?: 'preparing' | 'dispatched' | 'in_transit' | 'delivered_to_customer';
    notes?: string;
  },
  ctx?: Step6Context
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error('Skema Multi-Company & konteks perusahaan aktif diperlukan.');
  }
  if (ctx.companyRole !== 'trading') {
    throw new Error('Hanya Trading Company yang dapat memperbarui status pengiriman Customer DO.');
  }
  const tradingCompanyId = ctx.companyId;

  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(customerDeliveryOrders)
      .where(
        and(
          eq(customerDeliveryOrders.id, custDoId),
          eq(customerDeliveryOrders.companyId, tradingCompanyId)
        )
      )
      .for('update');
    if (!existing) throw new Error('Surat Jalan Customer tidak ditemukan.');

    const nextStatus = input.trackingStatus || existing.trackingStatus;
    const [updated] = await tx
      .update(customerDeliveryOrders)
      .set({
        ...(input.carrierName !== undefined ? { carrierName: input.carrierName.trim() || null } : {}),
        ...(input.driverName !== undefined ? { driverName: input.driverName.trim() || null } : {}),
        ...(input.vehiclePlate !== undefined ? { vehiclePlate: input.vehiclePlate.trim() || null } : {}),
        ...(input.trackingNumber !== undefined ? { trackingNumber: input.trackingNumber.trim() || null } : {}),
        ...(input.notes !== undefined ? { notes: input.notes.trim() || null } : {}),
        trackingStatus: nextStatus,
        stockImpact: 'none',
        ...(nextStatus === 'delivered_to_customer' && !existing.deliveredToCustomerAt
          ? { deliveredToCustomerAt: new Date() }
          : {}),
      })
      .where(eq(customerDeliveryOrders.id, existing.id))
      .returning();

    if (nextStatus === 'delivered_to_customer' && existing.internalWarehouseDoId) {
      const [intDo] = await tx
        .select({ intercompanyTxId: internalWarehouseDos.intercompanyTxId })
        .from(internalWarehouseDos)
        .where(eq(internalWarehouseDos.id, existing.internalWarehouseDoId))
        .limit(1);
      if (intDo?.intercompanyTxId) {
        await tx
          .update(intercompanyTransactions)
          .set({ status: 'delivered_to_customer' })
          .where(eq(intercompanyTransactions.id, intDo.intercompanyTxId));
      }
    }

    await writeAuditLog(tx, {
      companyId: tradingCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: 'update_customer_do_tracking',
      entityType: 'customer_delivery_order',
      entityId: updated.id,
      summary: `Memperbarui tracking Surat Jalan ${updated.suratJalanNumber} -> ${updated.trackingStatus}`,
    });

    return updated;
  });
}

// ============================================================================
// 5. SEPARATE INVOICING: TRADING SALES INVOICE vs SHI SERVICE INVOICE
//    (Draft -> Finance Post -> Register Payment)
// ============================================================================

export async function createTradingSalesInvoiceDraft(
  userId: number,
  input: {
    customerDoId?: number | null;
    internalWarehouseDoId?: number | null;
    salesOrderId?: number | null;
    dueDate?: string;
    paymentTerm?: string;
    notes?: string;
  },
  ctx?: Step6Context
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error('Skema Multi-Company & konteks perusahaan aktif diperlukan.');
  }
  if (ctx.companyRole !== 'trading') {
    throw new Error('Hanya Trading Company yang dapat menerbitkan Sales Invoice ke Customer.');
  }
  const tradingCompanyId = ctx.companyId;

  return db.transaction(async (tx) => {
    let custDo: typeof customerDeliveryOrders.$inferSelect | undefined;
    let intDo: typeof internalWarehouseDos.$inferSelect | undefined;

    if (input.customerDoId) {
      const [found] = await tx
        .select()
        .from(customerDeliveryOrders)
        .where(
          and(
            eq(customerDeliveryOrders.id, input.customerDoId),
            eq(customerDeliveryOrders.companyId, tradingCompanyId)
          )
        )
        .limit(1);
      if (!found) throw new Error('Surat Jalan Customer tidak ditemukan.');
      if (found.trackingStatus === 'cancelled') {
        throw new Error(`Surat Jalan ${found.suratJalanNumber} berstatus dibatalkan.`);
      }
      custDo = found;
      const [linkedInt] = await tx
        .select()
        .from(internalWarehouseDos)
        .where(eq(internalWarehouseDos.id, found.internalWarehouseDoId))
        .limit(1);
      intDo = linkedInt;
    } else if (input.internalWarehouseDoId) {
      const [foundInt] = await tx
        .select()
        .from(internalWarehouseDos)
        .where(eq(internalWarehouseDos.id, input.internalWarehouseDoId))
        .limit(1);
      if (!foundInt || foundInt.ownerCompanyId !== tradingCompanyId) {
        throw new Error('Internal DO milik Trading tidak ditemukan.');
      }
      if (foundInt.status !== 'done' || !foundInt.stockDeducted) {
        throw new Error('Internal DO belum divalidasi oleh Gudang PT SHI.');
      }
      intDo = foundInt;
      const [foundCust] = await tx
        .select()
        .from(customerDeliveryOrders)
        .where(
          and(
            eq(customerDeliveryOrders.internalWarehouseDoId, foundInt.id),
            ne(customerDeliveryOrders.trackingStatus, 'cancelled')
          )
        )
        .limit(1);
      custDo = foundCust;
    }

    const tradingSoId =
      custDo?.tradingSalesOrderId ?? intDo?.tradingSalesOrderId ?? input.salesOrderId ?? null;
    if (!tradingSoId) {
      throw new Error('Sales Order Trading tidak ditemukan untuk pembuatan faktur penjualan.');
    }

    const [so] = await tx
      .select()
      .from(salesOrders)
      .where(
        and(
          eq(salesOrders.id, tradingSoId),
          eq(salesOrders.userId, userId),
          eq(salesOrders.companyId, tradingCompanyId)
        )
      );
    if (!so) throw new Error('Sales Order Trading tidak ditemukan.');
    if (so.state === 'cancelled') throw new Error(`SO ${so.orderNumber} sudah dibatalkan.`);

    if (!custDo && !intDo) {
      // Find latest validated DO for this Trading SO
      const [latestCustDo] = await tx
        .select()
        .from(customerDeliveryOrders)
        .where(
          and(
            eq(customerDeliveryOrders.companyId, tradingCompanyId),
            eq(customerDeliveryOrders.tradingSalesOrderId, so.id),
            ne(customerDeliveryOrders.trackingStatus, 'cancelled')
          )
        )
        .orderBy(desc(customerDeliveryOrders.id))
        .limit(1);
      custDo = latestCustDo;

      if (custDo) {
        const [linkedInt] = await tx
          .select()
          .from(internalWarehouseDos)
          .where(eq(internalWarehouseDos.id, custDo.internalWarehouseDoId))
          .limit(1);
        intDo = linkedInt;
      } else {
        const [latestIntDo] = await tx
          .select()
          .from(internalWarehouseDos)
          .where(
            and(
              eq(internalWarehouseDos.ownerCompanyId, tradingCompanyId),
              eq(internalWarehouseDos.tradingSalesOrderId, so.id),
              eq(internalWarehouseDos.status, 'done'),
              eq(internalWarehouseDos.stockDeducted, true)
            )
          )
          .orderBy(desc(internalWarehouseDos.id))
          .limit(1);
        intDo = latestIntDo;
      }
    }

    if (!custDo && !intDo) {
      throw new Error(
        `Belum ada barang terkirim (Internal DO / Surat Jalan Customer) untuk ${so.orderNumber}. Selesaikan pengiriman terlebih dahulu.`
      );
    }

    const trdLines = await ensureSoProductLines(tx, so);
    const defaultTaxRate = await getDefaultTaxRate(tx, userId);

    // Aggregate already billed qty per customerDoLineId / internalDoLineId / soLineId
    const existingTradingInvs = await tx
      .select({ id: invoices.id })
      .from(invoices)
      .where(
        and(
          eq(invoices.companyId, tradingCompanyId),
          eq(invoices.salesOrderId, so.id),
          eq(invoices.invoiceScope, 'trading_customer_sales'),
          ne(invoices.state, 'cancelled')
        )
      );
    const existingInvIds = existingTradingInvs.map((i) => i.id);
    const existingInvLines =
      existingInvIds.length > 0
        ? await tx
            .select()
            .from(invoiceLines)
            .where(inArray(invoiceLines.invoiceId, existingInvIds))
        : [];

    const billedByCustDoLine = new Map<number, number>();
    const billedByIntDoLine = new Map<number, number>();
    const billedBySoLine = new Map<number, number>();
    for (const il of existingInvLines) {
      const q = Number(il.qty || 0);
      if (il.customerDoLineId) {
        billedByCustDoLine.set(il.customerDoLineId, (billedByCustDoLine.get(il.customerDoLineId) || 0) + q);
      }
      if (il.internalDoLineId) {
        billedByIntDoLine.set(il.internalDoLineId, (billedByIntDoLine.get(il.internalDoLineId) || 0) + q);
      }
      if (il.soLineId) {
        billedBySoLine.set(il.soLineId, (billedBySoLine.get(il.soLineId) || 0) + q);
      }
    }

    const draftLines: Array<{
      productId: number | null;
      soLineId: number | null;
      internalDoLineId: number | null;
      customerDoLineId: number | null;
      description: string;
      uom: string;
      qty: number;
      unitPrice: number;
      taxRate: number;
      taxAmount: number;
      subtotal: number;
    }> = [];

    if (custDo) {
      const custLines = await tx
        .select()
        .from(customerDeliveryOrderLines)
        .where(eq(customerDeliveryOrderLines.customerDoId, custDo.id))
        .orderBy(asc(customerDeliveryOrderLines.id));

      for (const cl of custLines) {
        const delivered = Number(cl.qtyDelivered || 0);
        const already =
          (billedByCustDoLine.get(cl.id) || 0) ||
          (cl.internalDoLineId ? billedByIntDoLine.get(cl.internalDoLineId) || 0 : 0);
        const toBill = roundQty(delivered - already);
        if (toBill <= 0.001) continue;

        const soLine = trdLines.find((l) => l.productId === cl.productId) || trdLines[0];
        const unitPrice = soLine ? Number(soLine.unitPrice || 0) : Number(so.unitPrice || 0);
        const taxRate = soLine ? Number(soLine.taxRate ?? defaultTaxRate) : defaultTaxRate;
        const subtotal = Math.round(toBill * unitPrice);
        const taxAmount = Math.round((subtotal * taxRate) / 100);
        draftLines.push({
          productId: cl.productId,
          soLineId: soLine?.id ?? null,
          internalDoLineId: cl.internalDoLineId ?? null,
          customerDoLineId: cl.id,
          description: `${soLine?.description || 'Produk Herbal'}${cl.batchNumber ? ` (Batch ${cl.batchNumber})` : ''}`,
          uom: soLine?.uom || 'Unit',
          qty: toBill,
          unitPrice,
          taxRate,
          taxAmount,
          subtotal,
        });
      }
    } else if (intDo) {
      const intLines = await tx
        .select()
        .from(internalWarehouseDoLines)
        .where(eq(internalWarehouseDoLines.internalDoId, intDo.id))
        .orderBy(asc(internalWarehouseDoLines.id));

      for (const il of intLines) {
        const delivered = Number(il.qtyIssuedActual || 0) > 0 ? Number(il.qtyIssuedActual) : Number(il.qtyPlanned || 0);
        const already = billedByIntDoLine.get(il.id) || 0;
        const toBill = roundQty(delivered - already);
        if (toBill <= 0.001) continue;

        const soLine = trdLines.find((l) => l.productId === il.productId) || trdLines[0];
        const unitPrice = soLine ? Number(soLine.unitPrice || 0) : Number(so.unitPrice || 0);
        const taxRate = soLine ? Number(soLine.taxRate ?? defaultTaxRate) : defaultTaxRate;
        const subtotal = Math.round(toBill * unitPrice);
        const taxAmount = Math.round((subtotal * taxRate) / 100);
        draftLines.push({
          productId: il.productId,
          soLineId: soLine?.id ?? null,
          internalDoLineId: il.id,
          customerDoLineId: null,
          description: `${soLine?.description || 'Produk Herbal'}${il.batchNumber ? ` (Batch ${il.batchNumber})` : ''}`,
          uom: soLine?.uom || 'Unit',
          qty: toBill,
          unitPrice,
          taxRate,
          taxAmount,
          subtotal,
        });
      }
    }

    if (draftLines.length === 0) {
      throw new Error('Seluruh qty terkirim pada DO ini sudah dibuatkan Faktur Penjualan Customer.');
    }

    // Extra anti-over-invoicing check against total delivered on SO lines
    for (const dl of draftLines) {
      if (dl.soLineId) {
        const soLine = trdLines.find((l) => l.id === dl.soLineId);
        if (soLine) {
          const totalDeliveredOnLine = Number(soLine.qtyDelivered || 0);
          const prevBilledOnLine = billedBySoLine.get(soLine.id) || 0;
          if (totalDeliveredOnLine > 0 && prevBilledOnLine + dl.qty > totalDeliveredOnLine + 0.001) {
            throw new Error(
              `Qty faktur (${prevBilledOnLine + dl.qty}) melebihi qty terkirim (${totalDeliveredOnLine}) untuk ${soLine.description}.`
            );
          }
          billedBySoLine.set(soLine.id, prevBilledOnLine + dl.qty);
        }
      }
    }

    const totalUntaxed = draftLines.reduce((s, l) => s + l.subtotal, 0);
    const totalTax = draftLines.reduce((s, l) => s + l.taxAmount, 0);
    const grandTotal = totalUntaxed + totalTax;
    const totalQtyText = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(
      draftLines.reduce((s, l) => s + l.qty, 0)
    );

    const invoiceNumber = await getNextCompanySequence(tx, tradingCompanyId, 'INV');
    const docRef = custDo ? custDo.suratJalanNumber : intDo!.doNumber;
    const [createdInv] = await tx
      .insert(invoices)
      .values({
        userId,
        companyId: tradingCompanyId,
        buyerCompanyId: null,
        invoiceScope: 'trading_customer_sales',
        invoiceNumber,
        moveType: 'out_invoice',
        partnerId: so.clientId,
        salesOrderId: so.id,
        purchaseOrderId: null,
        internalWarehouseDoId: intDo?.id ?? custDo?.internalWarehouseDoId ?? null,
        customerDoId: custDo?.id ?? null,
        intercompanyTxId: intDo?.intercompanyTxId ?? null,
        description:
          input.notes?.trim() ||
          `Faktur Penjualan Customer (${totalQtyText} unit · Ref ${docRef} · ${so.orderNumber})`,
        amount: grandTotal,
        taxAmount: totalTax,
        state: 'draft',
        dueDate: input.dueDate || addDaysDate(14),
        paymentTerm: input.paymentTerm || so.paymentTerm || 'NET 14',
        createdByUserId: ctx.actorUserId ?? userId,
      })
      .returning();

    const createdLines = await tx
      .insert(invoiceLines)
      .values(
        draftLines.map((l, idx) => ({
          companyId: tradingCompanyId,
          invoiceId: createdInv.id,
          lineOrder: idx + 1,
          productId: l.productId,
          soLineId: l.soLineId,
          internalDoLineId: l.internalDoLineId,
          customerDoLineId: l.customerDoLineId,
          description: l.description,
          uom: l.uom,
          qty: l.qty.toFixed(2),
          unitPrice: l.unitPrice,
          taxRate: Number(l.taxRate || 0).toFixed(2),
          taxAmount: l.taxAmount,
          subtotal: l.subtotal,
        }))
      )
      .returning();

    await writeAuditLog(tx, {
      companyId: tradingCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: 'create_draft_trading_sales_invoice',
      entityType: 'invoice',
      entityId: createdInv.id,
      summary: `Membuat Draft Sales Invoice Trading ${createdInv.invoiceNumber} dari ${docRef}`,
      afterJson: JSON.stringify({
        invoiceNumber: createdInv.invoiceNumber,
        invoiceScope: 'trading_customer_sales',
        customerDoId: custDo?.id ?? null,
        amount: createdInv.amount,
        taxAmount: createdInv.taxAmount,
        state: 'draft',
      }),
    });

    return { invoice: createdInv, lines: createdLines };
  });
}

export async function createShiServiceInvoiceDraft(
  userId: number,
  input: {
    internalWarehouseDoId?: number | null;
    salesOrderId?: number | null;
    dueDate?: string;
    paymentTerm?: string;
    notes?: string;
  },
  ctx?: Step6Context
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error('Skema Multi-Company & konteks perusahaan aktif diperlukan.');
  }
  if (ctx.companyRole !== 'manufacturer_maklon') {
    throw new Error('Hanya PT SHI yang dapat menerbitkan Service Invoice (Jasa Maklon) ke Trading.');
  }
  const shiCompanyId = ctx.companyId;

  return db.transaction(async (tx) => {
    let intDo: typeof internalWarehouseDos.$inferSelect | undefined;
    if (input.internalWarehouseDoId) {
      const [found] = await tx
        .select()
        .from(internalWarehouseDos)
        .where(
          and(
            eq(internalWarehouseDos.id, input.internalWarehouseDoId),
            eq(internalWarehouseDos.companyId, shiCompanyId)
          )
        )
        .limit(1);
      if (!found) throw new Error('Internal Warehouse DO PT SHI tidak ditemukan.');
      if (found.status !== 'done' || !found.stockDeducted) {
        throw new Error(`Internal DO ${found.doNumber} belum selesai divalidasi oleh Gudang SHI.`);
      }
      intDo = found;
    } else if (input.salesOrderId) {
      const [found] = await tx
        .select()
        .from(internalWarehouseDos)
        .where(
          and(
            eq(internalWarehouseDos.companyId, shiCompanyId),
            eq(internalWarehouseDos.salesOrderId, input.salesOrderId),
            eq(internalWarehouseDos.status, 'done'),
            eq(internalWarehouseDos.stockDeducted, true)
          )
        )
        .orderBy(desc(internalWarehouseDos.id))
        .limit(1);
      intDo = found;
    }

    if (!intDo) {
      throw new Error('Internal Warehouse DO tervalidasi tidak ditemukan untuk pembuatan Tagihan Jasa Maklon.');
    }

    const [shiSo] = await tx
      .select()
      .from(salesOrders)
      .where(and(eq(salesOrders.id, intDo.salesOrderId), eq(salesOrders.companyId, shiCompanyId)));
    if (!shiSo) throw new Error('Sales Order Jasa Maklon SHI tidak ditemukan.');

    const chain = await resolveTradingChainForShiSo(tx, shiSo);
    const shiLines = await ensureSoProductLines(tx, shiSo);
    const intLines = await tx
      .select()
      .from(internalWarehouseDoLines)
      .where(eq(internalWarehouseDoLines.internalDoId, intDo.id))
      .orderBy(asc(internalWarehouseDoLines.id));

    if (intLines.length === 0) {
      throw new Error(`Internal DO ${intDo.doNumber} tidak memiliki baris pengiriman.`);
    }

    const existingShiInvs = await tx
      .select({ id: invoices.id })
      .from(invoices)
      .where(
        and(
          eq(invoices.companyId, shiCompanyId),
          eq(invoices.salesOrderId, shiSo.id),
          eq(invoices.invoiceScope, 'shi_maklon_service'),
          ne(invoices.state, 'cancelled')
        )
      );
    const existingInvIds = existingShiInvs.map((i) => i.id);
    const existingInvLines =
      existingInvIds.length > 0
        ? await tx
            .select()
            .from(invoiceLines)
            .where(inArray(invoiceLines.invoiceId, existingInvIds))
        : [];
    const billedByIntDoLine = new Map<number, number>();
    for (const il of existingInvLines) {
      if (il.internalDoLineId) {
        billedByIntDoLine.set(
          il.internalDoLineId,
          (billedByIntDoLine.get(il.internalDoLineId) || 0) + Number(il.qty || 0)
        );
      }
    }

    const defaultTaxRate = await getDefaultTaxRate(tx, userId);
    const draftLines: Array<{
      productId: number | null;
      soLineId: number | null;
      poLineId: number | null;
      internalDoLineId: number;
      description: string;
      uom: string;
      qty: number;
      unitPrice: number;
      taxRate: number;
      taxAmount: number;
      subtotal: number;
    }> = [];

    for (const il of intLines) {
      const issued =
        Number(il.qtyIssuedActual || 0) > 0
          ? Number(il.qtyIssuedActual)
          : Number(il.qtyPlanned || 0);
      const already = billedByIntDoLine.get(il.id) || 0;
      const toBill = roundQty(issued - already);
      if (toBill <= 0.001) continue;

      const soLine =
        (il.soLineId ? shiLines.find((l) => l.id === il.soLineId) : undefined) ||
        shiLines.find((l) => l.productId === il.productId) ||
        shiLines[0];

      const maklonUnitFee =
        soLine && Number(soLine.maklonFeePerUnit || 0) > 0
          ? Number(soLine.maklonFeePerUnit)
          : soLine
            ? Number(soLine.unitPrice || 0)
            : Number(shiSo.unitPrice || 0);
      const taxRate = soLine ? Number(soLine.taxRate ?? defaultTaxRate) : defaultTaxRate;
      const subtotal = Math.round(toBill * maklonUnitFee);
      const taxAmount = Math.round((subtotal * taxRate) / 100);

      draftLines.push({
        productId: il.productId,
        soLineId: soLine?.id ?? null,
        poLineId: soLine?.sourcePoLineId ?? null,
        internalDoLineId: il.id,
        description: `Jasa Maklon ${soLine?.description || 'Produk Herbal'}${il.batchNumber ? ` (Batch ${il.batchNumber})` : ''}`,
        uom: soLine?.uom || 'Unit',
        qty: toBill,
        unitPrice: maklonUnitFee,
        taxRate,
        taxAmount,
        subtotal,
      });
    }

    if (draftLines.length === 0) {
      throw new Error(
        `Seluruh qty pada Internal DO ${intDo.doNumber} sudah dibuatkan Service Invoice PT SHI.`
      );
    }

    const totalUntaxed = draftLines.reduce((s, l) => s + l.subtotal, 0);
    const totalTax = draftLines.reduce((s, l) => s + l.taxAmount, 0);
    const grandTotal = totalUntaxed + totalTax;
    const totalQtyText = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(
      draftLines.reduce((s, l) => s + l.qty, 0)
    );

    const invoiceNumber = await getNextCompanySequence(tx, shiCompanyId, 'INV');
    const tradingPoRef = shiSo.tradingPoRef ?? chain.maklonPo?.poNumber ?? null;

    const [createdInv] = await tx
      .insert(invoices)
      .values({
        userId,
        companyId: shiCompanyId,
        buyerCompanyId: chain.tradingCompanyId ?? intDo.ownerCompanyId ?? null,
        physicalCompanyId: shiCompanyId,
        invoiceScope: 'shi_maklon_service',
        invoiceNumber,
        moveType: 'out_invoice',
        partnerId: shiSo.clientId,
        salesOrderId: shiSo.id,
        purchaseOrderId: chain.maklonPo?.id ?? null,
        internalWarehouseDoId: intDo.id,
        customerDoId: null,
        intercompanyTxId: intDo.intercompanyTxId ?? null,
        tradingPoRef,
        description:
          input.notes?.trim() ||
          `Invoice Jasa Maklon (${totalQtyText} unit · Ref ${intDo.doNumber}${tradingPoRef ? ` · PO ${tradingPoRef}` : ''})`,
        amount: grandTotal,
        taxAmount: totalTax,
        state: 'draft',
        dueDate: input.dueDate || addDaysDate(14),
        paymentTerm: input.paymentTerm || shiSo.paymentTerm || 'NET 14',
        createdByUserId: ctx.actorUserId ?? userId,
      })
      .returning();

    const createdLines = await tx
      .insert(invoiceLines)
      .values(
        draftLines.map((l, idx) => ({
          companyId: shiCompanyId,
          invoiceId: createdInv.id,
          lineOrder: idx + 1,
          productId: l.productId,
          soLineId: l.soLineId,
          poLineId: l.poLineId,
          internalDoLineId: l.internalDoLineId,
          customerDoLineId: null,
          description: l.description,
          uom: l.uom,
          qty: l.qty.toFixed(2),
          unitPrice: l.unitPrice,
          taxRate: Number(l.taxRate || 0).toFixed(2),
          taxAmount: l.taxAmount,
          subtotal: l.subtotal,
        }))
      )
      .returning();

    await writeAuditLog(tx, {
      companyId: shiCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: 'create_draft_shi_service_invoice',
      entityType: 'invoice',
      entityId: createdInv.id,
      summary: `Membuat Draft Service Invoice Jasa Maklon ${createdInv.invoiceNumber} ke Trading (${intDo.doNumber})`,
      afterJson: JSON.stringify({
        invoiceNumber: createdInv.invoiceNumber,
        invoiceScope: 'shi_maklon_service',
        internalWarehouseDoId: intDo.id,
        purchaseOrderId: chain.maklonPo?.id ?? null,
        amount: createdInv.amount,
        taxAmount: createdInv.taxAmount,
        state: 'draft',
      }),
    });

    return { invoice: createdInv, lines: createdLines };
  });
}

export async function postStep6Invoice(
  userId: number,
  invoiceId: number,
  ctx?: Step6Context
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error('Skema Multi-Company & konteks perusahaan aktif diperlukan.');
  }
  const activeCompanyId = ctx.companyId;

  return db.transaction(async (tx) => {
    const [inv] = await tx
      .select()
      .from(invoices)
      .where(
        and(
          eq(invoices.id, invoiceId),
          eq(invoices.userId, userId),
          eq(invoices.companyId, activeCompanyId)
        )
      )
      .for('update');

    if (!inv) {
      throw new Error('Invoice tidak ditemukan pada entitas perusahaan aktif.');
    }
    if (inv.state !== 'draft') {
      throw new Error(`Invoice ${inv.invoiceNumber} berstatus "${inv.state}", hanya Draft yang bisa divalidasi/post.`);
    }

    const lines = await tx
      .select()
      .from(invoiceLines)
      .where(eq(invoiceLines.invoiceId, inv.id));

    if (inv.salesOrderId) {
      const [targetSo] = await tx
        .select()
        .from(salesOrders)
        .where(eq(salesOrders.id, inv.salesOrderId))
        .limit(1);
      if (targetSo) {
        await recomputeSoDeliveredAndSyncStatus(tx, targetSo.id);
        const soLines = await ensureSoProductLines(tx, targetSo);

        for (const il of lines) {
          const matchedSoLine =
            (il.soLineId ? soLines.find((l) => l.id === il.soLineId) : undefined) ||
            (il.productId ? soLines.find((l) => l.productId === il.productId) : undefined) ||
            soLines[0];
          if (matchedSoLine) {
            const delivered = Number(matchedSoLine.qtyDelivered || 0);
            const nextInvoiced = roundQty(Number(matchedSoLine.qtyInvoiced || 0) + Number(il.qty || 0));
            if (delivered > 0 && nextInvoiced > delivered + 0.001) {
              throw new Error(
                `Validasi ditolak: total ditagihkan (${nextInvoiced}) melebihi qty terkirim (${delivered}) pada ${matchedSoLine.description}.`
              );
            }
          }
        }
      }
    }

    const [posted] = await tx
      .update(invoices)
      .set({
        state: 'posted',
        validatedByUserId: ctx.actorUserId ?? userId,
        postedAt: new Date(),
        residualAmount: inv.residualAmount ?? inv.amount,
      })
      .where(eq(invoices.id, inv.id))
      .returning();

    if (posted.salesOrderId) {
      await recomputeSoInvoicedAndSyncStatus(tx, posted.salesOrderId);
      // Auto-complete linked Repair Orders waiting in 'to_be_invoiced' ONLY when all SO lines
      // originating from that RO (sales_order_lines.source_repair_order_id = RO.id) are fully invoiced.
      const waitingRos = await tx
        .select()
        .from(repairOrders)
        .where(
          and(
            eq(repairOrders.quotationSoId, posted.salesOrderId),
            eq(repairOrders.state, 'to_be_invoiced')
          )
        )
        .for('update');
      if (waitingRos.length > 0) {
        const soLineRowsForRo = await tx
          .select({
            sourceRepairOrderId: salesOrderLines.sourceRepairOrderId,
            qtyOrdered: salesOrderLines.qtyOrdered,
            qtyInvoiced: salesOrderLines.qtyInvoiced,
          })
          .from(salesOrderLines)
          .where(
            and(
              eq(salesOrderLines.salesOrderId, posted.salesOrderId),
              eq(salesOrderLines.lineType, 'product')
            )
          );
        for (const ro of waitingRos) {
          if (!isRepairOrderFullyInvoiced(soLineRowsForRo, ro.id)) {
            continue;
          }
          await tx
            .update(repairOrders)
            .set({
              state: 'done',
              completedAt: ro.completedAt ?? new Date(),
              updatedAt: new Date(),
            })
            .where(eq(repairOrders.id, ro.id));
        await tx.insert(repairMessages).values({
          companyId: ro.companyId,
          repairOrderId: ro.id,
          userId: ctx.actorUserId ?? userId,
          type: 'tracking',
          body: '',
          trackingJson: JSON.stringify({
            code: 'rep.msg.stateChanged',
            from: 'to_be_invoiced',
            to: 'done',
            ref: ro.repairNumber,
          }),
        });
        await writeAuditLog(tx, {
          companyId: ro.companyId,
          userId: ctx.actorUserId ?? userId,
          action: 'repair_invoiced_done',
          entityType: 'repair_order',
          entityId: ro.id,
          summary: `Repair Order ${ro.repairNumber} otomatis selesai setelah seluruh baris SO tertagih penuh (Invoice ${posted.invoiceNumber}).`,
        });
        }
      }
    }

    const journalResult = await generateJournalForInvoiceInTx(tx, userId, posted.id, ctx);
    const finalPosted = journalResult?.invoice ?? posted;

    await writeAuditLog(tx, {
      companyId: activeCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: 'post_invoice',
      entityType: 'invoice',
      entityId: finalPosted.id,
      summary: `Validasi & Posting Invoice ${finalPosted.invoiceNumber} (${finalPosted.invoiceScope})${journalResult?.entry ? ` · Jurnal ${journalResult.entry.entryNumber}` : ''}`,
      afterJson: JSON.stringify({
        invoiceNumber: finalPosted.invoiceNumber,
        invoiceScope: finalPosted.invoiceScope,
        amount: finalPosted.amount,
        journalEntryId: journalResult?.entry?.id ?? null,
        state: 'posted',
      }),
    });

    return finalPosted;
  });
}

export async function payStep6Invoice(
  userId: number,
  invoiceId: number,
  input?: {
    amount?: number;
    paymentDate?: string;
    paymentMethod?: 'bank' | 'cash' | 'transfer' | 'giro';
    journalId?: number | null;
    reference?: string;
    notes?: string;
  },
  ctx?: Step6Context
) {
  if (!isMultiCompanySchemaReady() || !ctx?.companyId) {
    throw new Error('Skema Multi-Company & konteks perusahaan aktif diperlukan.');
  }
  const activeCompanyId = ctx.companyId;

  return db.transaction(async (tx) => {
    const [inv] = await tx
      .select()
      .from(invoices)
      .where(
        and(
          eq(invoices.id, invoiceId),
          eq(invoices.userId, userId),
          eq(invoices.companyId, activeCompanyId)
        )
      )
      .for('update');

    if (!inv) {
      throw new Error('Invoice tidak ditemukan pada entitas perusahaan aktif.');
    }
    if (inv.state !== 'posted') {
      throw new Error(
        `Invoice ${inv.invoiceNumber} berstatus "${inv.state}". Hanya invoice berstatus Posted yang dapat dilunasi.`
      );
    }

    let activeInv = inv;
    if (!activeInv.journalEntryId) {
      const backfilled = await generateJournalForInvoiceInTx(tx, userId, activeInv.id, ctx);
      if (backfilled?.invoice) {
        activeInv = backfilled.invoice;
      }
    }

    const paidSoFar = Math.max(0, Number(activeInv.amountPaid || 0));
    const currentResidual =
      activeInv.residualAmount !== null && activeInv.residualAmount !== undefined
        ? Math.max(0, Number(activeInv.residualAmount))
        : Math.max(0, Number(activeInv.amount || 0) - paidSoFar);

    if (currentResidual <= 0) {
      throw new Error(`Dokumen ${activeInv.invoiceNumber} sudah lunas.`);
    }

    const payAmount = Math.round(Number(input?.amount ?? currentResidual));
    if (!Number.isFinite(payAmount) || payAmount <= 0) {
      throw new Error('Nominal pembayaran harus lebih besar dari 0.');
    }
    if (payAmount > currentResidual) {
      throw new Error(
        `Nominal pembayaran (Rp ${payAmount.toLocaleString('id-ID')}) melebihi sisa tagihan (Rp ${currentResidual.toLocaleString('id-ID')}).`
      );
    }

    const paymentDate = (input?.paymentDate || todayDate()).slice(0, 10);
    const paymentMethod = input?.paymentMethod || 'bank';
    const paymentNumber = await getNextCompanySequence(
      tx,
      activeCompanyId,
      'PAY',
      Number(paymentDate.slice(0, 4)) || new Date().getFullYear()
    );
    const isInbound = activeInv.moveType === 'out_invoice' || activeInv.moveType === 'in_refund';

    const [createdPay] = await tx
      .insert(payments)
      .values({
        companyId: activeCompanyId,
        paymentNumber,
        paymentType: isInbound ? 'inbound' : 'outbound',
        paymentMethod,
        partnerId: activeInv.partnerId,
        journalId: input?.journalId ?? null,
        invoiceId: activeInv.id,
        amount: payAmount,
        paymentDate,
        reference: input?.reference?.trim() || activeInv.invoiceNumber,
        notes: input?.notes?.trim() || null,
        intercompanyTxId: activeInv.intercompanyTxId ?? null,
        state: 'posted',
        createdByUserId: ctx.actorUserId ?? userId,
      })
      .returning();

    const payJournal = await createPaymentJournalInTx(
      tx,
      userId,
      {
        invoice: activeInv,
        paymentId: createdPay.id,
        paymentNumber: createdPay.paymentNumber,
        payAmount,
        paymentDate,
        paymentMethod,
        journalId: input?.journalId ?? null,
        reference: createdPay.reference,
      },
      ctx
    );

    const [updatedPay] = await tx
      .update(payments)
      .set({
        journalId: payJournal.journalId,
        coaAccountId: payJournal.coaAccountId,
        journalEntryId: payJournal.entry.id,
      })
      .where(eq(payments.id, createdPay.id))
      .returning();

    const nextPaid = paidSoFar + payAmount;
    const nextResidual = Math.max(0, Number(activeInv.amount || 0) - nextPaid);
    const isFullyPaid = nextResidual === 0;

    const [paidInv] = await tx
      .update(invoices)
      .set({
        amountPaid: nextPaid,
        residualAmount: nextResidual,
        state: isFullyPaid ? 'paid' : 'posted',
      })
      .where(eq(invoices.id, activeInv.id))
      .returning();

    if (isFullyPaid) {
      const relPayments = await tx
        .select({ journalEntryId: payments.journalEntryId })
        .from(payments)
        .where(and(eq(payments.invoiceId, activeInv.id), eq(payments.companyId, activeCompanyId)));
      const jeIds = Array.from(
        new Set(
          [
            activeInv.journalEntryId,
            payJournal.entry.id,
            ...relPayments.map((p) => p.journalEntryId),
          ].filter((id): id is number => id !== null && Number.isInteger(id) && id > 0)
        )
      );
      if (jeIds.length > 0) {
        await tx
          .update(journalItems)
          .set({ reconciled: true, reconcileRef: updatedPay.paymentNumber })
          .where(
            and(
              eq(journalItems.companyId, activeCompanyId),
              inArray(journalItems.journalEntryId, jeIds),
              eq(journalItems.accountId, payJournal.counterpartCoaId)
            )
          );
      }

      if (paidInv.salesOrderId && paidInv.moveType === 'out_invoice') {
        await tx
          .update(salesOrders)
          .set({ dpPaid: true })
          .where(eq(salesOrders.id, paidInv.salesOrderId));
      }
    }

    await writeAuditLog(tx, {
      companyId: activeCompanyId,
      userId: ctx.actorUserId ?? userId,
      action: 'register_payment',
      entityType: 'invoice',
      entityId: paidInv.id,
      summary: `${isFullyPaid ? 'Pelunasan' : 'Pembayaran parsial'} ${updatedPay.paymentNumber} untuk ${paidInv.invoiceNumber} (Rp ${payAmount.toLocaleString('id-ID')})`,
      afterJson: JSON.stringify({
        paymentNumber: updatedPay.paymentNumber,
        invoiceNumber: paidInv.invoiceNumber,
        amount: updatedPay.amount,
        amountPaid: nextPaid,
        residualAmount: nextResidual,
        journalEntryId: payJournal.entry.id,
        state: paidInv.state,
      }),
    });

    return {
      invoice: paidInv,
      payment: updatedPay,
      journalEntry: payJournal.entry,
      journalItems: payJournal.items,
    };
  });
}
