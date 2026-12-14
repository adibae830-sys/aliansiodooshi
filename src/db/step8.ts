import { and, eq, isNull, ne, or, sql } from 'drizzle-orm';
import { db, rawDb, runDbTasks } from './index.ts';
import { isMultiCompanySchemaReady } from './bootstrap.ts';
import { writeAuditLog } from './companies.ts';
import {
  chartOfAccounts,
  companies,
  journalEntries,
  journalItems,
  partners,
  salesOrders,
} from './schema.ts';
import {
  recomputeSoDeliveredAndSyncStatus,
  recomputeSoInvoicedAndSyncStatus,
} from './step6.ts';
import {
  backfillMissingJournalsForCompany,
  computeAccountingReportFromData,
} from './step7.ts';

export interface Step8Context {
  companyId: number;
  companyCode?: string | null;
  companyRole?: string | null;
  actorUserId?: number | null;
  isAdmin?: boolean;
  canCrossCompanyFinance?: boolean;
  allowedModules?: string[];
  allowedCompanyIds?: number[];
}

export type OperationalReportType =
  | 'sales_summary'
  | 'purchase_summary'
  | 'manufacturing_summary'
  | 'inventory_valuation'
  | 'qc_summary'
  | 'delivery_summary';

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function defaultYearStart(): string {
  return `${todayIso().slice(0, 4)}-01-01`;
}

