import { sql } from 'drizzle-orm';
import { db } from './index.ts';
import { timeAsync } from '../server/perfTiming.ts';

export type OverviewTrendDays = 7 | 30;

export type OverviewChipKey =
  | 'gr'
  | 'qc'
  | 'pickup'
  | 'pick'
  | 'fg'
  | 'return'
  | 'waiting'
  | 'active'
  | 'batch'
  | 'client_mat';

export interface OverviewTrendPoint {
  date: string; // YYYY-MM-DD
  value: number;
}

export interface InventoryOverviewTrendChipResult {
  available: boolean;
  points: OverviewTrendPoint[];
  reason?: 'missing_timestamps';
}

export interface InventoryOverviewTrendsResponse {
  days: OverviewTrendDays;
  asOf: string;
  chips: Record<OverviewChipKey, InventoryOverviewTrendChipResult>;
}

const VALID_DAYS = new Set<number>([7, 30]);

export function parseOverviewTrendDays(raw: unknown): OverviewTrendDays | null {
  if (raw === undefined || raw === null || raw === '') return 7;
  const str = String(raw).trim();
  if (!/^\d+$/.test(str)) return null;
  const num = Number(str);
  return VALID_DAYS.has(num) ? (num as OverviewTrendDays) : null;
}

/**
 * Single aggregated PostgreSQL query returning end-of-day open counts for every
 * inventory overview chip whose source table has reliable enter & exit timestamps
 * (see docs/overview-trend-audit.md).
 *
 * Chips without complete lifecycle timestamps (`gr`, `pickup`, `waiting`, `active`,
 * `client_mat`) are explicitly marked `{ available: false, points: [] }` rather than
 * fabricated.
 */
