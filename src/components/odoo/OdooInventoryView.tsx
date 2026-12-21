import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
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
  X,
} from 'lucide-react';
import { ErpWorkspace, PurchaseRequest } from '../../types/erp';
import { useRowSelection } from '../../lib/useRowSelection';
import { OdooSelectionBar, SELECTED_ROW_CLASS } from './OdooSelectionBar';
import { ExportDialogField, OdooExportDialog } from './OdooExportDialog';
import {
  FG_TRANSFER_STATUS_LABEL,
  formatDate,
  formatIDR,
  formatQty,
  MATERIAL_RETURN_STATUS_LABEL,
  PICKING_STATUS_LABEL,
  PR_STATUS_LABEL,
} from '../../lib/format';
import { useI18n } from '../../lib/i18n';
import { OdooAppKey } from './OdooAppSwitcher';
import { OdooProductFormSheet, ProductFormPayload } from './OdooProductFormSheet';
import { OdooInventoryReceiptsView } from './OdooInventoryReceiptsView';
import { OdooInventoryMfgOpsView } from './OdooInventoryMfgOpsView';
import { OdooComponentPickingSheet } from './OdooComponentPickingSheet';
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
import { SkeletonTable } from '../ui/Skeleton';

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
  isLoading?: boolean;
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
  onCheckComponentPicking?: (pickingId: number) => Promise<void>;
  onCancelComponentPicking?: (pickingId: number, reason?: string) => Promise<void>;
  onConfirmPickingReceipt?: (pickingId: number, notes?: string) => Promise<void>;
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
  onReceiveFgTransfer?: (
    transferId: number,
    payload?: { actualQtyReceived?: number; rejectQty?: number; notes?: string }
  ) => Promise<void>;
  onReceiveMaterialReturn?: (returnId: number, notes?: string) => Promise<void>;
  onApprovePr?: (prId: number, notes?: string) => Promise<void>;
  onRejectPr?: (prId: number, notes?: string) => Promise<void>;
  onConvertPrsToPo?: (payload: {
    prIds: number[];
    supplierId: number;
    buyerCompanyId?: number | null;
    expectedDate?: string;
    deliveryLocationCode?: string;
    shippingAddress?: string;
    notes?: string;
    state?: 'rfq' | 'ordered';
  }) => Promise<number | void>;
  onOpenPurchasePo?: (poId: number) => void;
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
  jumpReceiptSearch?: string | null;
  jumpReceiptBackorder?: boolean;
  onConsumeJumpReceipt?: () => void;
  onCreateStockScrap?: (payload: {
    lotId: number;
    qty: number;
    moId?: number | null;
    reason?: string | null;
    scrapLocation?: string | null;
  }) => Promise<void>;
  onCreateMoUnbuild?: (payload: {
    moId?: number | null;
    productId: number;
    bomId?: number | null;
    lotId?: number | null;
    qty: number;
    reason?: string | null;
  }) => Promise<void>;
  onUpsertReorderRule?: (payload: {
    productId: number;
    minQty: number;
    maxQty: number;
    leadTimeDays: number;
    actionType: 'auto' | 'buy' | 'manufacture';
    isActive?: boolean;
  }) => Promise<void>;
  onRunScheduler?: () => Promise<void>;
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
  isLoading = false,
  onChangeSubMenu,
  onCreateProduct,
  onUpdateProduct,
  onOpenAddLot,
  onOpenReceiveCmr,
  onAdjustLot,
  onReceivePo,
  onDeliverSo,
  onRunReplenishmentPo,
  onCheckComponentPicking,
  onCancelComponentPicking,
  onConfirmPickingReceipt,
  onPickComponent,
  onReceiveFgTransfer,
  onReceiveMaterialReturn,
  onApprovePr,
  onRejectPr,
  onConvertPrsToPo,
  onOpenPurchasePo,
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
  jumpReceiptSearch,
  jumpReceiptBackorder,
  onConsumeJumpReceipt,
  onCreateStockScrap,
  onCreateMoUnbuild,
  onUpsertReorderRule,
  onRunScheduler,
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
  const [scrapReasonMap, setScrapReasonMap] = useState<Record<number, string>>({});
  const [reorderDraftMap, setReorderDraftMap] = useState<
    Record<number, { minQty: string; maxQty: string; leadTimeDays: string; actionType: 'auto' | 'buy' | 'manufacture' }>
  >({});
  const [fgReceiveQtyMap, setFgReceiveQtyMap] = useState<Record<number, string>>({});
  const [trackLots, setTrackLots] = useState(true);
  const [multiLocations, setMultiLocations] = useState(true);
  const [productFormMode, setProductFormMode] = useState<'list' | 'new' | 'edit'>('list');
  const [selectedProductId, setSelectedProductId] = useState<number | null>(null);
  const [selectedPickingId, setSelectedPickingId] = useState<number | null>(null);
  const [prStatusFilter, setPrStatusFilter] = useState<
    'all' | 'pending_approval' | 'approved' | 'converted_to_po' | 'rejected'
  >('all');
  const [showPrExportModal, setShowPrExportModal] = useState(false);
  const [prExportNotice, setPrExportNotice] = useState<string | null>(null);
  const [convertPrTargetIds, setConvertPrTargetIds] = useState<number[]>([]);
  const [convertPrModalOpen, setConvertPrModalOpen] = useState(false);
  const [convertSupplierId, setConvertSupplierId] = useState<number>(0);
  const [convertBuyerCompanyId, setConvertBuyerCompanyId] = useState<number>(0);
  const [convertExpectedDate, setConvertExpectedDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 5);
    return d.toISOString().slice(0, 10);
  });
  const [convertState, setConvertState] = useState<'rfq' | 'ordered'>('rfq');
  const [convertNotes, setConvertNotes] = useState('');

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
    setSelectedPickingId(null);
  }, [subMenu]);

  const productMap = new Map(data.products.map((p) => [p.id, p]));
  const partnerMap = new Map(data.partners.map((p) => [p.id, p]));
  const moMap = new Map(data.manufacturingOrders.map((m) => [m.id, m]));
  const poMap = new Map((data.purchaseOrders || []).map((p) => [p.id, p]));
  const lotMap = new Map(data.stockLots.map((l) => [l.id, l]));
  const companyCatalog = useMemo(
    () =>
      Array.from(
        new Map(
          [...(data.allCompanies || []), ...(data.companies || [])].map((c) => [c.id, c])
        ).values()
      ),
    [data.allCompanies, data.companies]
  );
  const companyMap = useMemo(
    () => new Map(companyCatalog.map((c) => [c.id, c])),
    [companyCatalog]
  );
  const tradingCompanies = useMemo(
    () => companyCatalog.filter((c) => c.companyRole === 'trading'),
    [companyCatalog]
  );
  const shiCompany = useMemo(
    () => companyCatalog.find((c) => c.companyRole === 'manufacturer_maklon'),
    [companyCatalog]
  );

  const filteredPrsForSelection = useMemo(() => {
    const allPrs = data.purchaseRequests || [];
    const scoped = filterMoId ? allPrs.filter((pr) => pr.sourceMoId === filterMoId) : allPrs;
    return scoped.filter((pr) => {
      if (prStatusFilter === 'pending_approval' && pr.approvalStatus !== 'pending_approval') return false;
      if (prStatusFilter === 'approved' && (pr.approvalStatus !== 'approved' || Boolean(pr.convertedPoId))) return false;
      if (prStatusFilter === 'converted_to_po' && !pr.convertedPoId && pr.approvalStatus !== 'converted_to_po') return false;
      if (prStatusFilter === 'rejected' && pr.approvalStatus !== 'rejected') return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      const comp = productMap.get(pr.componentId);
      const moNum = pr.sourceMoId ? moMap.get(pr.sourceMoId)?.moNumber?.toLowerCase() || '' : '';
      return (
        pr.prNumber.toLowerCase().includes(q) ||
        moNum.includes(q) ||
        (comp?.name || pr.componentName || '').toLowerCase().includes(q) ||
        (comp?.sku || '').toLowerCase().includes(q)
      );
    });
  }, [data.purchaseRequests, data.products, data.manufacturingOrders, filterMoId, prStatusFilter, search]);

  const selectablePrIds = useMemo(
    () =>
      filteredPrsForSelection
        .filter((pr) => pr.approvalStatus === 'approved' && !pr.convertedPoId)
        .map((pr) => pr.id),
    [filteredPrsForSelection]
  );

  const prSelection = useRowSelection<number>(selectablePrIds, [
    subMenu,
    filterMoId,
    prStatusFilter,
    search,
  ]);

  const selectedPrRowsForExport = useMemo(
    () => filteredPrsForSelection.filter((pr) => prSelection.selectedIds.has(pr.id)),
    [filteredPrsForSelection, prSelection.selectedIds]
  );

  const prExportFields = useMemo<Array<ExportDialogField<PurchaseRequest>>>(
    () => [
      { id: 'prNumber', label: 'No. PR', defaultSelected: true, getter: (pr) => pr.prNumber },
      {
        id: 'sourceMo',
        label: 'Ref. MO',
        defaultSelected: true,
        getter: (pr) => (pr.sourceMoId ? moMap.get(pr.sourceMoId)?.moNumber || '' : ''),
      },
      {
        id: 'component',
        label: 'Komponen / Bahan',
        defaultSelected: true,
        getter: (pr) => productMap.get(pr.componentId)?.name || pr.componentName || '',
      },
      {
        id: 'requiredQty',
        label: 'Kebutuhan',
        defaultSelected: true,
        getter: (pr) => Number(pr.requiredQty || 0),
      },
      {
        id: 'availableQty',
        label: 'Stok',
        defaultSelected: true,
        getter: (pr) => Number(pr.availableQty || 0),
      },
      {
        id: 'shortageQty',
        label: 'Shortage PR',
        defaultSelected: true,
        getter: (pr) => Number(pr.shortageQty || 0),
      },
      {
        id: 'status',
        label: 'Status',
        defaultSelected: true,
        getter: (pr) => PR_STATUS_LABEL[pr.approvalStatus]?.label || pr.approvalStatus,
      },
    ],
    [data.manufacturingOrders, data.products]
  );
  const userNameMap = useMemo(() => {
    const map = new Map<number, string>();
    if (data.user) map.set(data.user.id, data.user.displayName || data.user.email);
    (data.registeredUsers || []).forEach((u) => map.set(u.id, u.displayName || u.email));
    (data.workspaceMembers || []).forEach((m) => map.set(m.userId || m.id, m.fullName || m.email));
    return map;
  }, [data.user, data.registeredUsers, data.workspaceMembers]);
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
        isLoading={isLoading}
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
        initialSearch={subMenu === 'receipts' ? jumpReceiptSearch : null}
        initialFilterBackorder={subMenu === 'receipts' ? jumpReceiptBackorder : false}
        onConsumeJumpReceipt={onConsumeJumpReceipt}
        onJumpToApp={onJumpToApp}
      />
    );
  }

  if (subMenu === 'manufacturing_ops') {
    return (
      <OdooInventoryMfgOpsView
        data={data}
        busyId={busyId}
        isLoading={isLoading}
        onCreateMoUnbuild={onCreateMoUnbuild}
        onJumpToApp={onJumpToApp}
      />
    );
  }

  const activeComponentPicking =
    subMenu === 'picking_fg' && selectedPickingId !== null
      ? componentPickings.find((pk) => pk.id === selectedPickingId) || null
      : null;

  if (activeComponentPicking) {
    return (
      <OdooComponentPickingSheet
        data={data}
        picking={activeComponentPicking}
        busyId={busyId}
        breadcrumbRootLabel="Antrean Picking & Terima FG"
        onBack={() => setSelectedPickingId(null)}
        onCheckAvailability={onCheckComponentPicking}
        onPickComponent={onPickComponent}
        onConfirmPickingReceipt={onConfirmPickingReceipt}
        onCancelPicking={onCancelComponentPicking}
        onOpenMo={onJumpToMo}
      />
    );
  }

  return (
    <div className="min-h-[calc(100vh-48px)] bg-transparent flex flex-col relative z-10">
      {/* Control Panel matching Odoo Inventaris Screenshots */}
      <div className="erp-sticky-controlbar border-b border-[#2E7D32]/15 dark:border-slate-700 px-4 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-3">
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
              isLoading={isLoading}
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
              <div className="erp-table-scroll max-h-[calc(100vh-220px)]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="erp-sticky-thead">
                    <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                      <th className="py-2.5 px-4">No. Picking</th>
                      <th className="py-2.5 px-4">Ref. MO</th>
                      <th className="py-2.5 px-4">Owner Stok</th>
                      <th className="py-2.5 px-4">Rincian Bahan &amp; Lot FEFO</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4 text-right">Aksi Gudang</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {isLoading ? (
                      <SkeletonTable bodyOnly rows={5} cols={6} />
                    ) : (
                      <>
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
                        <tr
                          key={pk.id}
                          onClick={() => setSelectedPickingId(pk.id)}
                          className="hover:bg-slate-50 align-top cursor-pointer"
                        >
                          <td className="py-2.5 px-4 font-mono font-semibold text-[#017E84] whitespace-nowrap">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedPickingId(pk.id);
                              }}
                              className="hover:underline"
                            >
                              {pk.pickNumber}
                            </button>
                          </td>
                          <td className="py-2.5 px-4" onClick={(e) => e.stopPropagation()}>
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
                          <td
                            className="py-2.5 px-4 text-right whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setSelectedPickingId(pk.id)}
                                className="px-2.5 py-1 text-xs font-semibold border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 rounded"
                              >
                                Buka Transfer
                              </button>
                              {canPick && (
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
                                  Pick (FEFO)
                                </button>
                              )}
                            </div>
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
                      </>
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
                  2. Serah Terima Barang Jadi Produksi (WH-SHI/FG-Production → WH-SHI/FG)
                </span>
                <span className="text-[11px] font-normal text-slate-500">
                  {visibleFgTransfers.length} Total Transfer FG
                </span>
              </div>
              <div className="erp-table-scroll max-h-[calc(100vh-220px)]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="erp-sticky-thead">
                    <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                      <th className="py-2.5 px-4">No. Transfer</th>
                      <th className="py-2.5 px-4">Ref. MO</th>
                      <th className="py-2.5 px-4">Produk Jadi &amp; Batch Lot</th>
                      <th className="py-2.5 px-4">Owner</th>
                      <th className="py-2.5 px-4 text-right">Qty Ekspektasi</th>
                      <th className="py-2.5 px-4 text-right">Qty Diterima Gudang</th>
                      <th className="py-2.5 px-4">Status &amp; Petugas</th>
                      <th className="py-2.5 px-4 text-right">Aksi Gudang</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {isLoading ? (
                      <SkeletonTable bodyOnly rows={5} cols={8} />
                    ) : (
                      <>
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
                      const handedOverBy = fgt.createdByUserId
                        ? userNameMap.get(fgt.createdByUserId) || `User #${fgt.createdByUserId}`
                        : null;
                      const receivedBy = fgt.receivedByUserId
                        ? userNameMap.get(fgt.receivedByUserId) || `User #${fgt.receivedByUserId}`
                        : null;
                      return (
                        <tr key={fgt.id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-4 font-mono font-semibold text-[#017E84]">
                            <div>{fgt.transferNumber}</div>
                            <div className="text-[10px] font-normal text-slate-500">
                              {fgt.fromLocation || 'WH-SHI/FG-Production'} →{' '}
                              {fgt.toLocation || 'WH-SHI/FG'}
                            </div>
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
                                onKeyDown={(e) => {
                                  if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                                    e.preventDefault();
                                  }
                                }}
                                onWheel={(e) => e.currentTarget.blur()}
                                onChange={(e) =>
                                  setFgReceiveQtyMap((prev) => ({
                                    ...prev,
                                    [fgt.id]: e.target.value,
                                  }))
                                }
                                className="no-spinner w-24 text-right px-2 py-1 border border-slate-300 rounded font-mono tabular-nums"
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
                            {handedOverBy && (
                              <div className="text-[10px] text-slate-500 mt-0.5">
                                Serah: {handedOverBy}
                              </div>
                            )}
                            {receivedBy && (
                              <div className="text-[10px] text-emerald-700">
                                Terima: {receivedBy}
                              </div>
                            )}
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
                      </>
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
                    {isLoading ? (
                      <SkeletonTable bodyOnly rows={5} cols={7} />
                    ) : (
                      <>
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
                      </>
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
                {isLoading ? (
                  <SkeletonTable bodyOnly rows={6} cols={6} />
                ) : groupedLots.map((grp) => (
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
          <div className="space-y-4">
            <div className="bg-white border border-slate-200 rounded overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 flex items-center gap-2">
                <Trash2 className="w-4 h-4 text-rose-600" />
                Catat Pembuangan / Bahan Kedaluwarsa atau Rusak (stock_scraps &amp; jurnal stok)
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                      <th className="py-2.5 px-4">Lot</th>
                      <th className="py-2.5 px-4">Produk / Bahan</th>
                      <th className="py-2.5 px-4">Lokasi</th>
                      <th className="py-2.5 px-4 text-right">Stok Tersedia</th>
                      <th className="py-2.5 px-4 text-right">Qty Dibuang</th>
                      <th className="py-2.5 px-4">Alasan</th>
                      <th className="py-2.5 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredLots.map((lot) => {
                      const prod = productMap.get(lot.productId);
                      const scrapVal = scrapQtyMap[lot.id] ?? '1';
                      const reasonVal = scrapReasonMap[lot.id] ?? '';
                      const isBusy =
                        busyId === `scrap-lot-${lot.id}` || busyId === `adj-lot-${lot.id}`;
                      return (
                        <tr key={lot.id}>
                          <td className="py-2.5 px-4 font-mono text-[#017E84]">{lot.lotNumber}</td>
                          <td className="py-2.5 px-4 font-medium">{prod?.name}</td>
                          <td className="py-2.5 px-4 font-mono text-slate-500">{lot.warehouseLocation}</td>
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
                          <td className="py-2.5 px-4">
                            <input
                              type="text"
                              placeholder="Rusak / ED..."
                              value={reasonVal}
                              onChange={(e) =>
                                setScrapReasonMap((prev) => ({ ...prev, [lot.id]: e.target.value }))
                              }
                              className="w-40 px-2 py-1 border border-slate-300 rounded text-xs"
                            />
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            {isTradingCompany ? (
                              <span className="text-[11px] text-slate-400">Read-Only</span>
                            ) : (
                              <button
                                disabled={isBusy || Number(lot.qtyOnHand) <= 0}
                                onClick={() => {
                                  const deduct = Math.max(0, Number(scrapVal) || 0);
                                  if (deduct <= 0) return;
                                  if (onCreateStockScrap) {
                                    void onCreateStockScrap({
                                      lotId: lot.id,
                                      qty: deduct,
                                      reason: reasonVal.trim() || 'Pembuangan stok rusak / kedaluwarsa',
                                    });
                                  } else {
                                    const next = Math.max(0, Number(lot.qtyOnHand) - deduct);
                                    void onAdjustLot(lot.id, {
                                      qtyOnHand: next,
                                      qcStatus: next === 0 ? 'rejected' : lot.qcStatus,
                                    });
                                  }
                                }}
                                className="px-3 py-1 text-xs font-semibold bg-rose-700 text-white rounded inline-flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed active:scale-95 transition-transform"
                              >
                                {isBusy && <Loader2 className="w-3 h-3 animate-spin" />}
                                <span>{isBusy ? 'Memproses...' : 'Buang Stok'}</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Riwayat Dokumen Pembuangan (stock_scraps) */}
            <div className="bg-white border border-slate-200 rounded overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800">
                Riwayat Pembuangan / Scrap Orders ({(data.stockScraps || []).length})
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                      <th className="py-2.5 px-4">No. Scrap</th>
                      <th className="py-2.5 px-4">Lot</th>
                      <th className="py-2.5 px-4">Produk</th>
                      <th className="py-2.5 px-4">Rute Lokasi</th>
                      <th className="py-2.5 px-4 text-right">Qty</th>
                      <th className="py-2.5 px-4">Alasan</th>
                      <th className="py-2.5 px-4">Oleh</th>
                      <th className="py-2.5 px-4">Tanggal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {isLoading ? (
                      <SkeletonTable bodyOnly rows={5} cols={8} />
                    ) : (data.stockScraps || []).length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-6 px-4 text-center text-slate-500">
                          Belum ada riwayat pembuangan stok tercatat.
                        </td>
                      </tr>
                    ) : (
                      (data.stockScraps || []).map((sc) => {
                        const prod = productMap.get(sc.productId);
                        return (
                          <tr key={sc.id}>
                            <td className="py-2.5 px-4 font-mono font-semibold text-rose-700">
                              {sc.scrapNumber}
                            </td>
                            <td className="py-2.5 px-4 font-mono">{sc.lotNumber || '-'}</td>
                            <td className="py-2.5 px-4 font-medium">{prod?.name || `#${sc.productId}`}</td>
                            <td className="py-2.5 px-4 font-mono text-slate-500">
                              {sc.sourceLocation} → {sc.scrapLocation}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">
                              {formatQty(sc.qty)} {prod?.uom || ''}
                            </td>
                            <td className="py-2.5 px-4 text-slate-600">{sc.reason || '-'}</td>
                            <td className="py-2.5 px-4 text-slate-600">{sc.createdByName || '-'}</td>
                            <td className="py-2.5 px-4 font-mono text-slate-500">
                              {sc.createdAt ? formatDate(sc.createdAt) : '-'}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* 7. REPLENISHMENT & JALANKAN PENJADWAL */}
        {(subMenu === 'replenishment' || subMenu === 'run_scheduler') && (() => {
          const allPrs = data.purchaseRequests || [];
          const scopedPrs = filterMoId
            ? allPrs.filter((pr) => pr.sourceMoId === filterMoId)
            : allPrs;
          const prCounts = {
            all: scopedPrs.length,
            pending_approval: scopedPrs.filter((p) => p.approvalStatus === 'pending_approval').length,
            approved: scopedPrs.filter((p) => p.approvalStatus === 'approved' && !p.convertedPoId).length,
            converted_to_po: scopedPrs.filter((p) => Boolean(p.convertedPoId) || p.approvalStatus === 'converted_to_po').length,
            rejected: scopedPrs.filter((p) => p.approvalStatus === 'rejected').length,
          };
          const filteredPrs = scopedPrs.filter((pr) => {
            if (prStatusFilter === 'pending_approval' && pr.approvalStatus !== 'pending_approval') {
              return false;
            }
            if (prStatusFilter === 'approved' && (pr.approvalStatus !== 'approved' || Boolean(pr.convertedPoId))) {
              return false;
            }
            if (prStatusFilter === 'converted_to_po' && !pr.convertedPoId && pr.approvalStatus !== 'converted_to_po') {
              return false;
            }
            if (prStatusFilter === 'rejected' && pr.approvalStatus !== 'rejected') {
              return false;
            }
            if (!search.trim()) return true;
            const q = search.toLowerCase();
            const comp = productMap.get(pr.componentId);
            const moNum = pr.sourceMoId ? moMap.get(pr.sourceMoId)?.moNumber?.toLowerCase() || '' : '';
            return (
              pr.prNumber.toLowerCase().includes(q) ||
              moNum.includes(q) ||
              (comp?.name || pr.componentName || '').toLowerCase().includes(q) ||
              (comp?.sku || '').toLowerCase().includes(q)
            );
          });
          const approvedSelectablePrs = filteredPrs.filter(
            (pr) => pr.approvalStatus === 'approved' && !pr.convertedPoId
          );
          const allApprovedSelected =
            approvedSelectablePrs.length > 0 &&
            approvedSelectablePrs.every((pr) => prSelection.isSelected(pr.id));
          const selectedPrObjects = allPrs.filter((pr) => prSelection.isSelected(pr.id));
          const supplierList = data.partners.filter(
            (p) => p.partnerType === 'supplier' || p.partnerType === 'both'
          );
          const supplierChoices = supplierList.length > 0 ? supplierList : data.partners;
          const activeFilterMo = filterMoId ? moMap.get(filterMoId) || null : null;

          const openConvertPrModal = (prsToConvert: typeof allPrs) => {
            if (prsToConvert.length === 0) return;
            setConvertPrTargetIds(prsToConvert.map((p) => p.id));
            const firstBuyer =
              prsToConvert[0]?.buyerCompanyId ??
              prsToConvert[0]?.tradingOwnerId ??
              tradingCompanies[0]?.id ??
              0;
            setConvertSupplierId((prev) => prev || supplierChoices[0]?.id || 0);
            setConvertBuyerCompanyId(firstBuyer || tradingCompanies[0]?.id || 0);
            setConvertNotes(
              `Konsolidasi PR Shortage: ${prsToConvert.map((p) => p.prNumber).join(', ')}`
            );
            setConvertPrModalOpen(true);
          };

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
                    Menampilkan hanya antrean PR Shortage milik MO ini.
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

            {/* 7A. Antrean Utama PR Shortage Produksi */}
            <div className="bg-white border border-slate-200 rounded overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 bg-amber-50/70 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-semibold text-slate-900">
                    Antrean Purchase Request Shortage Produksi (PR MO)
                  </div>
                  <div className="text-[11px] text-slate-600 mt-0.5">
                    Kekurangan bahan MO dikelola terpusat di Replenishment: setujui PR lalu konversi menjadi PO Trading dengan tujuan kirim fisik ke Gudang PT SHI (WH-SHI/RM).
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {prSelection.count > 0 ? (
                    <OdooSelectionBar
                      count={prSelection.count}
                      onClear={prSelection.clear}
                      primaryActions={
                        onConvertPrsToPo
                          ? [
                              {
                                id: 'convert-pr',
                                label: `Konversi ${prSelection.count} PR → PO Trading`,
                                onClick: () => openConvertPrModal(selectedPrObjects),
                              },
                            ]
                          : []
                      }
                      menuActions={[
                        {
                          id: 'export-pr',
                          label: 'Ekspor PR (XLSX / CSV)',
                          icon: <Download className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />,
                          onClick: () => setShowPrExportModal(true),
                        },
                      ]}
                    />
                  ) : (
                    <button
                      type="button"
                      disabled={filteredPrs.length === 0}
                      onClick={() => setShowPrExportModal(true)}
                      className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 text-[11px] font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Ekspor PR</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Status Tabs */}
              <div className="px-4 py-2 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center gap-2 text-[11px]">
                {(
                  [
                    { key: 'all', label: `Semua (${prCounts.all})` },
                    { key: 'pending_approval', label: `Menunggu Persetujuan (${prCounts.pending_approval})` },
                    { key: 'approved', label: `Disetujui / Siap PO (${prCounts.approved})` },
                    { key: 'converted_to_po', label: `Sudah Jadi PO (${prCounts.converted_to_po})` },
                    { key: 'rejected', label: `Ditolak (${prCounts.rejected})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setPrStatusFilter(tab.key)}
                    className={`px-2.5 py-1 rounded border font-medium ${
                      prStatusFilter === tab.key
                        ? 'border-[#714B67] bg-[#714B67]/10 text-[#714B67] font-semibold'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                      <th className="py-2.5 px-3 w-8">
                        <input
                          type="checkbox"
                          checked={allApprovedSelected}
                          disabled={approvedSelectablePrs.length === 0}
                          onChange={() => prSelection.togglePage()}
                          className="rounded border-slate-300 dark:border-slate-600 accent-[#017E84]"
                          title="Pilih semua PR yang sudah disetujui"
                        />
                      </th>
                      <th className="py-2.5 px-3">No. PR</th>
                      <th className="py-2.5 px-3">Ref. MO</th>
                      <th className="py-2.5 px-3">Komponen / Bahan</th>
                      <th className="py-2.5 px-3">Pembeli Resmi</th>
                      <th className="py-2.5 px-3">Ship-To Fisik</th>
                      <th className="py-2.5 px-3 text-right">Kebutuhan</th>
                      <th className="py-2.5 px-3 text-right">Stok</th>
                      <th className="py-2.5 px-3 text-right">Shortage PR</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {isLoading ? (
                      <SkeletonTable bodyOnly rows={5} cols={11} />
                    ) : filteredPrs.length === 0 ? (
                      <tr>
                        <td colSpan={11} className="py-8 text-center text-slate-500">
                          {filterMoId
                            ? `Tidak ada PR shortage untuk MO ${activeFilterMo?.moNumber || `#${filterMoId}`}.`
                            : 'Tidak ada Purchase Request shortage pada filter status ini.'}
                        </td>
                      </tr>
                    ) : (
                      filteredPrs.map((pr) => {
                        const comp = productMap.get(pr.componentId);
                        const mo = pr.sourceMoId ? moMap.get(pr.sourceMoId) : null;
                        const buyerCo = companyMap.get(pr.buyerCompanyId ?? pr.tradingOwnerId ?? 0);
                        const physicalCo = companyMap.get(pr.physicalCompanyId ?? 0) || shiCompany;
                        const convertedPo = pr.convertedPoId ? poMap.get(pr.convertedPoId) : null;
                        const canSelect = pr.approvalStatus === 'approved' && !pr.convertedPoId;
                        const isChecked = prSelection.isSelected(pr.id);
                        const st = PR_STATUS_LABEL[pr.approvalStatus] || {
                          label: pr.approvalStatus,
                          tone: 'text-slate-600',
                        };
                        return (
                          <tr
                            key={pr.id}
                            className={`transition-colors ${
                              isChecked
                                ? SELECTED_ROW_CLASS
                                : 'hover:bg-slate-50 dark:hover:bg-slate-800/70'
                            }`}
                          >
                            <td className="py-2.5 px-3">
                              <input
                                type="checkbox"
                                disabled={!canSelect}
                                checked={isChecked}
                                onChange={() => prSelection.toggle(pr.id)}
                                className="rounded border-slate-300 dark:border-slate-600 accent-[#017E84] disabled:opacity-40"
                              />
                            </td>
                            <td className="py-2.5 px-3 font-mono font-semibold text-[#017E84]">
                              {pr.prNumber}
                            </td>
                            <td className="py-2.5 px-3 font-mono">
                              {mo ? (
                                <button
                                  type="button"
                                  onClick={() => onJumpToMo?.(mo.id)}
                                  className="text-[#714B67] hover:underline font-semibold"
                                >
                                  {mo.moNumber}
                                </button>
                              ) : (
                                '-'
                              )}
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="font-medium text-slate-900">
                                {comp?.name || pr.componentName || `Komponen #${pr.componentId}`}
                              </div>
                              <div className="text-[11px] text-slate-500 font-mono">
                                {comp?.sku || '-'}
                              </div>
                            </td>
                            <td className="py-2.5 px-3">
                              <span className="px-2 py-0.5 rounded bg-teal-50 border border-teal-200 text-teal-800 text-[11px] font-semibold">
                                {buyerCo?.shortName || buyerCo?.code || 'Trading'}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-[11px] text-slate-700 font-medium">
                              Gudang {physicalCo?.shortName || physicalCo?.code || 'PT SHI'}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                              {formatQty(pr.requiredQty)} {comp?.uom || pr.uom || ''}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                              {formatQty(pr.availableQty)} {comp?.uom || pr.uom || ''}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-rose-700">
                              {formatQty(pr.shortageQty)} {comp?.uom || pr.uom || ''}
                            </td>
                            <td className={`py-2.5 px-3 font-semibold ${st.tone}`}>
                              <div>{st.label}</div>
                              {convertedPo && (
                                <button
                                  type="button"
                                  onClick={() => onOpenPurchasePo?.(convertedPo.id)}
                                  className="text-[11px] font-mono text-[#017E84] hover:underline"
                                >
                                  {convertedPo.poNumber}
                                </button>
                              )}
                            </td>
                            <td className="py-2.5 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5 justify-end">
                                {!isTradingCompany &&
                                  pr.approvalStatus === 'pending_approval' &&
                                  onApprovePr && (
                                    <button
                                      type="button"
                                      disabled={busyId === `approve-pr-${pr.id}`}
                                      onClick={() => onApprovePr(pr.id)}
                                      className="px-2.5 py-1 rounded bg-[#2E7D32] hover:bg-[#256428] text-white text-[11px] font-semibold disabled:opacity-60"
                                    >
                                      {busyId === `approve-pr-${pr.id}` ? 'Memproses...' : 'Setujui PR'}
                                    </button>
                                  )}
                                {!isTradingCompany &&
                                  pr.approvalStatus === 'pending_approval' &&
                                  onRejectPr && (
                                    <button
                                      type="button"
                                      disabled={busyId === `reject-pr-${pr.id}`}
                                      onClick={() => onRejectPr(pr.id)}
                                      className="px-2.5 py-1 rounded border border-rose-300 text-rose-700 hover:bg-rose-50 text-[11px] font-medium disabled:opacity-60"
                                    >
                                      Tolak
                                    </button>
                                  )}
                                {pr.approvalStatus === 'approved' &&
                                  !pr.convertedPoId &&
                                  onConvertPrsToPo && (
                                    <button
                                      type="button"
                                      onClick={() => openConvertPrModal([pr])}
                                      className="px-2.5 py-1 rounded bg-[#017E84] hover:bg-[#01666b] text-white text-[11px] font-semibold"
                                    >
                                      Konversi → PO Trading
                                    </button>
                                  )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 7B. Reordering Rules Stok Minimum Pabrik & Scheduler */}
            <div className="bg-white border border-slate-200 rounded overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-semibold text-slate-800">
                    Pengisian Ulang &amp; Reordering Rules (Min / Max / Lead Time)
                  </span>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Produk di bawah Min otomatis dibuatkan Draft MO (jika punya BoM/FG) atau Permintaan Pembelian (PR) saat Scheduler dijalankan.
                  </p>
                </div>
                {!isTradingCompany && onRunScheduler && (
                  <button
                    type="button"
                    disabled={busyId === 'run-scheduler'}
                    onClick={() => void onRunScheduler()}
                    className="px-3.5 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-wait active:scale-95 transition-transform"
                    style={{ backgroundColor: accentColor }}
                  >
                    {busyId === 'run-scheduler' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Play className="w-3.5 h-3.5" />
                    )}
                    <span>{busyId === 'run-scheduler' ? 'Menjalankan...' : 'Jalankan Scheduler'}</span>
                  </button>
                )}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                      <th className="py-2.5 px-4">SKU</th>
                      <th className="py-2.5 px-4">Produk / Bahan</th>
                      <th className="py-2.5 px-4 text-right">Di Tangan</th>
                      <th className="py-2.5 px-4 text-right">Min Qty</th>
                      <th className="py-2.5 px-4 text-right">Max Qty</th>
                      <th className="py-2.5 px-4 text-right">Lead (Hari)</th>
                      <th className="py-2.5 px-4">Aksi Scheduler</th>
                      <th className="py-2.5 px-4 text-right">Saran</th>
                      <th className="py-2.5 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.products.map((p) => {
                      const existingRule = (data.reorderRules || []).find((r) => r.productId === p.id);
                      const onHand = data.stockLots
                        .filter((l) => l.productId === p.id && l.stockStatus === 'available' && l.qcStatus === 'passed')
                        .reduce((s, l) => s + Number(l.qtyOnHand || 0), 0);
                      const draft = reorderDraftMap[p.id] || {
                        minQty: String(existingRule ? Number(existingRule.minQty) : Number(p.minStock || 0)),
                        maxQty: String(
                          existingRule
                            ? Number(existingRule.maxQty)
                            : Math.max(Number(p.minStock || 0) * 2, Number(p.minStock || 0) + 10)
                        ),
                        leadTimeDays: String(existingRule ? existingRule.leadTimeDays : Number(p.deliveryLeadDays || 7)),
                        actionType: (existingRule?.actionType ||
                          (p.category === 'finished_good' ? 'manufacture' : 'buy')) as 'auto' | 'buy' | 'manufacture',
                      };
                      const minNum = Math.max(0, Number(draft.minQty) || 0);
                      const maxNum = Math.max(minNum, Number(draft.maxQty) || 0);
                      const needOrder = minNum > 0 && onHand < minNum;
                      const suggestedQty = needOrder ? Math.max(1, Math.ceil(maxNum - onHand)) : 0;

                      if (
                        search.trim() &&
                        !`${p.name} ${p.sku}`.toLowerCase().includes(search.toLowerCase())
                      ) {
                        return null;
                      }

                      return (
                        <tr key={p.id}>
                          <td className="py-2.5 px-4 font-mono text-[#017E84]">{p.sku}</td>
                          <td className="py-2.5 px-4 font-medium">{p.name}</td>
                          <td
                            className={`py-2.5 px-4 text-right font-mono tabular-nums font-semibold ${
                              needOrder ? 'text-rose-700' : 'text-slate-800'
                            }`}
                          >
                            {formatQty(onHand)} {p.uom}
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            <input
                              type="number"
                              min={0}
                              value={draft.minQty}
                              disabled={isTradingCompany}
                              onChange={(e) =>
                                setReorderDraftMap((prev) => ({
                                  ...prev,
                                  [p.id]: { ...draft, minQty: e.target.value },
                                }))
                              }
                              className="w-20 text-right px-2 py-1 border border-slate-300 rounded font-mono tabular-nums"
                            />
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            <input
                              type="number"
                              min={0}
                              value={draft.maxQty}
                              disabled={isTradingCompany}
                              onChange={(e) =>
                                setReorderDraftMap((prev) => ({
                                  ...prev,
                                  [p.id]: { ...draft, maxQty: e.target.value },
                                }))
                              }
                              className="w-20 text-right px-2 py-1 border border-slate-300 rounded font-mono tabular-nums"
                            />
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            <input
                              type="number"
                              min={0}
                              value={draft.leadTimeDays}
                              disabled={isTradingCompany}
                              onChange={(e) =>
                                setReorderDraftMap((prev) => ({
                                  ...prev,
                                  [p.id]: { ...draft, leadTimeDays: e.target.value },
                                }))
                              }
                              className="w-16 text-right px-2 py-1 border border-slate-300 rounded font-mono tabular-nums"
                            />
                          </td>
                          <td className="py-2.5 px-4">
                            <select
                              value={draft.actionType}
                              disabled={isTradingCompany}
                              onChange={(e) =>
                                setReorderDraftMap((prev) => ({
                                  ...prev,
                                  [p.id]: {
                                    ...draft,
                                    actionType: e.target.value as 'auto' | 'buy' | 'manufacture',
                                  },
                                }))
                              }
                              className="px-2 py-1 border border-slate-300 rounded bg-white text-xs"
                            >
                              <option value="auto">Auto (FG→MO / RM→PR)</option>
                              <option value="buy">Beli (PR)</option>
                              <option value="manufacture">Produksi (Draft MO)</option>
                            </select>
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">
                            {needOrder ? `${formatQty(suggestedQty)} ${p.uom}` : '-'}
                          </td>
                          <td className="py-2.5 px-4 text-right whitespace-nowrap space-x-1.5">
                            {!isTradingCompany && onUpsertReorderRule && (
                              <button
                                type="button"
                                disabled={busyId === `reorder-rule-${p.id}`}
                                onClick={() =>
                                  void onUpsertReorderRule({
                                    productId: p.id,
                                    minQty: minNum,
                                    maxQty: maxNum,
                                    leadTimeDays: Math.max(0, Math.round(Number(draft.leadTimeDays) || 0)),
                                    actionType: draft.actionType,
                                    isActive: true,
                                  })
                                }
                                className="px-2.5 py-1 text-xs font-semibold border border-[#017E84] text-[#017E84] hover:bg-teal-50 rounded disabled:opacity-50"
                              >
                                {busyId === `reorder-rule-${p.id}` ? '...' : 'Simpan'}
                              </button>
                            )}
                            {!isTradingCompany && defaultSupplier && needOrder && p.category !== 'finished_good' && (
                              <button
                                disabled={
                                  busyId === `replenish-${p.id}` || busyId === 'replenish-po'
                                }
                                onClick={() =>
                                  onRunReplenishmentPo({
                                    supplierId: defaultSupplier.id,
                                    productId: p.id,
                                    qty: suggestedQty,
                                    unitCost: p.unitCost,
                                  })
                                }
                                className="px-2.5 py-1 text-xs font-semibold text-white rounded inline-flex items-center gap-1 disabled:opacity-60"
                                style={{ backgroundColor: accentColor }}
                              >
                                <Play className="w-3 h-3" />
                                <span>Pesan</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {convertPrModalOpen && onConvertPrsToPo && (
              <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
                <div className="w-full max-w-lg bg-white border border-slate-200 rounded-md shadow-xl overflow-hidden text-xs">
                  <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Konversi {selectedPrObjects.length} PR → PO atas nama Trading
                    </h3>
                    <button
                      type="button"
                      onClick={() => setConvertPrModalOpen(false)}
                      className="p-1 text-slate-400 hover:text-slate-700"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="p-5 space-y-3">
                    <div className="bg-teal-50 border border-teal-200 rounded p-3 text-[11px] text-teal-900">
                      PO diterbitkan secara legal atas nama <strong>Trading Company</strong> dan
                      dikirim langsung ke <strong>Gudang Fisik PT SHI (WH-SHI/RM)</strong>.
                    </div>
                    <div className="space-y-1 max-h-32 overflow-y-auto border border-slate-200 rounded p-2.5 bg-slate-50">
                      {selectedPrObjects.map((pr) => (
                        <div key={pr.id} className="flex justify-between text-[11px]">
                          <span className="font-mono font-semibold text-[#017E84]">
                            {pr.prNumber} — {productMap.get(pr.componentId)?.name || pr.componentName}
                          </span>
                          <span className="font-mono font-semibold">
                            {formatQty(pr.shortageQty)} {productMap.get(pr.componentId)?.uom || pr.uom}
                          </span>
                        </div>
                      ))}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Vendor / Supplier Tujuan
                        </label>
                        <select
                          value={convertSupplierId}
                          onChange={(e) => setConvertSupplierId(Number(e.target.value))}
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                        >
                          {supplierChoices.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Pembeli Resmi (Trading)
                        </label>
                        <select
                          value={convertBuyerCompanyId}
                          onChange={(e) => setConvertBuyerCompanyId(Number(e.target.value))}
                          disabled={isTradingCompany}
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white disabled:bg-slate-100"
                        >
                          {tradingCompanies.map((tc) => (
                            <option key={tc.id} value={tc.id}>
                              {tc.legalName} ({tc.shortName})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Deadline Kedatangan
                        </label>
                        <input
                          type="date"
                          value={convertExpectedDate}
                          onChange={(e) => setConvertExpectedDate(e.target.value)}
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Status Awal PO
                        </label>
                        <select
                          value={convertState}
                          onChange={(e) => setConvertState(e.target.value as 'rfq' | 'ordered')}
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                        >
                          <option value="rfq">Draft PPw / RFQ</option>
                          <option value="ordered">Langsung Konfirmasi PO (Ordered)</option>
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Catatan PO
                      </label>
                      <input
                        type="text"
                        value={convertNotes}
                        onChange={(e) => setConvertNotes(e.target.value)}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                      />
                    </div>
                  </div>
                  <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setConvertPrModalOpen(false)}
                      className="px-3.5 py-1.5 border border-slate-300 rounded bg-white text-slate-700"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      disabled={busyId === 'convert-pr-to-po' || !convertSupplierId}
                      onClick={async () => {
                        const newPoId = await onConvertPrsToPo({
                          prIds:
                            convertPrTargetIds.length > 0
                              ? convertPrTargetIds
                              : selectedPrObjects.map((p) => p.id),
                          supplierId: convertSupplierId,
                          buyerCompanyId: convertBuyerCompanyId || null,
                          expectedDate: convertExpectedDate,
                          deliveryLocationCode: 'WH-SHI/RM',
                          shippingAddress: shiCompany
                            ? [shiCompany.legalName, shiCompany.address].filter(Boolean).join(' — ')
                            : 'Gudang PT Sentra Herbal Internasional',
                          notes: convertNotes,
                          state: convertState,
                        });
                        if (newPoId) {
                          prSelection.clear();
                          setConvertPrTargetIds([]);
                          setConvertPrModalOpen(false);
                          onOpenPurchasePo?.(newPoId);
                        }
                      }}
                      className="px-3.5 py-1.5 text-white font-semibold rounded disabled:opacity-60"
                      style={{ backgroundColor: '#017E84' }}
                    >
                      {busyId === 'convert-pr-to-po'
                        ? 'Membuat PO Trading...'
                        : 'Terbitkan PO Trading'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
          );
        })()}

        {/* 8. NOMOR LOT / REFERENSI */}
        {subMenu === 'lots' && (
          <div className="space-y-3">
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {[
                { key: 'all', label: 'Semua Lokasi' },
                { key: 'WH-SHI/RM', label: 'WH-SHI/RM' },
                { key: 'WH-SHI/Production', label: 'WH-SHI/Production' },
                { key: 'WH-SHI/FG-Production', label: 'WH-SHI/FG-Production' },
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
                    {isLoading ? (
                      <SkeletonTable bodyOnly rows={6} cols={9} />
                    ) : groupedLots.map((grp) => (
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
                          {isLoading ? (
                            <SkeletonTable bodyOnly rows={5} cols={7} />
                          ) : (
                            <>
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
                            </>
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
                    {isLoading ? (
                      <SkeletonTable bodyOnly rows={5} cols={6} />
                    ) : (
                      <>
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
                      </>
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

      {prExportNotice && (
        <div className="fixed bottom-4 right-4 z-40 px-4 py-2.5 rounded-md border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/90 text-emerald-800 dark:text-emerald-200 text-xs shadow-lg flex items-center gap-3">
          <span>{prExportNotice}</span>
          <button
            type="button"
            onClick={() => setPrExportNotice(null)}
            className="text-emerald-700 dark:text-emerald-300 font-semibold"
          >
            Tutup
          </button>
        </div>
      )}

      <OdooExportDialog<PurchaseRequest>
        isOpen={showPrExportModal}
        moduleKey="inventory"
        moduleLabel="Purchase Request Shortage"
        filePrefix="inventory_pr_shortage"
        sheetName="PR Shortage"
        fields={prExportFields}
        rows={filteredPrsForSelection}
        selectedRows={selectedPrRowsForExport}
        accentColor={accentColor}
        onClose={() => setShowPrExportModal(false)}
        onExported={(msg) => setPrExportNotice(msg)}
      />
    </div>
  );
}