function addDaysIso(days: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function num(v: unknown): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

async function execRows<T extends Record<string, unknown>>(
  query: ReturnType<typeof sql>
): Promise<T[]> {
  const res = await db.execute(query);
  return ((res as unknown as { rows?: T[] }).rows ?? []) as T[];
}

async function execRawRows<T extends Record<string, unknown>>(
  query: ReturnType<typeof sql>
): Promise<T[]> {
  const res = await rawDb.execute(query);
  return ((res as unknown as { rows?: T[] }).rows ?? []) as T[];
}

function assertStep8Ready(ctx?: Step8Context): asserts ctx is Step8Context {
  if (!isMultiCompanySchemaReady()) {
    throw new Error('Skema Multi-Company Step 8 belum siap di database.');
  }
  if (!ctx?.companyId) {
    throw new Error('Konteks perusahaan aktif (companyId) wajib tersedia.');
  }
}

export async function getDashboardSummary(
  userId: number,
  filters: { dateFrom?: string; dateTo?: string } = {},
  ctx: Step8Context
) {
  assertStep8Ready(ctx);
  const companyId = ctx.companyId;
  const dateTo = (filters.dateTo || todayIso()).slice(0, 10);
  const dateFrom = (filters.dateFrom || defaultYearStart()).slice(0, 10);
  const today = todayIso();
  const nearExpiryLimit = addDaysIso(60);

  const [companyRow] = await db
    .select({
      id: companies.id,
      code: companies.code,
      legalName: companies.legalName,
      shortName: companies.shortName,
      companyRole: companies.companyRole,
    })
    .from(companies)
    .where(eq(companies.id, companyId))
    .limit(1);

  const companyRole = ctx.companyRole || companyRow?.companyRole || 'manufacturer_maklon';
  const isTrading = companyRole === 'trading';
  const allowedMods = new Set(ctx.allowedModules || []);
  const canViewFinancials = Boolean(
    ctx.isAdmin || allowedMods.has('invoicing') || ctx.canCrossCompanyFinance
  );

  // 1. Operational Sales & Delivery 2-Layer Summary (strictly scoped to companyId)
  const soRows = await execRows<{
    total_orders: number;
    draft_count: number;
    active_count: number;
    pending_delivery_count: number;
    partial_delivery_count: number;
    full_delivery_count: number;
    to_invoice_count: number;
    total_order_value: number;
    period_order_value: number;
  }>(sql`
    SELECT
      COUNT(*) FILTER (WHERE state <> 'cancelled')::int AS total_orders,
      COUNT(*) FILTER (WHERE state = 'draft')::int AS draft_count,
      COUNT(*) FILTER (WHERE state NOT IN ('draft', 'cancelled'))::int AS active_count,
      COUNT(*) FILTER (WHERE state NOT IN ('draft', 'cancelled') AND delivery_status = 'nothing')::int AS pending_delivery_count,
      COUNT(*) FILTER (WHERE state NOT IN ('draft', 'cancelled') AND delivery_status = 'partial')::int AS partial_delivery_count,
      COUNT(*) FILTER (WHERE state NOT IN ('draft', 'cancelled') AND delivery_status = 'full')::int AS full_delivery_count,
      COUNT(*) FILTER (WHERE state NOT IN ('draft', 'cancelled') AND invoice_status IN ('to_invoice', 'partial'))::int AS to_invoice_count,
      COALESCE(SUM(total_amount) FILTER (WHERE state NOT IN ('draft', 'cancelled')), 0)::bigint AS total_order_value,
      COALESCE(SUM(total_amount) FILTER (WHERE state NOT IN ('draft', 'cancelled') AND order_date >= ${dateFrom} AND order_date <= ${dateTo}), 0)::bigint AS period_order_value
    FROM sales_orders
    WHERE company_id = ${companyId}
  `);
  const soAgg = soRows[0] || {};

  const doRows = await execRows<{
    di_open_count: number;
    int_do_pending_count: number;
    int_do_done_count: number;
    cust_do_preparing_count: number;
    cust_do_transit_count: number;
    cust_do_delivered_count: number;
    ready_to_invoice_do_count: number;
  }>(sql`
    SELECT
      (SELECT COUNT(*)::int FROM delivery_instructions
       WHERE company_id = ${companyId} AND status IN ('draft', 'sent_to_warehouse', 'in_progress')) AS di_open_count,
      (SELECT COUNT(*)::int FROM internal_warehouse_dos
       WHERE (company_id = ${companyId} OR (${isTrading} AND owner_company_id = ${companyId}))
         AND status IN ('draft', 'picking', 'ready')) AS int_do_pending_count,
      (SELECT COUNT(*)::int FROM internal_warehouse_dos
       WHERE (company_id = ${companyId} OR (${isTrading} AND owner_company_id = ${companyId}))
         AND status = 'done' AND stock_deducted = true) AS int_do_done_count,
      (SELECT COUNT(*)::int FROM customer_delivery_orders
       WHERE company_id = ${companyId} AND tracking_status = 'preparing') AS cust_do_preparing_count,
      (SELECT COUNT(*)::int FROM customer_delivery_orders
       WHERE company_id = ${companyId} AND tracking_status IN ('dispatched', 'in_transit')) AS cust_do_transit_count,
      (SELECT COUNT(*)::int FROM customer_delivery_orders
       WHERE company_id = ${companyId} AND tracking_status = 'delivered_to_customer') AS cust_do_delivered_count,
      (
        CASE WHEN ${isTrading} THEN (
          SELECT COUNT(*)::int FROM customer_delivery_orders cdo
          WHERE cdo.company_id = ${companyId}
            AND NOT EXISTS (
              SELECT 1 FROM invoices i
              WHERE i.company_id = ${companyId}
                AND i.customer_do_id = cdo.id
                AND i.move_type = 'out_invoice'
                AND i.state <> 'cancelled'
            )
        ) ELSE (
          SELECT COUNT(*)::int FROM internal_warehouse_dos ido
          WHERE ido.company_id = ${companyId}
            AND ido.status = 'done'
            AND ido.stock_deducted = true
            AND NOT EXISTS (
              SELECT 1 FROM invoices i
              WHERE i.company_id = ${companyId}
                AND i.internal_warehouse_do_id = ido.id
                AND i.move_type = 'out_invoice'
                AND i.invoice_scope = 'shi_maklon_service'
                AND i.state <> 'cancelled'
            )
        ) END
      ) AS ready_to_invoice_do_count
  `);
  const doAgg = doRows[0] || {};

  // 2. Procurement, Manufacturing, Quality & Inventory Valuation
  const opsRows = await execRows<{
    po_open_count: number;
    po_received_count: number;
    po_total_value: number;
    pr_pending_count: number;
    mo_active_count: number;
    mo_done_count: number;
    mo_waiting_material_count: number;
    picking_pending_count: number;
    fg_transfer_pending_count: number;
    gr_quarantine_count: number;
    qc_pending_count: number;
    qc_passed_count: number;
    qc_rejected_count: number;
    reject_open_count: number;
    vendor_return_open_count: number;
  }>(sql`
    SELECT
      (SELECT COUNT(*)::int FROM purchase_orders
       WHERE (company_id = ${companyId} OR buyer_company_id = ${companyId} OR (NOT ${isTrading} AND (created_by_company_id = ${companyId} OR physical_company_id = ${companyId})))
         AND state IN ('rfq', 'ordered')) AS po_open_count,
      (SELECT COUNT(*)::int FROM purchase_orders
       WHERE (company_id = ${companyId} OR buyer_company_id = ${companyId} OR (NOT ${isTrading} AND (created_by_company_id = ${companyId} OR physical_company_id = ${companyId})))
         AND state IN ('received', 'billed')) AS po_received_count,
      (SELECT COALESCE(SUM(total_cost), 0)::bigint FROM purchase_orders
       WHERE (company_id = ${companyId} OR buyer_company_id = ${companyId})
         AND state <> 'cancelled') AS po_total_value,
      (SELECT COUNT(*)::int FROM purchase_requests
       WHERE (company_id = ${companyId} OR trading_owner_id = ${companyId})
         AND approval_status IN ('pending_approval', 'approved')) AS pr_pending_count,
      (SELECT COUNT(*)::int FROM manufacturing_orders
       WHERE (company_id = ${companyId} OR (${isTrading} AND owner_company_id = ${companyId}))
         AND stage NOT IN ('done', 'cancelled')) AS mo_active_count,
      (SELECT COUNT(*)::int FROM manufacturing_orders
       WHERE (company_id = ${companyId} OR (${isTrading} AND owner_company_id = ${companyId}))
         AND stage = 'done') AS mo_done_count,
      (SELECT COUNT(*)::int FROM manufacturing_orders
       WHERE company_id = ${companyId} AND stage NOT IN ('done', 'cancelled') AND material_status <> 'ready') AS mo_waiting_material_count,
      (SELECT COUNT(*)::int FROM component_picking_requests
       WHERE company_id = ${companyId} AND status IN ('waiting_warehouse', 'partially_picked')) AS picking_pending_count,
      (SELECT COUNT(*)::int FROM fg_receipt_transfers
       WHERE (company_id = ${companyId} OR owner_company_id = ${companyId}) AND status = 'pending_warehouse') AS fg_transfer_pending_count,
      (SELECT COUNT(*)::int FROM goods_receipts
       WHERE (company_id = ${companyId} OR (${isTrading} AND owner_company_id = ${companyId}))
         AND status IN ('quarantined', 'qc_pending', 'qc_in_progress')) AS gr_quarantine_count,
      (SELECT COUNT(*)::int FROM qc_inspections
       WHERE (company_id = ${companyId} OR (${isTrading} AND owner_company_id = ${companyId}))
         AND (decision = 'pending' OR workflow_status IN ('pending', 'sorting_requested', 'sorted_by_warehouse'))) AS qc_pending_count,
      (SELECT COUNT(*)::int FROM qc_inspections
       WHERE company_id = ${companyId} AND decision IN ('passed_full', 'passed_partial')) AS qc_passed_count,
      (SELECT COUNT(*)::int FROM qc_inspections
       WHERE company_id = ${companyId} AND decision = 'rejected_full') AS qc_rejected_count,
      (SELECT COUNT(*)::int FROM reject_records
       WHERE (company_id = ${companyId} OR (${isTrading} AND owner_company_id = ${companyId}))
         AND status IN ('quarantined_reject', 'open_for_return', 'partially_returned')) AS reject_open_count,
      (SELECT COUNT(*)::int FROM vendor_returns
       WHERE (company_id = ${companyId} OR buyer_company_id = ${companyId} OR owner_company_id = ${companyId})
         AND status IN ('waiting_purchasing', 'contacted', 'waiting_pickup', 'partially_returned')) AS vendor_return_open_count
  `);
  const opsAgg = opsRows[0] || {};

  // 3. Inventory Valuation (owned by companyId vs physical at SHI)
  const invRows = await execRows<{
    owned_available_qty: number;
    owned_valuation_idr: number;
    owned_fg_qty: number;
    owned_rm_qty: number;
    physical_quarantine_qty: number;
    physical_reject_qty: number;
    near_expiry_lots: number;
    active_lot_count: number;
  }>(sql`
    SELECT
      COALESCE(SUM(sl.qty_on_hand) FILTER (WHERE sl.owner_company_id = ${companyId} AND sl.stock_status IN ('available', 'reserved')), 0)::numeric AS owned_available_qty,
      COALESCE(SUM(
        CASE WHEN sl.owner_company_id = ${companyId} AND p.ownership <> 'client_consigned'
          THEN sl.qty_on_hand * COALESCE(p.unit_cost, 0)
          ELSE 0
        END
      ), 0)::bigint AS owned_valuation_idr,
      COALESCE(SUM(sl.qty_on_hand) FILTER (WHERE sl.owner_company_id = ${companyId} AND p.category = 'finished_good' AND sl.stock_status IN ('available', 'reserved')), 0)::numeric AS owned_fg_qty,
      COALESCE(SUM(sl.qty_on_hand) FILTER (WHERE sl.owner_company_id = ${companyId} AND p.category IN ('raw_material', 'packaging') AND sl.stock_status IN ('available', 'reserved')), 0)::numeric AS owned_rm_qty,
      COALESCE(SUM(sl.qty_on_hand) FILTER (WHERE (sl.physical_company_id = ${companyId} OR sl.owner_company_id = ${companyId}) AND sl.stock_status IN ('quarantine', 'conditional_sort')), 0)::numeric AS physical_quarantine_qty,
      COALESCE(SUM(sl.qty_on_hand) FILTER (WHERE (sl.physical_company_id = ${companyId} OR sl.owner_company_id = ${companyId}) AND sl.stock_status = 'rejected'), 0)::numeric AS physical_reject_qty,
      COUNT(*) FILTER (WHERE (sl.owner_company_id = ${companyId} OR sl.physical_company_id = ${companyId}) AND sl.qty_on_hand > 0 AND sl.expiry_date IS NOT NULL AND sl.expiry_date <> '' AND sl.expiry_date <= ${nearExpiryLimit})::int AS near_expiry_lots,
      COUNT(*) FILTER (WHERE (sl.owner_company_id = ${companyId} OR sl.physical_company_id = ${companyId}) AND sl.qty_on_hand > 0)::int AS active_lot_count
    FROM stock_lots sl
    JOIN products p ON p.id = sl.product_id
    WHERE sl.owner_company_id = ${companyId}
       OR sl.physical_company_id = ${companyId}
       OR sl.company_id = ${companyId}
  `);
  const invAgg = invRows[0] || {};

  // 4. Financial Ledger Summary (strictly guarded by canViewFinancials & company_id)
  let financials: null | {
    cashBalance: number;
    arTotal: number;
    arTrade: number;
    arIntercompany: number;
    apTotal: number;
    apVendor: number;
    apIntercompany: number;
    overdueArCount: number;
    overdueApCount: number;
    revenue: number;
    cogs: number;
    operatingExpense: number;
    netProfit: number;
    postedEntriesCount: number;
    unjournaledPostedCount: number;
  } = null;

  if (canViewFinancials) {
    const [invFinRows, acctRows, jeRows, jiRows, partnerRows] = await runDbTasks([
      () =>
        execRows<{
          ar_total: number;
          ar_intercompany: number;
          ap_total: number;
          ap_intercompany: number;
          overdue_ar_count: number;
          overdue_ap_count: number;
          unjournaled_count: number;
        }>(sql`
          SELECT
            COALESCE(SUM(COALESCE(residual_amount, GREATEST(0, amount - COALESCE(amount_paid, 0))))
              FILTER (WHERE move_type = 'out_invoice' AND state = 'posted'), 0)::bigint AS ar_total,
            COALESCE(SUM(COALESCE(residual_amount, GREATEST(0, amount - COALESCE(amount_paid, 0))))
              FILTER (WHERE move_type = 'out_invoice' AND state = 'posted' AND invoice_scope = 'shi_maklon_service'), 0)::bigint AS ar_intercompany,
            COALESCE(SUM(COALESCE(residual_amount, GREATEST(0, amount - COALESCE(amount_paid, 0))))
              FILTER (WHERE move_type = 'in_bill' AND state = 'posted'), 0)::bigint AS ap_total,
            COALESCE(SUM(COALESCE(residual_amount, GREATEST(0, amount - COALESCE(amount_paid, 0))))
              FILTER (WHERE move_type = 'in_bill' AND state = 'posted' AND invoice_scope = 'intercompany_maklon_bill'), 0)::bigint AS ap_intercompany,
            COUNT(*) FILTER (WHERE move_type = 'out_invoice' AND state = 'posted' AND COALESCE(residual_amount, GREATEST(0, amount - COALESCE(amount_paid, 0))) > 0 AND due_date < ${today})::int AS overdue_ar_count,
            COUNT(*) FILTER (WHERE move_type = 'in_bill' AND state = 'posted' AND COALESCE(residual_amount, GREATEST(0, amount - COALESCE(amount_paid, 0))) > 0 AND due_date < ${today})::int AS overdue_ap_count,
            COUNT(*) FILTER (WHERE state IN ('posted', 'paid') AND amount > 0 AND journal_entry_id IS NULL)::int AS unjournaled_count
          FROM invoices
          WHERE company_id = ${companyId}
        `),
      () => db.select().from(chartOfAccounts).where(eq(chartOfAccounts.companyId, companyId)),
      () =>
        db
          .select()
          .from(journalEntries)
          .where(and(eq(journalEntries.companyId, companyId), eq(journalEntries.state, 'posted'))),
      () => db.select().from(journalItems).where(eq(journalItems.companyId, companyId)),
      () =>
        db
          .select({ id: partners.id, name: partners.name })
          .from(partners)
          .where(
            and(
              eq(partners.userId, userId),
              or(eq(partners.companyId, companyId), eq(partners.isShared, true), isNull(partners.companyId))
            )
          ),
    ]);

    const invFin = invFinRows[0] || {};
    const pnl = computeAccountingReportFromData(
      {
        companyId,
        accounts: acctRows,
        entries: jeRows,
        items: jiRows,
        invoices: [],
        partners: partnerRows,
      },
      'profit_loss',
      { dateFrom, dateTo }
    ) as {
      totalRevenue: number;
      totalCogs: number;
      totalOperatingExpense: number;
      netProfit: number;
    };

    const cashRow = await execRows<{ cash_balance: number }>(sql`
      SELECT COALESCE(SUM(ji.debit - ji.credit), 0)::bigint AS cash_balance
      FROM journal_items ji
      JOIN journal_entries je ON je.id = ji.journal_entry_id
      JOIN chart_of_accounts coa ON coa.id = ji.account_id
      WHERE ji.company_id = ${companyId}
        AND je.company_id = ${companyId}
        AND je.state = 'posted'
        AND je.entry_date <= ${dateTo}
        AND (coa.code LIKE '1111%' OR coa.code LIKE '1112%' OR LOWER(coa.account_type) = 'kas dan bank')
    `);

    const arTotal = num(invFin.ar_total);
    const arIntercompany = num(invFin.ar_intercompany);
    const apTotal = num(invFin.ap_total);
    const apIntercompany = num(invFin.ap_intercompany);

    financials = {
      cashBalance: num(cashRow[0]?.cash_balance),
      arTotal,
      arTrade: Math.max(0, arTotal - arIntercompany),
      arIntercompany,
      apTotal,
      apVendor: Math.max(0, apTotal - apIntercompany),
      apIntercompany,
      overdueArCount: num(invFin.overdue_ar_count),
      overdueApCount: num(invFin.overdue_ap_count),
      revenue: num(pnl.totalRevenue),
      cogs: num(pnl.totalCogs),
      operatingExpense: num(pnl.totalOperatingExpense),
      netProfit: num(pnl.netProfit),
      postedEntriesCount: jeRows.length,
      unjournaledPostedCount: num(invFin.unjournaled_count),
    };
  }

  return {
    company: {
      id: companyId,
      code: companyRow?.code || ctx.companyCode || 'CO',
      shortName: companyRow?.shortName || 'Perusahaan Aktif',
      legalName: companyRow?.legalName || 'Perusahaan Aktif',
      companyRole,
    },
    period: { dateFrom, dateTo },
    canViewFinancials,
    financials,
    sales: {
      totalOrders: num(soAgg.total_orders),
      draftCount: num(soAgg.draft_count),
      activeCount: num(soAgg.active_count),
      pendingDeliveryCount: num(soAgg.pending_delivery_count),
      partialDeliveryCount: num(soAgg.partial_delivery_count),
      fullDeliveryCount: num(soAgg.full_delivery_count),
      toInvoiceCount: num(soAgg.to_invoice_count),
      totalOrderValue: num(soAgg.total_order_value),
      periodOrderValue: num(soAgg.period_order_value),
    },
    delivery: {
      diOpenCount: num(doAgg.di_open_count),
      internalDoPendingCount: num(doAgg.int_do_pending_count),
      internalDoDoneCount: num(doAgg.int_do_done_count),
      customerDoPreparingCount: num(doAgg.cust_do_preparing_count),
      customerDoTransitCount: num(doAgg.cust_do_transit_count),
      customerDoDeliveredCount: num(doAgg.cust_do_delivered_count),
      readyToInvoiceDoCount: num(doAgg.ready_to_invoice_do_count),
    },
    procurement: {
      poOpenCount: num(opsAgg.po_open_count),
      poReceivedCount: num(opsAgg.po_received_count),
      poTotalValue: num(opsAgg.po_total_value),
      prPendingCount: num(opsAgg.pr_pending_count),
    },
    manufacturing: {
      activeCount: num(opsAgg.mo_active_count),
      doneCount: num(opsAgg.mo_done_count),
      waitingMaterialCount: num(opsAgg.mo_waiting_material_count),
      pickingPendingCount: num(opsAgg.picking_pending_count),
      fgTransferPendingCount: num(opsAgg.fg_transfer_pending_count),
    },
    quality: {
      grQuarantineCount: num(opsAgg.gr_quarantine_count),
      qcPendingCount: num(opsAgg.qc_pending_count),
      qcPassedCount: num(opsAgg.qc_passed_count),
      qcRejectedCount: num(opsAgg.qc_rejected_count),
      rejectOpenCount: num(opsAgg.reject_open_count),
      vendorReturnOpenCount: num(opsAgg.vendor_return_open_count),
    },
    inventory: {
      ownedAvailableQty: num(invAgg.owned_available_qty),
      ownedValuationIdr: num(invAgg.owned_valuation_idr),
      ownedFgQty: num(invAgg.owned_fg_qty),
      ownedRmQty: num(invAgg.owned_rm_qty),
      physicalQuarantineQty: num(invAgg.physical_quarantine_qty),
      physicalRejectQty: num(invAgg.physical_reject_qty),
      nearExpiryLots: num(invAgg.near_expiry_lots),
      activeLotCount: num(invAgg.active_lot_count),
    },
  };
}

export async function getOperationalReport(
  _userId: number,
  reportType: OperationalReportType,
  filters: { dateFrom?: string; dateTo?: string } = {},
  ctx: Step8Context
) {
  assertStep8Ready(ctx);
  const companyId = ctx.companyId;
  const dateTo = (filters.dateTo || todayIso()).slice(0, 10);
  const dateFrom = (filters.dateFrom || defaultYearStart()).slice(0, 10);
  const isTrading = ctx.companyRole === 'trading';

  if (reportType === 'sales_summary') {
    const byCustomer = await execRows<{
      partner_id: number;
      partner_name: string;
      order_count: number;
      qty_ordered: number;
      qty_delivered: number;
      qty_invoiced: number;
      total_amount: number;
    }>(sql`
      SELECT
        p.id AS partner_id,
        p.name AS partner_name,
        COUNT(DISTINCT so.id)::int AS order_count,
        COALESCE(SUM(COALESCE(sol.qty_ordered, so.qty_ordered)), 0)::numeric AS qty_ordered,
        COALESCE(SUM(COALESCE(sol.qty_delivered, 0)), 0)::numeric AS qty_delivered,
        COALESCE(SUM(COALESCE(sol.qty_invoiced, 0)), 0)::numeric AS qty_invoiced,
        COALESCE(SUM(DISTINCT_SO.total_amount), 0)::bigint AS total_amount
      FROM sales_orders so
      JOIN partners p ON p.id = COALESCE(so.final_customer_id, so.client_id)
      LEFT JOIN (
        SELECT sales_order_id,
          SUM(qty_ordered) AS qty_ordered,
          SUM(qty_delivered) AS qty_delivered,
          SUM(qty_invoiced) AS qty_invoiced
        FROM sales_order_lines
        WHERE line_type = 'product'
        GROUP BY sales_order_id
      ) sol ON sol.sales_order_id = so.id
      CROSS JOIN LATERAL (SELECT so.total_amount) DISTINCT_SO
      WHERE so.company_id = ${companyId}
        AND so.state <> 'cancelled'
        AND so.order_date >= ${dateFrom}
        AND so.order_date <= ${dateTo}
      GROUP BY p.id, p.name
      ORDER BY total_amount DESC
    `);

    const byProduct = await execRows<{
      product_id: number;
      sku: string;
      product_name: string;
      uom: string;
      order_count: number;
      qty_ordered: number;
      qty_delivered: number;
      qty_invoiced: number;
      total_amount: number;
    }>(sql`
      SELECT
        pr.id AS product_id,
        pr.sku,
        pr.name AS product_name,
        pr.uom,
        COUNT(DISTINCT so.id)::int AS order_count,
        COALESCE(SUM(COALESCE(sol.qty_ordered, so.qty_ordered)), 0)::numeric AS qty_ordered,
        COALESCE(SUM(COALESCE(sol.qty_delivered, 0)), 0)::numeric AS qty_delivered,
        COALESCE(SUM(COALESCE(sol.qty_invoiced, 0)), 0)::numeric AS qty_invoiced,
        COALESCE(SUM(COALESCE(sol.subtotal, so.total_amount)), 0)::bigint AS total_amount
      FROM sales_orders so
      LEFT JOIN sales_order_lines sol ON sol.sales_order_id = so.id AND sol.line_type = 'product'
      JOIN products pr ON pr.id = COALESCE(sol.product_id, so.product_id)
      WHERE so.company_id = ${companyId}
        AND so.state <> 'cancelled'
        AND so.order_date >= ${dateFrom}
        AND so.order_date <= ${dateTo}
      GROUP BY pr.id, pr.sku, pr.name, pr.uom
      ORDER BY total_amount DESC
    `);

    const orders = await execRows<{
      id: number;
      order_number: string;
      order_date: string;
      customer_name: string;
      so_scope: string;
      state: string;
      delivery_status: string;
      invoice_status: string;
      qty_ordered: number;
      qty_delivered: number;
      qty_invoiced: number;
      total_amount: number;
    }>(sql`
      SELECT
        so.id,
        so.order_number,
        so.order_date,
        p.name AS customer_name,
        so.so_scope,
        so.state,
        so.delivery_status,
        so.invoice_status,
        COALESCE(sol.qty_ordered, so.qty_ordered)::numeric AS qty_ordered,
        COALESCE(sol.qty_delivered, 0)::numeric AS qty_delivered,
        COALESCE(sol.qty_invoiced, 0)::numeric AS qty_invoiced,
        so.total_amount
      FROM sales_orders so
      JOIN partners p ON p.id = COALESCE(so.final_customer_id, so.client_id)
      LEFT JOIN (
        SELECT sales_order_id,
          SUM(qty_ordered) AS qty_ordered,
          SUM(qty_delivered) AS qty_delivered,
          SUM(qty_invoiced) AS qty_invoiced
        FROM sales_order_lines
        WHERE line_type = 'product'
        GROUP BY sales_order_id
      ) sol ON sol.sales_order_id = so.id
      WHERE so.company_id = ${companyId}
        AND so.order_date >= ${dateFrom}
        AND so.order_date <= ${dateTo}
      ORDER BY so.id DESC
      LIMIT 200
    `);

    return {
      reportType,
      companyId,
      dateFrom,
      dateTo,
      byCustomer: byCustomer.map((r) => ({
        partnerId: num(r.partner_id),
        partnerName: r.partner_name,
        orderCount: num(r.order_count),
        qtyOrdered: num(r.qty_ordered),
        qtyDelivered: num(r.qty_delivered),
        qtyInvoiced: num(r.qty_invoiced),
        totalAmount: num(r.total_amount),
      })),
      byProduct: byProduct.map((r) => ({
        productId: num(r.product_id),
        sku: r.sku,
        productName: r.product_name,
        uom: r.uom,
        orderCount: num(r.order_count),
        qtyOrdered: num(r.qty_ordered),
        qtyDelivered: num(r.qty_delivered),
        qtyInvoiced: num(r.qty_invoiced),
        totalAmount: num(r.total_amount),
      })),
      rows: orders.map((r) => ({
        id: num(r.id),
        orderNumber: r.order_number,
        orderDate: r.order_date,
        customerName: r.customer_name,
        soScope: r.so_scope,
        state: r.state,
        deliveryStatus: r.delivery_status,
        invoiceStatus: r.invoice_status,
        qtyOrdered: num(r.qty_ordered),
        qtyDelivered: num(r.qty_delivered),
        qtyInvoiced: num(r.qty_invoiced),
        totalAmount: num(r.total_amount),
      })),
    };
  }

  if (reportType === 'purchase_summary') {
    const bySupplier = await execRows<{
      supplier_id: number;
      supplier_name: string;
      po_count: number;
      total_qty: number;
      total_cost: number;
      received_count: number;
    }>(sql`
      SELECT
        p.id AS supplier_id,
        p.name AS supplier_name,
        COUNT(*)::int AS po_count,
        COALESCE(SUM(po.qty), 0)::numeric AS total_qty,
        COALESCE(SUM(po.total_cost), 0)::bigint AS total_cost,
        COUNT(*) FILTER (WHERE po.state IN ('received', 'billed'))::int AS received_count
      FROM purchase_orders po
      JOIN partners p ON p.id = po.supplier_id
      WHERE (po.company_id = ${companyId} OR po.buyer_company_id = ${companyId} OR (NOT ${isTrading} AND (po.created_by_company_id = ${companyId} OR po.physical_company_id = ${companyId})))
        AND po.state <> 'cancelled'
        AND po.expected_date >= ${dateFrom}
        AND po.expected_date <= ${dateTo}
      GROUP BY p.id, p.name
      ORDER BY total_cost DESC
    `);

    const rows = await execRows<{
      id: number;
      po_number: string;
      po_scope: string;
      supplier_name: string;
      expected_date: string;
      state: string;
      qty: number;
      total_cost: number;
      gr_count: number;
    }>(sql`
      SELECT
        po.id,
        po.po_number,
        po.po_scope,
        p.name AS supplier_name,
        po.expected_date,
        po.state,
        po.qty,
        po.total_cost,
        (SELECT COUNT(*)::int FROM goods_receipts gr WHERE gr.po_id = po.id) AS gr_count
      FROM purchase_orders po
      JOIN partners p ON p.id = po.supplier_id
      WHERE (po.company_id = ${companyId} OR po.buyer_company_id = ${companyId} OR (NOT ${isTrading} AND (po.created_by_company_id = ${companyId} OR po.physical_company_id = ${companyId})))
        AND po.expected_date >= ${dateFrom}
        AND po.expected_date <= ${dateTo}
      ORDER BY po.id DESC
      LIMIT 200
    `);

    return {
      reportType,
      companyId,
      dateFrom,
      dateTo,
      bySupplier: bySupplier.map((r) => ({
        supplierId: num(r.supplier_id),
        supplierName: r.supplier_name,
        poCount: num(r.po_count),
        totalQty: num(r.total_qty),
        totalCost: num(r.total_cost),
        receivedCount: num(r.received_count),
      })),
      rows: rows.map((r) => ({
        id: num(r.id),
        poNumber: r.po_number,
        poScope: r.po_scope,
        supplierName: r.supplier_name,
        expectedDate: r.expected_date,
        state: r.state,
        qty: num(r.qty),
        totalCost: num(r.total_cost),
        grCount: num(r.gr_count),
      })),
    };
  }

  if (reportType === 'manufacturing_summary') {
    const rows = await execRows<{
      id: number;
      mo_number: string;
      batch_lot_number: string;
      product_name: string;
      uom: string;
      stage: string;
      material_status: string;
      scheduled_date: string;
      qty_to_produce: number;
      qty_produced: number;
      reject_qty: number;
      waste_qty: number;
      yield_percent: number;
    }>(sql`
      SELECT
        mo.id,
        mo.mo_number,
        mo.batch_lot_number,
        pr.name AS product_name,
        pr.uom,
        mo.stage,
        mo.material_status,
        mo.scheduled_date,
        mo.qty_to_produce,
        mo.qty_produced,
        mo.reject_qty,
        mo.waste_qty,
        COALESCE(mo.yield_percent, 0) AS yield_percent
      FROM manufacturing_orders mo
      JOIN products pr ON pr.id = mo.product_id
      WHERE (mo.company_id = ${companyId} OR (${isTrading} AND mo.owner_company_id = ${companyId}))
        AND mo.scheduled_date >= ${dateFrom}
        AND mo.scheduled_date <= ${dateTo}
      ORDER BY mo.id DESC
      LIMIT 200
    `);

    const mapped = rows.map((r) => ({
      id: num(r.id),
      moNumber: r.mo_number,
      batchLotNumber: r.batch_lot_number,
      productName: r.product_name,
      uom: r.uom,
      stage: r.stage,
      materialStatus: r.material_status,
      scheduledDate: r.scheduled_date,
      qtyToProduce: num(r.qty_to_produce),
      qtyProduced: num(r.qty_produced),
      rejectQty: num(r.reject_qty),
      wasteQty: num(r.waste_qty),
      yieldPercent: num(r.yield_percent),
    }));

    return {
      reportType,
      companyId,
      dateFrom,
      dateTo,
      totals: {
        totalOrders: mapped.length,
        doneOrders: mapped.filter((m) => m.stage === 'done').length,
        totalTargetQty: mapped.reduce((s, m) => s + m.qtyToProduce, 0),
        totalProducedQty: mapped.reduce((s, m) => s + m.qtyProduced, 0),
        totalRejectQty: mapped.reduce((s, m) => s + m.rejectQty, 0),
        totalWasteQty: mapped.reduce((s, m) => s + m.wasteQty, 0),
      },
      rows: mapped,
    };
  }

  if (reportType === 'inventory_valuation') {
    const byLocation = await execRows<{
      warehouse_location: string;
      ownership_type: string;
      stock_status: string;
      lot_count: number;
      total_qty: number;
      total_reserved: number;
      valuation_idr: number;
    }>(sql`
      SELECT
        sl.warehouse_location,
        sl.ownership_type,
        sl.stock_status,
        COUNT(*)::int AS lot_count,
        COALESCE(SUM(sl.qty_on_hand), 0)::numeric AS total_qty,
        COALESCE(SUM(sl.qty_reserved), 0)::numeric AS total_reserved,
        COALESCE(SUM(
          CASE WHEN pr.ownership = 'client_consigned' THEN 0
               ELSE sl.qty_on_hand * COALESCE(pr.unit_cost, 0)
          END
        ), 0)::bigint AS valuation_idr
      FROM stock_lots sl
      JOIN products pr ON pr.id = sl.product_id
      WHERE (
        (${isTrading} AND sl.owner_company_id = ${companyId})
        OR (NOT ${isTrading} AND (sl.company_id = ${companyId} OR sl.physical_company_id = ${companyId} OR sl.owner_company_id = ${companyId}))
      )
      AND sl.qty_on_hand > 0
      GROUP BY sl.warehouse_location, sl.ownership_type, sl.stock_status
      ORDER BY sl.warehouse_location, sl.stock_status
    `);

    const lotRows = await execRows<{
      id: number;
      lot_number: string;
      sku: string;
      product_name: string;
      category: string;
      ownership: string;
      ownership_type: string;
      owner_company_code: string | null;
      warehouse_location: string;
      stock_status: string;
      qty_on_hand: number;
      qty_reserved: number;
      uom: string;
      unit_cost: number;
      valuation_idr: number;
      expiry_date: string | null;
    }>(sql`
      SELECT
        sl.id,
        sl.lot_number,
        pr.sku,
        pr.name AS product_name,
        pr.category,
        pr.ownership,
        sl.ownership_type,
        co.code AS owner_company_code,
        sl.warehouse_location,
        sl.stock_status,
        sl.qty_on_hand,
        sl.qty_reserved,
        pr.uom,
        pr.unit_cost,
        CASE WHEN pr.ownership = 'client_consigned' THEN 0
             ELSE ROUND(sl.qty_on_hand * COALESCE(pr.unit_cost, 0))
        END::bigint AS valuation_idr,
        sl.expiry_date
      FROM stock_lots sl
      JOIN products pr ON pr.id = sl.product_id
      LEFT JOIN companies co ON co.id = sl.owner_company_id
      WHERE (
        (${isTrading} AND sl.owner_company_id = ${companyId})
        OR (NOT ${isTrading} AND (sl.company_id = ${companyId} OR sl.physical_company_id = ${companyId} OR sl.owner_company_id = ${companyId}))
      )
      AND sl.qty_on_hand > 0
      ORDER BY sl.warehouse_location, sl.expiry_date NULLS LAST, sl.id DESC
      LIMIT 300
    `);

    const mappedLots = lotRows.map((r) => ({
      id: num(r.id),
      lotNumber: r.lot_number,
      sku: r.sku,
      productName: r.product_name,
      category: r.category,
      ownership: r.ownership,
      ownershipType: r.ownership_type,
      ownerCompanyCode: r.owner_company_code || '-',
      warehouseLocation: r.warehouse_location,
      stockStatus: r.stock_status,
      qtyOnHand: num(r.qty_on_hand),
      qtyReserved: num(r.qty_reserved),
      uom: r.uom,
      unitCost: r.ownership === 'client_consigned' ? 0 : num(r.unit_cost),
      valuationIdr: num(r.valuation_idr),
      expiryDate: r.expiry_date,
    }));

    return {
      reportType,
      companyId,
      byLocation: byLocation.map((r) => ({
        warehouseLocation: r.warehouse_location,
        ownershipType: r.ownership_type,
        stockStatus: r.stock_status,
        lotCount: num(r.lot_count),
        totalQty: num(r.total_qty),
        totalReserved: num(r.total_reserved),
        valuationIdr: num(r.valuation_idr),
      })),
      totalValuationIdr: mappedLots.reduce((s, l) => s + l.valuationIdr, 0),
      rows: mappedLots,
    };
  }

  if (reportType === 'qc_summary') {
    const byDecision = await execRows<{
      decision: string;
      inspection_count: number;
      qty_inspected: number;
      qty_passed: number;
      qty_rejected: number;
    }>(sql`
      SELECT
        decision,
        COUNT(*)::int AS inspection_count,
        COALESCE(SUM(qty_inspected), 0)::numeric AS qty_inspected,
        COALESCE(SUM(qty_passed), 0)::numeric AS qty_passed,
        COALESCE(SUM(qty_rejected), 0)::numeric AS qty_rejected
      FROM qc_inspections
      WHERE (company_id = ${companyId} OR (${isTrading} AND owner_company_id = ${companyId}))
        AND created_at::date >= ${dateFrom}::date
        AND created_at::date <= ${dateTo}::date
      GROUP BY decision
      ORDER BY inspection_count DESC
    `);

    const rejects = await execRows<{
      id: number;
      reject_number: string;
      reject_source: string;
      product_name: string;
      qty_rejected: number;
      qty_returned: number;
      qty_remaining: number;
      status: string;
      reason: string | null;
    }>(sql`
      SELECT
        rr.id,
        rr.reject_number,
        rr.reject_source,
        pr.name AS product_name,
        rr.qty_rejected,
        rr.qty_returned,
        rr.qty_remaining,
        rr.status,
        rr.reason
      FROM reject_records rr
      JOIN products pr ON pr.id = rr.product_id
      WHERE (rr.company_id = ${companyId} OR (${isTrading} AND rr.owner_company_id = ${companyId}))
      ORDER BY rr.id DESC
      LIMIT 150
    `);

    return {
      reportType,
      companyId,
      dateFrom,
      dateTo,
      byDecision: byDecision.map((r) => ({
        decision: r.decision,
        inspectionCount: num(r.inspection_count),
        qtyInspected: num(r.qty_inspected),
        qtyPassed: num(r.qty_passed),
        qtyRejected: num(r.qty_rejected),
      })),
      rejects: rejects.map((r) => ({
        id: num(r.id),
        rejectNumber: r.reject_number,
        rejectSource: r.reject_source,
        productName: r.product_name,
        qtyRejected: num(r.qty_rejected),
        qtyReturned: num(r.qty_returned),
        qtyRemaining: num(r.qty_remaining),
        status: r.status,
        reason: r.reason,
      })),
    };
  }

  // delivery_summary (2-layer DO tracking)
  const deliveryRows = await execRows<{
    internal_do_id: number;
    do_number: string;
    do_status: string;
    stock_deducted: boolean;
    scheduled_date: string;
    validated_at: string | null;
    so_number: string;
    customer_name: string | null;
    total_qty_planned: number;
    total_qty_issued: number;
    customer_do_number: string | null;
    customer_do_status: string | null;
    customer_do_stock_impact: string | null;
  }>(sql`
    SELECT
      ido.id AS internal_do_id,
      ido.do_number,
      ido.status AS do_status,
      ido.stock_deducted,
      ido.scheduled_date,
      ido.validated_at::text AS validated_at,
      so.order_number AS so_number,
      p.name AS customer_name,
      COALESCE((SELECT SUM(idl.qty_planned) FROM internal_warehouse_do_lines idl WHERE idl.internal_do_id = ido.id), 0)::numeric AS total_qty_planned,
      COALESCE((SELECT SUM(idl.qty_issued_actual) FROM internal_warehouse_do_lines idl WHERE idl.internal_do_id = ido.id), 0)::numeric AS total_qty_issued,
      cdo.surat_jalan_number AS customer_do_number,
      cdo.tracking_status AS customer_do_status,
      cdo.stock_impact AS customer_do_stock_impact
    FROM internal_warehouse_dos ido
    JOIN sales_orders so ON so.id = COALESCE(CASE WHEN ${isTrading} THEN ido.trading_sales_order_id ELSE ido.sales_order_id END, ido.sales_order_id)
    LEFT JOIN partners p ON p.id = ido.customer_id
    LEFT JOIN customer_delivery_orders cdo ON cdo.internal_warehouse_do_id = ido.id
    WHERE (ido.company_id = ${companyId} OR (${isTrading} AND ido.owner_company_id = ${companyId}))
      AND ido.scheduled_date >= ${dateFrom}
      AND ido.scheduled_date <= ${dateTo}
    ORDER BY ido.id DESC
    LIMIT 200
  `);

  return {
    reportType: 'delivery_summary' as const,
    companyId,
    dateFrom,
    dateTo,
    rows: deliveryRows.map((r) => ({
      internalDoId: num(r.internal_do_id),
      doNumber: r.do_number,
      doStatus: r.do_status,
      stockDeducted: Boolean(r.stock_deducted),
      scheduledDate: r.scheduled_date,
      validatedAt: r.validated_at,
      soNumber: r.so_number,
      customerName: r.customer_name || '-',
      totalQtyPlanned: num(r.total_qty_planned),
      totalQtyIssued: num(r.total_qty_issued),
      customerDoNumber: r.customer_do_number,
      customerDoStatus: r.customer_do_status,
      customerDoStockImpact: r.customer_do_stock_impact,
    })),
  };
}

export async function getIntercompanyReport(
  _userId: number,
  filters: { dateFrom?: string; dateTo?: string } = {},
  ctx: Step8Context
) {
  assertStep8Ready(ctx);
  const companyId = ctx.companyId;
  const dateTo = (filters.dateTo || todayIso()).slice(0, 10);
  const dateFrom = (filters.dateFrom || defaultYearStart()).slice(0, 10);
  const canSeeCounterparty = Boolean(ctx.isAdmin || ctx.canCrossCompanyFinance);
  const allowedIds = Array.from(
    new Set([companyId, ...(canSeeCounterparty ? ctx.allowedCompanyIds || [] : [])])
  ).filter((id) => Number.isInteger(id) && id > 0);

  // Own-company intercompany ledger & invoices (always visible inside RLS company context)
  const icRows = await execRows<{
    id: number;
    ic_number: string;
    source_company_id: number;
    source_company_code: string;
    source_doc_type: string;
    source_doc_number: string;
    target_company_id: number;
    target_company_code: string;
    target_doc_type: string;
    target_doc_number: string | null;
    amount: number;
    tax_amount: number;
    status: string;
    created_at: string;
  }>(sql`
    SELECT
      it.id,
      it.ic_number,
      it.source_company_id,
      sc.code AS source_company_code,
      it.source_doc_type,
      it.source_doc_number,
      it.target_company_id,
      tc.code AS target_company_code,
      it.target_doc_type,
      it.target_doc_number,
      it.amount,
      it.tax_amount,
      it.status,
      it.created_at::text AS created_at
    FROM intercompany_transactions it
    JOIN companies sc ON sc.id = it.source_company_id
    JOIN companies tc ON tc.id = it.target_company_id
    WHERE (it.source_company_id = ${companyId} OR it.target_company_id = ${companyId})
      AND it.created_at::date >= ${dateFrom}::date
      AND it.created_at::date <= ${dateTo}::date
    ORDER BY it.id DESC
    LIMIT 200
  `);

  // End-to-end delivery & invoice trace anchored on Internal DOs & Invoices visible to active company
  // If cross-company finance/admin is enabled, enrich with authorized counterparty docs within allowedIds
  const traceRows = canSeeCounterparty
    ? await execRawRows<{
        internal_do_id: number;
        do_number: string;
        do_status: string;
        stock_deducted: boolean;
        scheduled_date: string;
        shi_so_number: string;
        trading_so_number: string | null;
        trading_po_ref: string | null;
        customer_do_number: string | null;
        customer_do_status: string | null;
        shi_service_inv_number: string | null;
        shi_service_inv_state: string | null;
        shi_service_inv_amount: number;
        shi_service_inv_residual: number;
        trading_sales_inv_number: string | null;
        trading_sales_inv_state: string | null;
        trading_sales_inv_amount: number;
        trading_sales_inv_residual: number;
      }>(sql`
        SELECT
          ido.id AS internal_do_id,
          ido.do_number,
          ido.status AS do_status,
          ido.stock_deducted,
          ido.scheduled_date,
          so_shi.order_number AS shi_so_number,
          so_trd.order_number AS trading_so_number,
          COALESCE(so_shi.trading_po_ref, so_trd.trading_po_ref) AS trading_po_ref,
          cdo.surat_jalan_number AS customer_do_number,
          cdo.tracking_status AS customer_do_status,
          shi_inv.invoice_number AS shi_service_inv_number,
          shi_inv.state AS shi_service_inv_state,
          COALESCE(shi_inv.amount, 0)::bigint AS shi_service_inv_amount,
          COALESCE(shi_inv.residual_amount, 0)::bigint AS shi_service_inv_residual,
          trd_inv.invoice_number AS trading_sales_inv_number,
          trd_inv.state AS trading_sales_inv_state,
          COALESCE(trd_inv.amount, 0)::bigint AS trading_sales_inv_amount,
          COALESCE(trd_inv.residual_amount, 0)::bigint AS trading_sales_inv_residual
        FROM internal_warehouse_dos ido
        JOIN sales_orders so_shi ON so_shi.id = ido.sales_order_id
        LEFT JOIN sales_orders so_trd ON so_trd.id = ido.trading_sales_order_id
        LEFT JOIN customer_delivery_orders cdo ON cdo.internal_warehouse_do_id = ido.id
        LEFT JOIN LATERAL (
          SELECT invoice_number, state, amount,
                 COALESCE(residual_amount, GREATEST(0, amount - COALESCE(amount_paid, 0))) AS residual_amount
          FROM invoices
          WHERE internal_warehouse_do_id = ido.id
            AND invoice_scope = 'shi_maklon_service'
            AND state <> 'cancelled'
          ORDER BY id DESC LIMIT 1
        ) shi_inv ON true
        LEFT JOIN LATERAL (
          SELECT invoice_number, state, amount,
                 COALESCE(residual_amount, GREATEST(0, amount - COALESCE(amount_paid, 0))) AS residual_amount
          FROM invoices
          WHERE (customer_do_id = cdo.id OR internal_warehouse_do_id = ido.id)
            AND invoice_scope = 'trading_customer_sales'
            AND state <> 'cancelled'
          ORDER BY id DESC LIMIT 1
        ) trd_inv ON true
        WHERE (ido.company_id = ANY(${allowedIds}::int[]) OR ido.owner_company_id = ANY(${allowedIds}::int[]))
          AND (ido.company_id = ${companyId} OR ido.owner_company_id = ${companyId})
          AND ido.scheduled_date >= ${dateFrom}
          AND ido.scheduled_date <= ${dateTo}
        ORDER BY ido.id DESC
        LIMIT 150
      `)
    : await execRows<{
        internal_do_id: number;
        do_number: string;
        do_status: string;
        stock_deducted: boolean;
        scheduled_date: string;
        shi_so_number: string | null;
        trading_so_number: string | null;
        trading_po_ref: string | null;
        customer_do_number: string | null;
        customer_do_status: string | null;
        shi_service_inv_number: string | null;
        shi_service_inv_state: string | null;
        shi_service_inv_amount: number;
        shi_service_inv_residual: number;
        trading_sales_inv_number: string | null;
        trading_sales_inv_state: string | null;
        trading_sales_inv_amount: number;
        trading_sales_inv_residual: number;
      }>(sql`
        SELECT
          ido.id AS internal_do_id,
          ido.do_number,
          ido.status AS do_status,
          ido.stock_deducted,
          ido.scheduled_date,
          CASE WHEN ido.company_id = ${companyId} THEN so.order_number ELSE NULL END AS shi_so_number,
          CASE WHEN ido.owner_company_id = ${companyId} THEN so.order_number ELSE NULL END AS trading_so_number,
          so.trading_po_ref,
          cdo.surat_jalan_number AS customer_do_number,
          cdo.tracking_status AS customer_do_status,
          CASE WHEN shi_inv.company_id = ${companyId} THEN shi_inv.invoice_number ELSE NULL END AS shi_service_inv_number,
          CASE WHEN shi_inv.company_id = ${companyId} THEN shi_inv.state ELSE NULL END AS shi_service_inv_state,
          CASE WHEN shi_inv.company_id = ${companyId} THEN COALESCE(shi_inv.amount, 0) ELSE 0 END::bigint AS shi_service_inv_amount,
          CASE WHEN shi_inv.company_id = ${companyId} THEN COALESCE(shi_inv.residual_amount, 0) ELSE 0 END::bigint AS shi_service_inv_residual,
          CASE WHEN trd_inv.company_id = ${companyId} THEN trd_inv.invoice_number ELSE NULL END AS trading_sales_inv_number,
          CASE WHEN trd_inv.company_id = ${companyId} THEN trd_inv.state ELSE NULL END AS trading_sales_inv_state,
          CASE WHEN trd_inv.company_id = ${companyId} THEN COALESCE(trd_inv.amount, 0) ELSE 0 END::bigint AS trading_sales_inv_amount,
          CASE WHEN trd_inv.company_id = ${companyId} THEN COALESCE(trd_inv.residual_amount, 0) ELSE 0 END::bigint AS trading_sales_inv_residual
        FROM internal_warehouse_dos ido
        LEFT JOIN sales_orders so ON so.id = CASE WHEN ido.company_id = ${companyId} THEN ido.sales_order_id ELSE ido.trading_sales_order_id END
        LEFT JOIN LATERAL (
          SELECT surat_jalan_number, tracking_status
          FROM customer_delivery_orders
          WHERE internal_warehouse_do_id = ido.id AND company_id = ${companyId}
          ORDER BY id DESC LIMIT 1
        ) cdo ON true
        LEFT JOIN LATERAL (
          SELECT company_id, invoice_number, state, amount,
                 COALESCE(residual_amount, GREATEST(0, amount - COALESCE(amount_paid, 0))) AS residual_amount
          FROM invoices
          WHERE internal_warehouse_do_id = ido.id
            AND company_id = ${companyId}
            AND invoice_scope = 'shi_maklon_service'
            AND state <> 'cancelled'
          ORDER BY id DESC LIMIT 1
        ) shi_inv ON true
        LEFT JOIN LATERAL (
          SELECT company_id, invoice_number, state, amount,
                 COALESCE(residual_amount, GREATEST(0, amount - COALESCE(amount_paid, 0))) AS residual_amount
          FROM invoices
          WHERE internal_warehouse_do_id = ido.id
            AND company_id = ${companyId}
            AND invoice_scope = 'trading_customer_sales'
            AND state <> 'cancelled'
          ORDER BY id DESC LIMIT 1
        ) trd_inv ON true
        WHERE (ido.company_id = ${companyId} OR ido.owner_company_id = ${companyId})
          AND ido.scheduled_date >= ${dateFrom}
          AND ido.scheduled_date <= ${dateTo}
        ORDER BY ido.id DESC
        LIMIT 150
      `);

  return {
    companyId,
    dateFrom,
    dateTo,
    crossCompanyAuthorized: canSeeCounterparty,
    transactions: icRows.map((r) => ({
      id: num(r.id),
      icNumber: r.ic_number,
      sourceCompanyId: num(r.source_company_id),
      sourceCompanyCode: r.source_company_code,
      sourceDocType: r.source_doc_type,
      sourceDocNumber: r.source_doc_number,
      targetCompanyId: num(r.target_company_id),
      targetCompanyCode: r.target_company_code,
      targetDocType: r.target_doc_type,
      targetDocNumber: r.target_doc_number,
      amount: num(r.amount),
      taxAmount: num(r.tax_amount),
      status: r.status,
      createdAt: r.created_at,
    })),
    chainTraces: traceRows.map((r) => ({
      internalDoId: num(r.internal_do_id),
      doNumber: r.do_number,
      doStatus: r.do_status,
      stockDeducted: Boolean(r.stock_deducted),
      scheduledDate: r.scheduled_date,
      shiSoNumber: r.shi_so_number,
      tradingSoNumber: r.trading_so_number,
      tradingPoRef: r.trading_po_ref,
      customerDoNumber: r.customer_do_number,
      customerDoStatus: r.customer_do_status,
      shiServiceInvNumber: r.shi_service_inv_number,
      shiServiceInvState: r.shi_service_inv_state,
      shiServiceInvAmount: num(r.shi_service_inv_amount),
      shiServiceInvResidual: num(r.shi_service_inv_residual),
      tradingSalesInvNumber: r.trading_sales_inv_number,
      tradingSalesInvState: r.trading_sales_inv_state,
      tradingSalesInvAmount: num(r.trading_sales_inv_amount),
      tradingSalesInvResidual: num(r.trading_sales_inv_residual),
      counterpartyRedacted: !canSeeCounterparty,
    })),
  };
}

export interface IntegrityCheckItem {
  key: string;
  label: string;
  severity: 'ok' | 'warning' | 'error';
  issueCount: number;
  repairable: boolean;
  sampleRefs: string[];
  detail: string;
}

export async function runDataIntegrityCheck(
  _userId: number,
  ctx: Step8Context
) {
  assertStep8Ready(ctx);
  const companyId = ctx.companyId;
  const isTrading = ctx.companyRole === 'trading';

  // 1. Unjournaled posted/paid invoices
  const unjournaledInvs = await execRows<{ id: number; invoice_number: string }>(sql`
    SELECT id, invoice_number
    FROM invoices
    WHERE company_id = ${companyId}
      AND state IN ('posted', 'paid')
      AND amount > 0
      AND journal_entry_id IS NULL
    ORDER BY id DESC
    LIMIT 25
  `);

  // 2. Unjournaled posted payments
  const unjournaledPays = await execRows<{ id: number; payment_number: string }>(sql`
    SELECT id, payment_number
    FROM payments
    WHERE company_id = ${companyId}
      AND state = 'posted'
      AND amount > 0
      AND journal_entry_id IS NULL
    ORDER BY id DESC
    LIMIT 25
  `);

  // 3. Invoice residual mismatch
  const residualMismatches = await execRows<{ id: number; invoice_number: string }>(sql`
    SELECT id, invoice_number
    FROM invoices
    WHERE company_id = ${companyId}
      AND (
        residual_amount IS NULL
        OR (state IN ('paid', 'cancelled') AND residual_amount <> 0)
        OR (state = 'posted' AND residual_amount <> GREATEST(0, amount - COALESCE(amount_paid, 0)))
      )
    ORDER BY id DESC
    LIMIT 25
  `);

  // 4. Unbalanced posted journal entries
  const unbalancedJes = await execRows<{ id: number; entry_number: string }>(sql`
    SELECT je.id, je.entry_number
    FROM journal_entries je
    LEFT JOIN (
      SELECT journal_entry_id,
        COALESCE(SUM(debit), 0)::bigint AS sum_dr,
        COALESCE(SUM(credit), 0)::bigint AS sum_cr
      FROM journal_items
      WHERE company_id = ${companyId}
      GROUP BY journal_entry_id
    ) ji ON ji.journal_entry_id = je.id
    WHERE je.company_id = ${companyId}
      AND je.state = 'posted'
      AND (
        je.total_debit <> je.total_credit
        OR COALESCE(ji.sum_dr, 0) <> COALESCE(ji.sum_cr, 0)
        OR COALESCE(ji.sum_dr, 0) <> je.total_debit
      )
    ORDER BY je.id DESC
    LIMIT 25
  `);

  // 5. Sales Order delivered / invoiced sync check against validated Internal DOs & posted Invoices
  const soSyncMismatches = await execRows<{ id: number; order_number: string }>(sql`
    SELECT so.id, so.order_number
    FROM sales_orders so
    LEFT JOIN (
      SELECT sales_order_id,
        COALESCE(SUM(qty_delivered), 0)::numeric AS line_delivered,
        COALESCE(SUM(qty_invoiced), 0)::numeric AS line_invoiced
      FROM sales_order_lines
      WHERE line_type = 'product'
      GROUP BY sales_order_id
    ) sol ON sol.sales_order_id = so.id
    LEFT JOIN (
      SELECT COALESCE(CASE WHEN ${isTrading} THEN ido.trading_sales_order_id ELSE ido.sales_order_id END, ido.sales_order_id) AS so_id,
        COALESCE(SUM(CASE WHEN idl.qty_issued_actual > 0 THEN idl.qty_issued_actual ELSE idl.qty_planned END), 0)::numeric AS do_qty
      FROM internal_warehouse_dos ido
      JOIN internal_warehouse_do_lines idl ON idl.internal_do_id = ido.id
      WHERE ido.status = 'done' AND ido.stock_deducted = true
      GROUP BY 1
    ) dsum ON dsum.so_id = so.id
    LEFT JOIN (
      SELECT inv.sales_order_id AS so_id,
        COALESCE(SUM(il.qty), 0)::numeric AS inv_qty
      FROM invoices inv
      JOIN invoice_lines il ON il.invoice_id = inv.id
      WHERE inv.company_id = ${companyId}
        AND inv.move_type = 'out_invoice'
        AND inv.state IN ('posted', 'paid')
      GROUP BY inv.sales_order_id
    ) isum ON isum.so_id = so.id
    WHERE so.company_id = ${companyId}
      AND so.state <> 'cancelled'
      AND (
        (COALESCE(dsum.do_qty, 0) > 0 AND ABS(COALESCE(sol.line_delivered, 0) - COALESCE(dsum.do_qty, 0)) > 0.01)
        OR (COALESCE(isum.inv_qty, 0) > 0 AND ABS(COALESCE(sol.line_invoiced, 0) - COALESCE(isum.inv_qty, 0)) > 0.01)
      )
    ORDER BY so.id DESC
    LIMIT 25
  `);

  // 6. Stock lot anomalies
  const lotAnomalies = await execRows<{ id: number; lot_number: string }>(sql`
    SELECT id, lot_number
    FROM stock_lots
    WHERE (owner_company_id = ${companyId} OR physical_company_id = ${companyId} OR company_id = ${companyId})
      AND (
        qty_on_hand < 0
        OR qty_reserved < 0
        OR qty_reserved > qty_on_hand + 0.001
        OR (warehouse_location = 'WH-SHI/FG' AND owner_company_id IS NULL)
      )
    ORDER BY id DESC
    LIMIT 25
  `);

  // 7. 2-Layer Delivery Order rules (Customer DO stock_impact MUST be 'none', Internal DO done MUST have stock_deducted=true)
  const deliveryRuleIssues = await execRows<{ ref: string }>(sql`
    SELECT surat_jalan_number AS ref
    FROM customer_delivery_orders
    WHERE company_id = ${companyId} AND stock_impact <> 'none'
    UNION ALL
    SELECT do_number AS ref
    FROM internal_warehouse_dos
    WHERE (company_id = ${companyId} OR (${isTrading} AND owner_company_id = ${companyId}))
      AND status = 'done' AND stock_deducted = false
    LIMIT 25
  `);

  const checks: IntegrityCheckItem[] = [
    {
      key: 'unjournaled_invoices',
      label: 'Faktur / Bill Posted Belum Memiliki Jurnal',
      severity: unjournaledInvs.length > 0 ? 'warning' : 'ok',
      issueCount: unjournaledInvs.length,
      repairable: true,
      sampleRefs: unjournaledInvs.map((r) => r.invoice_number),
      detail:
        unjournaledInvs.length > 0
          ? `${unjournaledInvs.length} dokumen posted/paid belum terhubung ke Buku Besar.`
          : 'Semua faktur & tagihan posted sudah memiliki entri jurnal otomatis.',
    },
    {
      key: 'unjournaled_payments',
      label: 'Pembayaran Posted Belum Memiliki Jurnal',
      severity: unjournaledPays.length > 0 ? 'warning' : 'ok',
      issueCount: unjournaledPays.length,
      repairable: true,
      sampleRefs: unjournaledPays.map((r) => r.payment_number),
      detail:
        unjournaledPays.length > 0
          ? `${unjournaledPays.length} pembayaran posted belum memiliki jurnal Kas/Bank.`
          : 'Semua pembayaran posted sudah terjurnal di Kas/Bank.',
    },
    {
      key: 'invoice_residual_mismatch',
      label: 'Konsistensi Sisa Tagihan (Residual Amount)',
      severity: residualMismatches.length > 0 ? 'warning' : 'ok',
      issueCount: residualMismatches.length,
      repairable: true,
      sampleRefs: residualMismatches.map((r) => r.invoice_number),
      detail:
        residualMismatches.length > 0
          ? `${residualMismatches.length} faktur memiliki residual_amount tidak sinkron dengan amount - amount_paid.`
          : 'Seluruh sisa tagihan faktur konsisten dengan histori pembayaran.',
    },
    {
      key: 'unbalanced_journals',
      label: 'Keseimbangan Debit = Kredit Jurnal Posted',
      severity: unbalancedJes.length > 0 ? 'error' : 'ok',
      issueCount: unbalancedJes.length,
      repairable: false,
      sampleRefs: unbalancedJes.map((r) => r.entry_number),
      detail:
        unbalancedJes.length > 0
          ? `${unbalancedJes.length} entri jurnal tidak seimbang.`
          : 'Seluruh entri jurnal terposting seimbang sempurna (Debit = Kredit).',
    },
    {
      key: 'so_delivery_invoice_sync',
      label: 'Sinkronisasi Qty Delivered & Invoiced pada Sales Order',
      severity: soSyncMismatches.length > 0 ? 'warning' : 'ok',
      issueCount: soSyncMismatches.length,
      repairable: true,
      sampleRefs: soSyncMismatches.map((r) => r.order_number),
      detail:
        soSyncMismatches.length > 0
          ? `${soSyncMismatches.length} Sales Order belum sinkron dengan DO tervalidasi / faktur posted.`
          : 'Seluruh status pengiriman & penagihan Sales Order sinkron.',
    },
    {
      key: 'stock_lot_anomalies',
      label: 'Integritas Stok Lot & Kepemilikan FG',
      severity: lotAnomalies.length > 0 ? 'error' : 'ok',
      issueCount: lotAnomalies.length,
      repairable: false,
      sampleRefs: lotAnomalies.map((r) => r.lot_number),
      detail:
        lotAnomalies.length > 0
          ? `${lotAnomalies.length} lot memiliki anomali qty/reservasi atau pemilik FG kosong.`
          : 'Seluruh lot stok valid tanpa negatif atau kelebihan reservasi.',
    },
    {
      key: 'delivery_layer_integrity',
      label: 'Aturan Delivery 2-Layer (Potong Stok 1x di Internal DO)',
      severity: deliveryRuleIssues.length > 0 ? 'error' : 'ok',
      issueCount: deliveryRuleIssues.length,
      repairable: false,
      sampleRefs: deliveryRuleIssues.map((r) => r.ref),
      detail:
        deliveryRuleIssues.length > 0
          ? `${deliveryRuleIssues.length} dokumen DO melanggar aturan stock_impact/stock_deducted.`
          : 'Semua Customer DO menjaga stock_impact=none dan Internal DO done memotong stok 1x.',
    },
  ];

  return {
    companyId,
    checkedAt: new Date().toISOString(),
    overallStatus: checks.some((c) => c.severity === 'error')
      ? ('error' as const)
      : checks.some((c) => c.severity === 'warning')
        ? ('warning' as const)
        : ('ok' as const),
    totalIssues: checks.reduce((s, c) => s + c.issueCount, 0),
    repairableIssues: checks.filter((c) => c.repairable).reduce((s, c) => s + c.issueCount, 0),
    checks,
  };
}

export async function repairDataIntegrity(
  userId: number,
  ctx: Step8Context
) {
  assertStep8Ready(ctx);
  const companyId = ctx.companyId;
  const before = await runDataIntegrityCheck(userId, ctx);

  // 1. Non-destructive residual sync on invoices of active company
  const invFix = await db.execute(sql`
    UPDATE invoices
    SET residual_amount = CASE
      WHEN state IN ('paid', 'cancelled') THEN 0
      ELSE GREATEST(0, amount - COALESCE(amount_paid, 0))
    END
    WHERE company_id = ${companyId}
      AND (
        residual_amount IS NULL
        OR (state IN ('paid', 'cancelled') AND residual_amount <> 0)
        OR (state = 'posted' AND residual_amount <> GREATEST(0, amount - COALESCE(amount_paid, 0)))
      )
    RETURNING id
  `);
  const residualsRepaired = ((invFix as unknown as { rows?: Array<{ id: number }> }).rows ?? []).length;

  // 2. Non-destructive journal backfill for historical posted/paid docs
  const journalRes = await backfillMissingJournalsForCompany(userId, ctx);

  // 3. Recompute Sales Order delivered/invoiced sync for active company SOs
  const soMismatchCheck = before.checks.find((c) => c.key === 'so_delivery_invoice_sync');
  let sosResynced = 0;
  if (soMismatchCheck && soMismatchCheck.issueCount > 0) {
    const soList = await db
      .select({ id: salesOrders.id })
      .from(salesOrders)
      .where(and(eq(salesOrders.companyId, companyId), ne(salesOrders.state, 'cancelled')));
    await db.transaction(async (tx) => {
      for (const so of soList) {
        await recomputeSoDeliveredAndSyncStatus(tx, so.id);
        await recomputeSoInvoicedAndSyncStatus(tx, so.id);
        sosResynced += 1;
      }
    });
  }

  await writeAuditLog(db, {
    companyId,
    userId: ctx.actorUserId ?? userId,
    action: 'repair_data_integrity',
    entityType: 'system_integrity',
    entityId: companyId,
    summary: `Sinkronisasi integritas data non-destruktif company #${companyId}: residual=${residualsRepaired}, invJE=${journalRes.generatedInvoiceJournals}, payJE=${journalRes.generatedPaymentJournals}, soSync=${sosResynced}`,
  });

  const after = await runDataIntegrityCheck(userId, ctx);
  return {
    companyId,
    repaired: {
      residualsRepaired,
      generatedInvoiceJournals: journalRes.generatedInvoiceJournals,
      generatedPaymentJournals: journalRes.generatedPaymentJournals,
      sosResynced,
    },
    beforeTotalIssues: before.totalIssues,
    afterTotalIssues: after.totalIssues,
    report: after,
  };
}
