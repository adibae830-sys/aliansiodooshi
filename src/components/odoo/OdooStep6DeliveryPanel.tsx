import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Loader2,
  PackageCheck,
  Plus,
  Send,
  Truck,
  X,
} from 'lucide-react';
import {
  CustomerDeliveryOrder,
  DeliveryInstruction,
  ErpWorkspace,
  InternalWarehouseDo,
  StockLot,
} from '../../types/erp';
import { formatDate, formatQty } from '../../lib/format';
import { useI18n } from '../../lib/i18n';
import { OdooAppKey } from './OdooAppSwitcher';
import { DocumentPdfActionGroup } from './DocumentPdfActionGroup';
import { OdooSearchBar, OdooSearchEmptyState } from './OdooSearchBar';
import { SkeletonTable } from '../ui/Skeleton';
import { OdooMany2One, type LookupLotItem } from './OdooMany2One';

export interface CreateDiPayload {
  salesOrderId: number;
  shippingAddress?: string;
  recipientName?: string;
  recipientPhone?: string;
  requestedShipDate?: string;
  instructionNotes?: string;
  autoSend?: boolean;
  autoCreateInternalDo?: boolean;
  lines?: Array<{
    soLineId: number;
    qtyInstructed: number;
    preferredLotId?: number | null;
    preferredBatchNumber?: string | null;
  }>;
}

export interface PickInternalDoPayload {
  autoFefo?: boolean;
  lines?: Array<{
    lineId?: number;
    productId?: number;
    lotId?: number | null;
    qtyIssuedActual: number;
  }>;
}

export interface CreateCustomerDoPayload {
  internalWarehouseDoId: number;
  tradingSalesOrderId?: number | null;
  shippingAddress?: string;
  carrierName?: string;
  driverName?: string;
  vehiclePlate?: string;
  trackingNumber?: string;
  notes?: string;
}

