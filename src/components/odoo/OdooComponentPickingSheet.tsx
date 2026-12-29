import { KeyboardEvent, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  CloudCheck,
  Loader2,
  Lock,
  Printer,
  RefreshCw,
  X,
} from 'lucide-react';
import { ComponentPickingRequest, ErpWorkspace } from '../../types/erp';
import { formatDate, formatQty, getStateLabel, PICKING_STATUS_LABEL } from '../../lib/format';
import { useI18n } from '../../lib/i18n';
import { OdooMany2One, type LookupLotItem } from './OdooMany2One';

export interface OdooComponentPickingSheetProps {
  data: ErpWorkspace;
  picking: ComponentPickingRequest;
  busyId: string | null;
  onBack: () => void;
  onCheckAvailability?: (pickingId: number) => Promise<void>;
  onPickComponent?: (
    pickingId: number,
    payload?: {
      lines?: Array<{
        lineId: number;
        qtyPicked?: number;
        lotId?: number;
        substituteComponentId?: number;
      }>;
      notes?: string;
    }
  ) => Promise<void>;
  onConfirmPickingReceipt?: (pickingId: number, notes?: string) => Promise<void>;
  onCancelPicking?: (pickingId: number, reason?: string) => Promise<void>;
  onOpenMo?: (moId: number) => void;
  breadcrumbRootLabel?: string;
}

const PICKING_PIPELINE = [
  { key: 'draft', labelKey: 'inventory.picking.stageDraft' },
  { key: 'waiting', labelKey: 'inventory.picking.stageWaiting' },
  { key: 'ready', labelKey: 'inventory.picking.stageReady' },
  { key: 'done', labelKey: 'inventory.picking.stageDone' },
] as const;