export async function getInventoryOverviewTrends(params: {
  workspaceUserId: number;
  companyIds: number[];
  days: OverviewTrendDays;
}): Promise<InventoryOverviewTrendsResponse> {
  const days = params.days;
  const safeIds = Array.from(
    new Set(
      (params.companyIds || []).filter((id) => Number.isInteger(id) && id > 0)
    )
  );
  const unavailable: InventoryOverviewTrendChipResult = {
    available: false,
    points: [],
    reason: 'missing_timestamps',
  };

  if (safeIds.length === 0) {
    const asOf = new Date().toISOString().slice(0, 10);
    return {
      days,
      asOf,
      chips: {
        gr: { ...unavailable },
        qc: { available: true, points: [] },
        pickup: { ...unavailable },
        pick: { available: true, points: [] },
        fg: { available: true, points: [] },
        return: { available: true, points: [] },
        waiting: { ...unavailable },
        active: { ...unavailable },
        batch: { available: true, points: [] },
        client_mat: { ...unavailable },
      },
    };
  }

  const scopeList = sql.join(
    safeIds.map((id) => sql`${id}::int`),
    sql`, `
  );
  const offsetDays = days - 1;
  const wsUserId = params.workspaceUserId;

  const queryResult = await timeAsync('overview_trends', () =>
    db.execute(sql`
      WITH days AS (
        SELECT generate_series(
          CURRENT_DATE - (${offsetDays}::int * INTERVAL '1 day'),
          CURRENT_DATE,
          INTERVAL '1 day'
        )::date AS day
      )
      SELECT
        d.day::text AS date,
        (
          SELECT COUNT(*)::int
          FROM qc_inspections qc
          WHERE (qc.company_id IN (${scopeList}) OR qc.owner_company_id IN (${scopeList}))
            AND qc.qc_stage = 'incoming'
            AND qc.workflow_status IN ('finalized', 'stock_validated')
            AND qc.inspected_at IS NOT NULL
            AND qc.inspected_at < d.day + INTERVAL '1 day'
            AND (
              qc.workflow_status = 'finalized'
              OR qc.stock_validated_at IS NULL
              OR qc.stock_validated_at >= d.day + INTERVAL '1 day'
            )
        ) AS qc_count,
        (
          SELECT COUNT(*)::int
          FROM component_picking_requests cpr
          WHERE (cpr.company_id IN (${scopeList}) OR cpr.owner_company_id IN (${scopeList}))
            AND cpr.status <> 'cancelled'
            AND cpr.created_at < d.day + INTERVAL '1 day'
            AND (
              cpr.status IN ('waiting_warehouse', 'partially_picked')
              OR (
                cpr.status IN ('picked_by_warehouse', 'received_by_production', 'done')
                AND (cpr.picked_at IS NULL OR cpr.picked_at >= d.day + INTERVAL '1 day')
              )
            )
        ) AS pick_count,
        (
          SELECT COUNT(*)::int
          FROM fg_receipt_transfers fgt
          WHERE (fgt.company_id IN (${scopeList}) OR fgt.owner_company_id IN (${scopeList}))
            AND fgt.created_at < d.day + INTERVAL '1 day'
            AND (
              fgt.status = 'pending_warehouse'
              OR fgt.received_at IS NULL
              OR fgt.received_at >= d.day + INTERVAL '1 day'
            )
        ) AS fg_count,
        (
          SELECT COUNT(*)::int
          FROM material_returns mr
          WHERE (mr.company_id IN (${scopeList}) OR mr.owner_company_id IN (${scopeList}))
            AND mr.status <> 'cancelled'
            AND COALESCE(mr.requested_at, mr.created_at) < d.day + INTERVAL '1 day'
            AND (
              mr.status = 'requested'
              OR (
                mr.status = 'received_by_warehouse'
                AND (mr.received_at IS NULL OR mr.received_at >= d.day + INTERVAL '1 day')
              )
            )
        ) AS return_count,
        (
          SELECT COUNT(*)::int
          FROM manufacturing_orders mo
          WHERE mo.user_id = ${wsUserId}::int
            AND (mo.company_id IN (${scopeList}) OR mo.owner_company_id IN (${scopeList}))
            AND mo.stage <> 'cancelled'
            AND mo.created_at < d.day + INTERVAL '1 day'
            AND (
              mo.stage <> 'done'
              OR COALESCE(mo.completed_at, mo.validated_at) IS NULL
              OR COALESCE(mo.completed_at, mo.validated_at) >= d.day + INTERVAL '1 day'
            )
        ) AS batch_count
      FROM days d
      ORDER BY d.day ASC
    `)
  );

  const rows = (queryResult.rows || []) as Array<{
    date: string;
    qc_count: number | string;
    pick_count: number | string;
    fg_count: number | string;
    return_count: number | string;
    batch_count: number | string;
  }>;

  const qcPoints: OverviewTrendPoint[] = [];
  const pickPoints: OverviewTrendPoint[] = [];
  const fgPoints: OverviewTrendPoint[] = [];
  const returnPoints: OverviewTrendPoint[] = [];
  const batchPoints: OverviewTrendPoint[] = [];

  for (const row of rows) {
    const date = String(row.date).slice(0, 10);
    qcPoints.push({ date, value: Number(row.qc_count || 0) });
    pickPoints.push({ date, value: Number(row.pick_count || 0) });
    fgPoints.push({ date, value: Number(row.fg_count || 0) });
    returnPoints.push({ date, value: Number(row.return_count || 0) });
    batchPoints.push({ date, value: Number(row.batch_count || 0) });
  }

  const asOf = rows.length > 0 ? String(rows[rows.length - 1].date).slice(0, 10) : new Date().toISOString().slice(0, 10);

  return {
    days,
    asOf,
    chips: {
      gr: { ...unavailable },
      qc: { available: true, points: qcPoints },
      pickup: { ...unavailable },
      pick: { available: true, points: pickPoints },
      fg: { available: true, points: fgPoints },
      return: { available: true, points: returnPoints },
      waiting: { ...unavailable },
      active: { ...unavailable },
      batch: { available: true, points: batchPoints },
      client_mat: { ...unavailable },
    },
  };
}
