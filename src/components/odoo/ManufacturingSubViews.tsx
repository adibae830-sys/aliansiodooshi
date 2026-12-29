import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Cog,
  Factory,
  FlaskConical,
  Layers,
  PackageCheck,
  Plus,
  ShoppingCart,
  SquarePen,
  Warehouse,
  X,
} from 'lucide-react';
import {
  Bom,
  ErpWorkspace,
  ManufacturingOrder,
  Partner,
  Product,
  PreferenceLanguage,
  SalesOrder,
  Workcenter,
} from '../../types/erp';
import {
  formatDate,
  formatIDR,
  formatQty,
  getActiveFormattingConfig,
  getStateLabel,
  MO_MATERIAL_LABEL,
  MO_STAGE_LABEL,
} from '../../lib/format';
import { translate, useI18n } from '../../lib/i18n';
import { useErpActions } from '../../context/ErpActionsContext';
import { OdooAppKey } from './OdooAppSwitcher';
import {
  OdooMany2One,
  type LookupBomItem,
  type LookupPartnerItem,
} from './OdooMany2One';
import { OdooSearchBar, OdooSearchEmptyState } from './OdooSearchBar';
import { SkeletonCards, SkeletonTable } from '../ui/Skeleton';

export const MR_STAGE_ORDER = [
  { key: 'draft', label: 'Draft', fullLabel: 'Draft (PPIC)' },
  { key: 'material_check', label: 'Dikonfirmasi', fullLabel: 'Cek Bahan' },
  { key: 'weighing_mixing', label: 'Dalam Proses', fullLabel: 'Timbang & Ekstraksi' },
  { key: 'filling_packaging', label: 'Dalam Proses', fullLabel: 'Filling & Kemas' },
  { key: 'qc_passed', label: 'Lolos QC', fullLabel: 'Lolos QC' },
  { key: 'done', label: 'Selesai', fullLabel: 'Selesai' },
] as const;

export function getMoStatusPresentation(
  stage: string,
  language?: PreferenceLanguage
): {
  label: string;
  badgeClass: string;
} {
  const lang = language || getActiveFormattingConfig().language;
  switch (stage) {
    case 'draft':
      return {
        label: translate(lang, 'manufacturing.sub.stageDraft'),
        badgeClass:
          'bg-slate-100 text-slate-700 border border-slate-300',
      };
    case 'material_check':
      return {
        label: translate(lang, 'manufacturing.sub.stageConfirmed'),
        badgeClass:
          'bg-emerald-50 text-emerald-700 border border-emerald-200',
      };
    case 'weighing_mixing':
    case 'filling_packaging':
      return {
        label: translate(lang, 'manufacturing.sub.stageInProgress'),
        badgeClass:
          'bg-sky-50 text-sky-700 border border-sky-200',
      };
    case 'qc_passed':
      return {
        label: translate(lang, 'manufacturing.sub.stageQcPassed'),
        badgeClass:
          'bg-teal-50 text-teal-700 border border-teal-200',
      };
    case 'done':
      return {
        label: translate(lang, 'manufacturing.sub.stageDone'),
        badgeClass:
          'bg-emerald-100 text-emerald-800 border border-emerald-300',
      };
    case 'cancelled':
      return {
        label: translate(lang, 'manufacturing.sub.stageCancelled'),
        badgeClass:
          'bg-rose-50 text-rose-700 border border-rose-200',
      };
    default:
      return {
        label: getStateLabel(MO_STAGE_LABEL, stage, lang).label || stage,
        badgeClass: 'bg-slate-100 text-slate-700 border border-slate-200',
      };
  }
}

export function getMoComponentPresentation(
  materialStatus: string,
  language?: PreferenceLanguage
): {
  label: string;
  badgeClass: string;
  isReady: boolean;
} {
  const lang = language || getActiveFormattingConfig().language;
  if (materialStatus === 'ready' || materialStatus === 'issued_to_production') {
    return {
      label: translate(lang, 'manufacturing.sub.compAvailable'),
      badgeClass: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
      isReady: true,
    };
  }
  if (materialStatus === 'picked_waiting_production') {
    return {
      label: translate(lang, 'manufacturing.sub.compReadyProd'),
      badgeClass: 'bg-teal-50 text-teal-700 border border-teal-200',
      isReady: true,
    };
  }
  if (materialStatus === 'waiting_picking') {
    return {
      label: translate(lang, 'manufacturing.sub.compPickQueue'),
      badgeClass: 'bg-sky-50 text-sky-700 border border-sky-200',
      isReady: true,
    };
  }
  if (materialStatus === 'waiting_client_material') {
    return {
      label: translate(lang, 'manufacturing.sub.compShortClient'),
      badgeClass: 'bg-amber-50 text-amber-800 border border-amber-200',
      isReady: false,
    };
  }
  if (
    materialStatus === 'waiting_pr' ||
    materialStatus === 'waiting_po' ||
    materialStatus === 'waiting_both'
  ) {
    return {
      label: translate(lang, 'manufacturing.sub.compShort'),
      badgeClass: 'bg-amber-50 text-amber-800 border border-amber-200',
      isReady: false,
    };
  }
  return {
    label: getStateLabel(MO_MATERIAL_LABEL, materialStatus, lang).label || materialStatus,
    badgeClass: 'bg-slate-100 text-slate-700 border border-slate-200',
    isReady: false,
  };
}

export function formatRelativeScheduleLabel(
  isoDate?: string | null,
  todayIso?: string,
  language?: PreferenceLanguage
): string {
  if (!isoDate) return '-';
  const lang = language || getActiveFormattingConfig().language;
  const clean = isoDate.slice(0, 10);
  const baseStr = todayIso || new Date().toISOString().slice(0, 10);
  const target = new Date(`${clean}T00:00:00`);
  const base = new Date(`${baseStr}T00:00:00`);
  if (Number.isNaN(target.getTime()) || Number.isNaN(base.getTime())) {
    return formatDate(clean);
  }
  const diffDays = Math.round((target.getTime() - base.getTime()) / 86400000);
  if (diffDays === 0) return translate(lang, 'manufacturing.sub.relToday');
  if (diffDays === 1) return translate(lang, 'manufacturing.sub.relTomorrow');
  if (diffDays === -1) return translate(lang, 'manufacturing.sub.relYesterday');
  if (diffDays > 1 && diffDays <= 14) {
    return translate(lang, 'manufacturing.sub.relInDays', { n: diffDays });
  }
  if (diffDays < -1 && diffDays >= -7) {
    return translate(lang, 'manufacturing.sub.relDaysAgo', { n: Math.abs(diffDays) });
  }
  return formatDate(clean);
}

