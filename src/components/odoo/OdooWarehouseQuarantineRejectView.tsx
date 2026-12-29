import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  Lock,
  PackageCheck,
  PackagePlus,
  ShieldAlert,
  Truck,
  X,
} from 'lucide-react';
import { ErpWorkspace } from '../../types/erp';
import {
  formatQty,
  getStateLabel,
  GR_STATUS_LABEL,
  QC_INCOMING_DECISION_LABEL,
  QC_WORKFLOW_STATUS_LABEL,
  REJECT_SOURCE_LABEL,
  VENDOR_RETURN_STATUS_LABEL,
} from '../../lib/format';
import { useI18n } from '../../lib/i18n';
import { OdooAppKey } from './OdooAppSwitcher';
import { OdooSearchBar, OdooSearchEmptyState } from './OdooSearchBar';
import { SkeletonCards, SkeletonTable } from '../ui/Skeleton';
import {
  OdooMany2One,
  type LookupLotItem,
  type LookupProductItem,
} from './OdooMany2One';

export interface CreateGoodsReceiptPayload {
  poId: number;
  vendorDeliveryNote?: string;
  receivedDate?: string;
  notes?: string;
  createQcForm?: boolean;
  lines?: Array<{
    poLineId?: number | null;
    productId: number;
    qtyReceived: number;
    lotNumber?: string;
    expiryDate?: string;
  }>;
}

interface OdooWarehouseQuarantineRejectViewProps {
  data: ErpWorkspace;
  busyId: string | null;
  isLoading?: boolean;
  onCreateGoodsReceipt: (payload: CreateGoodsReceiptPayload) => Promise<void>;
  onCreateQcFromGr: (grId: number, notes?: string) => Promise<void>;
  onSubmitSorting: (
    sortId: number,
    payload: { qtyOk: number; qtyNg: number; notes?: string }
  ) => Promise<void>;
  onValidateQcStock: (
    qcId: number,
    payload?: { reason?: string; notes?: string }
  ) => Promise<void>;
  onValidateVendorPickup: (
    returnId: number,
    payload: {
      lines: Array<{ lineId: number; qtyPickup: number; notes?: string }>;
      notes?: string;
    }
  ) => Promise<void>;
  onCreateManualReject: (payload: {
    rejectSource: 'production' | 'internal';
    productId: number;
    lotId?: number | null;
    qtyRejected: number;
    reason?: string;
  }) => Promise<void>;
  onJumpToApp: (app: OdooAppKey) => void;
  initialFocusSection?: 'gr' | 'qc' | 'pickup' | null;
  onConsumeInitialFocus?: () => void;
}

interface GrLineDraft {
  poLineId: number | null;
  productId: number;
  productName: string;
  uom: string;
  remainingQty: number;
  qtyReceived: string;
  lotNumber: string;
  expiryDate: string;
}

