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

const DI_STATUS_TEXT: Record<string, string> = {
  draft: 'Draft DI',
  sent_to_warehouse: 'Dikirim ke Gudang',
  in_progress: 'Proses Picking',
  completed: 'Selesai Dikirim',
  cancelled: 'Dibatalkan',
};

const INT_DO_STATUS_TEXT: Record<string, string> = {
  draft: 'Draft DO Internal',
  picking: 'Sedang Picking',
  ready: 'Siap Validasi Gudang',
  done: 'Tervalidasi (Stok Dipotong 1x)',
  cancelled: 'Dibatalkan',
};

const TRACKING_STATUS_TEXT: Record<string, string> = {
  preparing: 'Disiapkan',
  dispatched: 'Berangkat',
  in_transit: 'Dalam Perjalanan',
  delivered_to_customer: 'Diterima Customer',
  cancelled: 'Dibatalkan',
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
  useI18n();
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
              label: l.description || prod?.name || 'Produk Herbal',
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
                label: productMap.get(so.productId)?.name || 'Produk Maklon',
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
                ? 'Surat Jalan & Pengiriman Customer (Trading Company)'
                : 'Pengiriman Barang Jadi, Delivery Instruction & Internal Warehouse DO (PT SHI)'}
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {isTrading
              ? 'Trading menerbitkan Surat Jalan resmi ke Customer dari Internal DO SHI yang sudah divalidasi (Dampak Stok: None — tidak memotong stok gudang lagi).'
              : 'PT SHI menerbitkan Delivery Instruction (DI) · Picking FG metode FEFO di WH-SHI/FG · Validasi Internal Warehouse DO memotong stok fisik 1x.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <OdooSearchBar
            search={search}
            onSearchChange={setSearch}
            placeholder="Cari pengiriman, dokumen, batch, customer, SO..."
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
              <span>Buat Delivery Instruction</span>
            </button>
          )}
          {onJumpToApp && (
            <button
              type="button"
              onClick={() => onJumpToApp('invoicing')}
              className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded"
            >
              {isTrading ? 'Faktur Customer →' : 'Invoice Jasa Maklon →'}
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
                label: `FG Siap Kirim (${fgReadyLots.length} Batch)`,
              },
              {
                key: 'di' as const,
                label: `Delivery Instructions (${deliveryInstructions.length})`,
              },
              {
                key: 'internal_do' as const,
                label: `Internal Warehouse DO (${internalDos.length})`,
              },
            ].map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setShiTab(t.key)}
                className={`px-3.5 py-2 text-xs font-medium border-b-2 transition-colors ${
                  shiTab === t.key
                    ? 'border-[#2E7D32] text-slate-900 font-semibold'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="text-[11px] text-slate-500 pb-2 font-mono tabular-nums">
            {shiConfirmedSos.length} SO SHI Aktif · {internalDos.filter((d) => !d.stockDeducted && d.status !== 'cancelled').length} DO Menunggu Validasi
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 pt-2 rounded-t border-x border-t">
          <div className="flex flex-wrap items-center gap-1">
            {[
              {
                key: 'ready_int_do' as const,
                label: `Siap Terbit Surat Jalan (${tradingReadyInternalDos.length})`,
              },
              {
                key: 'customer_do' as const,
                label: `Surat Jalan Customer (${customerDos.length})`,
              },
            ].map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setTradingTab(t.key)}
                className={`px-3.5 py-2 text-xs font-medium border-b-2 transition-colors ${
                  tradingTab === t.key
                    ? 'border-[#017E84] text-slate-900 font-semibold'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="text-[11px] text-slate-500 pb-2 font-mono tabular-nums">
            {tradingReadyInternalDos.length} Internal DO Siap · {customerDos.length} Surat Jalan Terbit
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
                Stok FG Siap Kirim di WH-SHI/FG (Urutan FEFO)
              </span>
              <span className="text-[11px] text-slate-500">
                Fisik: Gudang PT SHI · Owner: Trading Company
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                    <th className="py-2 px-4">Lot / Batch</th>
                    <th className="py-2 px-4">Produk FG</th>
                    <th className="py-2 px-4">Owner</th>
                    <th className="py-2 px-4">Lokasi</th>
                    <th className="py-2 px-4">Kedaluwarsa (FEFO)</th>
                    <th className="py-2 px-4 text-right">On-Hand</th>
                    <th className="py-2 px-4 text-right">Reserved DO</th>
                    <th className="py-2 px-4 text-right">Siap Kirim</th>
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
                          <div className="font-medium text-slate-800">{prod?.name || `Produk #${lot.productId}`}</div>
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
                              ? 'Tidak ada stok FG yang cocok'
                              : 'Belum ada stok FG berstatus Available & QC Passed di WH-SHI/FG'
                          }
                          onReset={() => setSearch('')}
                          resetLabel="Reset Pencarian"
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
                Sales Order Maklon PT SHI — Progress Pengiriman &amp; Penagihan Jasa
              </span>
              <span className="text-[11px] text-slate-500">
                Mendukung pengiriman bertahap (partial delivery)
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                    <th className="py-2 px-4">No. SO SHI</th>
                    <th className="py-2 px-4">PO Maklon / Customer</th>
                    <th className="py-2 px-4">Produk</th>
                    <th className="py-2 px-4 text-right">Order</th>
                    <th className="py-2 px-4 text-right">Diinstruksikan</th>
                    <th className="py-2 px-4 text-right">Terkirim</th>
                    <th className="py-2 px-4">Status Kirim / Tagih</th>
                    <th className="py-2 px-4 text-right">Aksi</th>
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
                          {prod?.name || `${lines.length} Item`}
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
                              <span>Buat DI ({formatQty(remToInstruct)})</span>
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400">Terinstruksi penuh</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {shiConfirmedSos.length === 0 && (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-400">
                        Belum ada Sales Order SHI yang dikonfirmasi.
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
                  <th className="py-2.5 px-4">No. DI</th>
                  <th className="py-2.5 px-4">SO SHI &amp; Tujuan</th>
                  <th className="py-2.5 px-4">Tgl Kirim</th>
                  <th className="py-2.5 px-4">Rincian Item &amp; Batch Preferensi</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Aksi</th>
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
                                (Terpenuhi: {formatQty(l.qtyFulfilled)})
                                {l.preferredBatchNumber && (
                                  <span className="text-slate-500"> · Pref. {l.preferredBatchNumber}</span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 font-medium text-slate-700">
                        {DI_STATUS_TEXT[di.status] || di.status}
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
                              <span>Kirim ke Gudang</span>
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
                              <span>Buat Internal DO</span>
                            </button>
                          )}
                          {hasActiveDo && (
                            <button
                              type="button"
                              onClick={() => setShiTab('internal_do')}
                              className="text-[11px] font-medium text-[#017E84] hover:underline"
                            >
                              Lihat Internal DO →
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
                            ? 'Tidak ada Delivery Instruction yang cocok'
                            : 'Belum ada Delivery Instruction'
                        }
                        description={
                          q
                            ? undefined
                            : 'Klik "Buat Delivery Instruction" untuk memulai pengiriman FG.'
                        }
                        onReset={() => setSearch('')}
                        resetLabel="Reset Pencarian"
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
                  <th className="py-2.5 px-4">No. Internal DO</th>
                  <th className="py-2.5 px-4">Ref SO / DI</th>
                  <th className="py-2.5 px-4">Owner Barang</th>
                  <th className="py-2.5 px-4">Item, Batch FEFO &amp; Qty</th>
                  <th className="py-2.5 px-4">Potong Stok 1x</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Aksi Gudang</th>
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
                          {di ? di.diNumber : 'Langsung dari SO'} · {intDo.scheduledDate}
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
                                · Rencana{' '}
                                <span className="font-mono tabular-nums">{formatQty(l.qtyPlanned)}</span>
                                {Number(l.qtyIssuedActual || 0) > 0 && (
                                  <>
                                    {' '}
                                    / Picked{' '}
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
                          <span className="text-emerald-700">Ya (WH-SHI/FG)</span>
                        ) : (
                          <span className="text-slate-500">Belum</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-[11px] font-medium text-slate-700">
                        {INT_DO_STATUS_TEXT[intDo.status] || intDo.status}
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
                                  <span>{allPicked ? 'Ubah Picking' : 'Picking FG (FEFO)'}</span>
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
                                  <span>Validasi Keluar (Potong Stok)</span>
                                </button>
                              )}
                            </>
                          )}
                          {intDo.stockDeducted && (
                            <span className="text-[11px] text-emerald-700 font-medium">
                              Siap Terbit Surat Jalan Trading &amp; Tagihan Maklon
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
                            ? 'Tidak ada Internal Warehouse DO yang cocok'
                            : 'Belum ada Internal Warehouse DO'
                        }
                        description={
                          q ? undefined : 'Buat dari tab Delivery Instructions.'
                        }
                        onReset={() => setSearch('')}
                        resetLabel="Reset Pencarian"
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
              Antrean Internal DO PT SHI Tervalidasi — Siap Diterbitkan Surat Jalan Trading
            </span>
            <span className="text-[11px] text-slate-500">
              Stok fisik sudah dipotong 1x oleh Gudang SHI · Surat Jalan Trading: stock_impact = none
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                  <th className="py-2.5 px-4">No. Internal DO SHI</th>
                  <th className="py-2.5 px-4">SO Trading / Customer</th>
                  <th className="py-2.5 px-4">Alamat Tujuan</th>
                  <th className="py-2.5 px-4">Barang &amp; Batch Terkirim</th>
                  <th className="py-2.5 px-4">Validasi Gudang SHI</th>
                  <th className="py-2.5 px-4 text-right">Aksi Trading</th>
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
                                <span>Terbitkan Surat Jalan</span>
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
                      Belum ada Internal DO PT SHI yang selesai divalidasi dan menunggu Surat Jalan Customer.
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
                  <th className="py-2.5 px-4">No. Surat Jalan</th>
                  <th className="py-2.5 px-4">Customer &amp; SO Trading</th>
                  <th className="py-2.5 px-4">Ref. Internal DO SHI</th>
                  <th className="py-2.5 px-4">Ekspedisi &amp; Resi</th>
                  <th className="py-2.5 px-4">Item Terkirim</th>
                  <th className="py-2.5 px-4">Dampak Stok</th>
                  <th className="py-2.5 px-4">Status Pengiriman</th>
                  <th className="py-2.5 px-4 text-right">Update Tracking</th>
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
                      ? { key: 'dispatched' as const, label: 'Kirim / Dispatched' }
                      : cdo.trackingStatus === 'dispatched'
                        ? { key: 'in_transit' as const, label: 'Dalam Perjalanan' }
                        : cdo.trackingStatus === 'in_transit'
                          ? { key: 'delivered_to_customer' as const, label: 'Tandai Diterima' }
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
                        <div>{cdo.carrierName || 'Armada Internal'}</div>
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
                        {TRACKING_STATUS_TEXT[cdo.trackingStatus] || cdo.trackingStatus}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                          <DocumentPdfActionGroup
                            docType="customer_do"
                            docId={cdo.id}
                            docNumber={cdo.suratJalanNumber}
                            variant="compact"
                            accentColor={accentColor}
                          />
                          <DocumentPdfActionGroup
                            docType="shipping_label"
                            docId={cdo.id}
                            docNumber={`LABEL-${cdo.suratJalanNumber}`}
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
                              Diterima Customer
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
                            ? 'Tidak ada Surat Jalan Customer yang cocok'
                            : 'Belum ada Surat Jalan Customer Trading'
                        }
                        onReset={() => setSearch('')}
                        resetLabel="Reset Pencarian"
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
                Buat Delivery Instruction (PT SHI)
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
                    Sales Order Maklon (PT SHI)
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
                    Tanggal Permintaan Kirim
                  </label>
                  <input
                    type="date"
                    value={diShipDate}
                    onChange={(e) => setDiShipDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Penerima</label>
                  <input
                    type="text"
                    value={diRecipient}
                    onChange={(e) => setDiRecipient(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Telepon Penerima</label>
                  <input
                    type="text"
                    value={diPhone}
                    onChange={(e) => setDiPhone(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Alamat Pengiriman</label>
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
                      <th className="py-2 px-3">Produk</th>
                      <th className="py-2 px-3 text-right">Sisa Order</th>
                      <th className="py-2 px-3 text-right">Qty DI (Parsial OK)</th>
                      <th className="py-2 px-3">Preferensi Batch (FEFO)</th>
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
                            <select
                              value={row.preferredLotId}
                              onChange={(e) => {
                                const lotId = Number(e.target.value);
                                setDiLineDrafts((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, preferredLotId: lotId } : item
                                  )
                                );
                              }}
                              className="w-full px-2 py-1 border border-slate-300 rounded bg-white text-[11px]"
                            >
                              <option value={0}>-- Otomatis FEFO di Gudang --</option>
                              {productLots.map((l) => (
                                <option key={l.id} value={l.id}>
                                  {l.lotNumber} · ED {l.expiryDate || '-'} ({formatQty(l.qtyOnHand)})
                                </option>
                              ))}
                            </select>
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
                  <span>Langsung kirim ke Gudang SHI</span>
                </label>
                {diAutoSend && (
                  <label className="inline-flex items-center gap-2 text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={diAutoCreateIntDo}
                      onChange={(e) => setDiAutoCreateIntDo(e.target.checked)}
                      className="rounded border-slate-300 accent-[#2E7D32]"
                    />
                    <span>Langsung terbitkan Draft Internal DO</span>
                  </label>
                )}
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Catatan Instruksi</label>
                <input
                  type="text"
                  value={diNotes}
                  onChange={(e) => setDiNotes(e.target.value)}
                  placeholder="Contoh: Pengiriman batch 1 prioritas ED terdekat"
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
                Batal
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
                <span>Simpan Delivery Instruction</span>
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
                Picking FG di WH-SHI/FG · {pickDo.doNumber}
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
                  <span>Otomatis FEFO (pilih batch ED terdekat &amp; split jika perlu)</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer font-medium text-slate-800">
                  <input
                    type="radio"
                    checked={!pickAutoFefo}
                    onChange={() => setPickAutoFefo(false)}
                    className="accent-[#2E7D32]"
                  />
                  <span>Pilih Batch / Lot Manual</span>
                </label>
              </div>

              {!pickAutoFefo && (
                <div className="border border-slate-200 rounded overflow-hidden">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                        <th className="py-2 px-3">Produk FG</th>
                        <th className="py-2 px-3">Batch / Lot WH-SHI/FG (FEFO)</th>
                        <th className="py-2 px-3 text-right">Qty Pick</th>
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
                              <select
                                value={row.lotId}
                                onChange={(e) => {
                                  const lotId = Number(e.target.value);
                                  setPickLineInputs((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, lotId } : item
                                    )
                                  );
                                }}
                                className="w-full px-2 py-1 border border-slate-300 rounded bg-white"
                              >
                                <option value={0}>-- Pilih Batch --</option>
                                {availLots.map((l) => (
                                  <option key={l.id} value={l.id}>
                                    {l.lotNumber} · ED {l.expiryDate || '-'} (Tersedia{' '}
                                    {formatQty(l.qtyOnHand)})
                                  </option>
                                ))}
                              </select>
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
                Batal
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
                <span>Konfirmasi Picking FG</span>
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
                Terbitkan Surat Jalan Trading · Ref {custDoModalIntDo.doNumber}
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
                Dampak Stok: <strong className="font-mono">none</strong> — pengurangan fisik di{' '}
                <strong className="font-mono">WH-SHI/FG</strong> sudah divalidasi oleh PT SHI.
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Alamat Kirim Customer</label>
                <input
                  type="text"
                  value={custAddress}
                  onChange={(e) => setCustAddress(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Ekspedisi / Kurir</label>
                  <input
                    type="text"
                    value={custCarrier}
                    onChange={(e) => setCustCarrier(e.target.value)}
                    placeholder="Contoh: JNE Cargo / Armada Sendiri"
                    className="w-full px-3 py-2 border border-slate-300 rounded"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Nama Driver</label>
                  <input
                    type="text"
                    value={custDriver}
                    onChange={(e) => setCustDriver(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Plat Nomor</label>
                  <input
                    type="text"
                    value={custPlate}
                    onChange={(e) => setCustPlate(e.target.value)}
                    placeholder="B 1234 XYZ"
                    className="w-full px-3 py-2 border border-slate-300 rounded font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">No. Resi / AWB</label>
                  <input
                    type="text"
                    value={custTrackingNo}
                    onChange={(e) => setCustTrackingNo(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Catatan Surat Jalan</label>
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
                Batal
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
                <span>Terbitkan Surat Jalan</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