interface OdooStep6DeliveryPanelProps {
  data: ErpWorkspace;
  busyId: string | null;
  isLoading?: boolean;
  onCreateDi?: (payload: CreateDiPayload) => Promise<void>;
  onSendDi?: (diId: number, autoCreateInternalDo?: boolean) => Promise<void>;
  onCreateInternalDo?: (payload: {
    deliveryInstructionId?: number | null;
    salesOrderId?: number | null;
    scheduledDate?: string;
    notes?: string;
  }) => Promise<void>;
  onPickInternalDo?: (doId: number, payload: PickInternalDoPayload) => Promise<void>;
  onValidateInternalDo?: (doId: number) => Promise<void>;
  onCreateCustomerDo?: (payload: CreateCustomerDoPayload) => Promise<void>;
  onUpdateCustomerDoTracking?: (
    custDoId: number,
    payload: {
      trackingStatus?: 'preparing' | 'dispatched' | 'in_transit' | 'delivered_to_customer';
      carrierName?: string;
      driverName?: string;
      vehiclePlate?: string;
      trackingNumber?: string;
      notes?: string;
    }
  ) => Promise<void>;
  onJumpToApp?: (app: OdooAppKey) => void;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

const DI_STATUS_KEYS: Record<string, string> = {
  draft: 'inventory.delivery.diStatusDraft',
  sent_to_warehouse: 'inventory.delivery.diStatusSent',
  in_progress: 'inventory.delivery.diStatusInProgress',
  completed: 'inventory.delivery.diStatusCompleted',
  cancelled: 'inventory.delivery.diStatusCancelled',
};

const INT_DO_STATUS_KEYS: Record<string, string> = {
  draft: 'inventory.delivery.intDoStatusDraft',
  picking: 'inventory.delivery.intDoStatusPicking',
  ready: 'inventory.delivery.intDoStatusReady',
  done: 'inventory.delivery.intDoStatusDone',
  cancelled: 'inventory.delivery.intDoStatusCancelled',
};

const TRACKING_STATUS_KEYS: Record<string, string> = {
  preparing: 'inventory.delivery.trackPreparing',
  dispatched: 'inventory.delivery.trackDispatched',
  in_transit: 'inventory.delivery.trackInTransit',
  delivered_to_customer: 'inventory.delivery.trackDelivered',
  cancelled: 'inventory.delivery.trackCancelled',
};

export function OdooStep6DeliveryPanel({
  data,
  busyId,
  isLoading = false,
  onCreateDi,
  onSendDi,
  onCreateInternalDo,
  onPickInternalDo,
  onValidateInternalDo,
  onCreateCustomerDo,
  onUpdateCustomerDoTracking,
  onJumpToApp,
}: OdooStep6DeliveryPanelProps) {
  const { t } = useI18n();
  const isTrading = data.activeCompany?.companyRole === 'trading';
  const accentColor = data.appSettings?.accentColor || (isTrading ? '#017E84' : '#2E7D32');

  const [shiTab, setShiTab] = useState<'fg_ready' | 'di' | 'internal_do'>('fg_ready');
  const [tradingTab, setTradingTab] = useState<'ready_int_do' | 'customer_do'>('ready_int_do');
  const [search, setSearch] = useState('');

  // Modal: Create DI (SHI)
  const [diModalOpen, setDiModalOpen] = useState(false);
  const [diSoId, setDiSoId] = useState<number>(0);
  const [diAddress, setDiAddress] = useState('');
  const [diRecipient, setDiRecipient] = useState('');
  const [diPhone, setDiPhone] = useState('');
  const [diShipDate, setDiShipDate] = useState(todayIso());
  const [diNotes, setDiNotes] = useState('');
  const [diAutoSend, setDiAutoSend] = useState(true);
  const [diAutoCreateIntDo, setDiAutoCreateIntDo] = useState(true);
  const [diLineDrafts, setDiLineDrafts] = useState<
    Array<{
      soLineId: number;
      productId: number;
      label: string;
      uom: string;
      remainingQty: number;
      qtyInstructed: number;
      preferredLotId: number;
    }>
  >([]);

  // Modal: Pick Internal DO (SHI)
  const [pickDo, setPickDo] = useState<InternalWarehouseDo | null>(null);
  const [pickAutoFefo, setPickAutoFefo] = useState(true);
  const [pickLineInputs, setPickLineInputs] = useState<
    Array<{
      lineId: number;
      productId: number;
      lotId: number;
      qtyIssuedActual: number;
    }>
  >([]);

  // Modal: Create Customer DO / Surat Jalan (Trading)
  const [custDoModalIntDo, setCustDoModalIntDo] = useState<InternalWarehouseDo | null>(null);
  const [custAddress, setCustAddress] = useState('');
  const [custCarrier, setCustCarrier] = useState('');
  const [custDriver, setCustDriver] = useState('');
  const [custPlate, setCustPlate] = useState('');
  const [custTrackingNo, setCustTrackingNo] = useState('');
  const [custNotes, setCustNotes] = useState('');

  const partnerMap = useMemo(() => new Map(data.partners.map((p) => [p.id, p])), [data.partners]);
  const productMap = useMemo(() => new Map(data.products.map((p) => [p.id, p])), [data.products]);
  const soMap = useMemo(() => new Map(data.salesOrders.map((s) => [s.id, s])), [data.salesOrders]);
  const companyMap = useMemo(() => {
    const all = [...(data.allCompanies || []), ...(data.companies || [])];
    return new Map(all.map((c) => [c.id, c]));
  }, [data.allCompanies, data.companies]);

  const deliveryInstructions = data.deliveryInstructions || [];
  const diLines = data.deliveryInstructionLines || [];
  const internalDos = data.internalWarehouseDos || [];
  const internalDoLines = data.internalWarehouseDoLines || [];
  const customerDos = data.customerDeliveryOrders || [];
  const customerDoLines = data.customerDeliveryOrderLines || [];
  const soLinesAll = data.salesOrderLines || [];

  // Open Internal DO reservations per FG lot
  const reservedByLotId = useMemo(() => {
    const openDoIds = new Set(
      internalDos.filter((d) => !d.stockDeducted && d.status !== 'cancelled').map((d) => d.id)
    );
    const map = new Map<number, number>();
    internalDoLines.forEach((l) => {
      if (!l.lotId || !openDoIds.has(l.internalDoId)) return;
      const qty = Number(l.qtyIssuedActual || 0) > 0 ? Number(l.qtyIssuedActual) : Number(l.qtyPlanned || 0);
      map.set(l.lotId, (map.get(l.lotId) || 0) + qty);
    });
    return map;
  }, [internalDos, internalDoLines]);

  // FG Ready in WH-SHI/FG sorted FEFO
  const fgReadyLots = useMemo(() => {
    return (data.stockLots || [])
      .filter((lot) => {
        const loc = (lot.warehouseLocation || '').trim();
        const isFgLoc = loc === 'WH-SHI/FG' || loc === 'WH/Finished-Goods';
        return (
          isFgLoc &&
          (lot.stockStatus || 'available') === 'available' &&
          lot.qcStatus === 'passed' &&
          Number(lot.qtyOnHand || 0) > 0
        );
      })
      .sort((a, b) => {
        const expA = a.expiryDate || '9999-12-31';
        const expB = b.expiryDate || '9999-12-31';
        if (expA !== expB) return expA.localeCompare(expB);
        return a.id - b.id;
      });
  }, [data.stockLots]);

  // Open draft DI qty per soLineId (because qtyInstructed column tracks sent+open, draft DIs sit separately)
  const openDraftQtyBySoLine = useMemo(() => {
    const draftDiIds = new Set(
      deliveryInstructions.filter((d) => d.status === 'draft').map((d) => d.id)
    );
    const map = new Map<number, number>();
    diLines.forEach((l) => {
      if (!draftDiIds.has(l.deliveryInstructionId)) return;
      map.set(l.soLineId, (map.get(l.soLineId) || 0) + Number(l.qtyInstructed || 0));
    });
    return map;
  }, [deliveryInstructions, diLines]);

  const shiConfirmedSos = useMemo(() => {
    return data.salesOrders.filter(
      (so) =>
        !isTrading &&
        so.state !== 'draft' &&
        so.state !== 'cancelled' &&
        (so.soScope === 'shi_maklon_service' || !so.soScope)
    );
  }, [data.salesOrders, isTrading]);

  const diIdsWithActiveInternalDo = useMemo(() => {
    const set = new Set<number>();
    internalDos.forEach((d) => {
      if (d.deliveryInstructionId && d.status !== 'cancelled') {
        set.add(d.deliveryInstructionId);
      }
    });
    return set;
  }, [internalDos]);

  const internalDoIdsWithActiveCustDo = useMemo(() => {
    const set = new Set<number>();
    customerDos.forEach((c) => {
      if (c.trackingStatus !== 'cancelled') {
        set.add(c.internalWarehouseDoId);
      }
    });
    return set;
  }, [customerDos]);

  const tradingReadyInternalDos = useMemo(() => {
    return internalDos.filter(
      (d) =>
        d.status === 'done' &&
        d.stockDeducted &&
        !internalDoIdsWithActiveCustDo.has(d.id)
    );
  }, [internalDos, internalDoIdsWithActiveCustDo]);

  const openDiModalForSo = (targetSoId?: number) => {
    const chosenSo =
      (targetSoId ? shiConfirmedSos.find((s) => s.id === targetSoId) : shiConfirmedSos[0]) || null;
    if (!chosenSo) return;
    populateDiModalFromSo(chosenSo.id);
    setDiModalOpen(true);
  };

  const populateDiModalFromSo = (soId: number) => {
    setDiSoId(soId);
    const so = soMap.get(soId);
    if (!so) {
      setDiLineDrafts([]);
      return;
    }
    const partner = partnerMap.get(so.finalCustomerId || so.clientId);
    setDiAddress(partner?.address || partner?.city || 'Gudang Tujuan Customer');
    setDiRecipient(partner?.name || '');
    setDiPhone(partner?.phone || '');
    setDiShipDate(so.commitmentDate || todayIso());
    setDiNotes('');

    const lines = soLinesAll.filter((l) => l.salesOrderId === so.id && l.lineType === 'product' && l.productId);
    const sourceRows =
      lines.length > 0
        ? lines.map((l) => {
            const draftQ = openDraftQtyBySoLine.get(l.id) || 0;
            const instructedQ = Number(l.qtyInstructed || 0);
            const rem = Math.max(0, Math.round((Number(l.qtyOrdered || 0) - instructedQ - draftQ) * 100) / 100);
            const fefoLot = fgReadyLots.find((lot) => lot.productId === l.productId);
            const prod = l.productId ? productMap.get(l.productId) : undefined;
            return {
              soLineId: l.id,
              productId: l.productId!,
              label: l.description || prod?.name || t('inventory.delivery.fallbackHerbalProd'),
              uom: l.uom || prod?.uom || 'Unit',
              remainingQty: rem,
              qtyInstructed: rem,
              preferredLotId: fefoLot?.id || 0,
            };
          })
        : so.productId
          ? [
              {
                soLineId: 0,
                productId: so.productId,
                label: productMap.get(so.productId)?.name || t('inventory.delivery.fallbackMaklonProd'),
                uom: productMap.get(so.productId)?.uom || 'Unit',
                remainingQty: Math.max(0, Number(so.qtyOrdered || 0) - Number(so.qtyDelivered || 0)),
                qtyInstructed: Math.max(0, Number(so.qtyOrdered || 0) - Number(so.qtyDelivered || 0)),
                preferredLotId: fgReadyLots.find((lot) => lot.productId === so.productId)?.id || 0,
              },
            ]
          : [];

    setDiLineDrafts(sourceRows);
  };

  const openPickModal = (intDo: InternalWarehouseDo) => {
    const lines = internalDoLines.filter((l) => l.internalDoId === intDo.id);
    setPickDo(intDo);
    setPickAutoFefo(true);
    setPickLineInputs(
      lines.map((l) => {
        const defaultLot =
          l.lotId ||
          fgReadyLots.find((lot) => lot.productId === l.productId)?.id ||
          0;
        return {
          lineId: l.id,
          productId: l.productId,
          lotId: defaultLot,
          qtyIssuedActual: Number(l.qtyIssuedActual || 0) > 0 ? Number(l.qtyIssuedActual) : Number(l.qtyPlanned || 0),
        };
      })
    );
  };

  const openCustDoModal = (intDo: InternalWarehouseDo) => {
    const partner = intDo.customerId ? partnerMap.get(intDo.customerId) : undefined;
    const trdSo = intDo.tradingSalesOrderId ? soMap.get(intDo.tradingSalesOrderId) : undefined;
    const trdClient = trdSo ? partnerMap.get(trdSo.clientId) : undefined;
    setCustDoModalIntDo(intDo);
    setCustAddress(
      intDo.shippingAddress || trdClient?.address || trdClient?.city || partner?.address || 'Alamat Customer'
    );
    setCustCarrier('');
    setCustDriver('');
    setCustPlate('');
    setCustTrackingNo('');
    setCustNotes('');
  };

  const q = search.trim().toLowerCase();

  // Filter lists
  const filteredFgLots = fgReadyLots.filter((lot) => {
    if (!q) return true;
    const prod = productMap.get(lot.productId);
    return (
      lot.lotNumber.toLowerCase().includes(q) ||
      (prod?.name || '').toLowerCase().includes(q) ||
      (prod?.sku || '').toLowerCase().includes(q)
    );
  });

  const filteredDis = deliveryInstructions.filter((di) => {
    if (!q) return true;
    const so = soMap.get(di.salesOrderId);
    const cust = di.customerId ? partnerMap.get(di.customerId) : undefined;
    return (
      di.diNumber.toLowerCase().includes(q) ||
      (so?.orderNumber || '').toLowerCase().includes(q) ||
      (cust?.name || '').toLowerCase().includes(q) ||
      di.shippingAddress.toLowerCase().includes(q)
    );
  });

  const filteredInternalDos = internalDos.filter((d) => {
    if (!q) return true;
    const so = soMap.get(d.salesOrderId);
    const cust = d.customerId ? partnerMap.get(d.customerId) : undefined;
    return (
      d.doNumber.toLowerCase().includes(q) ||
      (so?.orderNumber || '').toLowerCase().includes(q) ||
      (cust?.name || '').toLowerCase().includes(q)
    );
  });

  const filteredCustDos = customerDos.filter((c) => {
    if (!q) return true;
    const cust = c.customerId ? partnerMap.get(c.customerId) : undefined;
    const trdSo = c.tradingSalesOrderId ? soMap.get(c.tradingSalesOrderId) : undefined;
    return (
      c.suratJalanNumber.toLowerCase().includes(q) ||
      (cust?.name || '').toLowerCase().includes(q) ||
      (trdSo?.orderNumber || '').toLowerCase().includes(q) ||
      (c.trackingNumber || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4">
      {/* Header Strip — Clean unboxed role context & action */}
      <div className="bg-white border border-slate-200 rounded px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-slate-900">
              {isTrading
                ? t('inventory.delivery.headerTitleTrading')
                : t('inventory.delivery.headerTitleShi')}
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {isTrading
              ? t('inventory.delivery.headerSubTrading')
              : t('inventory.delivery.headerSubShi')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <OdooSearchBar
            search={search}
            onSearchChange={setSearch}
            placeholder={t('inventory.delivery.searchPlaceholder')}
            showFilters={false}
            showGroupBy={false}
            showFavorites={false}
            maxWidthClass="max-w-xs"
            className="w-64 flex-none"
          />
          {!isTrading && onCreateDi && shiConfirmedSos.length > 0 && (
            <button
              type="button"
              onClick={() => openDiModalForSo()}
              className="px-3 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5 active:scale-95 transition-transform"
              style={{ backgroundColor: accentColor }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t('inventory.delivery.btnCreateDi')}</span>
            </button>
          )}
          {onJumpToApp && (
            <button
              type="button"
              onClick={() => onJumpToApp('invoicing')}
              className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded"
            >
              {isTrading ? t('inventory.delivery.btnCustomerInv') : t('inventory.delivery.btnMaklonInv')}
            </button>
          )}
        </div>
      </div>

      {/* Role-separated Tab Bar */}
      {!isTrading ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 pt-2 rounded-t border-x border-t">
          <div className="flex flex-wrap items-center gap-1">
            {[
              {
                key: 'fg_ready' as const,
                label: t('inventory.delivery.tabFgReady', { n: fgReadyLots.length }),
              },
              {
                key: 'di' as const,
                label: t('inventory.delivery.tabDi', { n: deliveryInstructions.length }),
              },
              {
                key: 'internal_do' as const,
                label: t('inventory.delivery.tabInternalDo', { n: internalDos.length }),
              },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setShiTab(tab.key)}
                className={`px-3.5 py-2 text-xs font-medium border-b-2 transition-colors ${
                  shiTab === tab.key
                    ? 'border-[#2E7D32] text-slate-900 font-semibold'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="text-[11px] text-slate-500 pb-2 font-mono tabular-nums">
            {t('inventory.delivery.shiSummary', {
              soCount: shiConfirmedSos.length,
              doCount: internalDos.filter((d) => !d.stockDeducted && d.status !== 'cancelled').length,
            })}
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 pt-2 rounded-t border-x border-t">
          <div className="flex flex-wrap items-center gap-1">
            {[
              {
                key: 'ready_int_do' as const,
                label: t('inventory.delivery.tabReadyIntDo', { n: tradingReadyInternalDos.length }),
              },
              {
                key: 'customer_do' as const,
                label: t('inventory.delivery.tabCustomerDo', { n: customerDos.length }),
              },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setTradingTab(tab.key)}
                className={`px-3.5 py-2 text-xs font-medium border-b-2 transition-colors ${
                  tradingTab === tab.key
                    ? 'border-[#017E84] text-slate-900 font-semibold'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="text-[11px] text-slate-500 pb-2 font-mono tabular-nums">
            {t('inventory.delivery.tradingSummary', {
              intCount: tradingReadyInternalDos.length,
              cdoCount: customerDos.length,
            })}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* PT SHI: TAB 1 - FG READY TO SHIP + SO DELIVERY READINESS              */}
      {/* ===================================================================== */}
      {!isTrading && shiTab === 'fg_ready' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800">
                {t('inventory.delivery.fgTableTitle')}
              </span>
              <span className="text-[11px] text-slate-500">
                {t('inventory.delivery.fgTableSub')}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                    <th className="py-2 px-4">{t('inventory.delivery.colLotBatch')}</th>
                    <th className="py-2 px-4">{t('inventory.delivery.colProductFg')}</th>
                    <th className="py-2 px-4">Owner</th>
                    <th className="py-2 px-4">{t('inventory.delivery.colLocation')}</th>
                    <th className="py-2 px-4">{t('inventory.delivery.colExpiryFefo')}</th>
                    <th className="py-2 px-4 text-right">{t('inventory.delivery.colOnHand')}</th>
                    <th className="py-2 px-4 text-right">{t('inventory.delivery.colReservedDo')}</th>
                    <th className="py-2 px-4 text-right">{t('inventory.delivery.colReadyShip')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {isLoading ? (
                    <SkeletonTable bodyOnly rows={5} cols={8} />
                  ) : (
                    <>
                  {filteredFgLots.map((lot: StockLot, idx) => {
                    const prod = productMap.get(lot.productId);
                    const ownerCo = lot.ownerCompanyId ? companyMap.get(lot.ownerCompanyId) : null;
                    const onHand = Number(lot.qtyOnHand || 0);
                    const reserved = reservedByLotId.get(lot.id) || 0;
                    const avail = Math.max(0, Math.round((onHand - reserved) * 100) / 100);
                    return (
                      <tr key={lot.id} className="hover:bg-slate-50">
                        <td className="py-2 px-4 font-mono font-semibold text-slate-900">
                          {lot.lotNumber}
                          {idx === 0 && (
                            <span className="ml-2 text-[10px] font-sans font-medium text-[#2E7D32]">
                              FEFO #1
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-4">
                          <div className="font-medium text-slate-800">{prod?.name || t('inventory.quarantine.productFallback', { id: lot.productId })}</div>
                          <div className="text-[10px] font-mono text-slate-400">{prod?.sku}</div>
                        </td>
                        <td className="py-2 px-4 text-slate-700">
                          {ownerCo?.shortName || ownerCo?.legalName || 'Trading'}
                        </td>
                        <td className="py-2 px-4 font-mono text-[11px] text-slate-600">
                          {lot.warehouseLocation || 'WH-SHI/FG'}
                        </td>
                        <td className="py-2 px-4 font-mono text-slate-700">
                          {lot.expiryDate || '-'}
                        </td>
                        <td className="py-2 px-4 text-right font-mono tabular-nums text-slate-700">
                          {formatQty(onHand)} {prod?.uom}
                        </td>
                        <td className="py-2 px-4 text-right font-mono tabular-nums text-amber-700">
                          {formatQty(reserved)}
                        </td>
                        <td className="py-2 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700">
                          {formatQty(avail)} {prod?.uom}
                        </td>
                      </tr>
                    );
                  })}
                  {filteredFgLots.length === 0 && (
                    <tr>
                      <td colSpan={8} className="p-0">
                        <OdooSearchEmptyState
                          hasActiveFilter={Boolean(q)}
                          title={
                            q
                              ? t('inventory.delivery.emptyFgFiltered')
                              : t('inventory.delivery.emptyFg')
                          }
                          onReset={() => setSearch('')}
                          resetLabel={t('inventory.quarantine.resetSearch')}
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

          <div className="bg-white border border-slate-200 rounded overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800">
                {t('inventory.delivery.soProgressTitle')}
              </span>
              <span className="text-[11px] text-slate-500">
                {t('inventory.delivery.soProgressSub')}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                    <th className="py-2 px-4">{t('inventory.delivery.colSoShi')}</th>
                    <th className="py-2 px-4">{t('inventory.delivery.colPoCust')}</th>
                    <th className="py-2 px-4">{t('inventory.quarantine.colProduct')}</th>
                    <th className="py-2 px-4 text-right">{t('inventory.delivery.colOrder')}</th>
                    <th className="py-2 px-4 text-right">{t('inventory.delivery.colInstructed')}</th>
                    <th className="py-2 px-4 text-right">{t('inventory.delivery.colDelivered')}</th>
                    <th className="py-2 px-4">{t('inventory.delivery.colDelInvStatus')}</th>
                    <th className="py-2 px-4 text-right">{t('inventory.quarantine.colAction')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {shiConfirmedSos.map((so) => {
                    const lines = soLinesAll.filter(
                      (l) => l.salesOrderId === so.id && l.lineType === 'product'
                    );
                    const totalOrd =
                      lines.length > 0
                        ? lines.reduce((s, l) => s + Number(l.qtyOrdered || 0), 0)
                        : Number(so.qtyOrdered || 0);
                    const totalInst =
                      lines.length > 0
                        ? lines.reduce(
                            (s, l) =>
                              s + Number(l.qtyInstructed || 0) + (openDraftQtyBySoLine.get(l.id) || 0),
                            0
                          )
                        : Number(so.qtyDelivered || 0);
                    const totalDel =
                      lines.length > 0
                        ? lines.reduce((s, l) => s + Number(l.qtyDelivered || 0), 0)
                        : Number(so.qtyDelivered || 0);
                    const remToInstruct = Math.max(0, Math.round((totalOrd - totalInst) * 100) / 100);
                    const prod = so.productId ? productMap.get(so.productId) : undefined;
                    const cust = partnerMap.get(so.finalCustomerId || so.clientId);
                    return (
                      <tr key={so.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4 font-mono font-semibold text-slate-900">
                          {so.orderNumber}
                        </td>
                        <td className="py-2.5 px-4 text-slate-700">
                          {so.tradingPoRef ? `${so.tradingPoRef} · ` : ''}
                          {cust?.name || 'Trading'}
                        </td>
                        <td className="py-2.5 px-4 text-slate-800">
                          {prod?.name || t('inventory.delivery.itemCount', { n: lines.length })}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                          {formatQty(totalOrd)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-sky-700">
                          {formatQty(totalInst)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700">
                          {formatQty(totalDel)}
                        </td>
                        <td className="py-2.5 px-4 text-[11px] text-slate-600">
                          {so.deliveryStatus || (totalDel > 0 ? 'partial' : 'nothing')} ·{' '}
                          {so.invoiceStatus || 'no'}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          {onCreateDi && remToInstruct > 0.001 ? (
                            <button
                              type="button"
                              onClick={() => openDiModalForSo(so.id)}
                              className="px-2.5 py-1 text-[11px] font-semibold text-white rounded inline-flex items-center gap-1"
                              style={{ backgroundColor: accentColor }}
                            >
                              <ClipboardList className="w-3 h-3" />
                              <span>{t('inventory.delivery.btnCreateDiQty', { qty: formatQty(remToInstruct) })}</span>
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400">{t('inventory.delivery.fullyInstructed')}</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {shiConfirmedSos.length === 0 && (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-400">
                        {t('inventory.delivery.emptyShiSo')}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* PT SHI: TAB 2 - DELIVERY INSTRUCTIONS                                 */}
      {/* ===================================================================== */}
      {!isTrading && shiTab === 'di' && (
        <div className="bg-white border border-slate-200 rounded overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-600">
                  <th className="py-2.5 px-4">{t('inventory.delivery.colDiNo')}</th>
                  <th className="py-2.5 px-4">{t('inventory.delivery.colSoDest')}</th>
                  <th className="py-2.5 px-4">{t('inventory.delivery.colShipDate')}</th>
                  <th className="py-2.5 px-4">{t('inventory.delivery.colItemsPrefBatch')}</th>
                  <th className="py-2.5 px-4">{t('common.status')}</th>
                  <th className="py-2.5 px-4 text-right">{t('inventory.quarantine.colAction')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading ? (
                  <SkeletonTable bodyOnly rows={5} cols={6} />
                ) : (
                  <>
                {filteredDis.map((di: DeliveryInstruction) => {
                  const so = soMap.get(di.salesOrderId);
                  const cust = di.customerId ? partnerMap.get(di.customerId) : undefined;
                  const lines = diLines.filter((l) => l.deliveryInstructionId === di.id);
                  const hasActiveDo = diIdsWithActiveInternalDo.has(di.id);
                  return (
                    <tr key={di.id} className="hover:bg-slate-50 align-top">
                      <td className="py-2.5 px-4 font-mono font-semibold text-[#017E84]">
                        {di.diNumber}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-mono font-medium text-slate-900">
                          {so?.orderNumber || `SO #${di.salesOrderId}`}
                        </div>
                        <div className="text-[11px] text-slate-600">
                          {cust?.name || di.recipientName || 'Customer'} · {di.shippingAddress}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-600 whitespace-nowrap">
                        {di.requestedShipDate}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="space-y-1">
                          {lines.map((l) => {
                            const prod = productMap.get(l.productId);
                            return (
                              <div key={l.id} className="text-[11px] text-slate-700">
                                <span className="font-medium">{prod?.name || `Prod #${l.productId}`}</span>{' '}
                                ·{' '}
                                <span className="font-mono tabular-nums font-semibold">
                                  {formatQty(l.qtyInstructed)} {prod?.uom || 'Unit'}
                                </span>{' '}
                                ({t('inventory.delivery.fulfilled')} {formatQty(l.qtyFulfilled)})
                                {l.preferredBatchNumber && (
                                  <span className="text-slate-500"> · Pref. {l.preferredBatchNumber}</span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 font-medium text-slate-700">
                        {DI_STATUS_KEYS[di.status] ? t(DI_STATUS_KEYS[di.status]) : di.status}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap space-x-1.5">
                        <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                          <DocumentPdfActionGroup
                            docType="delivery_instruction"
                            docId={di.id}
                            docNumber={di.diNumber}
                            variant="compact"
                            accentColor={accentColor}
                          />
                          {di.status === 'draft' && onSendDi && (
                            <button
                              type="button"
                              disabled={busyId === `send-di-${di.id}`}
                              onClick={() => onSendDi(di.id, true)}
                              className="px-2.5 py-1 text-[11px] font-semibold text-white rounded inline-flex items-center gap-1 disabled:opacity-60"
                              style={{ backgroundColor: accentColor }}
                            >
                              {busyId === `send-di-${di.id}` ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Send className="w-3 h-3" />
                              )}
                              <span>{t('inventory.delivery.btnSendToWh')}</span>
                            </button>
                          )}
                          {di.status === 'sent_to_warehouse' && !hasActiveDo && onCreateInternalDo && (
                            <button
                              type="button"
                              disabled={busyId === `create-int-do-di-${di.id}`}
                              onClick={() =>
                                onCreateInternalDo({
                                  deliveryInstructionId: di.id,
                                  salesOrderId: di.salesOrderId,
                                })
                              }
                              className="px-2.5 py-1 text-[11px] font-semibold bg-[#017E84] text-white rounded inline-flex items-center gap-1 disabled:opacity-60"
                            >
                              {busyId === `create-int-do-di-${di.id}` && (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              )}
                              <span>{t('inventory.delivery.btnCreateInternalDo')}</span>
                            </button>
                          )}
                          {hasActiveDo && (
                            <button
                              type="button"
                              onClick={() => setShiTab('internal_do')}
                              className="text-[11px] font-medium text-[#017E84] hover:underline"
                            >
                              {t('inventory.delivery.linkViewIntDo')}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredDis.length === 0 && (
                  <tr>
                    <td colSpan={6} className="p-0">
                      <OdooSearchEmptyState
                        hasActiveFilter={Boolean(q)}
                        title={
                          q
                            ? t('inventory.delivery.emptyDiFiltered')
                            : t('inventory.delivery.emptyDi')
                        }
                        description={
                          q
                            ? undefined
                            : t('inventory.delivery.emptyDiHint')
                        }
                        onReset={() => setSearch('')}
                        resetLabel={t('inventory.quarantine.resetSearch')}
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
      )}

      {/* ===================================================================== */}
      {/* PT SHI: TAB 3 - INTERNAL WAREHOUSE DO (PICK FEFO + VALIDATE 1X)       */}
      {/* ===================================================================== */}
      {!isTrading && shiTab === 'internal_do' && (
        <div className="bg-white border border-slate-200 rounded overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-600">
                  <th className="py-2.5 px-4">{t('inventory.delivery.colIntDoNo')}</th>
                  <th className="py-2.5 px-4">{t('inventory.delivery.colRefSoDi')}</th>
                  <th className="py-2.5 px-4">{t('inventory.delivery.colStockOwner')}</th>
                  <th className="py-2.5 px-4">{t('inventory.delivery.colItemFefoQty')}</th>
                  <th className="py-2.5 px-4">{t('inventory.delivery.colDeduct1x')}</th>
                  <th className="py-2.5 px-4">{t('common.status')}</th>
                  <th className="py-2.5 px-4 text-right">{t('inventory.quarantine.colWhAction')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading ? (
                  <SkeletonTable bodyOnly rows={5} cols={7} />
                ) : (
                  <>
                {filteredInternalDos.map((intDo) => {
                  const so = soMap.get(intDo.salesOrderId);
                  const di = intDo.deliveryInstructionId
                    ? deliveryInstructions.find((d) => d.id === intDo.deliveryInstructionId)
                    : undefined;
                  const ownerCo = intDo.ownerCompanyId ? companyMap.get(intDo.ownerCompanyId) : null;
                  const lines = internalDoLines.filter((l) => l.internalDoId === intDo.id);
                  const allPicked =
                    lines.length > 0 && lines.every((l) => Number(l.qtyIssuedActual || 0) > 0);
                  return (
                    <tr key={intDo.id} className="hover:bg-slate-50 align-top">
                      <td className="py-2.5 px-4 font-mono font-semibold text-slate-900">
                        {intDo.doNumber}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-mono text-slate-800">{so?.orderNumber || `SO #${intDo.salesOrderId}`}</div>
                        <div className="text-[11px] text-slate-500">
                          {di ? di.diNumber : t('inventory.delivery.directFromSo')} · {intDo.scheduledDate}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-slate-700">
                        {ownerCo?.shortName || 'Trading'}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="space-y-1">
                          {lines.map((l) => {
                            const prod = productMap.get(l.productId);
                            return (
                              <div key={l.id} className="text-[11px] text-slate-700">
                                <span className="font-medium">{prod?.name || `Prod #${l.productId}`}</span>{' '}
                                · {t('inventory.delivery.planned')}{' '}
                                <span className="font-mono tabular-nums">{formatQty(l.qtyPlanned)}</span>
                                {Number(l.qtyIssuedActual || 0) > 0 && (
                                  <>
                                    {' '}
                                    / {t('inventory.delivery.picked')}{' '}
                                    <span className="font-mono tabular-nums font-semibold text-emerald-700">
                                      {formatQty(l.qtyIssuedActual)}
                                    </span>
                                  </>
                                )}
                                {l.batchNumber && (
                                  <span className="text-slate-500 font-mono">
                                    {' '}
                                    · {l.batchNumber}
                                    {l.expiryDate ? ` (ED ${l.expiryDate})` : ''}
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-[11px] font-medium">
                        {intDo.stockDeducted ? (
                          <span className="text-emerald-700">{t('inventory.delivery.yesWhFg')}</span>
                        ) : (
                          <span className="text-slate-500">{t('inventory.delivery.notYet')}</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-[11px] font-medium text-slate-700">
                        {INT_DO_STATUS_KEYS[intDo.status] ? t(INT_DO_STATUS_KEYS[intDo.status]) : intDo.status}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap space-x-1.5">
                        <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                          <DocumentPdfActionGroup
                            docType="internal_do"
                            docId={intDo.id}
                            docNumber={intDo.doNumber}
                            variant="compact"
                            accentColor={accentColor}
                          />
                          {!intDo.stockDeducted && intDo.status !== 'done' && intDo.status !== 'cancelled' && (
                            <>
                              {onPickInternalDo && (
                                <button
                                  type="button"
                                  disabled={busyId === `pick-int-do-${intDo.id}`}
                                  onClick={() => openPickModal(intDo)}
                                  className="px-2.5 py-1 text-[11px] font-semibold bg-white border border-slate-300 text-slate-800 hover:bg-slate-50 rounded inline-flex items-center gap-1"
                                >
                                  <PackageCheck className="w-3 h-3" />
                                  <span>{allPicked ? t('inventory.delivery.btnEditPick') : t('inventory.delivery.btnPickFg')}</span>
                                </button>
                              )}
                              {onValidateInternalDo && (intDo.status === 'ready' || allPicked) && (
                                <button
                                  type="button"
                                  disabled={busyId === `val-int-do-${intDo.id}`}
                                  onClick={() => onValidateInternalDo(intDo.id)}
                                  className="px-2.5 py-1 text-[11px] font-semibold text-white rounded inline-flex items-center gap-1 disabled:opacity-60"
                                  style={{ backgroundColor: accentColor }}
                                >
                                  {busyId === `val-int-do-${intDo.id}` ? (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  ) : (
                                    <CheckCircle2 className="w-3 h-3" />
                                  )}
                                  <span>{t('inventory.delivery.btnValidateOut')}</span>
                                </button>
                              )}
                            </>
                          )}
                          {intDo.stockDeducted && (
                            <span className="text-[11px] text-emerald-700 font-medium">
                              {t('inventory.delivery.readyForTradingDo')}
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredInternalDos.length === 0 && (
                  <tr>
                    <td colSpan={7} className="p-0">
                      <OdooSearchEmptyState
                        hasActiveFilter={Boolean(q)}
                        title={
                          q
                            ? t('inventory.delivery.emptyIntDoFiltered')
                            : t('inventory.delivery.emptyIntDo')
                        }
                        description={
                          q ? undefined : t('inventory.delivery.emptyIntDoHint')
                        }
                        onReset={() => setSearch('')}
                        resetLabel={t('inventory.quarantine.resetSearch')}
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
      )}

      {/* ===================================================================== */}
      {/* TRADING: TAB 1 - VALIDATED SHI INTERNAL DO READY FOR SURAT JALAN      */}
      {/* ===================================================================== */}
      {isTrading && tradingTab === 'ready_int_do' && (
        <div className="bg-white border border-slate-200 rounded overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-800">
              {t('inventory.delivery.readyIntDoTitle')}
            </span>
            <span className="text-[11px] text-slate-500">
              {t('inventory.delivery.readyIntDoSub')}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                  <th className="py-2.5 px-4">{t('inventory.delivery.colIntDoShiNo')}</th>
                  <th className="py-2.5 px-4">{t('inventory.delivery.colTradingSoCust')}</th>
                  <th className="py-2.5 px-4">{t('inventory.delivery.colDestAddress')}</th>
                  <th className="py-2.5 px-4">{t('inventory.delivery.colShippedItems')}</th>
                  <th className="py-2.5 px-4">{t('inventory.delivery.colShiValidation')}</th>
                  <th className="py-2.5 px-4 text-right">{t('inventory.delivery.colTradingAction')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading ? (
                  <SkeletonTable bodyOnly rows={5} cols={6} />
                ) : (
                  <>
                {tradingReadyInternalDos
                  .filter((d) => {
                    if (!q) return true;
                    const cust = d.customerId ? partnerMap.get(d.customerId) : undefined;
                    const trdSo = d.tradingSalesOrderId ? soMap.get(d.tradingSalesOrderId) : undefined;
                    return (
                      d.doNumber.toLowerCase().includes(q) ||
                      (cust?.name || '').toLowerCase().includes(q) ||
                      (trdSo?.orderNumber || '').toLowerCase().includes(q)
                    );
                  })
                  .map((intDo) => {
                    const trdSo = intDo.tradingSalesOrderId
                      ? soMap.get(intDo.tradingSalesOrderId)
                      : undefined;
                    const cust =
                      (trdSo ? partnerMap.get(trdSo.clientId) : undefined) ||
                      (intDo.customerId ? partnerMap.get(intDo.customerId) : undefined);
                    const lines = internalDoLines.filter((l) => l.internalDoId === intDo.id);
                    return (
                      <tr key={intDo.id} className="hover:bg-slate-50 align-top">
                        <td className="py-2.5 px-4 font-mono font-semibold text-slate-900">
                          {intDo.doNumber}
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="font-mono font-medium text-[#017E84]">
                            {trdSo?.orderNumber || `SO #${intDo.tradingSalesOrderId || '-'}`}
                          </div>
                          <div className="text-[11px] text-slate-700">{cust?.name || 'Customer'}</div>
                        </td>
                        <td className="py-2.5 px-4 text-slate-600">{intDo.shippingAddress || cust?.address || '-'}</td>
                        <td className="py-2.5 px-4">
                          <div className="space-y-1">
                            {lines.map((l) => {
                              const prod = productMap.get(l.productId);
                              return (
                                <div key={l.id} className="text-[11px] text-slate-700">
                                  {prod?.name || `Prod #${l.productId}`} ·{' '}
                                  <span className="font-mono tabular-nums font-semibold">
                                    {formatQty(l.qtyIssuedActual || l.qtyPlanned)} {prod?.uom}
                                  </span>
                                  {l.batchNumber ? ` · Batch ${l.batchNumber}` : ''}
                                </div>
                              );
                            })}
                          </div>
                        </td>
                        <td className="py-2.5 px-4 font-mono text-[11px] text-emerald-700">
                          {formatDate(intDo.validatedAt ? String(intDo.validatedAt).slice(0, 10) : intDo.scheduledDate)}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                            <DocumentPdfActionGroup
                              docType="internal_do"
                              docId={intDo.id}
                              docNumber={intDo.doNumber}
                              variant="compact"
                              accentColor={accentColor}
                            />
                            {onCreateCustomerDo && (
                              <button
                                type="button"
                                onClick={() => openCustDoModal(intDo)}
                                className="px-3 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5"
                                style={{ backgroundColor: accentColor }}
                              >
                                <Truck className="w-3.5 h-3.5" />
                                <span>{t('inventory.delivery.btnIssueSj')}</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                {tradingReadyInternalDos.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      {t('inventory.delivery.emptyReadyIntDo')}
                    </td>
                  </tr>
                )}
                  </>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TRADING: TAB 2 - CUSTOMER DELIVERY ORDERS / SURAT JALAN               */}
      {/* ===================================================================== */}
      {isTrading && tradingTab === 'customer_do' && (
        <div className="bg-white border border-slate-200 rounded overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-600">
                  <th className="py-2.5 px-4">{t('inventory.delivery.colSjNo')}</th>
                  <th className="py-2.5 px-4">{t('inventory.delivery.colCustTradingSo')}</th>
                  <th className="py-2.5 px-4">{t('inventory.delivery.colRefIntDoShi')}</th>
                  <th className="py-2.5 px-4">{t('inventory.delivery.colCarrierTracking')}</th>
                  <th className="py-2.5 px-4">{t('inventory.delivery.colDeliveredItems')}</th>
                  <th className="py-2.5 px-4">{t('inventory.delivery.colStockImpact')}</th>
                  <th className="py-2.5 px-4">{t('inventory.delivery.colShipStatus')}</th>
                  <th className="py-2.5 px-4 text-right">{t('inventory.delivery.colUpdateTracking')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading ? (
                  <SkeletonTable bodyOnly rows={5} cols={8} />
                ) : (
                  <>
                {filteredCustDos.map((cdo: CustomerDeliveryOrder) => {
                  const trdSo = cdo.tradingSalesOrderId
                    ? soMap.get(cdo.tradingSalesOrderId)
                    : undefined;
                  const cust = cdo.customerId ? partnerMap.get(cdo.customerId) : undefined;
                  const intDo = internalDos.find((d) => d.id === cdo.internalWarehouseDoId);
                  const lines = customerDoLines.filter((l) => l.customerDoId === cdo.id);
                  const nextStep =
                    cdo.trackingStatus === 'preparing'
                      ? { key: 'dispatched' as const, label: t('inventory.delivery.stepDispatch') }
                      : cdo.trackingStatus === 'dispatched'
                        ? { key: 'in_transit' as const, label: t('inventory.delivery.stepInTransit') }
                        : cdo.trackingStatus === 'in_transit'
                          ? { key: 'delivered_to_customer' as const, label: t('inventory.delivery.stepDelivered') }
                          : null;

                  return (
                    <tr key={cdo.id} className="hover:bg-slate-50 align-top">
                      <td className="py-2.5 px-4 font-mono font-semibold text-[#017E84]">
                        {cdo.suratJalanNumber}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-slate-900">{cust?.name || 'Customer'}</div>
                        <div className="text-[11px] font-mono text-slate-500">
                          {trdSo?.orderNumber || '-'} · {cdo.shippingAddress}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-700">
                        {intDo?.doNumber || `Internal DO #${cdo.internalWarehouseDoId}`}
                      </td>
                      <td className="py-2.5 px-4 text-[11px] text-slate-700">
                        <div>{cdo.carrierName || t('inventory.delivery.internalFleet')}</div>
                        <div className="font-mono text-slate-500">
                          {[cdo.driverName, cdo.vehiclePlate, cdo.trackingNumber]
                            .filter(Boolean)
                            .join(' · ') || '-'}
                        </div>
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="space-y-1">
                          {lines.map((l) => {
                            const prod = productMap.get(l.productId);
                            return (
                              <div key={l.id} className="text-[11px] text-slate-700">
                                {prod?.name || `Prod #${l.productId}`} ·{' '}
                                <span className="font-mono tabular-nums font-semibold">
                                  {formatQty(l.qtyDelivered)} {prod?.uom}
                                </span>
                                {l.batchNumber ? ` · ${l.batchNumber}` : ''}
                              </div>
                            );
                          })}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-[11px] text-slate-600">
                        none (0x)
                      </td>
                      <td className="py-2.5 px-4 font-medium text-slate-800">
                        {TRACKING_STATUS_KEYS[cdo.trackingStatus] ? t(TRACKING_STATUS_KEYS[cdo.trackingStatus]) : cdo.trackingStatus}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                          <DocumentPdfActionGroup
                            docType="customer_do"
                            docId={cdo.id}
                            docNumber={cdo.suratJalanNumber}
                            partnerId={cdo.customerId}
                            variant="compact"
                            accentColor={accentColor}
                          />
                          <DocumentPdfActionGroup
                            docType="shipping_label"
                            docId={cdo.id}
                            docNumber={`LABEL-${cdo.suratJalanNumber}`}
                            partnerId={cdo.customerId}
                            variant="compact"
                            accentColor={accentColor}
                            customLabel="Label 100×100"
                            hideDownloadButton
                          />
                          {nextStep && onUpdateCustomerDoTracking ? (
                            <button
                              type="button"
                              disabled={busyId === `track-cdo-${cdo.id}`}
                              onClick={() =>
                                onUpdateCustomerDoTracking(cdo.id, { trackingStatus: nextStep.key })
                              }
                              className="px-2.5 py-1 text-[11px] font-semibold bg-white border border-slate-300 text-slate-800 hover:bg-slate-50 rounded inline-flex items-center gap-1"
                            >
                              {busyId === `track-cdo-${cdo.id}` && (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              )}
                              <span>{nextStep.label}</span>
                            </button>
                          ) : (
                            <span className="text-[11px] text-emerald-700 font-medium">
                              {t('inventory.delivery.trackDelivered')}
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredCustDos.length === 0 && (
                  <tr>
                    <td colSpan={8} className="p-0">
                      <OdooSearchEmptyState
                        hasActiveFilter={Boolean(q)}
                        title={
                          q
                            ? t('inventory.delivery.emptyCdoFiltered')
                            : t('inventory.delivery.emptyCdo')
                        }
                        onReset={() => setSearch('')}
                        resetLabel={t('inventory.quarantine.resetSearch')}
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
      )}

      {/* ===================================================================== */}
      {/* MODAL 1: CREATE DELIVERY INSTRUCTION (SHI)                            */}
      {/* ===================================================================== */}
      {diModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded w-full max-w-2xl shadow-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                {t('inventory.delivery.diModalTitle')}
              </h3>
              <button
                type="button"
                onClick={() => setDiModalOpen(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs max-h-[75vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t('inventory.delivery.diSoLabel')}
                  </label>
                  <select
                    value={diSoId}
                    onChange={(e) => populateDiModalFromSo(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-300 rounded bg-white"
                  >
                    {shiConfirmedSos.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.orderNumber} {s.tradingPoRef ? `(${s.tradingPoRef})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {t('inventory.delivery.diDateLabel')}
                  </label>
                  <input
                    type="date"
                    value={diShipDate}
                    onChange={(e) => setDiShipDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">{t('inventory.delivery.diRecipientLabel')}</label>
                  <input
                    type="text"
                    value={diRecipient}
                    onChange={(e) => setDiRecipient(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">{t('inventory.delivery.diPhoneLabel')}</label>
                  <input
                    type="text"
                    value={diPhone}
                    onChange={(e) => setDiPhone(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">{t('inventory.delivery.diAddressLabel')}</label>
                  <input
                    type="text"
                    value={diAddress}
                    onChange={(e) => setDiAddress(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded"
                  />
                </div>
              </div>

              <div className="border border-slate-200 rounded overflow-hidden">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                      <th className="py-2 px-3">{t('inventory.quarantine.colProduct')}</th>
                      <th className="py-2 px-3 text-right">{t('inventory.delivery.colOrderRemaining')}</th>
                      <th className="py-2 px-3 text-right">{t('inventory.delivery.colQtyDi')}</th>
                      <th className="py-2 px-3">{t('inventory.delivery.colPrefBatch')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {diLineDrafts.map((row, idx) => {
                      const productLots = fgReadyLots.filter((l) => l.productId === row.productId);
                      return (
                        <tr key={`${row.soLineId}-${row.productId}`}>
                          <td className="py-2 px-3 font-medium text-slate-800">{row.label}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600">
                            {formatQty(row.remainingQty)} {row.uom}
                          </td>
                          <td className="py-2 px-3 text-right">
                            <input
                              type="number"
                              min={0}
                              max={row.remainingQty}
                              step="0.01"
                              value={row.qtyInstructed}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                setDiLineDrafts((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, qtyInstructed: val } : item
                                  )
                                );
                              }}
                              className="w-24 text-right px-2 py-1 border border-slate-300 rounded font-mono tabular-nums"
                            />
                          </td>
                          <td className="py-2 px-3">
                            <OdooMany2One<LookupLotItem>
                              entity="lots"
                              source="inventory"
                              value={row.preferredLotId > 0 ? row.preferredLotId : null}
                              selectedLabel={(() => {
                                const found = productLots.find((l) => l.id === row.preferredLotId);
                                return found
                                  ? `${found.lotNumber} · ED ${found.expiryDate || '-'} (${formatQty(found.qtyOnHand)})`
                                  : undefined;
                              })()}
                              extraParams={{
                                productId: row.productId,
                                locations: 'WH-SHI/FG,WH/Finished-Goods',
                                stockStatus: 'available',
                                qcStatus: 'passed',
                                inStockOnly: '1',
                                sort: 'fefo',
                              }}
                              allowClear
                              placeholder={t('inventory.delivery.autoFefoOpt')}
                              getLabel={(l) =>
                                `${l.lotNumber} · ED ${l.expiryDate || '-'} (${formatQty(l.qtyOnHand)})`
                              }
                              getSublabel={(l) => l.warehouseLocation}
                              onChange={(id) => {
                                const lotId = id ?? 0;
                                setDiLineDrafts((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, preferredLotId: lotId } : item
                                  )
                                );
                              }}
                              inputClassName="w-full px-2 py-1 border border-slate-300 rounded bg-white text-[11px]"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center gap-5 pt-1">
                <label className="inline-flex items-center gap-2 text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={diAutoSend}
                    onChange={(e) => {
                      setDiAutoSend(e.target.checked);
                      if (!e.target.checked) setDiAutoCreateIntDo(false);
                    }}
                    className="rounded border-slate-300 accent-[#2E7D32]"
                  />
                  <span>{t('inventory.delivery.autoSendWh')}</span>
                </label>
                {diAutoSend && (
                  <label className="inline-flex items-center gap-2 text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={diAutoCreateIntDo}
                      onChange={(e) => setDiAutoCreateIntDo(e.target.checked)}
                      className="rounded border-slate-300 accent-[#2E7D32]"
                    />
                    <span>{t('inventory.delivery.autoCreateIntDo')}</span>
                  </label>
                )}
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t('inventory.delivery.diNotesLabel')}</label>
                <input
                  type="text"
                  value={diNotes}
                  onChange={(e) => setDiNotes(e.target.value)}
                  placeholder={t('inventory.delivery.diNotesPlaceholder')}
                  className="w-full px-3 py-2 border border-slate-300 rounded"
                />
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDiModalOpen(false)}
                className="px-3.5 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded text-slate-700"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                disabled={
                  busyId === 'create-di' ||
                  !diSoId ||
                  diLineDrafts.every((r) => r.qtyInstructed <= 0)
                }
                onClick={async () => {
                  if (!onCreateDi) return;
                  const validLines = diLineDrafts
                    .filter((r) => r.qtyInstructed > 0 && r.soLineId > 0)
                    .map((r) => ({
                      soLineId: r.soLineId,
                      qtyInstructed: r.qtyInstructed,
                      preferredLotId: r.preferredLotId || null,
                    }));
                  await onCreateDi({
                    salesOrderId: diSoId,
                    shippingAddress: diAddress,
                    recipientName: diRecipient,
                    recipientPhone: diPhone,
                    requestedShipDate: diShipDate,
                    instructionNotes: diNotes || undefined,
                    autoSend: diAutoSend,
                    autoCreateInternalDo: diAutoCreateIntDo,
                    ...(validLines.length > 0 ? { lines: validLines } : {}),
                  });
                  setDiModalOpen(false);
                  setShiTab(diAutoCreateIntDo ? 'internal_do' : 'di');
                }}
                className="px-4 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5 disabled:opacity-50"
                style={{ backgroundColor: accentColor }}
              >
                {busyId === 'create-di' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{t('inventory.delivery.btnSaveDi')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 2: PICK FG FEFO ON INTERNAL WAREHOUSE DO (SHI)                  */}
      {/* ===================================================================== */}
      {pickDo && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded w-full max-w-2xl shadow-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                {t('inventory.delivery.pickModalTitle', { no: pickDo.doNumber })}
              </h3>
              <button
                type="button"
                onClick={() => setPickDo(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 cursor-pointer font-medium text-slate-800">
                  <input
                    type="radio"
                    checked={pickAutoFefo}
                    onChange={() => setPickAutoFefo(true)}
                    className="accent-[#2E7D32]"
                  />
                  <span>{t('inventory.delivery.pickAutoFefoLabel')}</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer font-medium text-slate-800">
                  <input
                    type="radio"
                    checked={!pickAutoFefo}
                    onChange={() => setPickAutoFefo(false)}
                    className="accent-[#2E7D32]"
                  />
                  <span>{t('inventory.delivery.pickManualLabel')}</span>
                </label>
              </div>

              {!pickAutoFefo && (
                <div className="border border-slate-200 rounded overflow-hidden">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                        <th className="py-2 px-3">{t('inventory.delivery.colProductFg')}</th>
                        <th className="py-2 px-3">{t('inventory.delivery.colBatchFefoLoc')}</th>
                        <th className="py-2 px-3 text-right">{t('inventory.delivery.colQtyPick')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {pickLineInputs.map((row, idx) => {
                        const prod = productMap.get(row.productId);
                        const availLots = fgReadyLots.filter((l) => l.productId === row.productId);
                        return (
                          <tr key={row.lineId}>
                            <td className="py-2 px-3 font-medium text-slate-800">
                              {prod?.name || `Prod #${row.productId}`}
                            </td>
                            <td className="py-2 px-3">
                              <OdooMany2One<LookupLotItem>
                                entity="lots"
                                source="inventory"
                                value={row.lotId > 0 ? row.lotId : null}
                                selectedLabel={(() => {
                                  const found = availLots.find((l) => l.id === row.lotId);
                                  return found
                                    ? `${found.lotNumber} · ED ${found.expiryDate || '-'} (${t('inventory.delivery.availCount', { qty: formatQty(found.qtyOnHand) })})`
                                    : undefined;
                                })()}
                                extraParams={{
                                  productId: row.productId,
                                  locations: 'WH-SHI/FG,WH/Finished-Goods',
                                  stockStatus: 'available',
                                  qcStatus: 'passed',
                                  inStockOnly: '1',
                                  sort: 'fefo',
                                }}
                                allowClear
                                placeholder={t('inventory.delivery.selectBatchOpt')}
                                getLabel={(l) =>
                                  `${l.lotNumber} · ED ${l.expiryDate || '-'} (${t('inventory.delivery.availCount', { qty: formatQty(l.qtyOnHand) })})`
                                }
                                getSublabel={(l) => l.warehouseLocation}
                                onChange={(id) => {
                                  const lotId = id ?? 0;
                                  setPickLineInputs((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, lotId } : item
                                    )
                                  );
                                }}
                                inputClassName="w-full px-2 py-1 border border-slate-300 rounded bg-white"
                              />
                            </td>
                            <td className="py-2 px-3 text-right">
                              <input
                                type="number"
                                min={0.01}
                                step="0.01"
                                value={row.qtyIssuedActual}
                                onChange={(e) => {
                                  const qty = Number(e.target.value);
                                  setPickLineInputs((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, qtyIssuedActual: qty } : item
                                    )
                                  );
                                }}
                                className="w-24 text-right px-2 py-1 border border-slate-300 rounded font-mono tabular-nums"
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPickDo(null)}
                className="px-3.5 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded text-slate-700"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                disabled={busyId === `pick-int-do-${pickDo.id}`}
                onClick={async () => {
                  if (!onPickInternalDo) return;
                  await onPickInternalDo(
                    pickDo.id,
                    pickAutoFefo
                      ? { autoFefo: true }
                      : {
                          autoFefo: false,
                          lines: pickLineInputs.map((l) => ({
                            lineId: l.lineId,
                            productId: l.productId,
                            lotId: l.lotId || null,
                            qtyIssuedActual: l.qtyIssuedActual,
                          })),
                        }
                  );
                  setPickDo(null);
                }}
                className="px-4 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5"
                style={{ backgroundColor: accentColor }}
              >
                {busyId === `pick-int-do-${pickDo.id}` && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                )}
                <span>{t('inventory.delivery.btnConfirmPick')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 3: CREATE CUSTOMER DELIVERY ORDER / SURAT JALAN (TRADING)       */}
      {/* ===================================================================== */}
      {custDoModalIntDo && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded w-full max-w-lg shadow-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                {t('inventory.delivery.cdoModalTitle', { no: custDoModalIntDo.doNumber })}
              </h3>
              <button
                type="button"
                onClick={() => setCustDoModalIntDo(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="px-3 py-2 bg-slate-50 border border-slate-200 rounded text-slate-700">
                {t('inventory.delivery.cdoImpact1')} <strong className="font-mono">none</strong> {t('inventory.delivery.cdoImpact2')}{' '}
                <strong className="font-mono">WH-SHI/FG</strong> {t('inventory.delivery.cdoImpact3')}
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t('inventory.delivery.custAddressLabel')}</label>
                <input
                  type="text"
                  value={custAddress}
                  onChange={(e) => setCustAddress(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">{t('inventory.delivery.carrierLabel')}</label>
                  <input
                    type="text"
                    value={custCarrier}
                    onChange={(e) => setCustCarrier(e.target.value)}
                    placeholder={t('inventory.delivery.carrierPlaceholder')}
                    className="w-full px-3 py-2 border border-slate-300 rounded"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">{t('inventory.delivery.driverLabel')}</label>
                  <input
                    type="text"
                    value={custDriver}
                    onChange={(e) => setCustDriver(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">{t('inventory.delivery.plateLabel')}</label>
                  <input
                    type="text"
                    value={custPlate}
                    onChange={(e) => setCustPlate(e.target.value)}
                    placeholder="B 1234 XYZ"
                    className="w-full px-3 py-2 border border-slate-300 rounded font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">{t('inventory.delivery.trackingLabel')}</label>
                  <input
                    type="text"
                    value={custTrackingNo}
                    onChange={(e) => setCustTrackingNo(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t('inventory.delivery.sjNotesLabel')}</label>
                <input
                  type="text"
                  value={custNotes}
                  onChange={(e) => setCustNotes(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded"
                />
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCustDoModalIntDo(null)}
                className="px-3.5 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded text-slate-700"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                disabled={busyId === `create-cust-do-${custDoModalIntDo.id}`}
                onClick={async () => {
                  if (!onCreateCustomerDo) return;
                  await onCreateCustomerDo({
                    internalWarehouseDoId: custDoModalIntDo.id,
                    tradingSalesOrderId: custDoModalIntDo.tradingSalesOrderId ?? null,
                    shippingAddress: custAddress || undefined,
                    carrierName: custCarrier || undefined,
                    driverName: custDriver || undefined,
                    vehiclePlate: custPlate || undefined,
                    trackingNumber: custTrackingNo || undefined,
                    notes: custNotes || undefined,
                  });
                  setCustDoModalIntDo(null);
                  setTradingTab('customer_do');
                }}
                className="px-4 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5"
                style={{ backgroundColor: accentColor }}
              >
                {busyId === `create-cust-do-${custDoModalIntDo.id}` && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                )}
                <span>{t('inventory.delivery.btnIssueSj')}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