export function deriveMoNextActivity(
  mo: ManufacturingOrder,
  data: ErpWorkspace,
  language?: PreferenceLanguage
): string {
  const lang = language || getActiveFormattingConfig().language;
  if (mo.stage === 'cancelled') return translate(lang, 'manufacturing.sub.actCancelled');
  if (mo.stage === 'done') {
    const pendingFgHandover = (data.fgReceiptTransfers || []).some(
      (f) => f.moId === mo.id && f.status === 'pending_warehouse'
    );
    return pendingFgHandover
      ? translate(lang, 'manufacturing.sub.actHandoverFg')
      : translate(lang, 'manufacturing.sub.actDoneReadyFg');
  }

  const moves = data.moMaterialMoves.filter((mv) => mv.moId === mo.id);
  const pickings = (data.componentPickingRequests || []).filter(
    (p) => p.moId === mo.id && p.status !== 'cancelled'
  );
  const prs = (data.purchaseRequests || []).filter((pr) => pr.sourceMoId === mo.id);
  const fgTransfers = (data.fgReceiptTransfers || []).filter((f) => f.moId === mo.id);

  if (mo.stage === 'draft') {
    return translate(lang, 'manufacturing.sub.actConfirmPpic');
  }
  if (mo.stage === 'material_check') {
    const hasShortage = moves.some(
      (m) =>
        m.status === 'shortage_pr' ||
        m.status === 'shortage_po' ||
        m.status === 'shortage_client'
    );
    if (hasShortage) {
      return prs.length > 0
        ? translate(lang, 'manufacturing.sub.actWaitPr')
        : translate(lang, 'manufacturing.sub.actWaitClientPo');
    }
    const awaitingWarehouse = pickings.some(
      (p) => p.status === 'waiting_warehouse' || p.status === 'partially_picked'
    );
    if (awaitingWarehouse) return translate(lang, 'manufacturing.sub.actPrepWarehouse');
    const pickedReady = pickings.some((p) => p.status === 'picked_by_warehouse');
    if (pickedReady) return translate(lang, 'manufacturing.sub.actReceiveProd');
    if (pickings.length === 0 && moves.length > 0) {
      return translate(lang, 'manufacturing.sub.actCreatePicking');
    }
    return translate(lang, 'manufacturing.sub.actWeighMix');
  }
  if (mo.stage === 'weighing_mixing') {
    return translate(lang, 'manufacturing.sub.actQcMixing');
  }
  if (mo.stage === 'filling_packaging') {
    return translate(lang, 'manufacturing.sub.actFillValidate');
  }
  if (mo.stage === 'qc_passed') {
    const pendingFg = fgTransfers.some((f) => f.status !== 'received');
    return pendingFg
      ? translate(lang, 'manufacturing.sub.actReceiveFg')
      : translate(lang, 'manufacturing.sub.actCloseBatch');
  }
  return translate(lang, 'manufacturing.sub.actCheckProgress');
}

export function formatMoSource(
  mo: ManufacturingOrder,
  soMap: Map<number, SalesOrder>,
  partnerMap: Map<number, Partner>,
  data: ErpWorkspace
): string {
  const so = mo.salesOrderId ? soMap.get(mo.salesOrderId) : null;
  if (so?.tradingPoRef) return so.tradingPoRef;
  if (so?.orderNumber) return so.orderNumber;
  const linkedPo = data.purchaseOrders.find((p) => p.sourceMoId === mo.id);
  if (linkedPo?.poNumber) return linkedPo.poNumber;
  const client = partnerMap.get(mo.clientId);
  return client?.name || mo.batchLotNumber || '-';
}

/* ============================================================================
   CALENDAR VIEW
   ============================================================================ */
