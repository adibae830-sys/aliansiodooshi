import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Lock,
  MoreVertical,
  Package,
  PackageCheck,
  Play,
  Plus,
  RotateCcw,
  Settings,
  Trash2,
  Warehouse,
} from 'lucide-react';
import { ErpWorkspace } from '../../types/erp';
import {
  FG_TRANSFER_STATUS_LABEL,
  formatDate,
  formatIDR,
  formatQty,
  MATERIAL_RETURN_STATUS_LABEL,
  PICKING_STATUS_LABEL,
} from '../../lib/format';
import { useI18n } from '../../lib/i18n';
import { OdooAppKey } from './OdooAppSwitcher';
import { OdooProductFormSheet, ProductFormPayload } from './OdooProductFormSheet';
import { OdooInventoryReceiptsView } from './OdooInventoryReceiptsView';
import { OdooInventoryMfgOpsView } from './OdooInventoryMfgOpsView';
import {
  CreateGoodsReceiptPayload,
  OdooWarehouseQuarantineRejectView,
} from './OdooWarehouseQuarantineRejectView';
import {
  CreateCustomerDoPayload,
  CreateDiPayload,
  PickInternalDoPayload,
} from './OdooStep6DeliveryPanel';
import { CustomFilterRule, OdooSearchBar } from './OdooSearchBar';

export type InventorySubMenu =
  | 'overview'
  | 'picking_fg'
  | 'qc_reject_warehouse'
  | 'receipts'
  | 'deliveries'
  | 'manufacturing_ops'
  | 'physical_inventory'
  | 'scrap'
  | 'replenishment'
  | 'lots'
  | 'run_scheduler'
  | 'products'
  | 'report_stock'
  | 'report_locations'
  | 'report_moves'
  | 'report_move_analysis'
  | 'report_valuation'
  | 'report_performance'
  | 'report_returns'
  | 'config_settings'
  | 'config_warehouses'
  | 'config_operation_types'
  | 'config_categories'
  | 'config_barcodes';

interface OdooInventoryViewProps {
  data: ErpWorkspace;
  subMenu: InventorySubMenu;
  busyId: string | null;
  onChangeSubMenu: (sub: InventorySubMenu) => void;
  onCreateProduct: (payload: ProductFormPayload) => Promise<number | void>;
  onUpdateProduct: (productId: number, payload: ProductFormPayload) => Promise<void>;
  onOpenAddLot: (productId?: number) => void;
  onOpenReceiveCmr: (receiptId: number) => void;
  onAdjustLot: (lotId: number, payload: { qtyOnHand?: number; qcStatus?: string }) => Promise<void>;
  onReceivePo: (poId: number) => Promise<void>;
  onDeliverSo: (soId: number, qtyDelivered?: number) => Promise<void>;
  onRunReplenishmentPo: (payload: {
    supplierId: number;
    productId: number;
    qty: number;
    unitCost: number;
  }) => Promise<void>;
  onPickComponent?: (
    pickingId: number,
    payload?: { lines?: Array<{ lineId: number; qtyPicked?: number; lotId?: number }>; notes?: string }
  ) => Promise<void>;
  onReceiveFgTransfer?: (
    transferId: number,
    payload?: { actualQtyReceived?: number; rejectQty?: number; notes?: string }
  ) => Promise<void>;
  onReceiveMaterialReturn?: (returnId: number, notes?: string) => Promise<void>;
  onCreateGoodsReceipt?: (payload: CreateGoodsReceiptPayload) => Promise<void>;
  onCreateQcFromGr?: (grId: number, notes?: string) => Promise<void>;
  onSubmitWarehouseSorting?: (
    sortId: number,
    payload: { qtyOk: number; qtyNg: number; notes?: string }
  ) => Promise<void>;
  onValidateQcIncomingStock?: (
    qcId: number,
    payload?: { reason?: string; notes?: string }
  ) => Promise<void>;
  onValidateVendorReturnPickup?: (
    returnId: number,
    payload: {
      lines: Array<{ lineId: number; qtyPickup: number; notes?: string }>;
      notes?: string;
    }
  ) => Promise<void>;
  onCreateRejectManual?: (payload: {
    rejectSource: 'production' | 'internal';
    productId: number;
    lotId?: number | null;
    qtyRejected: number;
    reason?: string;
  }) => Promise<void>;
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
  onJumpToMo?: (moId: number) => void;
  filterMoId?: number | null;
  onClearFilterMoId?: () => void;
  onJumpToApp: (app: OdooAppKey) => void;
}

const SUB_TITLES: Record<InventorySubMenu, string> = {
  overview: 'Gambaran Umum Inventaris',
  picking_fg: 'Antrean Picking & Terima FG',
  qc_reject_warehouse: 'Karantina QC, Sortir & Gudang Reject',
  receipts: 'Penerimaan',
  deliveries: 'Order Pengiriman',
  manufacturing_ops: 'Operasi Manufaktur',
  physical_inventory: 'Penyesuaian Inventaris Fisik',
  scrap: 'Pembuangan (Scrap)',
  replenishment: 'Replenishment Stok',
  lots: 'Nomor Lot / Seri',
  run_scheduler: 'Penjadwal Pengadaan',
  products: 'Produk',
  report_stock: 'Laporan Stok',
  report_locations: 'Stok per Lokasi',
  report_moves: 'Riwayat Pergerakan Stok',
  report_move_analysis: 'Analisis Pergerakan',
  report_valuation: 'Penyesuaian Penilaian Persediaan',
  report_performance: 'Performa Gudang',
  report_returns: 'Pengembalian Material',
  config_settings: 'Pengaturan Inventaris',
  config_warehouses: 'Gudang (Warehouse)',
  config_operation_types: 'Tipe Operasi',
  config_categories: 'Kategori Produk',
  config_barcodes: 'Tatanama Barcode',
};