export function OdooWarehouseQuarantineRejectView({
  data,
  busyId,
  isLoading = false,
  onCreateGoodsReceipt,
  onCreateQcFromGr,
  onSubmitSorting,
  onValidateQcStock,
  onValidateVendorPickup,
  onCreateManualReject,
  onJumpToApp,
  initialFocusSection = null,
  onConsumeInitialFocus,
}: OdooWarehouseQuarantineRejectViewProps) {
  const { t, language } = useI18n();
  const accentColor = data.appSettings?.accentColor || '#2E7D32';
  const isTradingCompany = data.activeCompany?.companyRole === 'trading';
  const grSectionRef = useRef<HTMLDivElement | null>(null);
  const qcSectionRef = useRef<HTMLDivElement | null>(null);
  const pickupSectionRef = useRef<HTMLDivElement | null>(null);
  const [highlightedSection, setHighlightedSection] = useState<'gr' | 'qc' | 'pickup' | null>(null);

  useEffect(() => {
    if (!initialFocusSection) return;
    const targetRef =
      initialFocusSection === 'gr'
        ? grSectionRef
        : initialFocusSection === 'qc'
          ? qcSectionRef
          : pickupSectionRef;
    const scrollTimer = window.setTimeout(() => {
      targetRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setHighlightedSection(initialFocusSection);
      onConsumeInitialFocus?.();
    }, 60);
    const clearTimer = window.setTimeout(() => {
      setHighlightedSection(null);
    }, 2200);
    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(clearTimer);
    };
  }, [initialFocusSection, onConsumeInitialFocus]);

  const productMap = useMemo(() => new Map(data.products.map((p) => [p.id, p])), [data.products]);
  const partnerMap = useMemo(() => new Map(data.partners.map((p) => [p.id, p])), [data.partners]);
  const poMap = useMemo(
    () => new Map(data.purchaseOrders.map((p) => [p.id, p])),
    [data.purchaseOrders]
  );
  const grMap = useMemo(
    () => new Map((data.goodsReceipts || []).map((g) => [g.id, g])),
    [data.goodsReceipts]
  );
  const lotMap = useMemo(() => new Map(data.stockLots.map((l) => [l.id, l])), [data.stockLots]);
  const companyMap = useMemo(
    () => new Map((data.allCompanies || data.companies || []).map((c) => [c.id, c])),
    [data.allCompanies, data.companies]
  );

  const goodsReceipts = data.goodsReceipts || [];
  const goodsReceiptLines = data.goodsReceiptLines || [];
  const incomingQcs = useMemo(
    () => (data.qcInspections || []).filter((q) => q.qcStage === 'incoming'),
    [data.qcInspections]
  );
  const qcSortingRecords = data.qcSortingRecords || [];
  const rejectRecords = data.rejectRecords || [];
  const vendorReturns = data.vendorReturns || [];
  const vendorReturnLines = data.vendorReturnLines || [];

  const [search, setSearch] = useState('');
  const [rejectSourceFilter, setRejectSourceFilter] = useState<
    'all' | 'incoming' | 'production' | 'internal'
  >('all');
  const q = search.trim().toLowerCase();

  // Local input state for Warehouse Sorting (OK / NG)
  const [sortInputs, setSortInputs] = useState<
    Record<number, { qtyOk: string; qtyNg: string; notes: string }>
  >({});

  // Local input state for Vendor Return Pickup
  const [pickupQtyMap, setPickupQtyMap] = useState<Record<number, string>>({});
  const [pickupNoteMap, setPickupNoteMap] = useState<Record<number, string>>({});

  // Modal: Create Goods Receipt (supports partial PO receipt + Quarantine)
  const [showGrModal, setShowGrModal] = useState(false);
  const [grPoId, setGrPoId] = useState<number>(0);
  const [grVendorSj, setGrVendorSj] = useState('');
  const [grDate, setGrDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [grNotes, setGrNotes] = useState('');
  const [grCreateQc, setGrCreateQc] = useState(false);
  const [grLineDrafts, setGrLineDrafts] = useState<GrLineDraft[]>([]);

  // Modal: Manual Production / Internal Reject
  const [showManualRejectModal, setShowManualRejectModal] = useState(false);
  const [manualRejectSource, setManualRejectSource] = useState<'production' | 'internal'>(
    'production'
  );
  const [manualRejectProductId, setManualRejectProductId] = useState<number>(0);
  const [manualRejectLotId, setManualRejectLotId] = useState<string>('');
  const [manualRejectQty, setManualRejectQty] = useState<string>('1');
  const [manualRejectReason, setManualRejectReason] = useState<string>('');

  const receivablePos = useMemo(
    () =>
      data.purchaseOrders.filter(
        (po) =>
          po.poScope !== 'intercompany_maklon' &&
          (po.state === 'ordered' || po.state === 'sent')
      ),
    [data.purchaseOrders]
  );

  const loadGrDraftForPo = (poId: number) => {
    setGrPoId(poId);
    const po = poMap.get(poId);
    if (!po) {
      setGrLineDrafts([]);
      return;
    }
    const existingGrIdsForPo = goodsReceipts.filter((g) => g.poId === poId).map((g) => g.id);
    const prevLines = goodsReceiptLines.filter((l) =>
      existingGrIdsForPo.includes(l.goodsReceiptId)
    );
    const receivedByPoLine = new Map<number, number>();
    const receivedByProduct = new Map<number, number>();
    for (const prev of prevLines) {
      const q = Number(prev.qtyReceived || 0);
      if (prev.poLineId) {
        receivedByPoLine.set(prev.poLineId, (receivedByPoLine.get(prev.poLineId) || 0) + q);
      }
      receivedByProduct.set(prev.productId, (receivedByProduct.get(prev.productId) || 0) + q);
    }

    const poLines = (data.purchaseOrderLines || []).filter(
      (l) => l.purchaseOrderId === poId && l.productId && Number(l.qtyOrdered) > 0
    );
    const defaultExp = new Date();
    defaultExp.setFullYear(defaultExp.getFullYear() + 2);
    const expStr = defaultExp.toISOString().slice(0, 10);

    const drafts: GrLineDraft[] =
      poLines.length > 0
        ? poLines.map((l, idx) => {
            const prod = productMap.get(l.productId!);
            const prev = receivedByPoLine.get(l.id) || 0;
            const rem = Math.max(0, Number((Number(l.qtyOrdered) - prev).toFixed(3)));
            return {
              poLineId: l.id,
              productId: l.productId!,
              productName: prod?.name || l.description || t('inventory.quarantine.productFallback', { id: l.productId! }),
              uom: l.uom || prod?.uom || 'Unit',
              remainingQty: rem,
              qtyReceived: rem > 0 ? String(rem) : '0',
              lotNumber: `LOT-${(prod?.sku || 'RM').slice(-4)}-${poId}-${idx + 1}`,
              expiryDate: expStr,
            };
          })
        : po.productId
          ? (() => {
              const prod = productMap.get(po.productId);
              const prev = receivedByProduct.get(po.productId) || 0;
              const rem = Math.max(0, Number((Number(po.qty) - prev).toFixed(3)));
              return [
                {
                  poLineId: null,
                  productId: po.productId,
                  productName: prod?.name || t('inventory.quarantine.productFallback', { id: po.productId }),
                  uom: prod?.uom || 'Unit',
                  remainingQty: rem,
                  qtyReceived: rem > 0 ? String(rem) : '0',
                  lotNumber: `LOT-${(prod?.sku || 'RM').slice(-4)}-${poId}-1`,
                  expiryDate: expStr,
                },
              ];
            })()
          : [];

    setGrLineDrafts(drafts);
  };

  const openGrModal = () => {
    const firstPo = receivablePos[0];
    setGrVendorSj('');
    setGrDate(new Date().toISOString().slice(0, 10));
    setGrNotes('');
    setGrCreateQc(false);
    if (firstPo) {
      loadGrDraftForPo(firstPo.id);
    } else {
      setGrPoId(0);
      setGrLineDrafts([]);
    }
    setShowGrModal(true);
  };

  const openManualRejectModal = () => {
    const firstProd =
      data.products.find((p) => p.category !== 'finished_good') || data.products[0];
    setManualRejectSource('production');
    setManualRejectProductId(firstProd?.id || 0);
    setManualRejectLotId('');
    setManualRejectQty('1');
    setManualRejectReason('');
    setShowManualRejectModal(true);
  };

  const quarantineCount = goodsReceipts.filter(
    (g) => g.status === 'quarantined' || g.status === 'qc_pending' || g.status === 'qc_in_progress'
  ).length;
  const sortingTodoCount = qcSortingRecords.filter((s) => s.status === 'requested').length;
  const readyValidateStockCount = incomingQcs.filter(
    (q) => q.workflowStatus === 'finalized'
  ).length;
  const pickupQueueCount = vendorReturns.filter(
    (v) => v.status === 'waiting_pickup' || v.status === 'partially_returned'
  ).length;

  const filteredGoodsReceipts = useMemo(() => {
    if (!q) return goodsReceipts;
    return goodsReceipts.filter((gr) => {
      const po = poMap.get(gr.poId);
      const sup = partnerMap.get(gr.supplierId);
      const lines = goodsReceiptLines.filter((l) => l.goodsReceiptId === gr.id);
      const lineHay = lines
        .map((l) => {
          const prod = productMap.get(l.productId);
          return `${prod?.name || ''} ${prod?.sku || ''} ${l.lotNumber || ''}`;
        })
        .join(' ');
      const hay = `${gr.grNumber} ${po?.poNumber || ''} ${sup?.name || ''} ${gr.vendorDeliveryNote || ''} ${gr.status} ${lineHay}`.toLowerCase();
      return hay.includes(q);
    });
  }, [goodsReceipts, goodsReceiptLines, poMap, partnerMap, productMap, q]);

  const filteredSortingRecords = useMemo(() => {
    if (!q) return qcSortingRecords;
    return qcSortingRecords.filter((sr) => {
      const prod = productMap.get(sr.productId);
      const hay = `${sr.sortNumber} ${prod?.name || ''} ${prod?.sku || ''} ${sr.notes || ''} ${sr.status}`.toLowerCase();
      return hay.includes(q);
    });
  }, [qcSortingRecords, productMap, q]);

  const filteredIncomingQcs = useMemo(() => {
    if (!q) return incomingQcs;
    return incomingQcs.filter((qc) => {
      const prod = productMap.get(qc.productId);
      const gr = qc.grId ? grMap.get(qc.grId) : null;
      const lot = qc.lotId ? lotMap.get(qc.lotId) : null;
      const hay = `${qc.inspectionNumber} ${gr?.grNumber || ''} ${prod?.name || ''} ${prod?.sku || ''} ${lot?.lotNumber || ''} ${qc.decision} ${qc.workflowStatus}`.toLowerCase();
      return hay.includes(q);
    });
  }, [incomingQcs, grMap, lotMap, productMap, q]);

  const filteredRejects = useMemo(() => {
    return rejectRecords.filter((r) => {
      if (rejectSourceFilter !== 'all' && r.rejectSource !== rejectSourceFilter) {
        return false;
      }
      if (!q) return true;
      const prod = productMap.get(r.productId);
      const hay = `${r.rejectNumber} ${r.rejectSource} ${prod?.name || ''} ${prod?.sku || ''} ${r.reason || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [rejectRecords, rejectSourceFilter, productMap, q]);

  const filteredVendorReturns = useMemo(() => {
    if (!q) return vendorReturns;
    return vendorReturns.filter((vr) => {
      const po = poMap.get(vr.poId);
      const sup = partnerMap.get(vr.supplierId);
      const lines = vendorReturnLines.filter((l) => l.vendorReturnId === vr.id);
      const lineHay = lines
        .map((l) => productMap.get(l.productId)?.name || '')
        .join(' ');
      const hay = `${vr.returnNumber} ${po?.poNumber || ''} ${sup?.name || ''} ${vr.status} ${vr.vendorContactNotes || ''} ${lineHay}`.toLowerCase();
      return hay.includes(q);
    });
  }, [vendorReturns, vendorReturnLines, poMap, partnerMap, productMap, q]);

  const qcByGrId = useMemo(() => {
    const map = new Map<number, typeof incomingQcs>();
    for (const q of incomingQcs) {
      if (q.grId) {
        const list = map.get(q.grId) || [];
        list.push(q);
        map.set(q.grId, list);
      }
    }
    return map;
  }, [incomingQcs]);

  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded p-4">
          <div className="text-xs text-slate-500">{t('inventory.quarantine.kpi1Title')}</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-amber-700">
            {t('inventory.quarantine.kpi1Val', { n: quarantineCount })}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {t('inventory.quarantine.kpi1Sub')}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded p-4">
          <div className="text-xs text-slate-500">{t('inventory.quarantine.kpi2Title')}</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-indigo-700">
            {t('inventory.quarantine.kpi2Val', { n: sortingTodoCount })}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {t('inventory.quarantine.kpi2Sub')}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded p-4">
          <div className="text-xs text-slate-500">{t('inventory.quarantine.kpi3Title')}</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-700">
            {t('inventory.quarantine.kpi3Val', { n: readyValidateStockCount })}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {t('inventory.quarantine.kpi3Sub')}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded p-4">
          <div className="text-xs text-slate-500">{t('inventory.quarantine.kpi4Title')}</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-rose-700">
            {t('inventory.quarantine.kpi4Val', { n: pickupQueueCount })}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {t('inventory.quarantine.kpi4Sub')}
          </div>
        </div>
      </div>

      {/* Action Header Bar */}
      <div className="bg-white border border-slate-200 rounded px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div>
          <div className="font-semibold text-slate-900">
            {t('inventory.quarantine.headerTitle')}
          </div>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {t('inventory.quarantine.headerSubPrefix')} <strong>Trading</strong>. {t('inventory.quarantine.headerSubMid')}{' '}
            <span className="font-mono">WH-SHI/Quarantine</span>,{' '}
            <span className="font-mono">WH-SHI/RM</span>, {t('inventory.quarantine.and')}{' '}
            <span className="font-mono">WH-SHI/Reject</span>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto lg:flex-1 lg:justify-end">
          <OdooSearchBar
            search={search}
            onSearchChange={setSearch}
            accentColor={accentColor}
            placeholder={t('inventory.quarantine.searchPlaceholder')}
            showFilters={false}
            showGroupBy={false}
            showFavorites={false}
            maxWidthClass="max-w-sm"
            className="w-full sm:w-80 flex-none"
          />
          {!isTradingCompany && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={openGrModal}
                className="px-3 py-1.5 rounded text-white font-semibold inline-flex items-center gap-1.5"
                style={{ backgroundColor: accentColor }}
              >
                <PackagePlus className="w-3.5 h-3.5" />
                <span>{t('inventory.quarantine.btnRecordGr')}</span>
              </button>
              <button
                type="button"
                onClick={openManualRejectModal}
                className="px-3 py-1.5 rounded border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 font-semibold inline-flex items-center gap-1.5"
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>{t('inventory.quarantine.btnRecordReject')}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 1. GOODS RECEIPT -> WH-SHI/Quarantine */}
      <div
        ref={grSectionRef}
        className={`bg-white border rounded overflow-hidden scroll-mt-4 transition-shadow ${
          highlightedSection === 'gr'
            ? 'border-teal-500 ring-2 ring-teal-500/30'
            : 'border-slate-200'
        }`}
      >
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-800">
          <span className="inline-flex items-center gap-2">
            <PackageCheck className="w-4 h-4 text-amber-700" />
            {t('inventory.quarantine.sec1Title', { n: goodsReceipts.length })}
          </span>
          <button
            type="button"
            onClick={() => onJumpToApp('quality')}
            className="text-[11px] font-semibold text-[#017E84] hover:underline"
          >
            {t('inventory.quarantine.linkOpenQcIncoming')}
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                <th className="py-2.5 px-4">{t('inventory.quarantine.colGrNo')}</th>
                <th className="py-2.5 px-4">{t('inventory.quarantine.colPoSupplier')}</th>
                <th className="py-2.5 px-4">{t('inventory.quarantine.colDeliveryNoteDate')}</th>
                <th className="py-2.5 px-4">{t('inventory.quarantine.colOwner')}</th>
                <th className="py-2.5 px-4">{t('inventory.quarantine.colItemLot')}</th>
                <th className="py-2.5 px-4">{t('common.status')}</th>
                <th className="py-2.5 px-4 text-right">{t('inventory.quarantine.colWarehouseAction')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <SkeletonTable bodyOnly rows={5} cols={7} />
              ) : (
                <>
              {filteredGoodsReceipts.map((gr) => {
                const po = poMap.get(gr.poId);
                const sup = partnerMap.get(gr.supplierId);
                const ownerCo = gr.ownerCompanyId ? companyMap.get(gr.ownerCompanyId) : null;
                const lines = goodsReceiptLines.filter((l) => l.goodsReceiptId === gr.id);
                const linkedQcs = qcByGrId.get(gr.id) || [];
                const missingQcLines = lines.some(
                  (l) => !linkedQcs.some((q) => q.grLineId === l.id)
                );
                const st = getStateLabel(GR_STATUS_LABEL, gr.status, language);
                return (
                  <tr key={gr.id} className="hover:bg-slate-50 align-top">
                    <td className="py-2.5 px-4 font-mono font-semibold text-[#017E84] whitespace-nowrap">
                      {gr.grNumber}
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="font-mono font-semibold text-slate-900">
                        {po?.poNumber || `PO #${gr.poId}`}
                      </div>
                      <div className="text-[11px] text-slate-500">{sup?.name || '-'}</div>
                    </td>
                    <td className="py-2.5 px-4 text-slate-700">
                      <div className="font-mono">{gr.vendorDeliveryNote || '-'}</div>
                      <div className="text-[11px] text-slate-500">{gr.receivedDate}</div>
                    </td>
                    <td className="py-2.5 px-4">
                      <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 text-[11px] font-medium">
                        {ownerCo?.shortName || 'Trading'}
                      </span>
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="space-y-1">
                        {lines.map((line) => {
                          const prod = productMap.get(line.productId);
                          const lot = line.lotId ? lotMap.get(line.lotId) : null;
                          return (
                            <div key={line.id} className="text-[11px] flex items-center gap-2">
                              <span className="font-medium text-slate-800">
                                {prod?.name || t('inventory.quarantine.productFallback', { id: line.productId })}
                              </span>
                              <span className="font-mono text-slate-500">
                                ({line.lotNumber} · {lot?.warehouseLocation || gr.locationCode})
                              </span>
                              <span className="font-mono font-semibold text-slate-900">
                                {formatQty(line.qtyReceived)} {line.uom}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </td>
                    <td className="py-2.5 px-4">
                      <span className={`font-semibold text-[11px] ${st.tone}`}>{st.label}</span>
                      {linkedQcs.length > 0 && (
                        <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                          {linkedQcs.map((q) => q.inspectionNumber).join(', ')}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      {!isTradingCompany && missingQcLines ? (
                        <button
                          type="button"
                          disabled={busyId === `create-qc-gr-${gr.id}`}
                          onClick={() => onCreateQcFromGr(gr.id)}
                          className="px-3 py-1 rounded text-white text-[11px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
                          style={{ backgroundColor: '#017E84' }}
                        >
                          {busyId === `create-qc-gr-${gr.id}` && (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          )}
                          <span>{t('inventory.quarantine.btnCreateQcIncoming')}</span>
                        </button>
                      ) : linkedQcs.length > 0 ? (
                        <span className="text-[11px] text-emerald-700 font-medium">
                          {t('inventory.quarantine.qcIssuedCount', { n: linkedQcs.length })}
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {filteredGoodsReceipts.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-0">
                    <OdooSearchEmptyState
                      hasActiveFilter={Boolean(q)}
                      title={
                        q
                          ? t('inventory.quarantine.emptyGrFiltered')
                          : t('inventory.quarantine.emptyGr')
                      }
                      description={
                        q
                          ? undefined
                          : t('inventory.quarantine.emptyGrHint')
                      }
                      onReset={() => setSearch('')}
                      resetLabel={t('common.resetSearch')}
                    />
                  </td>
                </tr>
              )}
                </>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 2. ANTREAN SORTIR QC (KHUSUS GUDANG INPUT OK / NG) */}
      <div className="bg-white border border-slate-200 rounded overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between text-xs font-semibold text-slate-800">
          <span className="inline-flex items-center gap-2">
            <ArrowRightLeft className="w-4 h-4 text-indigo-700" />
            {t('inventory.quarantine.sec2Title')}
          </span>
          <span className="text-[11px] font-normal text-slate-500">
            {t('inventory.quarantine.sec2Count', { n: qcSortingRecords.length })}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                <th className="py-2.5 px-4">{t('inventory.quarantine.colSortNo')}</th>
                <th className="py-2.5 px-4">{t('inventory.quarantine.colProdInstr')}</th>
                <th className="py-2.5 px-4 text-right">{t('inventory.quarantine.colQtySort')}</th>
                <th className="py-2.5 px-4 text-right">{t('inventory.quarantine.colQtyOk')}</th>
                <th className="py-2.5 px-4 text-right">{t('inventory.quarantine.colQtyNg')}</th>
                <th className="py-2.5 px-4">{t('common.status')}</th>
                <th className="py-2.5 px-4 text-right">{t('inventory.quarantine.colWarehouseAction')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <SkeletonTable bodyOnly rows={5} cols={7} />
              ) : (
                <>
              {filteredSortingRecords.map((sr) => {
                const prod = productMap.get(sr.productId);
                const qtyTotal = Number(sr.qtyToSort || 0);
                const draft = sortInputs[sr.id] || {
                  qtyOk: sr.status === 'requested' ? String(qtyTotal) : String(sr.qtyOk),
                  qtyNg: sr.status === 'requested' ? '0' : String(sr.qtyNg),
                  notes: sr.notes || '',
                };
                const sumValid =
                  Math.abs(Number(draft.qtyOk || 0) + Number(draft.qtyNg || 0) - qtyTotal) <=
                  0.01;
                return (
                  <tr key={sr.id} className="hover:bg-slate-50 align-middle">
                    <td className="py-2.5 px-4 font-mono font-semibold text-[#017E84]">
                      {sr.sortNumber}
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-slate-900">
                        {prod?.name || t('inventory.quarantine.productFallback', { id: sr.productId })}
                      </div>
                      <div className="text-[11px] text-slate-500">{sr.notes || '-'}</div>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">
                      {formatQty(qtyTotal)} {prod?.uom}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      {sr.status === 'requested' && !isTradingCompany ? (
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={draft.qtyOk}
                          onChange={(e) => {
                            const okVal = e.target.value;
                            const ngAuto = Math.max(0, qtyTotal - Number(okVal || 0));
                            setSortInputs((prev) => ({
                              ...prev,
                              [sr.id]: {
                                ...draft,
                                qtyOk: okVal,
                                qtyNg: Number.isFinite(ngAuto) ? String(Number(ngAuto.toFixed(3))) : '0',
                              },
                            }));
                          }}
                          className="w-24 text-right px-2 py-1 border border-slate-300 rounded font-mono tabular-nums"
                        />
                      ) : (
                        <span className="font-mono font-semibold text-emerald-700">
                          {formatQty(sr.qtyOk)}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      {sr.status === 'requested' && !isTradingCompany ? (
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={draft.qtyNg}
                          onChange={(e) =>
                            setSortInputs((prev) => ({
                              ...prev,
                              [sr.id]: { ...draft, qtyNg: e.target.value },
                            }))
                          }
                          className="w-24 text-right px-2 py-1 border border-slate-300 rounded font-mono tabular-nums"
                        />
                      ) : (
                        <span className="font-mono font-semibold text-rose-700">
                          {formatQty(sr.qtyNg)}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-[11px] font-semibold">
                      {sr.status === 'requested' ? (
                        <span className="text-indigo-700">{t('inventory.quarantine.sortStatusRequested')}</span>
                      ) : sr.status === 'sorted_by_warehouse' ? (
                        <span className="text-sky-700">{t('inventory.quarantine.sortStatusSorted')}</span>
                      ) : (
                        <span className="text-emerald-700">{t('inventory.quarantine.sortStatusConfirmed')}</span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      {sr.status === 'requested' && !isTradingCompany ? (
                        <button
                          type="button"
                          disabled={!sumValid || busyId === `sort-wh-${sr.id}`}
                          onClick={() =>
                            onSubmitSorting(sr.id, {
                              qtyOk: Number(draft.qtyOk || 0),
                              qtyNg: Number(draft.qtyNg || 0),
                              notes: draft.notes,
                            })
                          }
                          className="px-3 py-1 rounded text-white text-[11px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                          style={{ backgroundColor: accentColor }}
                        >
                          {busyId === `sort-wh-${sr.id}` && (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          )}
                          <span>{t('inventory.quarantine.btnSendSortToQc')}</span>
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-400">
                          {sr.status === 'sorted_by_warehouse'
                            ? t('inventory.quarantine.waitingQcShort')
                            : t('inventory.quarantine.doneShort')}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {filteredSortingRecords.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-0">
                    <OdooSearchEmptyState
                      hasActiveFilter={Boolean(q)}
                      title={
                        q
                          ? t('inventory.quarantine.emptySortFiltered')
                          : t('inventory.quarantine.emptySort')
                      }
                      onReset={() => setSearch('')}
                      resetLabel={t('common.resetSearch')}
                    />
                  </td>
                </tr>
              )}
                </>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. VALIDASI PERPINDAHAN STOK HASIL QC (LOCKED QC -> AVAILABLE RM / REJECT) */}
      <div
        ref={qcSectionRef}
        className={`bg-white border rounded overflow-hidden scroll-mt-4 transition-shadow ${
          highlightedSection === 'qc'
            ? 'border-teal-500 ring-2 ring-teal-500/30'
            : 'border-slate-200'
        }`}
      >
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-800">
          <span className="inline-flex items-center gap-2">
            <ClipboardCheck className="w-4 h-4 text-emerald-700" />
            {t('inventory.quarantine.sec3Title')}
          </span>
          <span className="text-[11px] font-normal text-slate-500 inline-flex items-center gap-1">
            <Lock className="w-3 h-3" /> {t('inventory.quarantine.sec3LockHint')}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                <th className="py-2.5 px-4">{t('inventory.quarantine.colQcNo')}</th>
                <th className="py-2.5 px-4">{t('inventory.quarantine.colGrProd')}</th>
                <th className="py-2.5 px-4">{t('inventory.quarantine.colOwner')}</th>
                <th className="py-2.5 px-4">{t('inventory.quarantine.colDecisionLocked')}</th>
                <th className="py-2.5 px-4 text-right">{t('inventory.quarantine.colPassRm')}</th>
                <th className="py-2.5 px-4 text-right">{t('inventory.quarantine.colRejectWh')}</th>
                <th className="py-2.5 px-4">{t('inventory.quarantine.colFlowStatus')}</th>
                <th className="py-2.5 px-4 text-right">{t('inventory.quarantine.colWhValidation')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <SkeletonTable bodyOnly rows={5} cols={8} />
              ) : (
                <>
              {filteredIncomingQcs.map((qc) => {
                const prod = productMap.get(qc.productId);
                const gr = qc.grId ? grMap.get(qc.grId) : null;
                const ownerCo = qc.ownerCompanyId ? companyMap.get(qc.ownerCompanyId) : null;
                const decMeta = getStateLabel(QC_INCOMING_DECISION_LABEL, qc.decision, language);
                const wfMeta = getStateLabel(QC_WORKFLOW_STATUS_LABEL, qc.workflowStatus, language);
                const canValidate = !isTradingCompany && qc.workflowStatus === 'finalized';
                return (
                  <tr key={qc.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-mono font-semibold text-[#017E84]">
                      {qc.inspectionNumber}
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-slate-900">
                        {prod?.name || t('inventory.quarantine.productFallback', { id: qc.productId })}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {gr?.grNumber || '-'} · Lot {qc.lotId ? lotMap.get(qc.lotId)?.lotNumber : '-'}
                      </div>
                    </td>
                    <td className="py-2.5 px-4">
                      <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 text-[11px] font-medium">
                        {ownerCo?.shortName || 'Trading'}
                      </span>
                    </td>
                    <td className="py-2.5 px-4">
                      <span className={`font-semibold text-[11px] ${decMeta.tone}`}>
                        {decMeta.label}
                      </span>
                      {qc.decisionLocked && (
                        <span className="ml-1.5 inline-flex items-center gap-0.5 text-[10px] text-slate-500">
                          <Lock className="w-2.5 h-2.5" /> {t('inventory.quarantine.lockedBadge')}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold text-emerald-700">
                      {formatQty(qc.qtyPassed)} {prod?.uom}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold text-rose-700">
                      {formatQty(qc.qtyRejected)} {prod?.uom}
                    </td>
                    <td className="py-2.5 px-4">
                      <span className={`font-semibold text-[11px] ${wfMeta.tone}`}>
                        {wfMeta.label}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      {canValidate ? (
                        <button
                          type="button"
                          disabled={busyId === `val-qc-stock-${qc.id}`}
                          onClick={() => onValidateQcStock(qc.id)}
                          className="px-3 py-1 rounded text-white text-[11px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
                          style={{ backgroundColor: accentColor }}
                        >
                          {busyId === `val-qc-stock-${qc.id}` && (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          )}
                          <span>{t('inventory.quarantine.btnValidateMove')}</span>
                        </button>
                      ) : qc.workflowStatus === 'stock_validated' ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" /> {t('inventory.quarantine.validatedBadge')}
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-400">{t('inventory.quarantine.waitingQcDecision')}</span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {filteredIncomingQcs.length === 0 && (
                <tr>
                  <td colSpan={8} className="p-0">
                    <OdooSearchEmptyState
                      hasActiveFilter={Boolean(q)}
                      title={
                        q
                          ? t('inventory.quarantine.emptyQcFiltered')
                          : t('inventory.quarantine.emptyQc')
                      }
                      onReset={() => setSearch('')}
                      resetLabel={t('common.resetSearch')}
                    />
                  </td>
                </tr>
              )}
                </>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. GUDANG REJECT (KLASIFIKASI SUMBER) & VALIDASI PICKUP RETUR VENDOR */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {/* Left: Reject Warehouse WH-SHI/Reject */}
        <div className="bg-white border border-slate-200 rounded overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-800 inline-flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-700" />
              {t('inventory.quarantine.sec4aTitle')}
            </span>
            <div className="flex items-center gap-1 text-[11px]">
              {(
                [
                  { k: 'all', label: t('inventory.quarantine.tabAll') },
                  { k: 'incoming', label: t('inventory.quarantine.tabIncoming') },
                  { k: 'production', label: t('inventory.quarantine.tabProduction') },
                  { k: 'internal', label: t('inventory.quarantine.tabInternal') },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.k}
                  type="button"
                  onClick={() => setRejectSourceFilter(tab.k)}
                  className={`px-2 py-0.5 rounded border ${
                    rejectSourceFilter === tab.k
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                  <th className="py-2 px-3">{t('inventory.quarantine.colRejectNo')}</th>
                  <th className="py-2 px-3">{t('inventory.quarantine.colSource')}</th>
                  <th className="py-2 px-3">{t('inventory.quarantine.colProdOwner')}</th>
                  <th className="py-2 px-3 text-right">{t('inventory.quarantine.colTotal')}</th>
                  <th className="py-2 px-3 text-right">{t('inventory.quarantine.colReturned')}</th>
                  <th className="py-2 px-3 text-right">{t('inventory.quarantine.colRemaining')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading ? (
                  <SkeletonTable bodyOnly rows={5} cols={6} />
                ) : (
                  <>
                {filteredRejects.map((rej) => {
                  const prod = productMap.get(rej.productId);
                  const ownerCo = rej.ownerCompanyId ? companyMap.get(rej.ownerCompanyId) : null;
                  const srcMeta = getStateLabel(REJECT_SOURCE_LABEL, rej.rejectSource, language);
                  return (
                    <tr key={rej.id} className="hover:bg-slate-50">
                      <td className="py-2 px-3 font-mono font-semibold text-rose-700">
                        {rej.rejectNumber}
                      </td>
                      <td className="py-2 px-3">
                        <span className={`font-semibold text-[11px] ${srcMeta.tone}`}>
                          {srcMeta.label}
                        </span>
                      </td>
                      <td className="py-2 px-3">
                        <div className="font-medium text-slate-900">
                          {prod?.name || t('inventory.quarantine.productFallback', { id: rej.productId })}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {t('inventory.quarantine.colOwner')}: {ownerCo?.shortName || 'SHI'} · {rej.reason || '-'}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-right font-mono">{formatQty(rej.qtyRejected)}</td>
                      <td className="py-2 px-3 text-right font-mono text-emerald-700">
                        {formatQty(rej.qtyReturned)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-bold text-rose-700">
                        {formatQty(rej.qtyRemaining)}
                      </td>
                    </tr>
                  );
                })}
                {filteredRejects.length === 0 && (
                  <tr>
                    <td colSpan={6} className="p-0">
                      <OdooSearchEmptyState
                        hasActiveFilter={Boolean(q) || rejectSourceFilter !== 'all'}
                        title={
                          q || rejectSourceFilter !== 'all'
                            ? t('inventory.quarantine.emptyRejectFiltered')
                            : t('inventory.quarantine.emptyReject')
                        }
                        onReset={() => {
                          setSearch('');
                          setRejectSourceFilter('all');
                        }}
                        resetLabel={t('inventory.quarantine.resetSearchFilter')}
                      />
                    </td>
                  </tr>
                )}
                  </>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right: Physical Pickup Vendor Return (Partial / Full) */}
        <div
          ref={pickupSectionRef}
          className={`bg-white border rounded overflow-hidden scroll-mt-4 transition-shadow ${
            highlightedSection === 'pickup'
              ? 'border-teal-500 ring-2 ring-teal-500/30'
              : 'border-slate-200'
          }`}
        >
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-800 inline-flex items-center gap-2">
              <Truck className="w-4 h-4 text-[#017E84]" />
              {t('inventory.quarantine.sec4bTitle')}
            </span>
            <button
              type="button"
              onClick={() => onJumpToApp('purchase')}
              className="text-[11px] font-semibold text-[#017E84] hover:underline"
            >
              {t('inventory.quarantine.linkPurchasing')}
            </button>
          </div>
          <div className="divide-y divide-slate-200 text-xs">
            {isLoading ? (
              <div className="p-4">
                <SkeletonCards count={2} columnsClassName="grid-cols-1" />
              </div>
            ) : (
              <>
            {filteredVendorReturns.map((vr) => {
              const po = poMap.get(vr.poId);
              const sup = partnerMap.get(vr.supplierId);
              const lines = vendorReturnLines.filter((l) => l.vendorReturnId === vr.id);
              const st = getStateLabel(VENDOR_RETURN_STATUS_LABEL, vr.status, language);
              const canPickup =
                !isTradingCompany &&
                (vr.status === 'waiting_pickup' || vr.status === 'partially_returned');

              return (
                <div key={vr.id} className="p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono font-bold text-[#017E84]">{vr.returnNumber}</span>
                      <span className="mx-2 text-slate-300">|</span>
                      <span className="font-medium text-slate-900">{sup?.name || t('inventory.quarantine.vendorFallback')}</span>
                      <span className="ml-2 text-[11px] font-mono text-slate-500">
                        ({po?.poNumber || `PO #${vr.poId}`})
                      </span>
                    </div>
                    <span className={`text-[11px] font-semibold ${st.tone}`}>{st.label}</span>
                  </div>

                  {vr.pickupScheduledDate && (
                    <div className="text-[11px] text-slate-600">
                      {t('inventory.quarantine.pickupSchedule')} <strong className="font-mono">{vr.pickupScheduledDate}</strong>
                      {vr.vendorContactNotes ? ` · ${vr.vendorContactNotes}` : ''}
                    </div>
                  )}

                  <div className="bg-slate-50 border border-slate-200 rounded p-2.5 space-y-2">
                    {lines.map((line) => {
                      const prod = productMap.get(line.productId);
                      const remaining = Math.max(
                        0,
                        Number(
                          (Number(line.qtyPlannedReturn) - Number(line.qtyPickedUp)).toFixed(3)
                        )
                      );
                      const qtyInput = pickupQtyMap[line.id] ?? String(remaining);
                      return (
                        <div
                          key={line.id}
                          className="flex flex-wrap items-center justify-between gap-2 text-[11px]"
                        >
                          <div>
                            <div className="font-medium text-slate-800">
                              {prod?.name || t('inventory.quarantine.productFallback', { id: line.productId })}
                            </div>
                            <div className="font-mono text-slate-500">
                              {t('inventory.quarantine.pickedUp')} {formatQty(line.qtyPickedUp)} /{' '}
                              {formatQty(line.qtyPlannedReturn)} {prod?.uom} · {t('inventory.quarantine.remaining')}{' '}
                              <strong className="text-rose-700">{formatQty(remaining)}</strong>
                            </div>
                          </div>
                          {canPickup && remaining > 0 && (
                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                min={0}
                                max={remaining}
                                step="0.01"
                                value={qtyInput}
                                onChange={(e) =>
                                  setPickupQtyMap((prev) => ({
                                    ...prev,
                                    [line.id]: e.target.value,
                                  }))
                                }
                                className="w-20 text-right px-2 py-1 border border-slate-300 rounded font-mono bg-white"
                              />
                              <span className="text-slate-500">{prod?.uom}</span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {canPickup && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <input
                        type="text"
                        placeholder={t('inventory.quarantine.pickupNotePlaceholder')}
                        value={pickupNoteMap[vr.id] || ''}
                        onChange={(e) =>
                          setPickupNoteMap((prev) => ({ ...prev, [vr.id]: e.target.value }))
                        }
                        className="flex-1 min-w-[180px] px-2.5 py-1 border border-slate-300 rounded text-[11px]"
                      />
                      <button
                        type="button"
                        disabled={busyId === `pickup-vr-${vr.id}`}
                        onClick={() => {
                          const payloadLines = lines
                            .map((line) => {
                              const remaining = Math.max(
                                0,
                                Number(
                                  (
                                    Number(line.qtyPlannedReturn) - Number(line.qtyPickedUp)
                                  ).toFixed(3)
                                )
                              );
                              const rawVal = pickupQtyMap[line.id] ?? String(remaining);
                              return {
                                lineId: line.id,
                                qtyPickup: Number(rawVal || 0),
                              };
                            })
                            .filter((l) => l.qtyPickup > 0);
                          onValidateVendorPickup(vr.id, {
                            lines: payloadLines,
                            notes: pickupNoteMap[vr.id] || undefined,
                          });
                        }}
                        className="px-3 py-1 rounded text-white text-[11px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
                        style={{ backgroundColor: accentColor }}
                      >
                        {busyId === `pickup-vr-${vr.id}` && (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        )}
                        <span>{t('inventory.quarantine.btnValidatePickup')}</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
            {filteredVendorReturns.length === 0 && (
              <OdooSearchEmptyState
                hasActiveFilter={Boolean(q)}
                title={
                  q
                    ? t('inventory.quarantine.emptyVrFiltered')
                    : t('inventory.quarantine.emptyVr')
                }
                onReset={() => setSearch('')}
                resetLabel={t('common.resetSearch')}
              />
            )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* MODAL: CATAT GOODS RECEIPT (KARANTINA) */}
      {showGrModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-md shadow-xl border border-slate-200 w-full max-w-2xl overflow-hidden text-xs">
            <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                {t('inventory.quarantine.grModalTitle')}
              </h3>
              <button
                type="button"
                onClick={() => setShowGrModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
              <div className="bg-amber-50 border border-amber-200 rounded p-3 text-[11px] text-amber-900">
                {t('inventory.quarantine.grModalInfo1')} <strong>WH-SHI/Quarantine</strong> {t('inventory.quarantine.grModalInfo2')}{' '}
                <strong>{t('inventory.quarantine.grModalInfo3')}</strong> {t('inventory.quarantine.grModalInfo4')}{' '}
                <strong>Trading</strong>.
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t('inventory.quarantine.grPoLabel')}
                  </label>
                  <select
                    value={grPoId}
                    onChange={(e) => loadGrDraftForPo(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                  >
                    {receivablePos.length === 0 && (
                      <option value={0}>{t('inventory.quarantine.grNoPo')}</option>
                    )}
                    {receivablePos.map((po) => (
                      <option key={po.id} value={po.id}>
                        {po.poNumber} — {partnerMap.get(po.supplierId)?.name || t('inventory.quarantine.vendorFallback')}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t('inventory.quarantine.grDateLabel')}
                  </label>
                  <input
                    type="date"
                    value={grDate}
                    onChange={(e) => setGrDate(e.target.value)}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t('inventory.quarantine.grSjLabel')}
                  </label>
                  <input
                    type="text"
                    value={grVendorSj}
                    onChange={(e) => setGrVendorSj(e.target.value)}
                    placeholder={t('inventory.quarantine.grSjPlaceholder')}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">{t('inventory.quarantine.grNotesLabel')}</label>
                  <input
                    type="text"
                    value={grNotes}
                    onChange={(e) => setGrNotes(e.target.value)}
                    placeholder={t('inventory.quarantine.grNotesPlaceholder')}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
                  />
                </div>
              </div>

              {grLineDrafts.length > 0 && (
                <div className="border border-slate-200 rounded overflow-hidden">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                        <th className="py-2 px-3">{t('inventory.quarantine.colMaterialItem')}</th>
                        <th className="py-2 px-3 text-right">{t('inventory.quarantine.colPoRemaining')}</th>
                        <th className="py-2 px-3 text-right">{t('inventory.quarantine.colQtyReceive')}</th>
                        <th className="py-2 px-3">{t('inventory.quarantine.colLotNo')}</th>
                        <th className="py-2 px-3">{t('inventory.quarantine.colExpired')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {grLineDrafts.map((line, idx) => (
                        <tr key={`${line.productId}-${idx}`}>
                          <td className="py-2 px-3 font-medium text-slate-900">
                            {line.productName}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-slate-500">
                            {formatQty(line.remainingQty)} {line.uom}
                          </td>
                          <td className="py-2 px-3 text-right">
                            <input
                              type="number"
                              min={0}
                              max={line.remainingQty}
                              step="0.01"
                              value={line.qtyReceived}
                              onChange={(e) => {
                                const val = e.target.value;
                                setGrLineDrafts((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, qtyReceived: val } : item
                                  )
                                );
                              }}
                              className="w-24 text-right px-2 py-1 border border-slate-300 rounded font-mono"
                            />
                          </td>
                          <td className="py-2 px-3">
                            <input
                              type="text"
                              value={line.lotNumber}
                              onChange={(e) => {
                                const val = e.target.value;
                                setGrLineDrafts((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, lotNumber: val } : item
                                  )
                                );
                              }}
                              className="w-32 px-2 py-1 border border-slate-300 rounded font-mono"
                            />
                          </td>
                          <td className="py-2 px-3">
                            <input
                              type="date"
                              value={line.expiryDate}
                              onChange={(e) => {
                                const val = e.target.value;
                                setGrLineDrafts((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, expiryDate: val } : item
                                  )
                                );
                              }}
                              className="px-2 py-1 border border-slate-300 rounded font-mono"
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={grCreateQc}
                  onChange={(e) => setGrCreateQc(e.target.checked)}
                  className="accent-[#2E7D32]"
                />
                <span className="font-medium text-slate-700">
                  {t('inventory.quarantine.grAutoQcLabel')}
                </span>
              </label>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowGrModal(false)}
                className="px-3.5 py-1.5 border border-slate-300 rounded bg-white text-slate-700"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                disabled={
                  busyId === 'create-gr' ||
                  !grPoId ||
                  grLineDrafts.every((l) => Number(l.qtyReceived || 0) <= 0)
                }
                onClick={async () => {
                  await onCreateGoodsReceipt({
                    poId: grPoId,
                    vendorDeliveryNote: grVendorSj || undefined,
                    receivedDate: grDate,
                    notes: grNotes || undefined,
                    createQcForm: grCreateQc,
                    lines: grLineDrafts
                      .filter((l) => Number(l.qtyReceived || 0) > 0)
                      .map((l) => ({
                        poLineId: l.poLineId,
                        productId: l.productId,
                        qtyReceived: Number(l.qtyReceived),
                        lotNumber: l.lotNumber || undefined,
                        expiryDate: l.expiryDate || undefined,
                      })),
                  });
                  setShowGrModal(false);
                }}
                className="px-4 py-1.5 rounded text-white font-semibold disabled:opacity-50 inline-flex items-center gap-1.5"
                style={{ backgroundColor: accentColor }}
              >
                {busyId === 'create-gr' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{t('inventory.quarantine.btnSaveGr')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CATAT REJECT PRODUKSI / INTERNAL */}
      {showManualRejectModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-md shadow-xl border border-slate-200 w-full max-w-md overflow-hidden text-xs">
            <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                {t('inventory.quarantine.rejModalTitle')}
              </h3>
              <button
                type="button"
                onClick={() => setShowManualRejectModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {t('inventory.quarantine.rejSourceLabel')}
                </label>
                <select
                  value={manualRejectSource}
                  onChange={(e) =>
                    setManualRejectSource(e.target.value as 'production' | 'internal')
                  }
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                >
                  <option value="production">{t('inventory.quarantine.rejSourceProd')}</option>
                  <option value="internal">{t('inventory.quarantine.rejSourceInternal')}</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t('inventory.quarantine.rejProductLabel')}</label>
                <OdooMany2One<LookupProductItem>
                  entity="products"
                  source="inventory"
                  value={manualRejectProductId > 0 ? manualRejectProductId : null}
                  selectedLabel={(() => {
                    const p = productMap.get(manualRejectProductId);
                    return p ? `[${p.sku}] ${p.name}` : undefined;
                  })()}
                  placeholder={t('inventory.quarantine.rejProductLabel')}
                  getLabel={(p) => `[${p.sku}] ${p.name}`}
                  getSublabel={(p) => p.uom || undefined}
                  onChange={(id) => {
                    const nextId = id ?? 0;
                    setManualRejectProductId(nextId);
                    if (nextId !== manualRejectProductId) setManualRejectLotId('');
                  }}
                  inputClassName="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {t('inventory.quarantine.rejLotLabel')}
                </label>
                <OdooMany2One<LookupLotItem>
                  entity="lots"
                  source="inventory"
                  value={manualRejectLotId ? Number(manualRejectLotId) || null : null}
                  selectedLabel={(() => {
                    if (!manualRejectLotId) return undefined;
                    const l = lotMap.get(Number(manualRejectLotId));
                    return l
                      ? `${l.lotNumber} (${l.warehouseLocation} · ${formatQty(l.qtyOnHand)})`
                      : undefined;
                  })()}
                  extraParams={{
                    productId: manualRejectProductId > 0 ? manualRejectProductId : undefined,
                    excludeLocation: 'WH-SHI/Reject',
                    inStockOnly: '1',
                  }}
                  disabled={manualRejectProductId <= 0}
                  allowClear
                  placeholder={t('inventory.quarantine.rejNoLotOpt')}
                  getLabel={(l) =>
                    `${l.lotNumber} (${l.warehouseLocation} · ${formatQty(l.qtyOnHand)})`
                  }
                  getSublabel={(l) => (l.expiryDate ? `ED ${l.expiryDate}` : undefined)}
                  onChange={(id) => setManualRejectLotId(id ? String(id) : '')}
                  inputClassName="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t('inventory.quarantine.rejQtyLabel')}</label>
                <input
                  type="number"
                  min={0.01}
                  step="0.01"
                  value={manualRejectQty}
                  onChange={(e) => setManualRejectQty(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t('inventory.quarantine.rejReasonLabel')}</label>
                <input
                  type="text"
                  value={manualRejectReason}
                  onChange={(e) => setManualRejectReason(e.target.value)}
                  placeholder={t('inventory.quarantine.rejReasonPlaceholder')}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
                />
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowManualRejectModal(false)}
                className="px-3.5 py-1.5 border border-slate-300 rounded bg-white text-slate-700"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                disabled={
                  busyId === 'create-manual-reject' ||
                  !manualRejectProductId ||
                  Number(manualRejectQty || 0) <= 0
                }
                onClick={async () => {
                  await onCreateManualReject({
                    rejectSource: manualRejectSource,
                    productId: manualRejectProductId,
                    lotId: manualRejectLotId ? Number(manualRejectLotId) : null,
                    qtyRejected: Number(manualRejectQty),
                    reason: manualRejectReason || undefined,
                  });
                  setShowManualRejectModal(false);
                }}
                className="px-4 py-1.5 rounded text-white font-semibold bg-rose-700 hover:bg-rose-800 disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                {busyId === 'create-manual-reject' && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                )}
                <span>{t('inventory.quarantine.btnSaveRej')}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