export function ManufacturingCalendarView({
  mos,
  productMap,
  partnerMap,
  soMap,
  data,
  todayIso,
  isLoading = false,
  onOpenMo,
}: {
  mos: ManufacturingOrder[];
  productMap: Map<number, Product>;
  partnerMap: Map<number, Partner>;
  soMap: Map<number, SalesOrder>;
  data: ErpWorkspace;
  todayIso: string;
  isLoading?: boolean;
  onOpenMo: (mo: ManufacturingOrder) => void;
}) {
  const { t, language } = useI18n();
  const NO_SCHEDULE_KEY = '__NO_SCHEDULE__';
  const groupedByDate = useMemo(() => {
    const map = new Map<string, ManufacturingOrder[]>();
    const sorted = [...mos].sort((a, b) =>
      (a.scheduledDate || '').localeCompare(b.scheduledDate || '')
    );
    sorted.forEach((mo) => {
      const key = mo.scheduledDate || NO_SCHEDULE_KEY;
      const arr = map.get(key) || [];
      arr.push(mo);
      map.set(key, arr);
    });
    return Array.from(map.entries());
  }, [mos]);

  if (isLoading) {
    return <SkeletonCards count={6} columnsClassName="grid-cols-1 md:grid-cols-2 lg:grid-cols-3" />;
  }

  if (mos.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-10 text-center text-xs text-slate-500">
        {t('manufacturing.sub.calEmpty')}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {groupedByDate.map(([dateKey, items]) => {
        const isOverdue =
          dateKey !== NO_SCHEDULE_KEY &&
          dateKey < todayIso &&
          items.some((m) => m.stage !== 'done' && m.stage !== 'cancelled');
        const rel =
          dateKey === NO_SCHEDULE_KEY
            ? t('manufacturing.sub.noSchedule')
            : formatRelativeScheduleLabel(dateKey, todayIso, language);
        return (
          <div
            key={dateKey}
            className="bg-white border border-slate-200 rounded-lg overflow-hidden"
          >
            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                <Calendar className="w-3.5 h-3.5 text-[#2E7D32]" />
                <span>{rel}</span>
                {dateKey !== NO_SCHEDULE_KEY && (
                  <span className="font-mono text-[11px] font-normal text-slate-500">
                    ({formatDate(dateKey)})
                  </span>
                )}
                {isOverdue && (
                  <span className="px-2 py-0.5 rounded bg-rose-50 border border-rose-200 text-rose-700 text-[10px] font-semibold">
                    {t('manufacturing.sub.overdueBadge')}
                  </span>
                )}
              </div>
              <span className="text-[11px] font-mono text-slate-500">
                {t('manufacturing.sub.batchCount', { n: items.length })}
              </span>
            </div>
            <div className="divide-y divide-slate-100">
              {items.map((mo) => {
                const prod = productMap.get(mo.productId);
                const comp = getMoComponentPresentation(mo.materialStatus, language);
                const st = getMoStatusPresentation(mo.stage, language);
                const src = formatMoSource(mo, soMap, partnerMap, data);
                return (
                  <button
                    key={mo.id}
                    type="button"
                    onClick={() => onOpenMo(mo)}
                    className="w-full text-left px-4 py-3 hover:bg-slate-50 flex flex-wrap items-center justify-between gap-3 transition-colors text-xs"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-semibold text-slate-900">
                          {mo.moNumber}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="font-medium text-slate-800 truncate">
                          {prod?.sku ? `${prod.sku} • ` : ''}
                          {prod?.name || t('manufacturing.sub.productFallback', { id: mo.productId })}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-2">
                        <span>
                          {t('manufacturing.sub.activityLabel')}{' '}
                          {deriveMoNextActivity(mo, data, language)}
                        </span>
                        <span>·</span>
                        <span>
                          {t('manufacturing.sub.sourceLabel')} {src}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`px-2 py-0.5 rounded text-[11px] font-medium ${comp.badgeClass}`}>
                        {comp.label}
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-slate-800 min-w-[70px] text-right">
                        {formatQty(mo.qtyToProduce)} {prod?.uom}
                      </span>
                      <span className={`px-2 py-0.5 rounded text-[11px] font-semibold ${st.badgeClass}`}>
                        {st.label}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ============================================================================
   PIVOT VIEW (Produk × Tahap Produksi)
   ============================================================================ */
export function ManufacturingPivotView({
  mos,
  productMap,
}: {
  mos: ManufacturingOrder[];
  productMap: Map<number, Product>;
}) {
  const { t } = useI18n();
  const stageCols = useMemo(
    () => [
      { key: 'draft', label: t('manufacturing.sub.stageDraft') },
      { key: 'material_check', label: t('manufacturing.sub.stageConfirmed') },
      { key: 'weighing_mixing', label: t('manufacturing.sub.stageWeighing') },
      { key: 'filling_packaging', label: t('manufacturing.sub.stageFilling') },
      { key: 'qc_passed', label: t('manufacturing.sub.stageQcPassed') },
      { key: 'done', label: t('manufacturing.sub.stageDone') },
    ],
    [t]
  );

  const { rows, colTotals, grandQty, grandCount } = useMemo(() => {
    const byProd = new Map<
      number,
      {
        productId: number;
        name: string;
        uom: string;
        cells: Record<string, { count: number; qty: number }>;
        totalQty: number;
        totalCount: number;
      }
    >();
    const cTotals: Record<string, { count: number; qty: number }> = {};
    stageCols.forEach((s) => {
      cTotals[s.key] = { count: 0, qty: 0 };
    });

    let gQty = 0;
    let gCount = 0;

    mos.forEach((mo) => {
      const prod = productMap.get(mo.productId);
      const existing = byProd.get(mo.productId) || {
        productId: mo.productId,
        name: prod
          ? `${prod.sku} • ${prod.name}`
          : t('manufacturing.sub.productFallback', { id: mo.productId }),
        uom: prod?.uom || 'Unit',
        cells: {},
        totalQty: 0,
        totalCount: 0,
      };
      const qty = Number(mo.qtyToProduce || 0);
      const cell = existing.cells[mo.stage] || { count: 0, qty: 0 };
      cell.count += 1;
      cell.qty += qty;
      existing.cells[mo.stage] = cell;
      existing.totalQty += qty;
      existing.totalCount += 1;
      byProd.set(mo.productId, existing);

      if (cTotals[mo.stage]) {
        cTotals[mo.stage].count += 1;
        cTotals[mo.stage].qty += qty;
      }
      gQty += qty;
      gCount += 1;
    });

    return {
      rows: Array.from(byProd.values()).sort((a, b) => b.totalQty - a.totalQty),
      colTotals: cTotals,
      grandQty: gQty,
      grandCount: gCount,
    };
  }, [mos, productMap, stageCols, t]);

  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
        <div className="text-xs font-semibold text-slate-800">
          {t('manufacturing.sub.pivotTitle')}
        </div>
        <span className="text-[11px] font-mono text-slate-500">
          {t('manufacturing.sub.pivotSummary', { products: rows.length, batches: grandCount })}
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
              <th className="py-2.5 px-4">{t('manufacturing.bom.product')}</th>
              {stageCols.map((sc) => (
                <th key={sc.key} className="py-2.5 px-3 text-right">
                  {sc.label}
                </th>
              ))}
              <th className="py-2.5 px-4 text-right">{t('common.total')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-8 text-center text-slate-500">
                  {t('manufacturing.sub.pivotEmpty')}
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.productId} className="hover:bg-slate-50">
                  <td className="py-2.5 px-4 font-medium text-slate-900">
                    {r.name}{' '}
                    <span className="text-[11px] text-slate-400 font-normal">({r.uom})</span>
                  </td>
                  {stageCols.map((sc) => {
                    const cell = r.cells[sc.key];
                    return (
                      <td
                        key={sc.key}
                        className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700"
                      >
                        {cell ? (
                          <div>
                            <div className="font-semibold text-slate-900">
                              {formatQty(cell.qty)}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {cell.count} MO
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-300">-</span>
                        )}
                      </td>
                    );
                  })}
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-[#2E7D32]">
                    {formatQty(r.totalQty)}
                    <div className="text-[10px] font-normal text-slate-500">
                      {r.totalCount} MO
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
          {rows.length > 0 && (
            <tfoot>
              <tr className="bg-slate-50 border-t border-slate-200 font-mono text-xs font-semibold text-slate-800">
                <td className="py-2.5 px-4 font-sans">{t('manufacturing.sub.grandTotal')}</td>
                {stageCols.map((sc) => (
                  <td key={sc.key} className="py-2.5 px-3 text-right tabular-nums">
                    {colTotals[sc.key]?.qty ? formatQty(colTotals[sc.key].qty) : '-'}
                  </td>
                ))}
                <td className="py-2.5 px-4 text-right tabular-nums text-[#2E7D32]">
                  {formatQty(grandQty)}
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}

/* ============================================================================
   GRAPH VIEW
   ============================================================================ */
export function ManufacturingGraphView({
  mos,
  productMap,
  isLoading = false,
}: {
  mos: ManufacturingOrder[];
  productMap: Map<number, Product>;
  isLoading?: boolean;
}) {
  const { t } = useI18n();
  const stageStats = useMemo(() => {
    const groups = [
      { key: 'draft', label: t('manufacturing.sub.stageDraftFull'), color: '#64748b' },
      { key: 'material_check', label: t('manufacturing.sub.stageConfirmedCheckMat'), color: '#10b981' },
      { key: 'weighing_mixing', label: t('manufacturing.sub.stageWeighing'), color: '#0ea5e9' },
      { key: 'filling_packaging', label: t('manufacturing.sub.stageFilling'), color: '#0284c7' },
      { key: 'qc_passed', label: t('manufacturing.sub.stageQcPassed'), color: '#14b8a6' },
      { key: 'done', label: t('manufacturing.sub.stageDone'), color: '#16a34a' },
    ];
    return groups.map((g) => {
      const items = mos.filter((m) => m.stage === g.key);
      const qty = items.reduce((s, m) => s + Number(m.qtyToProduce || 0), 0);
      return { ...g, count: items.length, qty };
    });
  }, [mos, t]);

  const maxQty = Math.max(1, ...stageStats.map((s) => s.qty));
  const readyCount = mos.filter(
    (m) =>
      m.materialStatus === 'ready' ||
      m.materialStatus === 'waiting_picking' ||
      m.materialStatus === 'picked_waiting_production' ||
      m.materialStatus === 'issued_to_production'
  ).length;
  const shortageCount = mos.length - readyCount;

  const topProducts = useMemo(() => {
    const map = new Map<number, { name: string; qty: number; count: number }>();
    mos.forEach((m) => {
      const p = productMap.get(m.productId);
      const curr = map.get(m.productId) || {
        name: p?.name || t('manufacturing.sub.productFallback', { id: m.productId }),
        qty: 0,
        count: 0,
      };
      curr.qty += Number(m.qtyToProduce || 0);
      curr.count += 1;
      map.set(m.productId, curr);
    });
    return Array.from(map.values())
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 6);
  }, [mos, productMap, t]);

  const maxProdQty = Math.max(1, ...topProducts.map((p) => p.qty));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-slate-900">
            {t('manufacturing.sub.graphStageTitle')}
          </h3>
          <span className="text-[11px] font-mono text-slate-500">
            {t('manufacturing.sub.graphBatchCount', { n: mos.length })}
          </span>
        </div>
        <div className="space-y-3">
          {stageStats.map((s) => {
            const pct = Math.round((s.qty / maxQty) * 100);
            return (
              <div key={s.key} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-700 font-medium">{s.label}</span>
                  <span className="font-mono tabular-nums text-slate-900 font-semibold">
                    {formatQty(s.qty)} ({s.count} MO)
                  </span>
                </div>
                <div className="h-2.5 w-full rounded bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded transition-all"
                    style={{ width: `${Math.max(s.qty > 0 ? 4 : 0, pct)}%`, backgroundColor: s.color }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-slate-900">
            {t('manufacturing.sub.graphTopProductsTitle')}
          </h3>
          <div className="flex items-center gap-2 text-[11px]">
            <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium">
              {t('manufacturing.sub.graphMatReady', { n: readyCount })}
            </span>
            <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 font-medium">
              {t('manufacturing.sub.graphMatShort', { n: shortageCount })}
            </span>
          </div>
        </div>
        <div className="space-y-3">
          {isLoading ? (
            <SkeletonTable rows={4} cols={2} />
          ) : topProducts.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">
              {t('manufacturing.sub.graphNoProducts')}
            </div>
          ) : (
            topProducts.map((tp) => {
              const pct = Math.round((tp.qty / maxProdQty) * 100);
              return (
                <div key={tp.name} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-700 font-medium truncate pr-2">{tp.name}</span>
                    <span className="font-mono tabular-nums text-slate-900 font-semibold shrink-0">
                      {formatQty(tp.qty)} ({tp.count} MO)
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded bg-[#2E7D32] transition-all"
                      style={{ width: `${Math.max(4, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   ACTIVITY VIEW
   ============================================================================ */
export function ManufacturingActivityView({
  mos,
  productMap,
  partnerMap,
  soMap,
  data,
  todayIso,
  isLoading = false,
  onOpenMo,
}: {
  mos: ManufacturingOrder[];
  productMap: Map<number, Product>;
  partnerMap: Map<number, Partner>;
  soMap: Map<number, SalesOrder>;
  data: ErpWorkspace;
  todayIso: string;
  isLoading?: boolean;
  onOpenMo: (mo: ManufacturingOrder) => void;
}) {
  const { t, language } = useI18n();
  const activeQueue = useMemo(() => {
    return [...mos].sort((a, b) => {
      const aDone = a.stage === 'done' || a.stage === 'cancelled' ? 1 : 0;
      const bDone = b.stage === 'done' || b.stage === 'cancelled' ? 1 : 0;
      if (aDone !== bDone) return aDone - bDone;
      return (a.scheduledDate || '').localeCompare(b.scheduledDate || '');
    });
  }, [mos]);

  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
          <Clock className="w-3.5 h-3.5 text-[#2E7D32]" />
          <span>{t('manufacturing.sub.activityQueueTitle')}</span>
        </div>
        <span className="text-[11px] font-mono text-slate-500">
          {t('manufacturing.sub.itemCount', { n: activeQueue.length })}
        </span>
      </div>
      <div className="divide-y divide-slate-100">
        {isLoading ? (
          <div className="p-4">
            <SkeletonTable rows={5} cols={4} />
          </div>
        ) : activeQueue.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            {t('manufacturing.sub.activityEmpty')}
          </div>
        ) : (
          activeQueue.map((mo) => {
            const prod = productMap.get(mo.productId);
            const st = getMoStatusPresentation(mo.stage, language);
            const comp = getMoComponentPresentation(mo.materialStatus, language);
            const isOverdue =
              mo.stage !== 'done' &&
              mo.stage !== 'cancelled' &&
              mo.scheduledDate < todayIso;
            return (
              <div
                key={mo.id}
                onClick={() => onOpenMo(mo)}
                className="px-4 py-3 hover:bg-slate-50 cursor-pointer flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <div
                    className={`mt-0.5 w-7 h-7 rounded flex items-center justify-center shrink-0 ${
                      mo.stage === 'done'
                        ? 'bg-emerald-50 text-emerald-700'
                        : isOverdue
                          ? 'bg-rose-50 text-rose-700'
                          : 'bg-sky-50 text-sky-700'
                    }`}
                  >
                    {mo.stage === 'done' ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : isOverdue ? (
                      <AlertTriangle className="w-4 h-4" />
                    ) : (
                      <Clock className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-semibold text-slate-900">
                        {mo.moNumber}
                      </span>
                      <span className="text-slate-600 font-medium">
                        {deriveMoNextActivity(mo, data, language)}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {prod?.sku ? `${prod.sku} • ` : ''}
                      {prod?.name} · {t('manufacturing.sub.scheduleLabel')}{' '}
                      {formatRelativeScheduleLabel(mo.scheduledDate, todayIso, language)} ·{' '}
                      {t('manufacturing.sub.sourceLabel')}{' '}
                      {formatMoSource(mo, soMap, partnerMap, data)}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className={`px-2 py-0.5 rounded text-[11px] font-medium ${comp.badgeClass}`}>
                    {comp.label}
                  </span>
                  <span className={`px-2 py-0.5 rounded text-[11px] font-semibold ${st.badgeClass}`}>
                    {st.label}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

/* ============================================================================
   PLANNING SUBMENU VIEW (Perencanaan PPIC)
   ============================================================================ */
export function ManufacturingPlanningView({
  data,
  productMap,
  partnerMap,
  soMap,
  todayIso,
  onOpenMo,
}: {
  data: ErpWorkspace;
  productMap: Map<number, Product>;
  partnerMap: Map<number, Partner>;
  soMap: Map<number, SalesOrder>;
  todayIso: string;
  onOpenMo: (mo: ManufacturingOrder) => void;
}) {
  const { t } = useI18n();
  const activeMos = data.manufacturingOrders.filter(
    (m) => m.stage !== 'done' && m.stage !== 'cancelled'
  );
  const draftMos = activeMos.filter((m) => m.stage === 'draft');
  const waitingMaterial = activeMos.filter((m) => m.materialStatus !== 'ready');
  const overdueMos = activeMos.filter((m) => m.scheduledDate && m.scheduledDate < todayIso);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-[11px] text-slate-500">{t('manufacturing.sub.planActiveBatches')}</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {activeMos.length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-[11px] text-slate-500">{t('manufacturing.sub.planPendingPpic')}</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-sky-700">
            {draftMos.length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-[11px] text-slate-500">{t('manufacturing.sub.planWaitingMat')}</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-amber-700">
            {waitingMaterial.length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-[11px] text-slate-500">{t('manufacturing.sub.planOverdue')}</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-rose-700">
            {overdueMos.length}
          </div>
        </div>
      </div>

      <ManufacturingCalendarView
        mos={activeMos}
        productMap={productMap}
        partnerMap={partnerMap}
        soMap={soMap}
        data={data}
        todayIso={todayIso}
        onOpenMo={onOpenMo}
      />
    </div>
  );
}

/* ============================================================================
   CONFIG SUBMENU VIEW (Konfigurasi Workcenter & Produksi)
   ============================================================================ */
export function ManufacturingConfigView({
  data,
  busyId,
  isLoading = false,
  onCreateWorkcenter,
  onUpdateWorkcenter,
  onSwitchSubMenu,
  onJumpToApp,
}: {
  data: ErpWorkspace;
  busyId?: string | null;
  isLoading?: boolean;
  onCreateWorkcenter?: (payload: {
    code: string;
    name: string;
    capacityPerHour?: number;
    costPerHour?: number;
    workingState?: 'normal' | 'blocked' | 'done';
    standard?: string | null;
    isActive?: boolean;
  }) => Promise<void>;
  onUpdateWorkcenter?: (
    workcenterId: number,
    payload: {
      code?: string;
      name?: string;
      capacityPerHour?: number;
      costPerHour?: number;
      workingState?: 'normal' | 'blocked' | 'done';
      standard?: string | null;
      isActive?: boolean;
    }
  ) => Promise<void>;
  onSwitchSubMenu?: (sub: 'operations' | 'planning' | 'bom' | 'products' | 'reporting' | 'config') => void;
  onJumpToApp: (app: OdooAppKey) => void;
}) {
  const { t } = useI18n();
  const activeBoms = data.boms.filter((b) => b.isActive !== false && b.versionStatus !== 'archived');
  const isTradingCompany = data.activeCompany?.companyRole === 'trading';
  const accentColor = data.appSettings?.accentColor || '#2E7D32';

  const [wcSearch, setWcSearch] = useState('');
  const wcQuery = wcSearch.trim().toLowerCase();

  const wcRows = useMemo(
    () =>
      [...(data.workcenters || [])].sort(
        (a, b) => a.code.localeCompare(b.code) || a.id - b.id
      ),
    [data.workcenters]
  );

  const filteredWcRows = useMemo(() => {
    if (!wcQuery) return wcRows;
    return wcRows.filter((wc) => {
      const stateText =
        wc.isActive === false
          ? 'nonaktif'
          : wc.workingState === 'blocked'
            ? 'diblokir blocked'
            : wc.workingState === 'done'
              ? 'selesai done'
              : 'normal aktif';
      const hay = `${wc.code} ${wc.name} ${wc.standard || ''} ${stateText}`.toLowerCase();
      return hay.includes(wcQuery);
    });
  }, [wcRows, wcQuery]);

  const [formOpen, setFormOpen] = useState(false);
  const [editingWcId, setEditingWcId] = useState<number | null>(null);
  const [wcCode, setWcCode] = useState('');
  const [wcName, setWcName] = useState('');
  const [wcCapacity, setWcCapacity] = useState<number>(100);
  const [wcCost, setWcCost] = useState<number>(150000);
  const [wcState, setWcState] = useState<'normal' | 'blocked' | 'done'>('normal');
  const [wcStandard, setWcStandard] = useState('CPOBAB');
  const [wcActive, setWcActive] = useState(true);

  const openCreateForm = () => {
    setEditingWcId(null);
    setWcCode('');
    setWcName('');
    setWcCapacity(100);
    setWcCost(150000);
    setWcState('normal');
    setWcStandard('CPOBAB');
    setWcActive(true);
    setFormOpen(true);
  };

  const openEditForm = (wc: Workcenter) => {
    setEditingWcId(wc.id);
    setWcCode(wc.code);
    setWcName(wc.name);
    setWcCapacity(Number(wc.capacityPerHour || 0));
    setWcCost(Number(wc.costPerHour || 0));
    setWcState(
      wc.workingState === 'blocked' || wc.workingState === 'done'
        ? wc.workingState
        : 'normal'
    );
    setWcStandard(wc.standard || '');
    setWcActive(wc.isActive !== false);
    setFormOpen(true);
  };

  const handleSaveWorkcenter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wcCode.trim() || !wcName.trim()) return;
    if (editingWcId && onUpdateWorkcenter) {
      await onUpdateWorkcenter(editingWcId, {
        code: wcCode.trim().toUpperCase(),
        name: wcName.trim(),
        capacityPerHour: wcCapacity,
        costPerHour: wcCost,
        workingState: wcState,
        standard: wcStandard.trim() || null,
        isActive: wcActive,
      });
      setFormOpen(false);
      setEditingWcId(null);
    } else if (!editingWcId && onCreateWorkcenter) {
      await onCreateWorkcenter({
        code: wcCode.trim().toUpperCase(),
        name: wcName.trim(),
        capacityPerHour: wcCapacity,
        costPerHour: wcCost,
        workingState: wcState,
        standard: wcStandard.trim() || null,
        isActive: wcActive,
      });
      setFormOpen(false);
    }
  };

  const stateBadge = (state: string, isActive: boolean) => {
    if (!isActive) {
      return {
        label: t('manufacturing.sub.wcStateInactive'),
        cls: 'bg-slate-100 border-slate-200 text-slate-600',
      };
    }
    if (state === 'blocked') {
      return {
        label: t('manufacturing.sub.wcStateBlocked'),
        cls: 'bg-rose-50 border-rose-200 text-rose-700',
      };
    }
    if (state === 'done') {
      return {
        label: t('manufacturing.sub.wcStateDone'),
        cls: 'bg-sky-50 border-sky-200 text-sky-700',
      };
    }
    return {
      label: t('manufacturing.sub.wcStateNormal'),
      cls: 'bg-emerald-50 border-emerald-200 text-emerald-700',
    };
  };

  return (
    <div className="space-y-4 w-full min-w-0">
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Factory className="w-4 h-4 text-[#2E7D32]" />
              <span>{t('manufacturing.sub.wcTitle', { n: wcRows.length })}</span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {t('manufacturing.sub.wcSubtitle')}
            </p>
          </div>
          {!isTradingCompany && onCreateWorkcenter && (
            <button
              type="button"
              onClick={formOpen && editingWcId === null ? () => setFormOpen(false) : openCreateForm}
              style={{ backgroundColor: accentColor }}
              className="px-3.5 py-1.5 rounded text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 hover:opacity-95"
            >
              {formOpen && editingWcId === null ? (
                <>
                  <X className="w-3.5 h-3.5" />
                  <span>{t('manufacturing.sub.wcCloseForm')}</span>
                </>
              ) : (
                <>
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t('manufacturing.sub.wcAddBtn')}</span>
                </>
              )}
            </button>
          )}
        </div>

        <OdooSearchBar
          search={wcSearch}
          onSearchChange={setWcSearch}
          accentColor={accentColor}
          placeholder={t('manufacturing.sub.wcSearchPlaceholder')}
          showFilters={false}
          showGroupBy={false}
          showFavorites={false}
          maxWidthClass="max-w-md"
          className="w-full sm:max-w-md"
        />

        {formOpen && !isTradingCompany && (
          <form
            onSubmit={handleSaveWorkcenter}
            className="border border-slate-200 rounded-lg p-4 bg-slate-50/70 space-y-3 text-xs"
          >
            <div className="font-semibold text-slate-900">
              {editingWcId
                ? t('manufacturing.sub.wcFormEditTitle', { code: wcCode })
                : t('manufacturing.sub.wcFormAddTitle')}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">
                  {t('manufacturing.sub.wcCodeLabel')}
                </label>
                <input
                  type="text"
                  required
                  value={wcCode}
                  onChange={(e) => setWcCode(e.target.value)}
                  placeholder="WC-MIX-03"
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white font-mono text-slate-900 uppercase"
                />
              </div>
              <div className="lg:col-span-2">
                <label className="block text-[11px] text-slate-600 mb-1">
                  {t('manufacturing.sub.wcNameLabel')}
                </label>
                <input
                  type="text"
                  required
                  value={wcName}
                  onChange={(e) => setWcName(e.target.value)}
                  placeholder={t('manufacturing.sub.wcNamePlaceholder')}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white text-slate-900"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">
                  {t('manufacturing.sub.wcStandardLabel')}
                </label>
                <input
                  type="text"
                  value={wcStandard}
                  onChange={(e) => setWcStandard(e.target.value)}
                  placeholder={t('manufacturing.sub.wcStandardPlaceholder')}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white text-slate-900"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">
                  {t('manufacturing.sub.wcCapPerHour')}
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={wcCapacity}
                  onChange={(e) => setWcCapacity(Number(e.target.value))}
                  className="no-spinner w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white font-mono text-right text-slate-900"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">
                  {t('manufacturing.sub.wcCostPerHour')}
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={wcCost}
                  onChange={(e) => setWcCost(Number(e.target.value))}
                  className="no-spinner w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white font-mono text-right text-slate-900"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">
                  {t('manufacturing.sub.wcOpStatus')}
                </label>
                <select
                  value={wcState}
                  onChange={(e) => setWcState(e.target.value as 'normal' | 'blocked' | 'done')}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white text-slate-900"
                >
                  <option value="normal">{t('manufacturing.sub.wcOptNormal')}</option>
                  <option value="blocked">{t('manufacturing.sub.wcOptBlocked')}</option>
                  <option value="done">{t('manufacturing.sub.wcOptDone')}</option>
                </select>
              </div>
              <div className="flex items-end pb-1">
                <label className="inline-flex items-center gap-2 text-slate-700 font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={wcActive}
                    onChange={(e) => setWcActive(e.target.checked)}
                    className="w-4 h-4 accent-[#2E7D32]"
                  />
                  <span>{t('manufacturing.sub.wcActiveToggle')}</span>
                </label>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setFormOpen(false);
                  setEditingWcId(null);
                }}
                className="px-3 py-1.5 rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 font-semibold"
              >
                {t('common.cancel')}
              </button>
              <button
                type="submit"
                disabled={
                  busyId === 'create-workcenter' ||
                  (editingWcId !== null && busyId === `update-wc-${editingWcId}`)
                }
                style={{ backgroundColor: accentColor }}
                className="px-4 py-1.5 rounded text-white font-semibold hover:opacity-95 disabled:opacity-60"
              >
                {editingWcId
                  ? t('manufacturing.sub.wcSaveChanges')
                  : t('manufacturing.sub.wcSaveNew')}
              </button>
            </div>
          </form>
        )}

        {isLoading ? (
          <SkeletonCards count={3} columnsClassName="grid-cols-1 md:grid-cols-3" />
        ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {filteredWcRows.map((wc) => {
            const activeWoCount = (data.moWorkorders || []).filter(
              (w) =>
                w.workcenterId === wc.id &&
                (w.state === 'progress' || w.state === 'ready')
            ).length;
            const badge = stateBadge(wc.workingState, wc.isActive !== false);
            return (
              <div
                key={wc.id}
                className="bg-white border border-slate-200 rounded-lg p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold text-[#2E7D32] bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                    {wc.code}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${badge.cls}`}
                    >
                      {badge.label}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-slate-500">
                      {t('manufacturing.sub.wcActiveWos', { n: activeWoCount })}
                    </span>
                  </div>
                </div>
                <div className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                  <Factory className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span>{wc.name}</span>
                </div>
                <div className="text-[11px] text-slate-600 space-y-0.5 font-mono tabular-nums">
                  <div>
                    {t('manufacturing.sub.wcCardCapCost', {
                      cap: formatQty(wc.capacityPerHour),
                      cost: formatIDR(Number(wc.costPerHour || 0)),
                    })}
                  </div>
                  <div className="font-sans text-slate-500">
                    {t('manufacturing.sub.wcCardStandard')}{' '}
                    {wc.standard || t('manufacturing.sub.wcDefaultStandard')}
                  </div>
                </div>
                {!isTradingCompany && onUpdateWorkcenter && (
                  <div className="pt-1 border-t border-slate-100 flex items-center justify-end gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() => openEditForm(wc)}
                      className="px-2 py-1 rounded border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium inline-flex items-center gap-1"
                    >
                      <SquarePen className="w-3 h-3" />
                      <span>{t('common.edit')}</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === `update-wc-${wc.id}`}
                      onClick={() =>
                        onUpdateWorkcenter(wc.id, {
                          workingState: wc.workingState === 'blocked' ? 'normal' : 'blocked',
                        })
                      }
                      className={`px-2 py-1 rounded border font-medium whitespace-nowrap shrink-0 ${
                        wc.workingState === 'blocked'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                          : 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                      }`}
                    >
                      {wc.workingState === 'blocked'
                        ? t('manufacturing.sub.wcUnblock')
                        : t('manufacturing.sub.wcBlock')}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
          {filteredWcRows.length === 0 && (
            <div className="col-span-full border border-dashed border-slate-200 rounded-lg">
              <OdooSearchEmptyState
                hasActiveFilter={Boolean(wcQuery)}
                title={
                  wcQuery
                    ? t('manufacturing.sub.wcEmptySearch')
                    : t('manufacturing.sub.wcEmptyAll')
                }
                onReset={() => setWcSearch('')}
                resetLabel={t('manufacturing.sub.resetSearch')}
              />
            </div>
          )}
        </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
              <Warehouse className="w-4 h-4 text-[#017E84]" />
              <span>{t('manufacturing.sub.cfgWarehousesTitle', { n: data.warehouses?.length || 0 })}</span>
            </div>
            <button
              type="button"
              onClick={() => onJumpToApp('inventory')}
              className="text-[11px] font-semibold text-[#017E84] hover:underline"
            >
              {t('manufacturing.sub.cfgManageInventory')}
            </button>
          </div>
          <div className="divide-y divide-slate-100 text-xs">
            {(data.warehouseLocations || []).slice(0, 6).map((loc) => (
              <div key={loc.id} className="py-2 flex items-center justify-between">
                <div>
                  <span className="font-mono font-semibold text-slate-900">{loc.code}</span>
                  <span className="text-slate-500 ml-2">{loc.name}</span>
                </div>
                <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-medium">
                  {loc.locationType}
                </span>
              </div>
            ))}
            {(data.warehouseLocations || []).length === 0 && (
              <div className="py-4 text-slate-500">
                {t('manufacturing.sub.cfgDefaultLocations')}
              </div>
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
              <FlaskConical className="w-4 h-4 text-[#2E7D32]" />
              <span>{t('manufacturing.sub.cfgBomMasterTitle')}</span>
            </div>
            <Cog className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            {t('manufacturing.sub.cfgBomSummaryPre')} <strong>{activeBoms.length}</strong>{' '}
            {t('manufacturing.sub.cfgBomSummaryMid1')} <strong>{data.boms.length}</strong>{' '}
            {t('manufacturing.sub.cfgBomSummaryMid2')} <strong>{data.products.length}</strong>{' '}
            {t('manufacturing.sub.cfgBomSummaryPost')}
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            {onSwitchSubMenu && (
              <>
                <button
                  type="button"
                  onClick={() => onSwitchSubMenu('bom')}
                  className="px-3 py-1.5 rounded bg-[#2E7D32] hover:bg-[#236327] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>{t('manufacturing.sub.cfgManageBom')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSwitchSubMenu('products')}
                  className="px-3 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <PackageCheck className="w-3.5 h-3.5" />
                  <span>{t('manufacturing.sub.cfgManageProducts')}</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => onJumpToApp('shopfloor')}
              className="px-3 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <ShoppingCart className="w-3.5 h-3.5" />
              <span>{t('manufacturing.sub.cfgOpenShopFloor')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   NEW MANUFACTURING ORDER MODAL
   ============================================================================ */
export function NewManufacturingOrderModal({
  open,
  data,
  productMap,
  onClose,
  onOpenNewBom,
}: {
  open: boolean;
  data: ErpWorkspace;
  productMap: Map<number, Product>;
  onClose: () => void;
  onOpenNewBom: () => void;
}) {
  const actions = useErpActions();
  const { t } = useI18n();
  const activeBoms = useMemo(
    () => data.boms.filter((b) => b.isActive !== false && b.versionStatus !== 'archived'),
    [data.boms]
  );
  const selectableBoms: Bom[] = activeBoms.length > 0 ? activeBoms : data.boms;
  const clients = useMemo(
    () =>
      data.partners.filter(
        (p) => p.partnerType === 'client' || p.partnerType === 'both'
      ),
    [data.partners]
  );
  const partnerList = clients.length > 0 ? clients : data.partners;

  const [bomId, setBomId] = useState<number>(selectableBoms[0]?.id || 0);
  const [clientId, setClientId] = useState<number>(partnerList[0]?.id || 0);
  const [qty, setQty] = useState<number>(1000);
  const [scheduledDate, setScheduledDate] = useState<string>(
    new Date().toISOString().slice(0, 10)
  );
  const [notes, setNotes] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const selectedBom =
    selectableBoms.find((b) => b.id === bomId) || selectableBoms[0] || null;
  const selectedProd = selectedBom ? productMap.get(selectedBom.productId) : null;

  const handleSubmit = async () => {
    if (!actions?.createManufacturingOrder || !selectedBom || !clientId) return;
    setSubmitting(true);
    try {
      await actions.createManufacturingOrder({
        clientId,
        productId: selectedBom.productId,
        bomId: selectedBom.id,
        qtyOrdered: Math.max(1, qty),
        unitPrice:
          selectedProd?.salePrice || selectedBom.maklonFeePerUnit || 10000,
        dpPercent: data.appSettings?.defaultDpPercent ?? 50,
        commitmentDate: scheduledDate,
        notes: notes.trim() || undefined,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-lg shadow-2xl w-full max-w-md p-5 space-y-4 text-xs">
        <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
          <h3 className="text-sm font-semibold text-slate-900">
            {t('manufacturing.sub.newMoTitle')}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-0.5 rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {selectableBoms.length === 0 ? (
          <div className="space-y-3">
            <p className="text-slate-600 leading-relaxed">
              {t('manufacturing.sub.newMoNoBomDesc')}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 rounded border border-slate-300 text-slate-700 hover:bg-slate-50"
              >
                {t('common.close')}
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenNewBom();
                }}
                className="px-3.5 py-1.5 rounded bg-[#2E7D32] hover:bg-[#236327] text-white font-semibold inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t('manufacturing.sub.newMoCreateBomBtn')}</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="space-y-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  {t('manufacturing.sub.newMoBomLabel')}
                </label>
                <div className="px-2.5 py-0.5 border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800">
                  <OdooMany2One<LookupBomItem>
                    entity="boms"
                    source="manufacturing"
                    value={selectedBom?.id || null}
                    selectedLabel={
                      selectedBom
                        ? (() => {
                            const p = productMap.get(selectedBom.productId);
                            return `[${selectedBom.code}] ${p?.sku ? `${p.sku} • ` : ''}${p?.name || t('manufacturing.sub.productFallback', { id: selectedBom.productId })}`;
                          })()
                        : ''
                    }
                    placeholder={t('manufacturing.sub.newMoBomLabel')}
                    modalTitle={t('manufacturing.sub.newMoBomLabel')}
                    getLabel={(b) =>
                      `[${b.code}] ${b.productSku ? `${b.productSku} • ` : ''}${b.productName}`
                    }
                    getSublabel={(b) => `${b.version || 'v1.0'} · ${b.uom}`}
                    onChange={(nextId) => setBomId(nextId || 0)}
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  {t('manufacturing.sub.newMoClientLabel')}
                </label>
                <div className="px-2.5 py-0.5 border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800">
                  <OdooMany2One<LookupPartnerItem>
                    entity="partners"
                    source="manufacturing"
                    value={clientId || null}
                    selectedLabel={
                      partnerList.find((p) => p.id === clientId)?.name || ''
                    }
                    placeholder={t('manufacturing.sub.newMoClientLabel')}
                    modalTitle={t('manufacturing.sub.newMoClientLabel')}
                    getLabel={(p) => p.name}
                    getSublabel={(p) => p.city || p.email || undefined}
                    onChange={(nextId) => setClientId(nextId || 0)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    {t('manufacturing.sub.newMoQtyLabel', { uom: selectedProd?.uom || 'Unit' })}
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={qty}
                    onWheel={(e) => e.currentTarget.blur()}
                    onChange={(e) => setQty(Math.max(1, Number(e.target.value)))}
                    className="no-spinner w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    {t('manufacturing.sub.newMoStartDate')}
                  </label>
                  <input
                    type="date"
                    value={scheduledDate}
                    onChange={(e) => setScheduledDate(e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  {t('manufacturing.sub.newMoNotes')}
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={t('manufacturing.sub.newMoNotesPlaceholder')}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-2.5 border-t border-slate-200">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenNewBom();
                }}
                className="text-[#017E84] hover:underline font-medium"
              >
                {t('manufacturing.sub.newMoAddBomLink')}
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3 py-1.5 text-slate-600 hover:bg-slate-100 rounded"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="button"
                  disabled={submitting || !selectedBom || !clientId}
                  onClick={handleSubmit}
                  className="px-4 py-1.5 bg-[#2E7D32] hover:bg-[#236327] text-white font-semibold rounded disabled:opacity-50"
                >
                  {submitting
                    ? t('manufacturing.sub.newMoCreating')
                    : t('manufacturing.sub.newMoSubmit')}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