export function OdooInventoryView({
  data,
  subMenu,
  busyId,
  onChangeSubMenu,
  onCreateProduct,
  onUpdateProduct,
  onOpenAddLot,
  onOpenReceiveCmr,
  onAdjustLot,
  onReceivePo,
  onDeliverSo,
  onRunReplenishmentPo,
  onPickComponent,
  onReceiveFgTransfer,
  onReceiveMaterialReturn,
  onCreateGoodsReceipt,
  onCreateQcFromGr,
  onSubmitWarehouseSorting,
  onValidateQcIncomingStock,
  onValidateVendorReturnPickup,
  onCreateRejectManual,
  onCreateDi,
  onSendDi,
  onCreateInternalDo,
  onPickInternalDo,
  onValidateInternalDo,
  onCreateCustomerDo,
  onUpdateCustomerDoTracking,
  onJumpToMo,
  filterMoId,
  onClearFilterMoId,
  onJumpToApp,
}: OdooInventoryViewProps) {
  useI18n();
  const [locFilter, setLocFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [activeFilters, setActiveFilters] = useState<string[]>([]);
  const [customFilters, setCustomFilters] = useState<CustomFilterRule[]>([]);
  const [groupBy, setGroupBy] = useState('');
  const [lotEdits, setLotEdits] = useState<Record<number, string>>({});
  const [scrapQtyMap, setScrapQtyMap] = useState<Record<number, string>>({});
  const [fgReceiveQtyMap, setFgReceiveQtyMap] = useState<Record<number, string>>({});
  const [trackLots, setTrackLots] = useState(true);
  const [multiLocations, setMultiLocations] = useState(true);
  const [productFormMode, setProductFormMode] = useState<'list' | 'new' | 'edit'>('list');
  const [selectedProductId, setSelectedProductId] = useState<number | null>(null);

  useEffect(() => {
    setSearch('');
    setActiveFilters([]);
    setCustomFilters([]);
    setGroupBy('');
    setLotEdits({});
    setScrapQtyMap({});
    setFgReceiveQtyMap({});
    setProductFormMode('list');
    setSelectedProductId(null);
  }, [subMenu]);

  const productMap = new Map(data.products.map((p) => [p.id, p]));
  const partnerMap = new Map(data.partners.map((p) => [p.id, p]));
  const moMap = new Map(data.manufacturingOrders.map((m) => [m.id, m]));
  const lotMap = new Map(data.stockLots.map((l) => [l.id, l]));
  const companyMap = new Map((data.allCompanies || data.companies || []).map((c) => [c.id, c]));
  const isTradingCompany = data.activeCompany?.companyRole === 'trading';
  const accentColor = data.appSettings?.accentColor || '#2E7D32';

  const componentPickings = data.componentPickingRequests || [];
  const pickingLines = data.componentPickingLines || [];
  const fgTransfers = data.fgReceiptTransfers || [];
  const materialReturns = data.materialReturns || [];
  const materialReturnLines = data.materialReturnLines || [];
  const stockMoves = data.stockMoves || [];

  const pendingPickingsCount = componentPickings.filter(
    (p) => p.status === 'waiting_warehouse' || p.status === 'partially_picked'
  ).length;
  const pendingFgCount = fgTransfers.filter((f) => f.status === 'pending_warehouse').length;
  const pendingReturnsCount = materialReturns.filter((r) => r.status === 'requested').length;
  const pendingQuarantineCount = (data.goodsReceipts || []).filter(
    (g) => g.status === 'quarantined' || g.status === 'qc_pending' || g.status === 'qc_in_progress'
  ).length;
  const pendingQcStockValidateCount = (data.qcInspections || []).filter(
    (q) => q.qcStage === 'incoming' && q.workflowStatus === 'finalized'
  ).length;
  const pendingVendorPickupCount = (data.vendorReturns || []).filter(
    (v) => v.status === 'waiting_pickup' || v.status === 'partially_returned'
  ).length;

  const factoryLots = data.stockLots.filter(
    (l) =>
      l.warehouseLocation === 'WH/Stock/Factory' ||
      l.warehouseLocation === 'WH-SHI/RM' ||
      l.warehouseLocation === 'WH-SHI/Production'
  );
  const clientLots = data.stockLots.filter(
    (l) =>
      l.warehouseLocation === 'WH/Stock/Client-Consigned' ||
      l.warehouseLocation === 'WH-SHI/Quarantine'
  );
  const fgLots = data.stockLots.filter(
    (l) =>
      l.warehouseLocation === 'WH/Finished-Goods' || l.warehouseLocation === 'WH-SHI/FG'
  );

  const pendingPoReceipts = data.purchaseOrders.filter((p) => p.state !== 'received');
  const pendingCmrReceipts = data.clientMaterialReceipts.filter((c) => c.state !== 'received');
  const openDeliveries = data.salesOrders.filter((s) =>
    ['confirmed', 'locked', 'in_production', 'ready'].includes(s.state)
  );
  const activeMos = data.manufacturingOrders.filter(
    (m) => m.stage !== 'done' && m.stage !== 'cancelled'
  );

  const overviewCards = [
    {
      key: 'qc_reject_warehouse',
      category: 'Gudang SHI',
      title: 'Karantina QC, Sortir & Gudang Reject',
      buttonLabel: 'Buka Antrean',
      pendingCount:
        pendingQuarantineCount + pendingQcStockValidateCount + pendingVendorPickupCount,
      countText: `${pendingQuarantineCount} GR • ${pendingQcStockValidateCount} Val. QC • ${pendingVendorPickupCount} Pickup`,
      bars: [58, 42, 74, 30, 62, 48],
      action: () => onChangeSubMenu('qc_reject_warehouse'),
    },
    {
      key: 'picking_fg',
      category: 'Gudang SHI',
      title: 'Antrean Picking, Terima FG & Retur',
      buttonLabel: 'Buka Antrean',
      pendingCount: pendingPickingsCount + pendingFgCount + pendingReturnsCount,
      countText: `${pendingPickingsCount} Pick • ${pendingFgCount} FG • ${pendingReturnsCount} Retur`,
      bars: [48, 72, 36, 68, 52, 40],
      action: () => onChangeSubMenu('picking_fg'),
    },
    {
      key: 'receipts',
      category: 'Masuk',
      title: 'Penerimaan',
      buttonLabel: 'Terbuka',
      pendingCount: pendingPoReceipts.length + pendingCmrReceipts.length,
      countText: `${pendingPoReceipts.length + pendingCmrReceipts.length} Menunggu`,
      bars: [24, 68, 16, 56, 56, 16],
      action: () => onChangeSubMenu('receipts'),
    },
    {
      key: 'deliveries',
      category: 'Keluar',
      title: 'Order Pengiriman',
      buttonLabel: 'Terbuka',
      pendingCount: openDeliveries.length,
      countText: `${openDeliveries.length} Aktif`,
      bars: [64, 24, 64, 24, 10, 10],
      action: () => onChangeSubMenu('deliveries'),
    },
    {
      key: 'manufacturing',
      category: 'Internal / Produksi',
      title: 'Manufaktur',
      buttonLabel: 'Buka',
      pendingCount: activeMos.length,
      countText: `${activeMos.length} Batch`,
      bars: [64, 54, 22, 64, 12, 22],
      action: () => onJumpToApp('manufacturing'),
    },
    {
      key: 'subcontract',
      category: 'Masuk',
      title: 'Resupply Subkontraktor',
      buttonLabel: 'Terbuka',
      pendingCount: pendingCmrReceipts.length,
      countText: `${pendingCmrReceipts.length} Bahan Klien`,
      bars: [34, 26, 26, 66, 26, 46],
      action: () => onChangeSubMenu('receipts'),
    },
  ].filter((c) => {
    for (const fk of activeFilters) {
      if (fk === 'has_waiting' && c.pendingCount <= 0) return false;
      if (fk === 'op_receipt' && c.key !== 'receipts' && c.key !== 'subcontract') return false;
      if (fk === 'op_delivery' && c.key !== 'deliveries') return false;
      if (fk === 'op_mfg' && c.key !== 'manufacturing' && c.key !== 'picking_fg') return false;
    }
    for (const cf of customFilters) {
      const needle = cf.value.trim().toLowerCase();
      if (!needle) continue;
      const target = cf.field === 'countText' ? c.countText : c.title;
      if (!target.toLowerCase().includes(needle)) return false;
    }
    if (!search.trim()) return true;
    return c.title.toLowerCase().includes(search.toLowerCase());
  });

  const filteredLots = data.stockLots.filter((lot) => {
    if (locFilter !== 'all' && lot.warehouseLocation !== locFilter) return false;
    const prod = productMap.get(lot.productId)?.name || '';
    for (const fk of activeFilters) {
      if (fk === 'on_hand' && Number(lot.qtyOnHand) <= 0) return false;
      if (fk === 'reserved' && Number(lot.qtyReserved) <= 0) return false;
      if (
        fk === 'factory' &&
        !['WH/Stock/Factory', 'WH-SHI/RM', 'WH-SHI/Production'].includes(lot.warehouseLocation)
      ) {
        return false;
      }
      if (
        fk === 'client' &&
        !['WH/Stock/Client-Consigned', 'WH-SHI/Quarantine'].includes(lot.warehouseLocation)
      ) {
        return false;
      }
      if (
        fk === 'fg' &&
        !['WH/Finished-Goods', 'WH-SHI/FG'].includes(lot.warehouseLocation)
      ) {
        return false;
      }
      if (fk === 'qc_passed' && lot.qcStatus !== 'passed') return false;
      if (fk === 'qc_pending' && lot.qcStatus === 'passed') return false;
    }
    for (const cf of customFilters) {
      const needle = cf.value.trim().toLowerCase();
      if (!needle) continue;
      const target =
        cf.field === 'product'
          ? prod
          : cf.field === 'warehouseLocation'
            ? lot.warehouseLocation
            : lot.lotNumber;
      if (!target.toLowerCase().includes(needle)) return false;
    }
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      lot.lotNumber.toLowerCase().includes(q) ||
      prod.toLowerCase().includes(q) ||
      lot.warehouseLocation.toLowerCase().includes(q)
    );
  });

  const groupedLots = useMemo(() => {
    if (!groupBy) return [{ label: '', rows: filteredLots }];
    const map = new Map<string, typeof filteredLots>();
    filteredLots.forEach((lot) => {
      const label =
        groupBy === 'warehouseLocation'
          ? lot.warehouseLocation
          : groupBy === 'product'
            ? productMap.get(lot.productId)?.name || 'Produk'
            : groupBy === 'owner'
              ? lot.ownerPartnerId
                ? partnerMap.get(lot.ownerPartnerId)?.name || 'Klien'
                : 'Milik Pabrik'
              : lot.qcStatus === 'passed'
                ? 'Lolos QC'
                : lot.qcStatus;
      const list = map.get(label) || [];
      list.push(lot);
      map.set(label, list);
    });
    return Array.from(map.entries()).map(([label, rows]) => ({ label, rows }));
  }, [filteredLots, groupBy, data.products, data.partners]);

  const filteredProducts = data.products.filter((p) => {
    const qty = data.stockLots
      .filter((l) => l.productId === p.id)
      .reduce((s, l) => s + Number(l.qtyOnHand), 0);
    for (const fk of activeFilters) {
      if (fk === 'finished_good' && p.category !== 'finished_good') return false;
      if (fk === 'raw_material' && p.category !== 'raw_material') return false;
      if (fk === 'packaging' && p.category !== 'packaging') return false;
      if (fk === 'factory' && p.ownership !== 'factory') return false;
      if (fk === 'client_consigned' && p.ownership !== 'client_consigned') return false;
      if (fk === 'in_stock' && qty <= 0) return false;
    }
    for (const cf of customFilters) {
      const needle = cf.value.trim().toLowerCase();
      if (!needle) continue;
      const target = cf.field === 'sku' ? p.sku : cf.field === 'uom' ? p.uom : p.name;
      if (!target.toLowerCase().includes(needle)) return false;
    }
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q);
  });

  const groupedProducts = useMemo(() => {
    if (!groupBy) return [{ label: '', rows: filteredProducts }];
    const map = new Map<string, typeof filteredProducts>();
    filteredProducts.forEach((p) => {
      const label =
        groupBy === 'category'
          ? p.category
          : groupBy === 'ownership'
            ? p.ownership === 'client_consigned'
              ? 'Titipan Klien'
              : 'Stok Pabrik'
            : p.uom;
      const list = map.get(label) || [];
      list.push(p);
      map.set(label, list);
    });
    return Array.from(map.entries()).map(([label, rows]) => ({ label, rows }));
  }, [filteredProducts, groupBy]);

  const defaultSupplier =
    data.partners.find((p) => p.partnerType === 'supplier' || p.partnerType === 'both') ||
    data.partners[0];

  const replenishmentRows = data.products
    .filter((p) => p.category !== 'finished_good' && p.ownership === 'factory')
    .map((p) => {
      const onHand = data.stockLots
        .filter((l) => l.productId === p.id && l.warehouseLocation === 'WH/Stock/Factory')
        .reduce((s, l) => s + Number(l.qtyOnHand), 0);
      const minQty = Number(p.minStock || 0);
      const suggestedQty = Math.max(10, Math.ceil(Math.max(minQty * 2 - onHand, 10)));
      return { product: p, onHand, minQty, needOrder: onHand <= minQty, suggestedQty };
    })
    .filter((row) => {
      for (const fk of activeFilters) {
        if (fk === 'need_order' && !row.needOrder) return false;
        if (fk === 'safe_stock' && row.needOrder) return false;
      }
      for (const cf of customFilters) {
        const needle = cf.value.trim().toLowerCase();
        if (!needle) continue;
        const target = cf.field === 'sku' ? row.product.sku : row.product.name;
        if (!target.toLowerCase().includes(needle)) return false;
      }
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        row.product.name.toLowerCase().includes(q) ||
        row.product.sku.toLowerCase().includes(q)
      );
    });

  const filteredMoves = data.moMaterialMoves.filter((mv) => {
    const prod = productMap.get(mv.componentId)?.name || '';
    const moNum = moMap.get(mv.moId)?.moNumber || '';
    for (const fk of activeFilters) {
      if (fk === 'factory' && mv.supplySource === 'client_provided') return false;
      if (fk === 'client' && mv.supplySource !== 'client_provided') return false;
      if (fk === 'qc_passed' && mv.status !== 'consumed' && mv.status !== 'ready') return false;
    }
    for (const cf of customFilters) {
      const needle = cf.value.trim().toLowerCase();
      if (!needle) continue;
      const target = cf.field === 'product' ? prod : moNum;
      if (!target.toLowerCase().includes(needle)) return false;
    }
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return prod.toLowerCase().includes(q) || moNum.toLowerCase().includes(q);
  });

  const totalInventoryValuation = data.stockLots.reduce((sum, lot) => {
    const prod = productMap.get(lot.productId);
    if (!prod || prod.ownership === 'client_consigned') return sum;
    return sum + Number(lot.qtyOnHand) * (prod.unitCost || 0);
  }, 0);

  const selectedProduct =
    selectedProductId !== null ? productMap.get(selectedProductId) || null : null;

  if (subMenu === 'products' && productFormMode !== 'list') {
    return (
      <OdooProductFormSheet
        data={data}
        selectedProduct={productFormMode === 'edit' ? selectedProduct : null}
        isNew={productFormMode === 'new'}
        busyId={busyId}
        defaultCategory="finished_good"
        onSaveNewProduct={async (payload) => {
          const newId = await onCreateProduct(payload);
          if (newId) {
            setSelectedProductId(newId);
            setProductFormMode('edit');
          } else {
            setProductFormMode('list');
          }
          return newId;
        }}
        onUpdateProduct={onUpdateProduct}
        onBackToList={() => {
          setProductFormMode('list');
          setSelectedProductId(null);
        }}
        onResetToNew={() => {
          setSelectedProductId(null);
          setProductFormMode('new');
        }}
        onOpenAddLot={onOpenAddLot}
        onJumpToApp={onJumpToApp}
      />
    );
  }

  if (subMenu === 'receipts' || subMenu === 'deliveries') {
    return (
      <OdooInventoryReceiptsView
        key={subMenu}
        mode={subMenu}
        data={data}
        busyId={busyId}
        onOpenReceiveCmr={onOpenReceiveCmr}
        onReceivePo={onReceivePo}
        onDeliverSo={onDeliverSo}
        onRunReplenishmentPo={onRunReplenishmentPo}
        onCreateDi={onCreateDi}
        onSendDi={onSendDi}
        onCreateInternalDo={onCreateInternalDo}
        onPickInternalDo={onPickInternalDo}
        onValidateInternalDo={onValidateInternalDo}
        onCreateCustomerDo={onCreateCustomerDo}
        onUpdateCustomerDoTracking={onUpdateCustomerDoTracking}
        onJumpToApp={onJumpToApp}
      />
    );
  }

  if (subMenu === 'manufacturing_ops') {
    return <OdooInventoryMfgOpsView data={data} onJumpToApp={onJumpToApp} />;
  }

  return (
    <div className="min-h-[calc(100vh-48px)] bg-transparent flex flex-col relative z-10">
      {/* Control Panel matching Odoo Inventaris Screenshots */}
      <div className="bg-white/92 backdrop-blur-xs border-b border-[#2E7D32]/15 px-4 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          {!isTradingCompany &&
            (subMenu === 'products' || subMenu === 'lots' || subMenu === 'physical_inventory') && (
              <button
                onClick={() => {
                  if (subMenu === 'products') {
                    setSelectedProductId(null);
                    setProductFormMode('new');
                  } else {
                    onOpenAddLot();
                  }
                }}
                className="px-3 py-1.5 text-xs font-semibold text-white rounded flex items-center gap-1 whitespace-nowrap shrink-0"
                style={{ backgroundColor: accentColor }}
              >
                <Plus className="w-3.5 h-3.5" /> Baru
              </button>
            )}
          <div className="flex items-center gap-1">
            <h1 className="text-sm font-medium text-slate-800 whitespace-nowrap">
              {SUB_TITLES[subMenu]}
            </h1>
            <MoreVertical className="w-3.5 h-3.5 text-slate-400" />
          </div>
        </div>

        {/* Centered 3-Column Odoo Search Bar */}
        {!subMenu.startsWith('config_') && (
          <OdooSearchBar
            storageKey={`herbamaklon_inventory_${subMenu}`}
            accentColor={accentColor}
            search={search}
            onSearchChange={setSearch}
            filterSections={
              subMenu === 'overview'
                ? [
                    [{ key: 'has_waiting', label: 'Ada Tugas Menunggu' }],
                    [
                      { key: 'op_receipt', label: 'Penerimaan & Subkontrak' },
                      { key: 'op_delivery', label: 'Order Pengiriman' },
                      { key: 'op_mfg', label: 'Manufaktur' },
                    ],
                  ]
                : subMenu === 'products'
                  ? [
                      [
                        { key: 'finished_good', label: 'Produk Jadi' },
                        { key: 'raw_material', label: 'Bahan Baku Herbal' },
                        { key: 'packaging', label: 'Kemasan & Botol' },
                      ],
                      [
                        { key: 'factory', label: 'Milik Pabrik' },
                        { key: 'client_consigned', label: 'Titipan Klien' },
                        { key: 'in_stock', label: 'Tersedia di Gudang (> 0)' },
                      ],
                    ]
                  : subMenu === 'replenishment' || subMenu === 'run_scheduler'
                    ? [
                        [
                          { key: 'need_order', label: 'Perlu Pengadaan (<= Min Stok)' },
                          { key: 'safe_stock', label: 'Stok Aman' },
                        ],
                      ]
                    : [
                        [
                          { key: 'on_hand', label: 'Stok Tersedia (> 0)' },
                          { key: 'reserved', label: 'Ada Stok Terbooking' },
                        ],
                        [
                          { key: 'factory', label: 'Gudang Pabrik (Factory)' },
                          { key: 'client', label: 'Titipan Klien (Consigned)' },
                          { key: 'fg', label: 'Barang Jadi (Finished Goods)' },
                        ],
                        [
                          { key: 'qc_passed', label: 'Lolos QC' },
                          { key: 'qc_pending', label: 'Perlu QC / Ditolak' },
                        ],
                      ]
            }
            activeFilters={activeFilters}
            onToggleFilter={(k) =>
              setActiveFilters((prev) =>
                prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k]
              )
            }
            customFilterFields={
              subMenu === 'overview'
                ? [
                    { key: 'title', label: 'Tipe Operasi' },
                    { key: 'countText', label: 'Ringkasan Tugas' },
                  ]
                : subMenu === 'products' || subMenu === 'replenishment' || subMenu === 'run_scheduler'
                  ? [
                      { key: 'name', label: 'Nama Produk / Bahan' },
                      { key: 'sku', label: 'SKU' },
                      ...(subMenu === 'products' ? [{ key: 'uom', label: 'Satuan' }] : []),
                    ]
                  : [
                      { key: 'lotNumber', label: 'Nomor Lot / Seri' },
                      { key: 'product', label: 'Produk / Bahan' },
                      { key: 'warehouseLocation', label: 'Lokasi Gudang' },
                    ]
            }
            customFilters={customFilters}
            onAddCustomFilter={(rule) =>
              setCustomFilters((prev) => [...prev, { id: `cf-${Date.now()}`, ...rule }])
            }
            onRemoveCustomFilter={(id) =>
              setCustomFilters((prev) => prev.filter((item) => item.id !== id))
            }
            groupOptions={
              subMenu === 'overview'
                ? [{ key: 'category', label: 'Kategori Operasi' }]
                : subMenu === 'products'
                  ? [
                      { key: 'category', label: 'Kategori Produk' },
                      { key: 'ownership', label: 'Kepemilikan Stok' },
                      { key: 'uom', label: 'Satuan' },
                    ]
                  : subMenu === 'replenishment' || subMenu === 'run_scheduler'
                    ? [{ key: 'need_order', label: 'Status Pengadaan' }]
                    : [
                        { key: 'warehouseLocation', label: 'Lokasi Gudang' },
                        { key: 'product', label: 'Produk / Bahan' },
                        { key: 'owner', label: 'Pemilik Stok' },
                        { key: 'qcStatus', label: 'Status QC' },
                      ]
            }
            groupBy={groupBy}
            onChangeGroupBy={setGroupBy}
            onApplyAll={({ filters, groupBy: g, query }) => {
              setActiveFilters(filters);
              setGroupBy(g);
              setSearch(query);
            }}
          />
        )}

        {/* Right Pager matching screenshot 1-4 / 4 */}
        {subMenu === 'overview' && (
          <div className="flex items-center gap-2 text-xs text-slate-600 shrink-0">
            <span className="font-mono tabular-nums">
              1-{overviewCards.length} / {overviewCards.length}
            </span>
            <div className="flex items-center border border-slate-300 rounded overflow-hidden bg-white">
              <button
                onClick={() => onChangeSubMenu('receipts')}
                className="p-1.5 hover:bg-slate-100"
                title="Penerimaan"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => onChangeSubMenu('deliveries')}
                className="p-1.5 border-l border-slate-300 hover:bg-slate-100"
                title="Order Pengiriman"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* BODY */}
      <div className="p-4 sm:p-5 flex-1 space-y-4">
        {isTradingCompany && (
          <div className="bg-amber-50 border border-amber-200 rounded px-4 py-2.5 text-xs text-amber-900 flex items-center gap-2">
            <Lock className="w-4 h-4 shrink-0 text-amber-700" />
            <span>
              <strong>Mode Read-Only Trading:</strong> Gudang fisik dikelola PT Sentra Herbal
              Internasional (SHI). User Trading hanya memantau stok &amp; pergerakan miliknya
              tanpa hak picking, penyesuaian lot, atau terima FG.
            </span>
          </div>
        )}

        {/* 1. GAMBARAN UMUM INVENTARIS */}
        {subMenu === 'overview' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {overviewCards.map((card) => (
              <div
                key={card.key}
                className="bg-white border border-slate-200 hover:border-slate-300 rounded p-4 flex flex-col justify-between min-h-[210px] transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <button
                      onClick={card.action}
                      className="text-sm font-semibold text-[#017E84] hover:underline text-left"
                    >
                      {card.title}
                    </button>
                    <MoreVertical className="w-3.5 h-3.5 text-slate-400" />
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2">
                    <button
                      onClick={card.action}
                      className="px-3 py-1 text-xs font-semibold text-white rounded"
                      style={{ backgroundColor: accentColor }}
                    >
                      {card.buttonLabel}
                    </button>
                    <span className="text-[11px] font-mono text-slate-500">{card.countText}</span>
                  </div>
                </div>

                {/* 6-Bar Subtle Activity Graph matching Odoo Overview Cards */}
                <div className="mt-6 h-24 grid grid-cols-6 gap-2.5 items-end px-1 pt-2">
                  {card.bars.map((heightPct, idx) => (
                    <div
                      key={idx}
                      className="bg-[#E5E7EB] hover:bg-[#714B67]/30 transition-colors rounded-xs w-full"
                      style={{ height: `${heightPct}%` }}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* 1A. KARANTINA QC, SORTIR & GUDANG REJECT */}
        {subMenu === 'qc_reject_warehouse' &&
          onCreateGoodsReceipt &&
          onCreateQcFromGr &&
          onSubmitWarehouseSorting &&
          onValidateQcIncomingStock &&
          onValidateVendorReturnPickup &&
          onCreateRejectManual && (
            <OdooWarehouseQuarantineRejectView
              data={data}
              busyId={busyId}
              onCreateGoodsReceipt={onCreateGoodsReceipt}
              onCreateQcFromGr={onCreateQcFromGr}
              onSubmitSorting={onSubmitWarehouseSorting}
              onValidateQcStock={onValidateQcIncomingStock}
              onValidateVendorPickup={onValidateVendorReturnPickup}
              onCreateManualReject={onCreateRejectManual}
              onJumpToApp={onJumpToApp}
            />
          )}

        {/* 1B. ANTREAN PICKING KOMPONEN, TERIMA FG & RETUR MATERIAL */}
        {subMenu === 'picking_fg' && (() => {
          const activeFilterMo = filterMoId ? moMap.get(filterMoId) || null : null;
          const scopedPickings = filterMoId
            ? componentPickings.filter((pk) => pk.moId === filterMoId)
            : componentPickings;
          const scopedFgTransfers = filterMoId
            ? fgTransfers.filter((fgt) => fgt.moId === filterMoId)
            : fgTransfers;
          const scopedMaterialReturns = filterMoId
            ? materialReturns.filter((mr) => mr.moId === filterMoId)
            : materialReturns;

          const visiblePickings = scopedPickings.filter((pk) => {
            if (!search.trim()) return true;
            const q = search.toLowerCase();
            const moNum = moMap.get(pk.moId)?.moNumber?.toLowerCase() || '';
            return pk.pickNumber.toLowerCase().includes(q) || moNum.includes(q);
          });
          const visibleFgTransfers = scopedFgTransfers.filter((fgt) => {
            if (!search.trim()) return true;
            const q = search.toLowerCase();
            const moNum = moMap.get(fgt.moId)?.moNumber?.toLowerCase() || '';
            const prodName = productMap.get(fgt.productId)?.name?.toLowerCase() || '';
            return (
              fgt.transferNumber.toLowerCase().includes(q) ||
              fgt.lotNumber.toLowerCase().includes(q) ||
              moNum.includes(q) ||
              prodName.includes(q)
            );
          });
          const visibleMaterialReturns = scopedMaterialReturns.filter((mr) => {
            if (!search.trim()) return true;
            const q = search.toLowerCase();
            const moNum = moMap.get(mr.moId)?.moNumber?.toLowerCase() || '';
            return mr.returnNumber.toLowerCase().includes(q) || moNum.includes(q);
          });

          const scopedPendingPickings = scopedPickings.filter(
            (p) => p.status === 'waiting_warehouse' || p.status === 'partially_picked'
          ).length;
          const scopedPendingFg = scopedFgTransfers.filter(
            (f) => f.status === 'pending_warehouse'
          ).length;
          const scopedPendingReturns = scopedMaterialReturns.filter(
            (r) => r.status === 'requested'
          ).length;

          return (
          <div className="space-y-5">
            {filterMoId && (
              <div className="bg-teal-50 border border-teal-200 rounded px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2 text-teal-900">
                  <span className="font-semibold">
                    Filter Aktif MO:{' '}
                    <span className="font-mono">
                      {activeFilterMo?.moNumber || `MO #${filterMoId}`}
                    </span>
                  </span>
                  <span className="text-[11px] text-teal-800">
                    Menampilkan hanya Pick Komponen, Transfer FG, dan Retur milik MO ini.
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {activeFilterMo && onJumpToMo && (
                    <button
                      type="button"
                      onClick={() => onJumpToMo(activeFilterMo.id)}
                      className="px-2.5 py-1 rounded bg-white border border-teal-300 text-teal-900 font-semibold text-[11px] hover:bg-teal-100/60"
                    >
                      Kembali ke Detail MO
                    </button>
                  )}
                  {onClearFilterMoId && (
                    <button
                      type="button"
                      onClick={onClearFilterMoId}
                      className="px-2.5 py-1 rounded text-white font-semibold text-[11px] hover:opacity-95"
                      style={{ backgroundColor: accentColor }}
                    >
                      Tampilkan Semua MO
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white border border-slate-200 rounded p-4">
                <div className="text-xs text-slate-500">Antrean Picking Komponen (FEFO)</div>
                <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-amber-700">
                  {scopedPendingPickings} Menunggu
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  WH-SHI/RM → WH-SHI/Production
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded p-4">
                <div className="text-xs text-slate-500">Antrean Terima Barang Jadi (FG)</div>
                <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-700">
                  {scopedPendingFg} Batch
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  WH-SHI/Production → WH-SHI/FG (Owner: Trading)
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded p-4">
                <div className="text-xs text-slate-500">Antrean Retur Sisa Material</div>
                <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-sky-700">
                  {scopedPendingReturns} Dokumen
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  WH-SHI/Production → WH-SHI/RM / Scrap
                </div>
              </div>
            </div>

            {/* Panel 1: Component Picking Requests */}
            <div className="bg-white border border-slate-200 rounded overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between text-xs font-semibold text-slate-800">
                <span className="inline-flex items-center gap-2">
                  <ArrowRightLeft className="w-4 h-4 text-amber-700" />
                  1. Permintaan Picking Komponen Gudang (WH-SHI/RM → WH-SHI/Production)
                </span>
                <span className="text-[11px] font-normal text-slate-500">
                  {visiblePickings.length} Total Dokumen Picking
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                      <th className="py-2.5 px-4">No. Picking</th>
                      <th className="py-2.5 px-4">Ref. MO</th>
                      <th className="py-2.5 px-4">Owner Stok</th>
                      <th className="py-2.5 px-4">Rincian Bahan &amp; Lot FEFO</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4 text-right">Aksi Gudang</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visiblePickings.map((pk) => {
                      const mo = moMap.get(pk.moId);
                      const ownerCompany = pk.ownerCompanyId
                        ? companyMap.get(pk.ownerCompanyId)
                        : null;
                      const lines = pickingLines.filter((l) => l.pickingRequestId === pk.id);
                      const st = PICKING_STATUS_LABEL[pk.status] || {
                        label: pk.status,
                        tone: 'text-slate-600',
                      };
                      const canPick =
                        !isTradingCompany &&
                        (pk.status === 'waiting_warehouse' || pk.status === 'partially_picked');
                      return (
                        <tr key={pk.id} className="hover:bg-slate-50 align-top">
                          <td className="py-2.5 px-4 font-mono font-semibold text-[#017E84] whitespace-nowrap">
                            {pk.pickNumber}
                          </td>
                          <td className="py-2.5 px-4">
                            {mo ? (
                              <button
                                type="button"
                                onClick={() => onJumpToMo?.(mo.id)}
                                className="font-mono font-semibold text-[#714B67] hover:underline"
                              >
                                {mo.moNumber}
                              </button>
                            ) : (
                              `MO #${pk.moId}`
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-slate-700">
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-[11px] font-medium">
                              {ownerCompany?.shortName || 'Milik Trading'}
                            </span>
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="space-y-1">
                              {lines.map((line) => {
                                const comp = productMap.get(line.componentId);
                                const lot = line.lotId ? lotMap.get(line.lotId) : null;
                                return (
                                  <div
                                    key={line.id}
                                    className="flex items-center justify-between gap-3 text-[11px]"
                                  >
                                    <span className="text-slate-800">
                                      {comp?.name || `Komponen #${line.componentId}`}
                                      {(line.lotNumber || lot?.lotNumber) && (
                                        <span className="ml-1.5 font-mono text-slate-500">
                                          ({line.lotNumber || lot?.lotNumber})
                                        </span>
                                      )}
                                    </span>
                                    <span className="font-mono tabular-nums text-slate-700 shrink-0">
                                      {formatQty(line.qtyPickedActual || 0)} /{' '}
                                      {formatQty(line.qtyRequested)} {comp?.uom}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </td>
                          <td className="py-2.5 px-4">
                            <span className={`font-semibold text-[11px] ${st.tone}`}>
                              {st.label}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right whitespace-nowrap">
                            {canPick ? (
                              <button
                                type="button"
                                disabled={busyId === `pick-comp-${pk.id}`}
                                onClick={() => onPickComponent?.(pk.id)}
                                className="px-3 py-1 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5 disabled:opacity-60"
                                style={{ backgroundColor: accentColor }}
                              >
                                {busyId === `pick-comp-${pk.id}` && (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                )}
                                Pick Komponen (FEFO)
                              </button>
                            ) : pk.status === 'picked_by_warehouse' ? (
                              <span className="text-[11px] text-indigo-700 font-medium">
                                Menunggu Konfirmasi Produksi
                              </span>
                            ) : (
                              <span className="text-[11px] text-slate-400">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                    {visiblePickings.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-slate-400">
                          {filterMoId
                            ? `Tidak ada permintaan picking komponen untuk MO ${activeFilterMo?.moNumber || `#${filterMoId}`}.`
                            : 'Belum ada permintaan picking komponen dari Produksi.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Panel 2: FG Receipt Transfers */}
            <div className="bg-white border border-slate-200 rounded overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between text-xs font-semibold text-slate-800">
                <span className="inline-flex items-center gap-2">
                  <PackageCheck className="w-4 h-4 text-emerald-700" />
                  2. Serah Terima Barang Jadi Produksi → WH-SHI/FG
                </span>
                <span className="text-[11px] font-normal text-slate-500">
                  {visibleFgTransfers.length} Total Transfer FG
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                      <th className="py-2.5 px-4">No. Transfer</th>
                      <th className="py-2.5 px-4">Ref. MO</th>
                      <th className="py-2.5 px-4">Produk Jadi &amp; Batch Lot</th>
                      <th className="py-2.5 px-4">Owner</th>
                      <th className="py-2.5 px-4 text-right">Qty Ekspektasi</th>
                      <th className="py-2.5 px-4 text-right">Qty Diterima Gudang</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4 text-right">Aksi Gudang</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visibleFgTransfers.map((fgt) => {
                      const mo = moMap.get(fgt.moId);
                      const prod = productMap.get(fgt.productId);
                      const ownerCompany = companyMap.get(fgt.ownerCompanyId);
                      const st = FG_TRANSFER_STATUS_LABEL[fgt.status] || {
                        label: fgt.status,
                        tone: 'text-slate-600',
                      };
                      const qtyVal = fgReceiveQtyMap[fgt.id] ?? fgt.qtyExpected;
                      const canReceive = !isTradingCompany && fgt.status === 'pending_warehouse';
                      return (
                        <tr key={fgt.id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-4 font-mono font-semibold text-[#017E84]">
                            {fgt.transferNumber}
                          </td>
                          <td className="py-2.5 px-4">
                            {mo ? (
                              <button
                                type="button"
                                onClick={() => onJumpToMo?.(mo.id)}
                                className="font-mono font-semibold text-[#714B67] hover:underline"
                              >
                                {mo.moNumber}
                              </button>
                            ) : (
                              `MO #${fgt.moId}`
                            )}
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="font-medium text-slate-900">
                              {prod?.name || `Produk #${fgt.productId}`}
                            </div>
                            <div className="text-[11px] font-mono text-slate-500">
                              Lot: {fgt.lotNumber}
                              {fgt.expiryDate ? ` • ED ${formatDate(fgt.expiryDate)}` : ''}
                            </div>
                          </td>
                          <td className="py-2.5 px-4">
                            <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 text-[11px] font-medium">
                              {ownerCompany?.shortName || `Trading #${fgt.ownerCompanyId}`}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                            {formatQty(fgt.qtyExpected)} {prod?.uom}
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            {canReceive ? (
                              <input
                                type="number"
                                min={0}
                                step="0.01"
                                value={qtyVal}
                                onChange={(e) =>
                                  setFgReceiveQtyMap((prev) => ({
                                    ...prev,
                                    [fgt.id]: e.target.value,
                                  }))
                                }
                                className="w-24 text-right px-2 py-1 border border-slate-300 rounded font-mono tabular-nums"
                              />
                            ) : (
                              <span className="font-mono tabular-nums font-semibold text-emerald-700">
                                {formatQty(fgt.actualQtyReceived || fgt.qtyExpected)} {prod?.uom}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-4">
                            <span className={`font-semibold text-[11px] ${st.tone}`}>
                              {st.label}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right whitespace-nowrap">
                            {canReceive ? (
                              <button
                                type="button"
                                disabled={busyId === `fg-recv-${fgt.id}`}
                                onClick={() =>
                                  onReceiveFgTransfer?.(fgt.id, {
                                    actualQtyReceived:
                                      Number(qtyVal) || Number(fgt.qtyExpected) || 0,
                                  })
                                }
                                className="px-3 py-1 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5 disabled:opacity-60"
                                style={{ backgroundColor: accentColor }}
                              >
                                {busyId === `fg-recv-${fgt.id}` && (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                )}
                                Terima ke WH-SHI/FG
                              </button>
                            ) : (
                              <span className="text-[11px] text-slate-400">Diterima</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                    {visibleFgTransfers.length === 0 && (
                      <tr>
                        <td colSpan={8} className="py-8 text-center text-slate-400">
                          {filterMoId
                            ? `Tidak ada transfer Barang Jadi untuk MO ${activeFilterMo?.moNumber || `#${filterMoId}`}.`
                            : 'Belum ada transfer Barang Jadi yang menunggu penerimaan gudang.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Panel 3: Material Returns */}
            <div className="bg-white border border-slate-200 rounded overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between text-xs font-semibold text-slate-800">
                <span className="inline-flex items-center gap-2">
                  <RotateCcw className="w-4 h-4 text-sky-700" />
                  3. Retur Sisa Material Produksi → WH-SHI/RM / Scrap
                </span>
                <span className="text-[11px] font-normal text-slate-500">
                  {visibleMaterialReturns.length} Dokumen Retur
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                      <th className="py-2.5 px-4">No. Retur</th>
                      <th className="py-2.5 px-4">Ref. MO</th>
                      <th className="py-2.5 px-4">Owner</th>
                      <th className="py-2.5 px-4">Rute Lokasi</th>
                      <th className="py-2.5 px-4">Daftar Sisa Material</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4 text-right">Aksi Gudang</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visibleMaterialReturns.map((mr) => {
                      const mo = moMap.get(mr.moId);
                      const ownerCompany = companyMap.get(mr.ownerCompanyId);
                      const lines = materialReturnLines.filter(
                        (l) => l.materialReturnId === mr.id
                      );
                      const st = MATERIAL_RETURN_STATUS_LABEL[mr.status] || {
                        label: mr.status,
                        tone: 'text-slate-600',
                      };
                      const canReceiveReturn = !isTradingCompany && mr.status === 'requested';
                      return (
                        <tr key={mr.id} className="hover:bg-slate-50 align-top">
                          <td className="py-2.5 px-4 font-mono font-semibold text-[#017E84]">
                            {mr.returnNumber}
                          </td>
                          <td className="py-2.5 px-4">
                            {mo ? (
                              <button
                                type="button"
                                onClick={() => onJumpToMo?.(mo.id)}
                                className="font-mono font-semibold text-[#714B67] hover:underline"
                              >
                                {mo.moNumber}
                              </button>
                            ) : (
                              `MO #${mr.moId}`
                            )}
                          </td>
                          <td className="py-2.5 px-4">
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-[11px] font-medium">
                              {ownerCompany?.shortName || `Trading #${mr.ownerCompanyId}`}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 font-mono text-[11px] text-slate-600">
                            {mr.fromLocation} → {mr.toLocation}
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="space-y-1">
                              {lines.map((line) => {
                                const comp = productMap.get(line.componentId);
                                return (
                                  <div key={line.id} className="text-[11px] text-slate-700">
                                    {comp?.name || `Komponen #${line.componentId}`}:{' '}
                                    <span className="font-mono font-semibold">
                                      {formatQty(line.qtyReturned)} {comp?.uom}
                                    </span>{' '}
                                    <span
                                      className={
                                        line.conditionStatus === 'damaged'
                                          ? 'text-rose-700'
                                          : 'text-emerald-700'
                                      }
                                    >
                                      ({line.conditionStatus === 'damaged' ? 'Rusak/Scrap' : 'Baik'})
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </td>
                          <td className="py-2.5 px-4">
                            <span className={`font-semibold text-[11px] ${st.tone}`}>
                              {st.label}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right whitespace-nowrap">
                            {canReceiveReturn ? (
                              <button
                                type="button"
                                disabled={busyId === `mat-ret-${mr.id}`}
                                onClick={() => onReceiveMaterialReturn?.(mr.id)}
                                className="px-3 py-1 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5 disabled:opacity-60"
                                style={{ backgroundColor: accentColor }}
                              >
                                {busyId === `mat-ret-${mr.id}` && (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                )}
                                Terima Retur Material
                              </button>
                            ) : (
                              <span className="text-[11px] text-slate-400">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                    {visibleMaterialReturns.length === 0 && (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-400">
                          {filterMoId
                            ? `Tidak ada retur material untuk MO ${activeFilterMo?.moNumber || `#${filterMoId}`}.`
                            : 'Belum ada pengajuan retur sisa material.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
          );
        })()}

        {/* 5. INVENTARIS FISIK (Penyesuaian Stok Lot) */}
        {subMenu === 'physical_inventory' && (
          <div className="bg-white border border-slate-200 rounded overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <th className="py-2.5 px-4">Lokasi</th>
                  <th className="py-2.5 px-4">Produk / Bahan</th>
                  <th className="py-2.5 px-4">Lot / Seri</th>
                  <th className="py-2.5 px-4 text-right">Di Tangan</th>
                  <th className="py-2.5 px-4 text-right">Kuantitas Dihitung</th>
                  <th className="py-2.5 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {groupedLots.map((grp) => (
                  <Fragment key={grp.label || 'all'}>
                    {groupBy && (
                      <tr className="bg-slate-50/90 font-semibold text-slate-800">
                        <td colSpan={6} className="py-2 px-4">
                          {grp.label} ({grp.rows.length})
                        </td>
                      </tr>
                    )}
                    {grp.rows.map((lot) => {
                      const prod = productMap.get(lot.productId);
                      const editVal = lotEdits[lot.id] ?? lot.qtyOnHand;
                      return (
                        <tr key={lot.id}>
                          <td className="py-2.5 px-4 font-mono text-slate-600">
                            {lot.warehouseLocation}
                          </td>
                          <td className="py-2.5 px-4 font-medium text-slate-900">{prod?.name}</td>
                          <td className="py-2.5 px-4 font-mono text-[#017E84]">{lot.lotNumber}</td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                            {formatQty(lot.qtyOnHand)} {prod?.uom}
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              value={editVal}
                              onChange={(e) =>
                                setLotEdits((prev) => ({ ...prev, [lot.id]: e.target.value }))
                              }
                              className="w-28 text-right px-2 py-1 border border-slate-300 rounded font-mono tabular-nums"
                            />
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            {isTradingCompany ? (
                              <span className="text-[11px] text-slate-400">Read-Only</span>
                            ) : (
                              <button
                                disabled={busyId === `adj-lot-${lot.id}`}
                                onClick={() =>
                                  onAdjustLot(lot.id, { qtyOnHand: Number(editVal) || 0 })
                                }
                                className="px-3 py-1 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-wait active:scale-95 transition-transform"
                                style={{ backgroundColor: accentColor }}
                              >
                                {busyId === `adj-lot-${lot.id}` && (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                )}
                                <span>
                                  {busyId === `adj-lot-${lot.id}` ? 'Menyimpan...' : 'Terapkan'}
                                </span>
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* 6. PEMBUANGAN (SCRAP) */}
        {subMenu === 'scrap' && (
          <div className="bg-white border border-slate-200 rounded overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 flex items-center gap-2">
              <Trash2 className="w-4 h-4 text-rose-600" />
              Catat Pembuangan / Bahan Kedaluwarsa atau Rusak
            </div>
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                  <th className="py-2.5 px-4">Lot</th>
                  <th className="py-2.5 px-4">Produk / Bahan</th>
                  <th className="py-2.5 px-4 text-right">Stok Tersedia</th>
                  <th className="py-2.5 px-4 text-right">Qty Dibuang</th>
                  <th className="py-2.5 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLots.map((lot) => {
                  const prod = productMap.get(lot.productId);
                  const scrapVal = scrapQtyMap[lot.id] ?? '1';
                  return (
                    <tr key={lot.id}>
                      <td className="py-2.5 px-4 font-mono text-[#017E84]">{lot.lotNumber}</td>
                      <td className="py-2.5 px-4 font-medium">{prod?.name}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {formatQty(lot.qtyOnHand)} {prod?.uom}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <input
                          type="number"
                          min={0}
                          max={Number(lot.qtyOnHand)}
                          value={scrapVal}
                          onChange={(e) =>
                            setScrapQtyMap((prev) => ({ ...prev, [lot.id]: e.target.value }))
                          }
                          className="w-24 text-right px-2 py-1 border border-slate-300 rounded font-mono tabular-nums"
                        />
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        {isTradingCompany ? (
                          <span className="text-[11px] text-slate-400">Read-Only</span>
                        ) : (
                          <button
                            disabled={busyId === `adj-lot-${lot.id}` || Number(lot.qtyOnHand) <= 0}
                            onClick={() => {
                              const deduct = Math.max(0, Number(scrapVal) || 0);
                              const next = Math.max(0, Number(lot.qtyOnHand) - deduct);
                              onAdjustLot(lot.id, {
                                qtyOnHand: next,
                                qcStatus: next === 0 ? 'rejected' : lot.qcStatus,
                              });
                            }}
                            className="px-3 py-1 text-xs font-semibold bg-rose-700 text-white rounded inline-flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed active:scale-95 transition-transform"
                          >
                            {busyId === `adj-lot-${lot.id}` && (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            )}
                            <span>
                              {busyId === `adj-lot-${lot.id}` ? 'Memproses...' : 'Buang Stok'}
                            </span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* 7. REPLENISHMENT & JALANKAN PENJADWAL */}
        {(subMenu === 'replenishment' || subMenu === 'run_scheduler') && (
          <div className="bg-white border border-slate-200 rounded overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-800">
                Pengisian Ulang Bahan Baku Pabrik (Reordering Rules)
              </span>
              <span className="text-slate-500">
                Klik &quot;Pesan Sekarang&quot; untuk membuat RFQ ke vendor otomatis
              </span>
            </div>
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                  <th className="py-2.5 px-4">SKU</th>
                  <th className="py-2.5 px-4">Produk / Bahan</th>
                  <th className="py-2.5 px-4 text-right">Di Tangan</th>
                  <th className="py-2.5 px-4 text-right">Min Stok</th>
                  <th className="py-2.5 px-4 text-right">Saran Pesan</th>
                  <th className="py-2.5 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {replenishmentRows.map((row) => (
                  <tr key={row.product.id}>
                    <td className="py-2.5 px-4 font-mono text-[#017E84]">{row.product.sku}</td>
                    <td className="py-2.5 px-4 font-medium">{row.product.name}</td>
                    <td
                      className={`py-2.5 px-4 text-right font-mono tabular-nums font-semibold ${
                        row.needOrder ? 'text-rose-700' : 'text-slate-800'
                      }`}
                    >
                      {formatQty(row.onHand)} {row.product.uom}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                      {formatQty(row.minQty)} {row.product.uom}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">
                      {formatQty(row.suggestedQty)} {row.product.uom}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      {!isTradingCompany && defaultSupplier ? (
                        <button
                          disabled={busyId === `replenish-${row.product.id}` || busyId === 'replenish-po'}
                          onClick={() =>
                            onRunReplenishmentPo({
                              supplierId: defaultSupplier.id,
                              productId: row.product.id,
                              qty: row.suggestedQty,
                              unitCost: row.product.unitCost,
                            })
                          }
                          className="px-3 py-1 text-xs font-semibold text-white rounded inline-flex items-center gap-1 disabled:opacity-60 disabled:cursor-wait active:scale-95 transition-transform"
                          style={{ backgroundColor: accentColor }}
                        >
                          {busyId === `replenish-${row.product.id}` || busyId === 'replenish-po' ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Play className="w-3 h-3" />
                          )}
                          <span>
                            {busyId === `replenish-${row.product.id}` || busyId === 'replenish-po'
                              ? 'Memesan...'
                              : 'Pesan Sekali'}
                          </span>
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-400">Read-Only</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* 8. NOMOR LOT / REFERENSI */}
        {subMenu === 'lots' && (
          <div className="space-y-3">
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {[
                { key: 'all', label: 'Semua Lokasi' },
                { key: 'WH-SHI/RM', label: 'WH-SHI/RM' },
                { key: 'WH-SHI/Production', label: 'WH-SHI/Production' },
                { key: 'WH-SHI/FG', label: 'WH-SHI/FG' },
                { key: 'WH-SHI/Quarantine', label: 'WH-SHI/Quarantine' },
                { key: 'WH-SHI/Scrap', label: 'WH-SHI/Scrap' },
                { key: 'WH/Stock/Factory', label: 'WH/Stock/Factory' },
                { key: 'WH/Stock/Client-Consigned', label: 'WH/Stock/Client-Consigned' },
                { key: 'WH/Finished-Goods', label: 'WH/Finished-Goods' },
              ].map((loc) => (
                <button
                  key={loc.key}
                  onClick={() => setLocFilter(loc.key)}
                  className={`px-3 py-1 text-xs rounded border whitespace-nowrap ${
                    locFilter === loc.key
                      ? 'border-[#714B67] bg-[#714B67]/10 text-[#714B67] font-semibold'
                      : 'border-slate-200 bg-white text-slate-600'
                  }`}
                >
                  {loc.label}
                </button>
              ))}
            </div>

            <div className="bg-white border border-slate-200 rounded overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                      <th className="py-2.5 px-4">Nomor Lot / Seri</th>
                      <th className="py-2.5 px-4">Produk / Bahan</th>
                      <th className="py-2.5 px-4">Lokasi Gudang</th>
                      <th className="py-2.5 px-4">Owner Company / Klien</th>
                      <th className="py-2.5 px-4">Status Stok</th>
                      <th className="py-2.5 px-4 text-right">Stok Fisik</th>
                      <th className="py-2.5 px-4 text-right">Terbooking</th>
                      <th className="py-2.5 px-4">Kedaluwarsa</th>
                      <th className="py-2.5 px-4">QC</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {groupedLots.map((grp) => (
                      <Fragment key={grp.label || 'all'}>
                        {groupBy && (
                          <tr className="bg-slate-50/90 font-semibold text-slate-800">
                            <td colSpan={9} className="py-2 px-4">
                              {grp.label} ({grp.rows.length})
                            </td>
                          </tr>
                        )}
                        {grp.rows.map((lot) => {
                          const prod = productMap.get(lot.productId);
                          const ownerPartner = lot.ownerPartnerId
                            ? partnerMap.get(lot.ownerPartnerId)
                            : null;
                          const ownerCompany = lot.ownerCompanyId
                            ? companyMap.get(lot.ownerCompanyId)
                            : null;
                          return (
                            <tr key={lot.id} className="hover:bg-slate-50">
                              <td className="py-2.5 px-4 font-mono font-semibold text-[#017E84]">
                                {lot.lotNumber}
                              </td>
                              <td className="py-2.5 px-4 font-medium text-slate-900">
                                {prod?.name}
                              </td>
                              <td className="py-2.5 px-4 font-mono text-slate-600">
                                {lot.warehouseLocation}
                              </td>
                              <td className="py-2.5 px-4 text-slate-700">
                                {ownerCompany
                                  ? ownerCompany.shortName
                                  : ownerPartner
                                    ? ownerPartner.name
                                    : 'Pabrik'}
                              </td>
                              <td className="py-2.5 px-4 font-mono text-[11px] text-slate-600">
                                {lot.stockStatus || 'available'}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium">
                                {formatQty(lot.qtyOnHand)} {prod?.uom}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono tabular-nums text-amber-700">
                                {formatQty(lot.qtyReserved)} {prod?.uom}
                              </td>
                              <td className="py-2.5 px-4 font-mono text-slate-600">
                                {lot.expiryDate ? formatDate(lot.expiryDate) : '-'}
                              </td>
                              <td className="py-2.5 px-4 font-medium text-emerald-700">
                                {lot.qcStatus === 'passed' ? 'Lolos QC' : lot.qcStatus}
                              </td>
                            </tr>
                          );
                        })}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* 9. PRODUK */}
        {subMenu === 'products' && (
          <div className="bg-white border border-slate-200 rounded overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                    <th className="py-2.5 px-4">SKU</th>
                    <th className="py-2.5 px-4">Nama Produk / Bahan</th>
                    <th className="py-2.5 px-4">Kategori</th>
                    <th className="py-2.5 px-4">Kepemilikan</th>
                    <th className="py-2.5 px-4 text-right">Stok Fisik</th>
                    <th className="py-2.5 px-4 text-right">Harga Beli</th>
                    <th className="py-2.5 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {groupedProducts.map((grp) => (
                    <Fragment key={grp.label || 'all'}>
                      {groupBy && (
                        <tr className="bg-slate-50/90 font-semibold text-slate-800">
                          <td colSpan={7} className="py-2 px-4">
                            {grp.label} ({grp.rows.length})
                          </td>
                        </tr>
                      )}
                      {grp.rows.map((p) => {
                        const qty = data.stockLots
                          .filter((l) => l.productId === p.id)
                          .reduce((s, l) => s + Number(l.qtyOnHand), 0);
                        return (
                          <tr
                            key={p.id}
                            onClick={() => {
                              setSelectedProductId(p.id);
                              setProductFormMode('edit');
                            }}
                            className="hover:bg-[#714B67]/5 cursor-pointer transition-colors"
                          >
                            <td className="py-2.5 px-4 font-mono text-slate-700">{p.sku}</td>
                            <td className="py-2.5 px-4 font-medium text-slate-900">{p.name}</td>
                            <td className="py-2.5 px-4 text-slate-600">{p.category}</td>
                            <td className="py-2.5 px-4">
                              <span
                                className={
                                  p.ownership === 'client_consigned'
                                    ? 'text-indigo-700 font-medium'
                                    : 'text-slate-700'
                                }
                              >
                                {p.ownership === 'client_consigned' ? 'Titipan Klien' : 'Stok Pabrik'}
                              </span>
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                              {formatQty(qty)} {p.uom}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                              {p.ownership === 'client_consigned' ? 'Rp 0' : formatIDR(p.unitCost)}
                            </td>
                            <td
                              className="py-2.5 px-4 text-right"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {!isTradingCompany && (
                                <button
                                  onClick={() => onOpenAddLot(p.id)}
                                  className="text-[#017E84] font-medium hover:underline"
                                >
                                  + Tambah Lot
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 10. LAPORAN INVENTARIS */}
        {(subMenu === 'report_stock' ||
          subMenu === 'report_locations' ||
          subMenu === 'report_moves' ||
          subMenu === 'report_move_analysis' ||
          subMenu === 'report_valuation' ||
          subMenu === 'report_performance' ||
          subMenu === 'report_returns') && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white border border-slate-200 rounded p-5">
                <div className="text-xs text-slate-500">Total Nilai Persediaan Pabrik</div>
                <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
                  {formatIDR(totalInventoryValuation)}
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded p-5">
                <div className="text-xs text-slate-500">Lot Gudang Pabrik / Klien / Jadi</div>
                <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[#017E84]">
                  {factoryLots.length} / {clientLots.length} / {fgLots.length}
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded p-5">
                <div className="text-xs text-slate-500">Total Pergerakan Produksi</div>
                <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
                  {data.moMaterialMoves.length} Baris
                </div>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded overflow-hidden space-y-4">
              {subMenu === 'report_moves' || subMenu === 'report_move_analysis' ? (
                <div className="divide-y divide-slate-200">
                  <div>
                    <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-800">
                      Buku Besar Pergerakan Stok Multi-Company ({stockMoves.length} Baris)
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                            <th className="py-2.5 px-4">Dokumen Sumber</th>
                            <th className="py-2.5 px-4">Produk / Bahan</th>
                            <th className="py-2.5 px-4">Dari Lokasi</th>
                            <th className="py-2.5 px-4">Ke Lokasi</th>
                            <th className="py-2.5 px-4">Owner</th>
                            <th className="py-2.5 px-4 text-right">Qty</th>
                            <th className="py-2.5 px-4">Status Stok</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {stockMoves
                            .filter((sm) => {
                              if (!search.trim()) return true;
                              const q = search.toLowerCase();
                              const prodName =
                                productMap.get(sm.productId)?.name?.toLowerCase() || '';
                              return (
                                (sm.sourceDocNumber || '').toLowerCase().includes(q) ||
                                prodName.includes(q) ||
                                sm.fromLocation.toLowerCase().includes(q) ||
                                sm.toLocation.toLowerCase().includes(q)
                              );
                            })
                            .map((sm) => {
                              const prod = productMap.get(sm.productId);
                              const ownerCompany = sm.ownerCompanyId
                                ? companyMap.get(sm.ownerCompanyId)
                                : null;
                              return (
                                <tr key={sm.id} className="hover:bg-slate-50">
                                  <td className="py-2.5 px-4 font-mono text-[#017E84]">
                                    {sm.sourceDocNumber || `${sm.sourceDocType} #${sm.sourceDocId}`}
                                  </td>
                                  <td className="py-2.5 px-4 font-medium">
                                    {prod?.name || `Produk #${sm.productId}`}
                                  </td>
                                  <td className="py-2.5 px-4 font-mono text-slate-600">
                                    {sm.fromLocation}
                                  </td>
                                  <td className="py-2.5 px-4 font-mono text-slate-800">
                                    {sm.toLocation}
                                  </td>
                                  <td className="py-2.5 px-4 text-slate-700">
                                    {ownerCompany?.shortName || 'Pabrik'}
                                  </td>
                                  <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">
                                    {formatQty(sm.qty)} {prod?.uom}
                                  </td>
                                  <td className="py-2.5 px-4 font-mono text-[11px] text-slate-600">
                                    {sm.stockStatus}
                                  </td>
                                </tr>
                              );
                            })}
                          {stockMoves.length === 0 && (
                            <tr>
                              <td colSpan={7} className="py-6 text-center text-slate-400">
                                Belum ada catatan di stock_moves untuk perusahaan aktif.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div>
                    <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-800">
                      Detail Pemakaian Bahan MO ({filteredMoves.length} Baris)
                    </div>
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                          <th className="py-2.5 px-4">Ref. MO</th>
                          <th className="py-2.5 px-4">Komponen</th>
                          <th className="py-2.5 px-4">Sumber Pasokan</th>
                          <th className="py-2.5 px-4 text-right">Dibutuhkan</th>
                          <th className="py-2.5 px-4 text-right">Dikonsumsi</th>
                          <th className="py-2.5 px-4">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredMoves.map((mv) => {
                          const prod = productMap.get(mv.componentId);
                          const mo = moMap.get(mv.moId);
                          return (
                            <tr key={mv.id}>
                              <td className="py-2.5 px-4 font-mono text-[#017E84]">
                                {mo?.moNumber || `MO #${mv.moId}`}
                              </td>
                              <td className="py-2.5 px-4 font-medium">{prod?.name}</td>
                              <td className="py-2.5 px-4 text-slate-600">
                                {mv.supplySource === 'client_provided'
                                  ? 'Titipan Klien'
                                  : mv.supplySource === 'trading_owned'
                                    ? 'Milik Trading'
                                    : 'Stok Pabrik'}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                                {formatQty(mv.qtyRequired)} {prod?.uom}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                                {formatQty(mv.qtyConsumed)} {prod?.uom}
                              </td>
                              <td className="py-2.5 px-4 font-mono">{mv.status}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : subMenu === 'report_returns' ? (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                      <th className="py-2.5 px-4">No. Retur</th>
                      <th className="py-2.5 px-4">Ref. MO</th>
                      <th className="py-2.5 px-4">Owner</th>
                      <th className="py-2.5 px-4">Dari → Ke</th>
                      <th className="py-2.5 px-4">Rincian Sisa Bahan</th>
                      <th className="py-2.5 px-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {materialReturns.map((mr) => {
                      const mo = moMap.get(mr.moId);
                      const ownerCompany = companyMap.get(mr.ownerCompanyId);
                      const lines = materialReturnLines.filter(
                        (l) => l.materialReturnId === mr.id
                      );
                      const st = MATERIAL_RETURN_STATUS_LABEL[mr.status] || {
                        label: mr.status,
                        tone: 'text-slate-600',
                      };
                      return (
                        <tr key={mr.id}>
                          <td className="py-2.5 px-4 font-mono text-[#017E84] font-semibold">
                            {mr.returnNumber}
                          </td>
                          <td className="py-2.5 px-4 font-mono">{mo?.moNumber || `MO #${mr.moId}`}</td>
                          <td className="py-2.5 px-4">
                            {ownerCompany?.shortName || `Trading #${mr.ownerCompanyId}`}
                          </td>
                          <td className="py-2.5 px-4 font-mono text-slate-600">
                            {mr.fromLocation} → {mr.toLocation}
                          </td>
                          <td className="py-2.5 px-4">
                            {lines.map((line) => {
                              const comp = productMap.get(line.componentId);
                              return (
                                <div key={line.id}>
                                  {comp?.name}: {formatQty(line.qtyReturned)} {comp?.uom} (
                                  {line.conditionStatus})
                                </div>
                              );
                            })}
                          </td>
                          <td className={`py-2.5 px-4 font-semibold ${st.tone}`}>{st.label}</td>
                        </tr>
                      );
                    })}
                    {materialReturns.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-slate-400">
                          Belum ada data retur material.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                      <th className="py-2.5 px-4">Lokasi Gudang</th>
                      <th className="py-2.5 px-4">Lot</th>
                      <th className="py-2.5 px-4">Produk / Bahan</th>
                      <th className="py-2.5 px-4">Owner</th>
                      <th className="py-2.5 px-4 text-right">Qty</th>
                      <th className="py-2.5 px-4 text-right">Nilai Valuasi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {groupedLots.map((grp) => (
                      <Fragment key={grp.label || 'all'}>
                        {groupBy && (
                          <tr className="bg-slate-50/90 font-semibold text-slate-800">
                            <td colSpan={6} className="py-2 px-4">
                              {grp.label} ({grp.rows.length})
                            </td>
                          </tr>
                        )}
                        {grp.rows.map((lot) => {
                          const prod = productMap.get(lot.productId);
                          const isClient = prod?.ownership === 'client_consigned';
                          const val = isClient ? 0 : Number(lot.qtyOnHand) * (prod?.unitCost || 0);
                          const ownerCompany = lot.ownerCompanyId
                            ? companyMap.get(lot.ownerCompanyId)
                            : null;
                          return (
                            <tr key={lot.id}>
                              <td className="py-2.5 px-4 font-mono text-slate-600">
                                {lot.warehouseLocation}
                              </td>
                              <td className="py-2.5 px-4 font-mono text-[#017E84]">
                                {lot.lotNumber}
                              </td>
                              <td className="py-2.5 px-4 font-medium">{prod?.name}</td>
                              <td className="py-2.5 px-4 text-slate-700">
                                {ownerCompany?.shortName || (isClient ? 'Titipan Klien' : 'Pabrik')}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                                {formatQty(lot.qtyOnHand)} {prod?.uom}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">
                                {formatIDR(val)}
                              </td>
                            </tr>
                          );
                        })}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {/* 11. KONFIGURASI INVENTARIS */}
        {subMenu.startsWith('config_') && (
          <div className="max-w-3xl bg-white border border-slate-200 rounded p-6 space-y-4 text-xs">
            <div className="flex items-center gap-2 font-bold text-sm text-slate-900 border-b border-slate-100 pb-3">
              {subMenu === 'config_warehouses' ? (
                <Warehouse className="w-4 h-4 text-[#714B67]" />
              ) : subMenu === 'config_categories' ? (
                <Package className="w-4 h-4 text-[#714B67]" />
              ) : (
                <Settings className="w-4 h-4 text-[#714B67]" />
              )}
              {SUB_TITLES[subMenu]}
            </div>

            {subMenu === 'config_settings' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <div className="font-semibold text-slate-800">
                      Nomor Lot &amp; Tanggal Kedaluwarsa (CPOBAB / BPOM)
                    </div>
                    <div className="text-slate-500 mt-0.5">
                      Wajibkan pencatatan nomor lot dan tanggal kedaluwarsa untuk setiap batch bahan
                      herbal dan produk jadi.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={trackLots}
                    onChange={(e) => setTrackLots(e.target.checked)}
                    className="w-4 h-4 accent-[#714B67]"
                  />
                </div>
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-slate-800">
                      Pemisahan Lokasi Stok Pabrik &amp; Titipan Klien
                    </div>
                    <div className="text-slate-500 mt-0.5">
                      Simpan stok di lokasi WH-SHI/* dan pisahkan kepemilikan owner_company_id.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={multiLocations}
                    onChange={(e) => setMultiLocations(e.target.checked)}
                    className="w-4 h-4 accent-[#714B67]"
                  />
                </div>
              </div>
            )}

            {subMenu === 'config_warehouses' && (
              <div className="divide-y divide-slate-100">
                <div className="py-2.5 flex justify-between">
                  <span className="font-semibold">SHI — Gudang Bahan Baku (Raw Material)</span>
                  <span className="font-mono text-[#017E84]">WH-SHI/RM</span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span className="font-semibold">SHI — Area WIP Produksi</span>
                  <span className="font-mono text-[#017E84]">WH-SHI/Production</span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span className="font-semibold">SHI — Gudang Barang Jadi Lolos QC</span>
                  <span className="font-mono text-[#017E84]">WH-SHI/FG</span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span className="font-semibold">SHI — Lokasi Karantina QC</span>
                  <span className="font-mono text-[#017E84]">WH-SHI/Quarantine</span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span className="font-semibold">SHI — Gudang Reject &amp; Retur Vendor</span>
                  <span className="font-mono text-[#017E84]">WH-SHI/Reject</span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span className="font-semibold">SHI — Lokasi Scrap / Rusak</span>
                  <span className="font-mono text-[#017E84]">WH-SHI/Scrap</span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span className="font-semibold">WH Legacy — Gudang Bahan Baku Pabrik</span>
                  <span className="font-mono text-slate-500">WH/Stock/Factory</span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span className="font-semibold">WH Legacy — Konsinyasi Titipan Klien</span>
                  <span className="font-mono text-slate-500">WH/Stock/Client-Consigned</span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span className="font-semibold">WH Legacy — Barang Jadi</span>
                  <span className="font-mono text-slate-500">WH/Finished-Goods</span>
                </div>
              </div>
            )}

            {subMenu === 'config_operation_types' && (
              <div className="divide-y divide-slate-100">
                {['Penerimaan', 'Order Pengiriman', 'Manufaktur', 'Resupply Subkontraktor'].map(
                  (op) => (
                    <div key={op} className="py-2.5 flex justify-between">
                      <span className="font-semibold">{op}</span>
                      <span className="text-emerald-700 inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Aktif
                      </span>
                    </div>
                  )
                )}
              </div>
            )}

            {(subMenu === 'config_categories' || subMenu === 'config_barcodes') && (
              <div className="divide-y divide-slate-100">
                <div className="py-2.5 flex justify-between">
                  <span>Produk Jadi Herbal (finished_good)</span>
                  <span className="font-mono font-semibold">
                    {data.products.filter((p) => p.category === 'finished_good').length}
                  </span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span>Bahan Baku Herbal (raw_material)</span>
                  <span className="font-mono font-semibold">
                    {data.products.filter((p) => p.category === 'raw_material').length}
                  </span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span>Kemasan &amp; Botol (packaging)</span>
                  <span className="font-mono font-semibold">
                    {data.products.filter((p) => p.category === 'packaging').length}
                  </span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
