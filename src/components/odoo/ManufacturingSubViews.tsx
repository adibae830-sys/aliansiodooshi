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
  SalesOrder,
  Workcenter,
} from '../../types/erp';
import { formatDate, formatIDR, formatQty, MO_MATERIAL_LABEL, MO_STAGE_LABEL } from '../../lib/format';
import { useErpActions } from '../../context/ErpActionsContext';
import { OdooAppKey } from './OdooAppSwitcher';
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

export function getMoStatusPresentation(stage: string): {
  label: string;
  badgeClass: string;
} {
  switch (stage) {
    case 'draft':
      return {
        label: 'Draft',
        badgeClass:
          'bg-slate-100 text-slate-700 border border-slate-300',
      };
    case 'material_check':
      return {
        label: 'Dikonfirmasi',
        badgeClass:
          'bg-emerald-50 text-emerald-700 border border-emerald-200',
      };
    case 'weighing_mixing':
    case 'filling_packaging':
      return {
        label: 'Dalam Proses',
        badgeClass:
          'bg-sky-50 text-sky-700 border border-sky-200',
      };
    case 'qc_passed':
      return {
        label: 'Lolos QC',
        badgeClass:
          'bg-teal-50 text-teal-700 border border-teal-200',
      };
    case 'done':
      return {
        label: 'Selesai',
        badgeClass:
          'bg-emerald-100 text-emerald-800 border border-emerald-300',
      };
    case 'cancelled':
      return {
        label: 'Dibatalkan',
        badgeClass:
          'bg-rose-50 text-rose-700 border border-rose-200',
      };
    default:
      return {
        label: MO_STAGE_LABEL[stage]?.label || stage,
        badgeClass: 'bg-slate-100 text-slate-700 border border-slate-200',
      };
  }
}

export function getMoComponentPresentation(materialStatus: string): {
  label: string;
  badgeClass: string;
  isReady: boolean;
} {
  if (materialStatus === 'ready' || materialStatus === 'issued_to_production') {
    return {
      label: 'Tersedia',
      badgeClass: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
      isReady: true,
    };
  }
  if (materialStatus === 'picked_waiting_production') {
    return {
      label: 'Siap Produksi',
      badgeClass: 'bg-teal-50 text-teal-700 border border-teal-200',
      isReady: true,
    };
  }
  if (materialStatus === 'waiting_picking') {
    return {
      label: 'Antrean Picking',
      badgeClass: 'bg-sky-50 text-sky-700 border border-sky-200',
      isReady: true,
    };
  }
  if (materialStatus === 'waiting_client_material') {
    return {
      label: 'Kurang Bahan Klien',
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
      label: 'Kurang Bahan',
      badgeClass: 'bg-amber-50 text-amber-800 border border-amber-200',
      isReady: false,
    };
  }
  return {
    label: MO_MATERIAL_LABEL[materialStatus]?.label || materialStatus,
    badgeClass: 'bg-slate-100 text-slate-700 border border-slate-200',
    isReady: false,
  };
}

export function formatRelativeScheduleLabel(isoDate?: string | null, todayIso?: string): string {
  if (!isoDate) return '-';
  const clean = isoDate.slice(0, 10);
  const baseStr = todayIso || new Date().toISOString().slice(0, 10);
  const target = new Date(`${clean}T00:00:00`);
  const base = new Date(`${baseStr}T00:00:00`);
  if (Number.isNaN(target.getTime()) || Number.isNaN(base.getTime())) {
    return formatDate(clean);
  }
  const diffDays = Math.round((target.getTime() - base.getTime()) / 86400000);
  if (diffDays === 0) return 'Hari ini, 08:00';
  if (diffDays === 1) return 'Besok, 08:00';
  if (diffDays === -1) return 'Kemarin';
  if (diffDays > 1 && diffDays <= 14) return `Dalam ${diffDays} hari`;
  if (diffDays < -1 && diffDays >= -7) return `${Math.abs(diffDays)} hari lalu`;
  return formatDate(clean);
}