export function OdooComponentPickingSheet({
  data,
  picking,
  busyId,
  onBack,
  onCheckAvailability,
  onPickComponent,
  onConfirmPickingReceipt,
  onCancelPicking,
  onOpenMo,
  breadcrumbRootLabel = 'Internal Transfers',
}: OdooComponentPickingSheetProps) {
  const { t, language } = useI18n();
  const accentColor = data.appSettings?.accentColor || '#2E7D32';
  const isTradingCompany = data.activeCompany?.companyRole === 'trading';

  const productMap = useMemo(
    () => new Map(data.products.map((p) => [p.id, p])),
    [data.products]
  );
  const moMap = useMemo(
    () => new Map(data.manufacturingOrders.map((m) => [m.id, m])),
    [data.manufacturingOrders]
  );
  const lotMap = useMemo(
    () => new Map(data.stockLots.map((l) => [l.id, l])),
    [data.stockLots]
  );
  const companyMap = useMemo(
    () => new Map([...(data.allCompanies || []), ...(data.companies || [])].map((c) => [c.id, c])),
    [data.allCompanies, data.companies]
  );
  const userNameMap = useMemo(() => {
    const map = new Map<number, string>();
    if (data.user) map.set(data.user.id, data.user.displayName || data.user.email);
    (data.registeredUsers || []).forEach((u) => map.set(u.id, u.displayName || u.email));
    (data.workspaceMembers || []).forEach((m) => map.set(m.userId || m.id, m.fullName || m.email));
    return map;
  }, [data.user, data.registeredUsers, data.workspaceMembers]);

  const mo = moMap.get(picking.moId);
  const ownerCo = picking.ownerCompanyId ? companyMap.get(picking.ownerCompanyId) : null;
  const lines = useMemo(
    () =>
      (data.componentPickingLines || [])
        .filter((l) => l.pickingRequestId === picking.id)
        .sort((a, b) => a.id - b.id),
    [data.componentPickingLines, picking.id]
  );

  const [doneQtyByLine, setDoneQtyByLine] = useState<Record<number, string>>({});
  const [lotIdByLine, setLotIdByLine] = useState<Record<number, number>>({});
  const [subCompByLine, setSubCompByLine] = useState<Record<number, number>>({});
  const [pickingNotes, setPickingNotes] = useState(picking.notes || '');
  const [printOpen, setPrintOpen] = useState(false);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');

  const altCandidatesByComp = useMemo(() => {
    const out = new Map<number, number[]>();
    if (!mo) return out;
    const bls = data.bomLines.filter((bl) => bl.bomId === mo.bomId);
    const byGrp = new Map<string, number[]>();
    for (const bl of bls) {
      const grp = bl.alternativeGroup?.trim();
      if (!grp) continue;
      const arr = byGrp.get(grp) || [];
      if (!arr.includes(bl.componentId)) arr.push(bl.componentId);
      byGrp.set(grp, arr);
    }
    for (const bl of bls) {
      const grp = bl.alternativeGroup?.trim();
      if (!grp) continue;
      const peers = byGrp.get(grp) || [];
      if (peers.length > 1) {
        out.set(bl.componentId, peers);
      }
    }
    return out;
  }, [mo, data.bomLines]);

  useEffect(() => {
    const initQty: Record<number, string> = {};
    const initLot: Record<number, number> = {};
    lines.forEach((l) => {
      const remaining = Math.max(0, Number(l.qtyRequested || 0) - Number(l.qtyPickedActual || 0));
      initQty[l.id] =
        picking.status === 'waiting_warehouse' || picking.status === 'partially_picked'
          ? String(remaining)
          : String(Number(l.qtyPickedActual || 0));
      if (l.lotId) initLot[l.id] = l.lotId;
    });
    setDoneQtyByLine(initQty);
    setLotIdByLine(initLot);
    setPickingNotes(picking.notes || '');
  }, [picking.id, picking.status, picking.notes, lines]);

  const handleNumericKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
    }
  };

  const canWarehousePick =
    !isTradingCompany &&
    (picking.status === 'waiting_warehouse' || picking.status === 'partially_picked');
  const canProductionConfirm =
    !isTradingCompany &&
    picking.status === 'picked_by_warehouse' &&
    Boolean(onConfirmPickingReceipt);
  const canCancel =
    !isTradingCompany &&
    picking.status === 'waiting_warehouse' &&
    Boolean(onCancelPicking);

  const sourceLocation = lines[0]?.fromLocation || 'WH-SHI/RM';
  const destLocation = lines[0]?.toLocation || 'WH-SHI/Production';

  // Derive Odoo Internal Transfer status bar: draft | waiting | ready | done | cancelled
  const pipelineKey = useMemo(() => {
    if (picking.status === 'cancelled') return 'cancelled';
    if (
      picking.status === 'picked_by_warehouse' ||
      picking.status === 'received_by_production' ||
      picking.status === 'done'
    ) {
      return 'done';
    }
    if (lines.length === 0) return 'draft';
    const allHaveLotAndQty = lines.every((l) => {
      const rem = Math.max(0, Number(l.qtyRequested || 0) - Number(l.qtyPickedActual || 0));
      if (rem <= 0.0001) return true;
      const selectedLotId = lotIdByLine[l.id] ?? l.lotId;
      const lot = selectedLotId ? lotMap.get(selectedLotId) : null;
      return Boolean(lot && lot.qcStatus === 'passed' && lot.stockStatus === 'available' && Number(lot.qtyOnHand) + 0.001 >= rem);
    });
    return allHaveLotAndQty ? 'ready' : 'waiting';
  }, [picking.status, lines, lotIdByLine, lotMap]);

  const statusMeta = getStateLabel(PICKING_STATUS_LABEL, picking.status, language);

  const handleSetQuantities = () => {
    const next: Record<number, string> = {};
    lines.forEach((l) => {
      const rem = Math.max(0, Number(l.qtyRequested || 0) - Number(l.qtyPickedActual || 0));
      next[l.id] = String(rem);
    });
    setDoneQtyByLine(next);
  };

  const handleValidatePick = async () => {
    if (!onPickComponent || !canWarehousePick) return;
    const payloadLines = lines.map((l) => {
      const rem = Math.max(0, Number(l.qtyRequested || 0) - Number(l.qtyPickedActual || 0));
      const typed = Number(doneQtyByLine[l.id]);
      const qtyPicked = Number.isFinite(typed) ? Math.max(0, Math.min(rem, typed)) : rem;
      const subCompId = subCompByLine[l.id];
      return {
        lineId: l.id,
        qtyPicked,
        lotId: lotIdByLine[l.id] ?? l.lotId ?? undefined,
        substituteComponentId:
          subCompId && subCompId !== l.componentId ? subCompId : undefined,
      };
    });
    await onPickComponent(picking.id, {
      lines: payloadLines,
      notes: pickingNotes.trim() || undefined,
    });
  };

  const isBusy =
    busyId === `pick-comp-${picking.id}` ||
    busyId === `check-pick-${picking.id}` ||
    busyId === `confirm-pick-${picking.id}` ||
    busyId === `cancel-pick-${picking.id}`;

  return (
    <div className="w-full min-w-0 flex flex-col space-y-4">
      {/* Top Odoo Control Bar: Breadcrumb + Dynamic Action Buttons + Status Pipeline */}
      <div className="w-full min-w-0 bg-white border border-slate-200 rounded-lg px-4 sm:px-5 py-3 space-y-3 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-sm min-w-0">
            <button
              type="button"
              onClick={onBack}
              style={{ color: accentColor }}
              className="p-1.5 rounded-md hover:bg-slate-100 transition-colors shrink-0"
              title={t('common.back')}
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onBack}
              style={{ color: accentColor }}
              className="font-semibold hover:underline truncate"
            >
              {breadcrumbRootLabel}
            </button>
            <span className="text-slate-400 font-medium">/</span>
            <span className="font-mono font-bold text-slate-900 truncate">
              {picking.pickNumber}
            </span>
            <span className="inline-flex items-center text-slate-400 shrink-0" title={t('inventory.picking.syncedTitle')}>
              <CloudCheck className="w-4 h-4" />
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className={`text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 ${statusMeta.tone}`}>
              {statusMeta.label}
            </span>
            {isTradingCompany && (
              <span className="px-2.5 py-1 rounded bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-semibold inline-flex items-center gap-1">
                <Lock className="w-3 h-3" /> {t('inventory.picking.readOnlyTrading')}
              </span>
            )}
          </div>
        </div>

        {/* Action Bar + Pipeline */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {canWarehousePick && onPickComponent && (
              <button
                type="button"
                disabled={isBusy}
                onClick={handleValidatePick}
                style={{ backgroundColor: accentColor }}
                className="px-3.5 py-1.5 text-xs font-semibold rounded-md text-white shadow-xs hover:opacity-95 disabled:opacity-60 inline-flex items-center gap-1.5"
              >
                {busyId === `pick-comp-${picking.id}` ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                )}
                <span>{t('inventory.picking.btnValidate')}</span>
              </button>
            )}

            {canWarehousePick && (
              <button
                type="button"
                disabled={isBusy}
                onClick={handleSetQuantities}
                className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 text-slate-800 hover:bg-slate-50 rounded-md"
              >
                {t('inventory.picking.btnSetQty')}
              </button>
            )}

            {canWarehousePick && onCheckAvailability && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onCheckAvailability(picking.id)}
                className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-md inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                {busyId === `check-pick-${picking.id}` ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                <span>{t('inventory.picking.btnCheckAvail')}</span>
              </button>
            )}

            {canProductionConfirm && onConfirmPickingReceipt && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onConfirmPickingReceipt(picking.id, pickingNotes.trim() || undefined)}
                style={{ backgroundColor: accentColor }}
                className="px-3.5 py-1.5 text-xs font-semibold rounded-md text-white shadow-xs hover:opacity-95 disabled:opacity-60 inline-flex items-center gap-1.5"
              >
                {busyId === `confirm-pick-${picking.id}` && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                )}
                <span>{t('inventory.picking.btnConfirmProd')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setPrintOpen(true)}
              className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-md inline-flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{t('common.print')}</span>
            </button>

            {canCancel && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => setCancelModalOpen(true)}
                className="px-3 py-1.5 text-xs font-semibold bg-white border border-rose-300 text-rose-700 hover:bg-rose-50 rounded-md"
              >
                {t('common.cancel')}
              </button>
            )}
          </div>

          {/* Pipeline Stages */}
          <div className="flex items-center border border-slate-300 bg-white rounded-md overflow-hidden shrink-0">
            {pipelineKey === 'cancelled' ? (
              <div className="px-3.5 py-1.5 text-[11px] font-bold bg-rose-600 text-white tracking-wide">
                {t('inventory.picking.stageCancelled')}
              </div>
            ) : (
              PICKING_PIPELINE.map((st, idx) => {
                const isCurrent = pipelineKey === st.key;
                return (
                  <div
                    key={st.key}
                    style={isCurrent ? { backgroundColor: accentColor } : undefined}
                    className={`px-3.5 py-1.5 text-[11px] tracking-wide inline-flex items-center gap-1.5 ${
                      idx > 0 ? 'border-l border-slate-200' : ''
                    } ${isCurrent ? 'text-white font-bold' : 'text-slate-500 bg-white font-medium'}`}
                  >
                    {isCurrent && <span className="w-1.5 h-1.5 rounded-full bg-white inline-block" />}
                    <span>{t(st.labelKey)}</span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Main Internal Transfer Form Sheet */}
      <div className="w-full min-w-0 bg-white border border-slate-200 rounded-lg shadow-xs p-5 sm:p-7 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[11px] uppercase tracking-wider font-semibold text-slate-500">
              {t('inventory.picking.heading')}
            </div>
            <h2 className="text-xl sm:text-2xl font-bold font-mono text-slate-900 mt-0.5">
              {picking.pickNumber}
            </h2>
          </div>
          {ownerCo && (
            <span className="px-2.5 py-1 rounded bg-teal-50 border border-teal-200 text-teal-900 text-xs font-semibold">
              {t('inventory.picking.ownerBadge', { name: ownerCo.legalName || ownerCo.shortName })}
            </span>
          )}
        </div>

        {/* 2-Column Odoo Header Fields */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-2.5 text-xs">
          <div className="space-y-2.5">
            <div className="grid grid-cols-[150px_minmax(0,1fr)] items-baseline gap-2 border-b border-slate-100 pb-1.5">
              <span className="font-semibold text-slate-500">{t('inventory.picking.fieldAssignOwner')}</span>
              <span className="font-semibold text-teal-800 truncate">
                {ownerCo ? `${ownerCo.legalName} (${ownerCo.shortName})` : t('inventory.picking.ownedByTrading')}
              </span>
            </div>
            <div className="grid grid-cols-[150px_minmax(0,1fr)] items-baseline gap-2 border-b border-slate-100 pb-1.5">
              <span className="font-semibold text-slate-500">{t('inventory.picking.fieldOpType')}</span>
              <span className="text-slate-900 font-medium">
                {t('inventory.picking.opTypeValue')}
              </span>
            </div>
            <div className="grid grid-cols-[150px_minmax(0,1fr)] items-baseline gap-2 border-b border-slate-100 pb-1.5">
              <span className="font-semibold text-slate-500">{t('inventory.picking.fieldSrcLoc')}</span>
              <span className="font-mono font-semibold text-[#017E84]">{sourceLocation}</span>
            </div>
            <div className="grid grid-cols-[150px_minmax(0,1fr)] items-baseline gap-2 border-b border-slate-100 pb-1.5">
              <span className="font-semibold text-slate-500">{t('inventory.picking.fieldDstLoc')}</span>
              <span className="font-mono font-semibold text-[#017E84]">{destLocation}</span>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="grid grid-cols-[150px_minmax(0,1fr)] items-baseline gap-2 border-b border-slate-100 pb-1.5">
              <span className="font-semibold text-slate-500">{t('inventory.picking.fieldSchedDate')}</span>
              <span className="font-mono text-slate-900">
                {mo?.scheduledDate ? formatDate(mo.scheduledDate) : formatDate(picking.createdAt || '')}
              </span>
            </div>
            <div className="grid grid-cols-[150px_minmax(0,1fr)] items-baseline gap-2 border-b border-slate-100 pb-1.5">
              <span className="font-semibold text-slate-500">{t('inventory.picking.fieldSrcDoc')}</span>
              {mo && onOpenMo ? (
                <button
                  type="button"
                  onClick={() => onOpenMo(mo.id)}
                  className="text-left font-mono font-bold text-[#017E84] hover:underline truncate"
                >
                  {mo.moNumber}
                </button>
              ) : (
                <span className="font-mono font-bold text-slate-900">
                  {mo?.moNumber || `MO #${picking.moId}`}
                </span>
              )}
            </div>
            <div className="grid grid-cols-[150px_minmax(0,1fr)] items-baseline gap-2 border-b border-slate-100 pb-1.5">
              <span className="font-semibold text-slate-500">{t('inventory.picking.fieldPickedWh')}</span>
              <span className="text-slate-800">
                {picking.pickedByUserId
                  ? `${userNameMap.get(picking.pickedByUserId) || t('inventory.picking.whFallback')} (${formatDate(picking.pickedAt || '')})`
                  : '—'}
              </span>
            </div>
            <div className="grid grid-cols-[150px_minmax(0,1fr)] items-baseline gap-2 border-b border-slate-100 pb-1.5">
              <span className="font-semibold text-slate-500">{t('inventory.picking.fieldRecvProd')}</span>
              <span className="text-slate-800">
                {picking.productionReceivedByUserId
                  ? `${userNameMap.get(picking.productionReceivedByUserId) || t('inventory.picking.prodFallback')} (${formatDate(picking.productionReceivedAt || '')})`
                  : '—'}
              </span>
            </div>
          </div>
        </div>

        {/* Operations Lines Table */}
        <div className="space-y-2">
          <div className="text-xs font-semibold text-slate-800 border-b border-slate-200 pb-2">
            {t('inventory.picking.opsHeading')}
          </div>
          <div className="overflow-x-auto border border-slate-200 rounded-md">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <th className="py-2.5 px-3">{t('inventory.picking.colProduct')}</th>
                  <th className="py-2.5 px-3">{t('inventory.picking.colFrom')}</th>
                  <th className="py-2.5 px-3">{t('inventory.picking.colTo')}</th>
                  <th className="py-2.5 px-3">{t('inventory.picking.colFromOwner')}</th>
                  <th className="py-2.5 px-3">{t('inventory.picking.colLot')}</th>
                  <th className="py-2.5 px-3 text-right">{t('inventory.picking.colReserved')}</th>
                  <th className="py-2.5 px-3 text-right">{t('inventory.picking.colDone')}</th>
                  <th className="py-2.5 px-3">{t('inventory.picking.colUom')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {lines.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-400">
                      {t('inventory.picking.emptyLines')}
                    </td>
                  </tr>
                ) : (
                  lines.map((line) => {
                    const comp = productMap.get(line.componentId);
                    const assignedLotId = lotIdByLine[line.id] ?? line.lotId ?? 0;
                    const assignedLot = assignedLotId ? lotMap.get(assignedLotId) : null;
                    const altChoices = altCandidatesByComp.get(line.componentId) || [];
                    const effectiveCompId = subCompByLine[line.id] || line.componentId;
                    const candidateLots = data.stockLots.filter(
                      (l) =>
                        l.productId === effectiveCompId &&
                        l.qcStatus === 'passed' &&
                        (l.stockStatus || 'available') === 'available' &&
                        Number(l.qtyOnHand) > 0 &&
                        (!picking.ownerCompanyId || !l.ownerCompanyId || l.ownerCompanyId === picking.ownerCompanyId)
                    );
                    const remaining = Math.max(
                      0,
                      Number(line.qtyRequested || 0) - Number(line.qtyPickedActual || 0)
                    );

                    return (
                      <tr key={line.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-slate-900">
                            {comp?.sku ? `[${comp.sku}] ` : ''}
                            {comp?.name || t('inventory.picking.compFallback', { id: line.componentId })}
                          </div>
                          {canWarehousePick && altChoices.length > 1 && (
                            <select
                              aria-label={t('inventory.picking.altAria')}
                              value={effectiveCompId}
                              onChange={(e) => {
                                const nextId = Number(e.target.value);
                                setSubCompByLine((prev) => ({ ...prev, [line.id]: nextId }));
                                setLotIdByLine((prev) => {
                                  const copy = { ...prev };
                                  delete copy[line.id];
                                  return copy;
                                });
                              }}
                              className="mt-1 px-1.5 py-0.5 border border-amber-300 bg-amber-50/70 text-amber-900 rounded text-[10px] font-medium"
                            >
                              {altChoices.map((cid) => {
                                const cp = productMap.get(cid);
                                return (
                                  <option key={cid} value={cid}>
                                    {cid === line.componentId ? t('inventory.picking.altOrig') : t('inventory.picking.altSub')}
                                    {cp?.name || `#${cid}`}
                                  </option>
                                );
                              })}
                            </select>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px] text-slate-700">
                          {line.fromLocation || 'WH-SHI/RM'}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px] text-slate-700">
                          {line.toLocation || 'WH-SHI/Production'}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="px-2 py-0.5 rounded bg-teal-50 border border-teal-200 text-teal-800 text-[11px] font-medium whitespace-nowrap">
                            {ownerCo?.shortName || 'Trading'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          {canWarehousePick ? (
                            <div className="min-w-[180px] max-w-[230px]">
                              <OdooMany2One<LookupLotItem>
                                entity="lots"
                                source="manufacturing"
                                value={assignedLotId || null}
                                selectedLabel={line.lotNumber || assignedLot?.lotNumber || ''}
                                allowClear
                                extraParams={{
                                  productId: effectiveCompId,
                                  inStockOnly: '1',
                                  stockStatus: 'available',
                                  qcStatus: 'passed',
                                }}
                                onChange={(id) =>
                                  setLotIdByLine((prev) => ({
                                    ...prev,
                                    [line.id]: id ?? 0,
                                  }))
                                }
                                getLabel={(l) =>
                                  `${l.lotNumber} (${t('inventory.picking.onHandLabel')}: ${formatQty(l.qtyOnHand)}${l.expiryDate ? `, ED ${l.expiryDate}` : ''})`
                                }
                                getSublabel={(l) => l.warehouseLocation || undefined}
                                inputClassName="w-full px-2 py-1 border border-slate-300 rounded font-mono text-[11px] bg-white text-slate-900"
                              />
                            </div>
                          ) : (
                            <span className="font-mono text-[11px] text-slate-700">
                              {line.lotNumber || assignedLot?.lotNumber || '—'}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                          {formatQty(line.qtyRequested)}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          {canWarehousePick ? (
                            <input
                              type="number"
                              inputMode="decimal"
                              min={0}
                              max={remaining}
                              step="any"
                              value={doneQtyByLine[line.id] ?? String(remaining)}
                              onKeyDown={handleNumericKeyDown}
                              onWheel={(e) => e.currentTarget.blur()}
                              onChange={(e) =>
                                setDoneQtyByLine((prev) => ({
                                  ...prev,
                                  [line.id]: e.target.value,
                                }))
                              }
                              className="no-spinner w-24 text-right px-2 py-1 border border-slate-300 rounded font-mono tabular-nums bg-white text-slate-900"
                            />
                          ) : (
                            <span className="font-mono tabular-nums font-semibold text-emerald-700">
                              {formatQty(line.qtyPickedActual || 0)}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">{comp?.uom || 'Kg'}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Notes */}
        <div className="space-y-1.5 text-xs">
          <label className="block font-semibold text-slate-500">{t('inventory.picking.notesLabel')}</label>
          {canWarehousePick || canProductionConfirm ? (
            <input
              type="text"
              value={pickingNotes}
              onChange={(e) => setPickingNotes(e.target.value)}
              placeholder={t('inventory.picking.notesPlaceholder')}
              className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white text-slate-900"
            />
          ) : (
            <div className="px-3 py-2 border border-slate-200 rounded bg-slate-50 text-slate-700">
              {picking.notes || '—'}
            </div>
          )}
        </div>
      </div>

      {/* Cancel Modal */}
      {cancelModalOpen && onCancelPicking && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden text-xs">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-semibold text-slate-900">
                {t('inventory.picking.cancelTitle', { num: picking.pickNumber })}
              </h3>
              <button
                type="button"
                onClick={() => setCancelModalOpen(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <p className="text-slate-600">
                {t('inventory.picking.cancelDescPrefix')}{' '}
                <span className="font-mono font-semibold">{mo?.moNumber || `#${picking.moId}`}</span>.
              </p>
              <input
                type="text"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder={t('inventory.picking.cancelReasonPlaceholder')}
                className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white text-slate-900"
              />
            </div>
            <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCancelModalOpen(false)}
                className="px-3 py-1.5 border border-slate-300 rounded bg-white text-slate-700"
              >
                {t('common.close')}
              </button>
              <button
                type="button"
                disabled={busyId === `cancel-pick-${picking.id}`}
                onClick={async () => {
                  await onCancelPicking(picking.id, cancelReason || undefined);
                  setCancelModalOpen(false);
                }}
                className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-semibold rounded disabled:opacity-60"
              >
                {busyId === `cancel-pick-${picking.id}` ? t('inventory.picking.cancelling') : t('inventory.picking.confirmCancel')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Printable Transfer Slip Modal */}
      {printOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-lg shadow-2xl overflow-hidden text-xs">
            <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <span className="font-semibold text-slate-900">
                {t('inventory.picking.printTitle', { num: picking.pickNumber })}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  style={{ backgroundColor: accentColor }}
                  className="px-3 py-1 rounded text-white font-semibold inline-flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{t('common.print')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrintOpen(false)}
                  className="p-1 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-6 space-y-4 bg-white text-slate-900">
              <div className="flex justify-between items-start border-b border-slate-200 pb-3">
                <div>
                  <div className="text-sm font-bold">{data.activeCompany?.legalName || 'PT Sentra Herbal Internasional'}</div>
                  <div className="text-[11px] text-slate-500">{t('inventory.picking.printSubtitle')}</div>
                </div>
                <div className="text-right">
                  <div className="font-mono font-bold text-sm">{picking.pickNumber}</div>
                  <div className="text-[11px] text-slate-500">{t('inventory.picking.printSrcMo')} {mo?.moNumber || `#${picking.moId}`}</div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 text-[11px]">
                <div><strong>{t('inventory.picking.printOwner')}</strong> {ownerCo?.legalName || 'Trading'}</div>
                <div><strong>{t('inventory.picking.printMoSched')}</strong> {mo?.scheduledDate ? formatDate(mo.scheduledDate) : '-'}</div>
                <div><strong>{t('inventory.picking.fieldSrcLoc')}:</strong> {sourceLocation}</div>
                <div><strong>{t('inventory.picking.fieldDstLoc')}:</strong> {destLocation}</div>
              </div>
              <table className="w-full text-left border-collapse border border-slate-300 text-[11px]">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-300">
                    <th className="py-1.5 px-2.5 border-r border-slate-300">{t('inventory.picking.printColProduct')}</th>
                    <th className="py-1.5 px-2.5 border-r border-slate-300">{t('inventory.picking.printColLot')}</th>
                    <th className="py-1.5 px-2.5 border-r border-slate-300 text-right">{t('inventory.picking.colReserved')}</th>
                    <th className="py-1.5 px-2.5 text-right">{t('inventory.picking.colDone')}</th>
                  </tr>
                </thead>
                <tbody>
                  {lines.map((l) => {
                    const comp = productMap.get(l.componentId);
                    return (
                      <tr key={l.id} className="border-b border-slate-200">
                        <td className="py-1.5 px-2.5 border-r border-slate-300">
                          {comp?.sku ? `[${comp.sku}] ` : ''}{comp?.name || `#${l.componentId}`}
                        </td>
                        <td className="py-1.5 px-2.5 border-r border-slate-300 font-mono">
                          {l.lotNumber || '—'}
                        </td>
                        <td className="py-1.5 px-2.5 border-r border-slate-300 text-right font-mono">
                          {formatQty(l.qtyRequested)} {comp?.uom || ''}
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-mono">
                          {formatQty(doneQtyByLine[l.id] ?? l.qtyPickedActual ?? 0)} {comp?.uom || ''}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div className="grid grid-cols-2 gap-8 pt-6 text-center text-[11px] text-slate-600">
                <div>
                  <div className="mb-10">{t('inventory.picking.sigHandover')}</div>
                  <div className="border-t border-slate-400 pt-1">
                    {picking.pickedByUserId ? userNameMap.get(picking.pickedByUserId) : '........................'}
                  </div>
                </div>
                <div>
                  <div className="mb-10">{t('inventory.picking.sigReceived')}</div>
                  <div className="border-t border-slate-400 pt-1">
                    {picking.productionReceivedByUserId
                      ? userNameMap.get(picking.productionReceivedByUserId)
                      : '........................'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