export function deriveMoNextActivity(mo: ManufacturingOrder, data: ErpWorkspace): string {
  if (mo.stage === 'cancelled') return 'Dibatalkan';
  if (mo.stage === 'done') {
    const pendingFgHandover = (data.fgReceiptTransfers || []).some(
      (f) => f.moId === mo.id && f.status === 'pending_warehouse'
    );
    return pendingFgHandover ? 'Serah Terima FG ke Gudang' : 'Selesai / Siap Kirim FG';
  }

  const moves = data.moMaterialMoves.filter((mv) => mv.moId === mo.id);
  const pickings = (data.componentPickingRequests || []).filter(
    (p) => p.moId === mo.id && p.status !== 'cancelled'
  );
  const prs = (data.purchaseRequests || []).filter((pr) => pr.sourceMoId === mo.id);
  const fgTransfers = (data.fgReceiptTransfers || []).filter((f) => f.moId === mo.id);

  if (mo.stage === 'draft') {
    return 'Konfirmasi Jadwal PPIC';
  }
  if (mo.stage === 'material_check') {
    const hasShortage = moves.some(
      (m) =>
        m.status === 'shortage_pr' ||
        m.status === 'shortage_po' ||
        m.status === 'shortage_client'
    );
    if (hasShortage) {
      return prs.length > 0 ? 'Tunggu Ekstrak / PR Bahan' : 'Tunggu Bahan Klien / PO';
    }
    const awaitingWarehouse = pickings.some(
      (p) => p.status === 'waiting_warehouse' || p.status === 'partially_picked'
    );
    if (awaitingWarehouse) return 'Persiapan Bahan Gudang';
    const pickedReady = pickings.some((p) => p.status === 'picked_by_warehouse');
    if (pickedReady) return 'Terima Bahan di Produksi';
    if (pickings.length === 0 && moves.length > 0) return 'Buat Picking Komponen';
    return 'Timbang & Ekstraksi';
  }
  if (mo.stage === 'weighing_mixing') {
    return 'Cek QC CPOBAB / Mixing';
  }
  if (mo.stage === 'filling_packaging') {
    return 'Filling & Validasi Output';
  }
  if (mo.stage === 'qc_passed') {
    const pendingFg = fgTransfers.some((f) => f.status !== 'received');
    return pendingFg ? 'Terima FG di Gudang' : 'Validasi Tutup Batch';
  }
  return 'Cek Progres Batch';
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
  const groupedByDate = useMemo(() => {
    const map = new Map<string, ManufacturingOrder[]>();
    const sorted = [...mos].sort((a, b) =>
      (a.scheduledDate || '').localeCompare(b.scheduledDate || '')
    );
    sorted.forEach((mo) => {
      const key = mo.scheduledDate || 'Tanpa Jadwal';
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
        Tidak ada Manufacturing Order pada filter aktif untuk ditampilkan di kalender.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {groupedByDate.map(([dateKey, items]) => {
        const isOverdue =
          dateKey !== 'Tanpa Jadwal' &&
          dateKey < todayIso &&
          items.some((m) => m.stage !== 'done' && m.stage !== 'cancelled');
        const rel =
          dateKey === 'Tanpa Jadwal'
            ? dateKey
            : formatRelativeScheduleLabel(dateKey, todayIso);
        return (
          <div
            key={dateKey}
            className="bg-white border border-slate-200 rounded-lg overflow-hidden"
          >
            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
                <Calendar className="w-3.5 h-3.5 text-[#2E7D32]" />
                <span>{rel}</span>
                {dateKey !== 'Tanpa Jadwal' && (
                  <span className="font-mono text-[11px] font-normal text-slate-500">
                    ({formatDate(dateKey)})
                  </span>
                )}
                {isOverdue && (
                  <span className="px-2 py-0.5 rounded bg-rose-50 border border-rose-200 text-rose-700 text-[10px] font-semibold">
                    Melewati Jadwal
                  </span>
                )}
              </div>
              <span className="text-[11px] font-mono text-slate-500">
                {items.length} batch
              </span>
            </div>
            <div className="divide-y divide-slate-100">
              {items.map((mo) => {
                const prod = productMap.get(mo.productId);
                const comp = getMoComponentPresentation(mo.materialStatus);
                const st = getMoStatusPresentation(mo.stage);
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
                          {prod?.name || `Produk #${mo.productId}`}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-2">
                        <span>Aktivitas: {deriveMoNextActivity(mo, data)}</span>
                        <span>·</span>
                        <span>Sumber: {src}</span>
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
  const stageCols = [
    { key: 'draft', label: 'Draft' },
    { key: 'material_check', label: 'Dikonfirmasi' },
    { key: 'weighing_mixing', label: 'Timbang & Ekstraksi' },
    { key: 'filling_packaging', label: 'Filling & Kemas' },
    { key: 'qc_passed', label: 'Lolos QC' },
    { key: 'done', label: 'Selesai' },
  ];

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
        name: prod ? `${prod.sku} • ${prod.name}` : `Produk #${mo.productId}`,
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
  }, [mos, productMap]);

  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
        <div className="text-xs font-semibold text-slate-800">
          Pivot Kuantitas Produksi (Produk × Tahap)
        </div>
        <span className="text-[11px] font-mono text-slate-500">
          {rows.length} produk · {grandCount} batch
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
              <th className="py-2.5 px-4">Produk</th>
              {stageCols.map((sc) => (
                <th key={sc.key} className="py-2.5 px-3 text-right">
                  {sc.label}
                </th>
              ))}
              <th className="py-2.5 px-4 text-right">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-8 text-center text-slate-500">
                  Belum ada data produksi untuk dianalisis pada filter aktif.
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
                <td className="py-2.5 px-4 font-sans">Total Keseluruhan</td>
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
  const stageStats = useMemo(() => {
    const groups = [
      { key: 'draft', label: 'Draft (PPIC)', color: '#64748b' },
      { key: 'material_check', label: 'Dikonfirmasi / Cek Bahan', color: '#10b981' },
      { key: 'weighing_mixing', label: 'Timbang & Ekstraksi', color: '#0ea5e9' },
      { key: 'filling_packaging', label: 'Filling & Kemas', color: '#0284c7' },
      { key: 'qc_passed', label: 'Lolos QC', color: '#14b8a6' },
      { key: 'done', label: 'Selesai', color: '#16a34a' },
    ];
    return groups.map((g) => {
      const items = mos.filter((m) => m.stage === g.key);
      const qty = items.reduce((s, m) => s + Number(m.qtyToProduce || 0), 0);
      return { ...g, count: items.length, qty };
    });
  }, [mos]);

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
        name: p?.name || `Produk #${m.productId}`,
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
  }, [mos, productMap]);

  const maxProdQty = Math.max(1, ...topProducts.map((p) => p.qty));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-slate-900">
            Distribusi Kuantitas per Tahap Produksi
          </h3>
          <span className="text-[11px] font-mono text-slate-500">
            {mos.length} Batch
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
            Produk Volume Terbesar &amp; Kesiapan Bahan
          </h3>
          <div className="flex items-center gap-2 text-[11px]">
            <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium">
              Bahan Siap: {readyCount}
            </span>
            <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 font-medium">
              Kurang Bahan: {shortageCount}
            </span>
          </div>
        </div>
        <div className="space-y-3">
          {isLoading ? (
            <SkeletonTable rows={4} cols={2} />
          ) : topProducts.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">
              Tidak ada data produk untuk ditampilkan.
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
          <span>Antrean Aktivitas Produksi &amp; Tindak Lanjut</span>
        </div>
        <span className="text-[11px] font-mono text-slate-500">
          {activeQueue.length} item
        </span>
      </div>
      <div className="divide-y divide-slate-100">
        {isLoading ? (
          <div className="p-4">
            <SkeletonTable rows={5} cols={4} />
          </div>
        ) : activeQueue.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Tidak ada aktivitas produksi pada filter aktif.
          </div>
        ) : (
          activeQueue.map((mo) => {
            const prod = productMap.get(mo.productId);
            const st = getMoStatusPresentation(mo.stage);
            const comp = getMoComponentPresentation(mo.materialStatus);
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
                        {deriveMoNextActivity(mo, data)}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {prod?.sku ? `${prod.sku} • ` : ''}
                      {prod?.name} · Jadwal: {formatRelativeScheduleLabel(mo.scheduledDate, todayIso)} · Sumber:{' '}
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
          <div className="text-[11px] text-slate-500">Batch Aktif Terjadwal</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {activeMos.length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-[11px] text-slate-500">Menunggu Konfirmasi PPIC (Draft)</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-sky-700">
            {draftMos.length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-[11px] text-slate-500">Kurang Bahan / Menunggu PR</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-amber-700">
            {waitingMaterial.length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-[11px] text-slate-500">Melewati Target Jadwal</div>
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
        label: 'Nonaktif',
        cls: 'bg-slate-100 border-slate-200 text-slate-600',
      };
    }
    if (state === 'blocked') {
      return {
        label: 'Diblokir',
        cls: 'bg-rose-50 border-rose-200 text-rose-700',
      };
    }
    if (state === 'done') {
      return {
        label: 'Selesai',
        cls: 'bg-sky-50 border-sky-200 text-sky-700',
      };
    }
    return {
      label: 'Normal',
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
              <span>Konfigurasi Workcenter Produksi ({wcRows.length})</span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Master stasiun kerja, kapasitas per jam, tarif biaya/jam, dan status kesiapan CPOBAB untuk routing BoM &amp; Work Order.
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
                  <span>Tutup Form</span>
                </>
              ) : (
                <>
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Workcenter</span>
                </>
              )}
            </button>
          )}
        </div>

        <OdooSearchBar
          search={wcSearch}
          onSearchChange={setWcSearch}
          accentColor={accentColor}
          placeholder="Cari workcenter, kode, standar, status..."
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
              {editingWcId ? `Edit Workcenter (${wcCode})` : 'Tambah Workcenter Baru'}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">Kode Workcenter</label>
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
                <label className="block text-[11px] text-slate-600 mb-1">Nama Workcenter</label>
                <input
                  type="text"
                  required
                  value={wcName}
                  onChange={(e) => setWcName(e.target.value)}
                  placeholder="Ruang Mixing & Granulasi"
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white text-slate-900"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">Standar / Catatan</label>
                <input
                  type="text"
                  value={wcStandard}
                  onChange={(e) => setWcStandard(e.target.value)}
                  placeholder="CPOBAB Ruang Kelas E"
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white text-slate-900"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-1">Kapasitas / Jam</label>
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
                <label className="block text-[11px] text-slate-600 mb-1">Biaya / Jam (Rp)</label>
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
                <label className="block text-[11px] text-slate-600 mb-1">Status Operasional</label>
                <select
                  value={wcState}
                  onChange={(e) => setWcState(e.target.value as 'normal' | 'blocked' | 'done')}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white text-slate-900"
                >
                  <option value="normal">Normal (Siap Operasi)</option>
                  <option value="blocked">Diblokir (Maintenance/Kendala)</option>
                  <option value="done">Selesai</option>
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
                  <span>Workcenter Aktif</span>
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
                Batal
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
                {editingWcId ? 'Simpan Perubahan' : 'Simpan Workcenter'}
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
                      {activeWoCount} WO aktif
                    </span>
                  </div>
                </div>
                <div className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                  <Factory className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span>{wc.name}</span>
                </div>
                <div className="text-[11px] text-slate-600 space-y-0.5 font-mono tabular-nums">
                  <div>
                    Kapasitas: {formatQty(wc.capacityPerHour)} / jam · Biaya:{' '}
                    {formatIDR(Number(wc.costPerHour || 0))} / jam
                  </div>
                  <div className="font-sans text-slate-500">
                    Standar: {wc.standard || 'Standar Produksi CPOBAB'}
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
                      <span>Edit</span>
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
                      {wc.workingState === 'blocked' ? 'Buka Blokir' : 'Blokir'}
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
                    ? 'Tidak ada workcenter yang cocok'
                    : 'Belum ada Workcenter terdaftar pada perusahaan aktif'
                }
                onReset={() => setWcSearch('')}
                resetLabel="Reset Pencarian"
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
              <span>Gudang &amp; Lokasi Produksi ({data.warehouses?.length || 0})</span>
            </div>
            <button
              type="button"
              onClick={() => onJumpToApp('inventory')}
              className="text-[11px] font-semibold text-[#017E84] hover:underline"
            >
              Kelola di Inventaris →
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
                Lokasi default: WH-SHI/RM → WH-SHI/Production → WH-SHI/FG
              </div>
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
              <FlaskConical className="w-4 h-4 text-[#2E7D32]" />
              <span>Master Formula (BoM) &amp; Katalog</span>
            </div>
            <Cog className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Saat ini terdapat <strong>{activeBoms.length}</strong> versi formula BoM aktif dari total{' '}
            <strong>{data.boms.length}</strong> formula dan <strong>{data.products.length}</strong>{' '}
            item produk/bahan baku pada perusahaan aktif.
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
                  <span>Kelola Formula (BoM)</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSwitchSubMenu('products')}
                  className="px-3 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <PackageCheck className="w-3.5 h-3.5" />
                  <span>Kelola Produk &amp; Bahan</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => onJumpToApp('shopfloor')}
              className="px-3 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <ShoppingCart className="w-3.5 h-3.5" />
              <span>Buka Shop Floor</span>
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
            Buat Manufacturing Order Baru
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
              Belum ada Formula (BoM) pada perusahaan aktif. Buat Formula BoM terlebih dahulu
              sebelum membuat Manufacturing Order.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 rounded border border-slate-300 text-slate-700 hover:bg-slate-50"
              >
                Tutup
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
                <span>Buat Formula BoM</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="space-y-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Formula BoM &amp; Produk Jadi
                </label>
                <select
                  value={selectedBom?.id || ''}
                  onChange={(e) => setBomId(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                >
                  {selectableBoms.map((b) => {
                    const p = productMap.get(b.productId);
                    return (
                      <option key={b.id} value={b.id}>
                        [{b.code}] {p?.sku ? `${p.sku} • ` : ''}
                        {p?.name || `Produk #${b.productId}`}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Klien / Pemilik Batch Maklon
                </label>
                <select
                  value={clientId || ''}
                  onChange={(e) => setClientId(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                >
                  {partnerList.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Kuantitas ({selectedProd?.uom || 'Unit'})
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
                    Tanggal Mulai Produksi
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
                  Catatan Produksi / PPIC
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Opsional..."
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
                + Formula BoM Baru
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3 py-1.5 text-slate-600 hover:bg-slate-100 rounded"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={submitting || !selectedBom || !clientId}
                  onClick={handleSubmit}
                  className="px-4 py-1.5 bg-[#2E7D32] hover:bg-[#236327] text-white font-semibold rounded disabled:opacity-50"
                >
                  {submitting ? 'Membuat...' : 'Buat Manufacturing Order'}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
