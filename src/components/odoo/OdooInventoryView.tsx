import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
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
  Upload,
  Warehouse,
  X,
} from 'lucide-react';
import { ErpWorkspace, PurchaseRequest } from '../../types/erp';
import { useRowSelection } from '../../lib/useRowSelection';
import { OdooSelectionBar, SELECTED_ROW_CLASS } from './OdooSelectionBar';
import { ExportDialogField, OdooExportDialog } from './OdooExportDialog';
import { OdooImportDialog } from './OdooImportDialog';
import {
  FG_TRANSFER_STATUS_LABEL,
  formatDate,
  formatIDR,
  formatQty,
  getStateLabel,
  MATERIAL_RETURN_STATUS_LABEL,
  PICKING_STATUS_LABEL,
  PR_STATUS_LABEL,
} from '../../lib/format';
import { useI18n } from '../../lib/i18n';
import { useAuth } from '../../context/AuthContext';
import {
  fetchInventoryOverviewTrends,
  getCachedOverviewTrends,
  getSavedOverviewTrendDays,
  InventoryOverviewTrendsResponse,
  OverviewChipKey,
  OverviewTrendDays,
  saveOverviewTrendDays,
} from '../../lib/inventoryOverviewTrends';
import { InventoryOverviewCard, InventoryOverviewChipDef } from './InventoryOverviewCard';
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
import { OdooMany2One, type LookupPartnerItem } from './OdooMany2One';

const INVENTORY_SUPPLIER_PARAMS = { type: 'supplier' } as const;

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
  canImportData?: boolean;
  onImportComplete?: () => void;
  onToast?: (type: 'ok' | 'err', text: string) => void;
}

const SUB_TITLE_KEYS: Record<InventorySubMenu, string> = {
  overview: 'inventory.view.subOverview',
  picking_fg: 'inventory.view.subPickingFg',
  qc_reject_warehouse: 'inventory.view.subQcReject',
  receipts: 'inventory.view.subReceipts',
  deliveries: 'inventory.view.subDeliveries',
  manufacturing_ops: 'inventory.view.subMfgOps',
  physical_inventory: 'inventory.view.subPhysical',
  scrap: 'inventory.view.subScrap',
  replenishment: 'inventory.view.subReplenishment',
  lots: 'inventory.view.subLots',
  run_scheduler: 'inventory.view.subScheduler',
  products: 'inventory.view.subProducts',
  report_stock: 'inventory.view.subReportStock',
  report_locations: 'inventory.view.subReportLocations',
  report_moves: 'inventory.view.subReportMoves',
  report_move_analysis: 'inventory.view.subReportMoveAnalysis',
  report_valuation: 'inventory.view.subReportValuation',
  report_performance: 'inventory.view.subReportPerformance',
  report_returns: 'inventory.view.subReportReturns',
  config_settings: 'inventory.view.subConfigSettings',
  config_warehouses: 'inventory.view.subConfigWarehouses',
  config_operation_types: 'inventory.view.subConfigOpTypes',
  config_categories: 'inventory.view.subConfigCategories',
  config_barcodes: 'inventory.view.subConfigBarcodes',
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
  canImportData = false,
  onImportComplete,
  onToast,
}: OdooInventoryViewProps) {
  const { t, language } = useI18n();
  const { getToken, selectedCompanyIds } = useAuth();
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
  const [showProductImportModal, setShowProductImportModal] = useState(false);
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
  const [overviewStatusFilter, setOverviewStatusFilter] = useState<'all' | 'action' | 'late'>('all');
  const [trendDays, setTrendDays] = useState<OverviewTrendDays>(() => getSavedOverviewTrendDays());
  const [selectedChipByCard, setSelectedChipByCard] = useState<Record<string, OverviewChipKey>>({
    qc_reject_warehouse: 'gr',
    picking_fg: 'pick',
    receipts: 'waiting',
    deliveries: 'active',
    manufacturing: 'batch',
    subcontract: 'client_mat',
  });
  const [trendsData, setTrendsData] = useState<InventoryOverviewTrendsResponse | null>(null);
  const [trendsLoading, setTrendsLoading] = useState(false);
  const [trendError, setTrendError] = useState(false);
  const [qcFocusSection, setQcFocusSection] = useState<'gr' | 'qc' | 'pickup' | null>(null);
  const [pickingFocusSection, setPickingFocusSection] = useState<'pick' | 'fg' | 'return' | null>(null);
  const [highlightedPickingSection, setHighlightedPickingSection] = useState<
    'pick' | 'fg' | 'return' | null
  >(null);
  const pickPanelRef = useRef<HTMLDivElement | null>(null);
  const fgPanelRef = useRef<HTMLDivElement | null>(null);
  const returnPanelRef = useRef<HTMLDivElement | null>(null);

  const activeCompanyIdsKey = useMemo(() => {
    const ids =
      selectedCompanyIds.length > 0
        ? selectedCompanyIds
        : data.activeCompany?.id
          ? [data.activeCompany.id]
          : [];
    return Array.from(new Set(ids)).sort((a, b) => a - b).join(',');
  }, [selectedCompanyIds, data.activeCompany?.id]);

  useEffect(() => {
    if (subMenu !== 'overview' || isLoading || !activeCompanyIdsKey) {
      return;
    }
    const cached = getCachedOverviewTrends(activeCompanyIdsKey, trendDays);
    if (cached) {
      setTrendsData(cached);
      setTrendsLoading(false);
      setTrendError(false);
      return;
    }
    let cancelled = false;
    setTrendsLoading(true);
    setTrendError(false);
    // Defer so initial chip counts paint immediately before fetching trends
    const timer = window.setTimeout(() => {
      fetchInventoryOverviewTrends(activeCompanyIdsKey, trendDays, getToken)
        .then((res) => {
          if (cancelled) return;
          setTrendsData(res);
          setTrendsLoading(false);
        })
        .catch(() => {
          if (cancelled) return;
          setTrendError(true);
          setTrendsLoading(false);
        });
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [subMenu, isLoading, activeCompanyIdsKey, trendDays, getToken]);

  useEffect(() => {
    if (subMenu !== 'picking_fg' || !pickingFocusSection) return;
    const targetRef =
      pickingFocusSection === 'pick'
        ? pickPanelRef
        : pickingFocusSection === 'fg'
          ? fgPanelRef
          : returnPanelRef;
    const scrollTimer = window.setTimeout(() => {
      targetRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setHighlightedPickingSection(pickingFocusSection);
      setPickingFocusSection(null);
    }, 60);
    const clearTimer = window.setTimeout(() => {
      setHighlightedPickingSection(null);
    }, 2200);
    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(clearTimer);
    };
  }, [subMenu, pickingFocusSection]);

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
      { id: 'prNumber', label: t('inventory.view.prExpNo'), defaultSelected: true, getter: (pr) => pr.prNumber },
      {
        id: 'sourceMo',
        label: t('inventory.view.prExpRefMo'),
        defaultSelected: true,
        getter: (pr) => (pr.sourceMoId ? moMap.get(pr.sourceMoId)?.moNumber || '' : ''),
      },
      {
        id: 'component',
        label: t('inventory.view.prExpComponent'),
        defaultSelected: true,
        getter: (pr) => productMap.get(pr.componentId)?.name || pr.componentName || '',
      },
      {
        id: 'requiredQty',
        label: t('inventory.view.prExpRequired'),
        defaultSelected: true,
        getter: (pr) => Number(pr.requiredQty || 0),
      },
      {
        id: 'availableQty',
        label: t('inventory.view.prExpAvailable'),
        defaultSelected: true,
        getter: (pr) => Number(pr.availableQty || 0),
      },
      {
        id: 'shortageQty',
        label: t('inventory.view.prExpShortage'),
        defaultSelected: true,
        getter: (pr) => Number(pr.shortageQty || 0),
      },
      {
        id: 'status',
        label: t('common.status'),
        defaultSelected: true,
        getter: (pr) => getStateLabel(PR_STATUS_LABEL, pr.approvalStatus, language).label,
      },
    ],
    [data.manufacturingOrders, data.products, t, language]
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

  const todayIso = new Date().toISOString().slice(0, 10);
  const qcLateCount = (data.vendorReturns || []).filter(
    (v) =>
      (v.status === 'waiting_pickup' || v.status === 'partially_returned') &&
      Boolean(v.pickupScheduledDate) &&
      String(v.pickupScheduledDate).slice(0, 10) < todayIso
  ).length;
  const pickingLateCount = componentPickings.filter((p) => {
    if (p.status !== 'waiting_warehouse' && p.status !== 'partially_picked') return false;
    const sched = moMap.get(p.moId)?.scheduledDate;
    return Boolean(sched) && String(sched).slice(0, 10) < todayIso;
  }).length;
  const receiptsLateCount = pendingPoReceipts.filter(
    (p) => Boolean(p.expectedDate) && String(p.expectedDate).slice(0, 10) < todayIso
  ).length;
  const deliveriesLateCount = openDeliveries.filter(
    (s) => Boolean(s.commitmentDate) && String(s.commitmentDate).slice(0, 10) < todayIso
  ).length;
  const mfgLateCount = activeMos.filter(
    (m) => Boolean(m.scheduledDate) && String(m.scheduledDate).slice(0, 10) < todayIso
  ).length;
  const subcontractLateCount = pendingCmrReceipts.filter((c) => {
    if (!c.sourceMoId) return false;
    const sched = moMap.get(c.sourceMoId)?.scheduledDate;
    return Boolean(sched) && String(sched).slice(0, 10) < todayIso;
  }).length;

  const handleChangeTrendDays = (nextDays: OverviewTrendDays) => {
    setTrendDays(nextDays);
    saveOverviewTrendDays(nextDays);
  };

  const rawOverviewCards: Array<{
    key: string;
    category: string;
    title: string;
    pendingCount: number;
    lateCount: number;
    badIfUp: boolean;
    defaultChip: OverviewChipKey;
    chips: InventoryOverviewChipDef[];
    countText: string;
    onOpenQueue: (chipKey: OverviewChipKey) => void;
  }> = [
    {
      key: 'qc_reject_warehouse',
      category: t('inventory.view.cardCatShi'),
      title: t('inventory.view.subQcReject'),
      pendingCount:
        pendingQuarantineCount + pendingQcStockValidateCount + pendingVendorPickupCount,
      lateCount: qcLateCount,
      badIfUp: true,
      defaultChip: 'gr',
      chips: [
        { key: 'gr', label: t('inventory.overview.chipGr'), count: pendingQuarantineCount },
        { key: 'qc', label: t('inventory.overview.chipQc'), count: pendingQcStockValidateCount },
        { key: 'pickup', label: t('inventory.overview.chipPickup'), count: pendingVendorPickupCount },
      ],
      countText: t('inventory.view.cardCntQc', {
        gr: pendingQuarantineCount,
        qc: pendingQcStockValidateCount,
        pickup: pendingVendorPickupCount,
      }),
      onOpenQueue: (chipKey: OverviewChipKey) => {
        setQcFocusSection(chipKey === 'qc' || chipKey === 'pickup' ? chipKey : 'gr');
        onChangeSubMenu('qc_reject_warehouse');
      },
    },
    {
      key: 'picking_fg',
      category: t('inventory.view.cardCatShi'),
      title: t('inventory.view.cardTitlePicking'),
      pendingCount: pendingPickingsCount + pendingFgCount + pendingReturnsCount,
      lateCount: pickingLateCount,
      badIfUp: true,
      defaultChip: 'pick',
      chips: [
        { key: 'pick', label: t('inventory.overview.chipPick'), count: pendingPickingsCount },
        { key: 'fg', label: t('inventory.overview.chipFg'), count: pendingFgCount },
        { key: 'return', label: t('inventory.overview.chipReturn'), count: pendingReturnsCount },
      ],
      countText: t('inventory.view.cardCntPick', {
        pick: pendingPickingsCount,
        fg: pendingFgCount,
        ret: pendingReturnsCount,
      }),
      onOpenQueue: (chipKey: OverviewChipKey) => {
        setPickingFocusSection(chipKey === 'fg' || chipKey === 'return' ? chipKey : 'pick');
        onChangeSubMenu('picking_fg');
      },
    },
    {
      key: 'receipts',
      category: t('inventory.view.cardCatIn'),
      title: t('inventory.view.subReceipts'),
      pendingCount: pendingPoReceipts.length + pendingCmrReceipts.length,
      lateCount: receiptsLateCount,
      badIfUp: true,
      defaultChip: 'waiting',
      chips: [
        {
          key: 'waiting',
          label: t('inventory.overview.chipWaiting'),
          count: pendingPoReceipts.length + pendingCmrReceipts.length,
        },
      ],
      countText: t('inventory.view.cardCntWaiting', {
        n: pendingPoReceipts.length + pendingCmrReceipts.length,
      }),
      onOpenQueue: () => onChangeSubMenu('receipts'),
    },
    {
      key: 'deliveries',
      category: t('inventory.view.cardCatOut'),
      title: t('inventory.view.subDeliveries'),
      pendingCount: openDeliveries.length,
      lateCount: deliveriesLateCount,
      badIfUp: false,
      defaultChip: 'active',
      chips: [
        { key: 'active', label: t('inventory.overview.chipActive'), count: openDeliveries.length },
      ],
      countText: t('inventory.view.cardCntActive', { n: openDeliveries.length }),
      onOpenQueue: () => onChangeSubMenu('deliveries'),
    },
    {
      key: 'manufacturing',
      category: t('inventory.view.cardCatMfg'),
      title: t('inventory.view.cardTitleMfg'),
      pendingCount: activeMos.length,
      lateCount: mfgLateCount,
      badIfUp: false,
      defaultChip: 'batch',
      chips: [
        { key: 'batch', label: t('inventory.overview.chipBatch'), count: activeMos.length },
      ],
      countText: t('inventory.view.cardCntBatch', { n: activeMos.length }),
      onOpenQueue: () => onJumpToApp('manufacturing'),
    },
    {
      key: 'subcontract',
      category: t('inventory.view.cardCatIn'),
      title: t('inventory.view.cardTitleSubcontract'),
      pendingCount: pendingCmrReceipts.length,
      lateCount: subcontractLateCount,
      badIfUp: true,
      defaultChip: 'client_mat',
      chips: [
        {
          key: 'client_mat',
          label: t('inventory.overview.chipClientMat'),
          count: pendingCmrReceipts.length,
        },
      ],
      countText: t('inventory.view.cardCntClientMat', { n: pendingCmrReceipts.length }),
      onOpenQueue: () => onChangeSubMenu('receipts'),
    },
  ];
  const overviewCards = rawOverviewCards.filter((c) => {
    if (overviewStatusFilter === 'action' && c.pendingCount <= 0) return false;
    if (overviewStatusFilter === 'late' && c.lateCount <= 0) return false;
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
            ? productMap.get(lot.productId)?.name || t('inventory.moves.colProduct')
            : groupBy === 'owner'
              ? lot.ownerPartnerId
                ? partnerMap.get(lot.ownerPartnerId)?.name || t('inventory.moves.clientFallback')
                : t('inventory.view.groupOwnerFactory')
              : lot.qcStatus === 'passed'
                ? t('inventory.view.qcPassed')
                : lot.qcStatus;
      const list = map.get(label) || [];
      list.push(lot);
      map.set(label, list);
    });
    return Array.from(map.entries()).map(([label, rows]) => ({ label, rows }));
  }, [filteredLots, groupBy, data.products, data.partners, t]);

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
              ? t('inventory.view.groupOwnerClient')
              : t('inventory.view.groupFactoryStock')
            : p.uom;
      const list = map.get(label) || [];
      list.push(p);
      map.set(label, list);
    });
    return Array.from(map.entries()).map(([label, rows]) => ({ label, rows }));
  }, [filteredProducts, groupBy, t]);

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
        breadcrumbRootLabel={t('inventory.view.subPickingFg')}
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
                <Plus className="w-3.5 h-3.5" /> {t('inventory.view.btnNew')}
              </button>
            )}
          {!isTradingCompany && subMenu === 'products' && canImportData && (
            <button
              type="button"
              disabled={isLoading}
              onClick={() => setShowProductImportModal(true)}
              className="px-2.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 rounded inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{t('inventory.toolbar.import')}</span>
            </button>
          )}
          <div className="flex items-center gap-1">
            <h1 className="text-sm font-medium text-slate-800 whitespace-nowrap">
              {t(SUB_TITLE_KEYS[subMenu])}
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
                    [{ key: 'has_waiting', label: t('inventory.view.fltHasWaiting') }],
                    [
                      { key: 'op_receipt', label: t('inventory.view.fltOpReceipt') },
                      { key: 'op_delivery', label: t('inventory.view.subDeliveries') },
                      { key: 'op_mfg', label: t('inventory.view.cardTitleMfg') },
                    ],
                  ]
                : subMenu === 'products'
                  ? [
                      [
                        { key: 'finished_good', label: t('inventory.view.fltFg') },
                        { key: 'raw_material', label: t('inventory.view.fltRm') },
                        { key: 'packaging', label: t('inventory.view.fltPkg') },
                      ],
                      [
                        { key: 'factory', label: t('inventory.view.groupOwnerFactory') },
                        { key: 'client_consigned', label: t('inventory.view.groupOwnerClient') },
                        { key: 'in_stock', label: t('inventory.view.fltInStock') },
                      ],
                    ]
                  : subMenu === 'replenishment' || subMenu === 'run_scheduler'
                    ? [
                        [
                          { key: 'need_order', label: t('inventory.view.fltNeedOrder') },
                          { key: 'safe_stock', label: t('inventory.view.fltSafeStock') },
                        ],
                      ]
                    : [
                        [
                          { key: 'on_hand', label: t('inventory.view.fltOnHandPos') },
                          { key: 'reserved', label: t('inventory.view.fltReserved') },
                        ],
                        [
                          { key: 'factory', label: t('inventory.view.fltWhFactory') },
                          { key: 'client', label: t('inventory.view.fltWhClient') },
                          { key: 'fg', label: t('inventory.view.fltWhFg') },
                        ],
                        [
                          { key: 'qc_passed', label: t('inventory.view.qcPassed') },
                          { key: 'qc_pending', label: t('inventory.view.fltQcPending') },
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
                    { key: 'title', label: t('inventory.view.subConfigOpTypes') },
                    { key: 'countText', label: t('inventory.view.cfCountText') },
                  ]
                : subMenu === 'products' || subMenu === 'replenishment' || subMenu === 'run_scheduler'
                  ? [
                      { key: 'name', label: t('inventory.view.cfProdName') },
                      { key: 'sku', label: 'SKU' },
                      ...(subMenu === 'products' ? [{ key: 'uom', label: t('inventory.view.cfUom') }] : []),
                    ]
                  : [
                      { key: 'lotNumber', label: t('inventory.view.cfLotNo') },
                      { key: 'product', label: t('inventory.view.cfProdMat') },
                      { key: 'warehouseLocation', label: t('inventory.view.cfWhLoc') },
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
                ? [{ key: 'category', label: t('inventory.view.grpOpCat') }]
                : subMenu === 'products'
                  ? [
                      { key: 'category', label: t('inventory.view.grpProdCat') },
                      { key: 'ownership', label: t('inventory.view.grpOwnership') },
                      { key: 'uom', label: t('inventory.view.cfUom') },
                    ]
                  : subMenu === 'replenishment' || subMenu === 'run_scheduler'
                    ? [{ key: 'need_order', label: t('inventory.view.grpNeedOrder') }]
                    : [
                        { key: 'warehouseLocation', label: t('inventory.view.cfWhLoc') },
                        { key: 'product', label: t('inventory.view.cfProdMat') },
                        { key: 'owner', label: t('inventory.view.grpOwner') },
                        { key: 'qcStatus', label: t('inventory.view.grpQcStatus') },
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
                title={t('inventory.view.subReceipts')}
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => onChangeSubMenu('deliveries')}
                className="p-1.5 border-l border-slate-300 hover:bg-slate-100"
                title={t('inventory.view.subDeliveries')}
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
              <strong>{t('inventory.view.tradingReadOnlyTitle')}</strong>{' '}
              {t('inventory.view.tradingReadOnlyDesc')}
            </span>
          </div>
        )}

        {/* 1. GAMBARAN UMUM INVENTARIS */}
        {subMenu === 'overview' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                className="inline-flex flex-wrap items-center gap-1.5"
                role="group"
                aria-label={t('inventory.view.subOverview')}
              >
                {(
                  [
                    { key: 'all', label: t('inventory.overview.filterAll') },
                    { key: 'action', label: t('inventory.overview.filterActionNeeded') },
                    { key: 'late', label: t('inventory.overview.filterLate') },
                  ] as const
                ).map((item) => {
                  const active = overviewStatusFilter === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setOverviewStatusFilter(item.key)}
                      className={`px-3 py-1.5 rounded text-xs font-medium border transition-colors ${
                        active
                          ? 'bg-slate-900 text-white border-slate-900 dark:bg-teal-600 dark:text-white dark:border-teal-500'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-200 dark:border-slate-700 dark:hover:bg-slate-800'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              <div className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <span>{t('inventory.overview.periodLabel')}</span>
                <div className="inline-flex rounded border border-slate-200 dark:border-slate-700 overflow-hidden bg-white dark:bg-slate-900">
                  {([7, 30] as const).map((daysOpt) => {
                    const active = trendDays === daysOpt;
                    return (
                      <button
                        key={daysOpt}
                        type="button"
                        onClick={() => handleChangeTrendDays(daysOpt)}
                        className={`px-2.5 py-1 text-xs font-medium transition-colors ${
                          daysOpt === 30 ? 'border-l border-slate-200 dark:border-slate-700' : ''
                        } ${
                          active
                            ? 'bg-slate-900 text-white dark:bg-teal-600 dark:text-white'
                            : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800'
                        }`}
                      >
                        {daysOpt === 7
                          ? t('inventory.overview.period7')
                          : t('inventory.overview.period30')}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {overviewCards.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                {t('inventory.overview.emptyFiltered')}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {overviewCards.map((card) => (
                  <InventoryOverviewCard
                    key={card.key}
                    title={card.title}
                    chips={card.chips}
                    selectedChipKey={selectedChipByCard[card.key] || card.defaultChip}
                    onSelectChip={(chipKey) =>
                      setSelectedChipByCard((prev) => ({ ...prev, [card.key]: chipKey }))
                    }
                    badIfUp={card.badIfUp}
                    hasLate={card.lateCount > 0}
                    lateCount={card.lateCount}
                    trendsLoading={trendsLoading}
                    trendError={trendError}
                    trendByChip={trendsData?.chips || {}}
                    accentColor={accentColor}
                    onOpenQueue={card.onOpenQueue}
                  />
                ))}
              </div>
            )}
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
              initialFocusSection={qcFocusSection}
              onConsumeInitialFocus={() => setQcFocusSection(null)}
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
                    {t('inventory.view.moFilterTitle')}{' '}
                    <span className="font-mono">
                      {activeFilterMo?.moNumber || `MO #${filterMoId}`}
                    </span>
                  </span>
                  <span className="text-[11px] text-teal-800">
                    {t('inventory.view.moFilterPickDesc')}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {activeFilterMo && onJumpToMo && (
                    <button
                      type="button"
                      onClick={() => onJumpToMo(activeFilterMo.id)}
                      className="px-2.5 py-1 rounded bg-white border border-teal-300 text-teal-900 font-semibold text-[11px] hover:bg-teal-100/60"
                    >
                      {t('inventory.view.backToMoDetail')}
                    </button>
                  )}
                  {onClearFilterMoId && (
                    <button
                      type="button"
                      onClick={onClearFilterMoId}
                      className="px-2.5 py-1 rounded text-white font-semibold text-[11px] hover:opacity-95"
                      style={{ backgroundColor: accentColor }}
                    >
                      {t('inventory.view.showAllMo')}
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white border border-slate-200 rounded p-4">
                <div className="text-xs text-slate-500">{t('inventory.view.kpiPickQueue')}</div>
                <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-amber-700">
                  {t('inventory.view.cardCntWaiting', { n: scopedPendingPickings })}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  WH-SHI/RM → WH-SHI/Production
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded p-4">
                <div className="text-xs text-slate-500">{t('inventory.view.kpiFgQueue')}</div>
                <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-700">
                  {t('inventory.view.cardCntBatch', { n: scopedPendingFg })}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  WH-SHI/Production → WH-SHI/FG (Owner: Trading)
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded p-4">
                <div className="text-xs text-slate-500">{t('inventory.view.kpiRetQueue')}</div>
                <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-sky-700">
                  {t('inventory.view.cntDocs', { n: scopedPendingReturns })}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  WH-SHI/Production → WH-SHI/RM / Scrap
                </div>
              </div>
            </div>

            {/* Panel 1: Component Picking Requests */}
            <div
              ref={pickPanelRef}
              className={`bg-white border rounded overflow-hidden scroll-mt-4 transition-shadow ${
                highlightedPickingSection === 'pick'
                  ? 'border-teal-500 ring-2 ring-teal-500/30'
                  : 'border-slate-200'
              }`}
            >
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between text-xs font-semibold text-slate-800">
                <span className="inline-flex items-center gap-2">
                  <ArrowRightLeft className="w-4 h-4 text-amber-700" />
                  {t('inventory.view.pickSec1Title')}
                </span>
                <span className="text-[11px] font-normal text-slate-500">
                  {t('inventory.view.pickTotalDocs', { n: visiblePickings.length })}
                </span>
              </div>
              <div className="erp-table-scroll max-h-[calc(100vh-220px)]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="erp-sticky-thead">
                    <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                      <th className="py-2.5 px-4">{t('inventory.view.colPickingNo')}</th>
                      <th className="py-2.5 px-4">{t('inventory.view.prExpRefMo')}</th>
                      <th className="py-2.5 px-4">{t('inventory.view.colOwnerStock')}</th>
                      <th className="py-2.5 px-4">{t('inventory.view.colMatFefo')}</th>
                      <th className="py-2.5 px-4">{t('common.status')}</th>
                      <th className="py-2.5 px-4 text-right">{t('inventory.view.colWhAction')}</th>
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
                              {ownerCompany?.shortName || t('inventory.view.ownerTrading')}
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
                                      {comp?.name ||
                                        t('inventory.view.compFallback', { id: line.componentId })}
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
                              {getStateLabel(PICKING_STATUS_LABEL, pk.status, language).label}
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
                                {t('inventory.view.btnOpenTransfer')}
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
                            ? t('inventory.view.emptyPickMo', {
                                mo: activeFilterMo?.moNumber || `#${filterMoId}`,
                              })
                            : t('inventory.view.emptyPick')}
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
            <div
              ref={fgPanelRef}
              className={`bg-white border rounded overflow-hidden scroll-mt-4 transition-shadow ${
                highlightedPickingSection === 'fg'
                  ? 'border-teal-500 ring-2 ring-teal-500/30'
                  : 'border-slate-200'
              }`}
            >
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between text-xs font-semibold text-slate-800">
                <span className="inline-flex items-center gap-2">
                  <PackageCheck className="w-4 h-4 text-emerald-700" />
                  {t('inventory.view.pickSec2Title')}
                </span>
                <span className="text-[11px] font-normal text-slate-500">
                  {t('inventory.view.fgTotalDocs', { n: visibleFgTransfers.length })}
                </span>
              </div>
              <div className="erp-table-scroll max-h-[calc(100vh-220px)]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="erp-sticky-thead">
                    <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                      <th className="py-2.5 px-4">{t('inventory.view.colTransferNo')}</th>
                      <th className="py-2.5 px-4">{t('inventory.view.prExpRefMo')}</th>
                      <th className="py-2.5 px-4">{t('inventory.view.colFgBatch')}</th>
                      <th className="py-2.5 px-4">{t('inventory.quarantine.colOwner')}</th>
                      <th className="py-2.5 px-4 text-right">{t('inventory.view.colExpectedQty')}</th>
                      <th className="py-2.5 px-4 text-right">{t('inventory.view.colReceivedQtyWh')}</th>
                      <th className="py-2.5 px-4">{t('inventory.view.colStatusStaff')}</th>
                      <th className="py-2.5 px-4 text-right">{t('inventory.view.colWhAction')}</th>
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
                              {prod?.name ||
                                t('inventory.quarantine.productFallback', { id: fgt.productId })}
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
                              {getStateLabel(FG_TRANSFER_STATUS_LABEL, fgt.status, language).label}
                            </span>
                            {handedOverBy && (
                              <div className="text-[10px] text-slate-500 mt-0.5">
                                {t('inventory.view.handedOverBy')} {handedOverBy}
                              </div>
                            )}
                            {receivedBy && (
                              <div className="text-[10px] text-emerald-700">
                                {t('inventory.view.receivedBy')} {receivedBy}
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
                                {t('inventory.view.btnReceiveFg')}
                              </button>
                            ) : (
                              <span className="text-[11px] text-slate-400">
                                {t('inventory.view.received')}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                    {visibleFgTransfers.length === 0 && (
                      <tr>
                        <td colSpan={8} className="py-8 text-center text-slate-400">
                          {filterMoId
                            ? t('inventory.view.emptyFgMo', {
                                mo: activeFilterMo?.moNumber || `#${filterMoId}`,
                              })
                            : t('inventory.view.emptyFg')}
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
            <div
              ref={returnPanelRef}
              className={`bg-white border rounded overflow-hidden scroll-mt-4 transition-shadow ${
                highlightedPickingSection === 'return'
                  ? 'border-teal-500 ring-2 ring-teal-500/30'
                  : 'border-slate-200'
              }`}
            >
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between text-xs font-semibold text-slate-800">
                <span className="inline-flex items-center gap-2">
                  <RotateCcw className="w-4 h-4 text-sky-700" />
                  {t('inventory.view.pickSec3Title')}
                </span>
                <span className="text-[11px] font-normal text-slate-500">
                  {t('inventory.view.retTotalDocs', { n: visibleMaterialReturns.length })}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                      <th className="py-2.5 px-4">{t('inventory.view.colReturnNo')}</th>
                      <th className="py-2.5 px-4">{t('inventory.view.prExpRefMo')}</th>
                      <th className="py-2.5 px-4">{t('inventory.quarantine.colOwner')}</th>
                      <th className="py-2.5 px-4">{t('inventory.view.colLocRoute')}</th>
                      <th className="py-2.5 px-4">{t('inventory.view.colLeftoverList')}</th>
                      <th className="py-2.5 px-4">{t('common.status')}</th>
                      <th className="py-2.5 px-4 text-right">{t('inventory.view.colWhAction')}</th>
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
                                    {comp?.name ||
                                      t('inventory.view.compFallback', { id: line.componentId })}:{' '}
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
                                      (
                                      {line.conditionStatus === 'damaged'
                                        ? t('inventory.view.condDamaged')
                                        : t('inventory.view.condGood')}
                                      )
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </td>
                          <td className="py-2.5 px-4">
                            <span className={`font-semibold text-[11px] ${st.tone}`}>
                              {getStateLabel(MATERIAL_RETURN_STATUS_LABEL, mr.status, language).label}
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
                                {t('inventory.view.btnReceiveReturn')}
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
                            ? t('inventory.view.emptyRetMo', {
                                mo: activeFilterMo?.moNumber || `#${filterMoId}`,
                              })
                            : t('inventory.view.emptyRet')}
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
                  <th className="py-2.5 px-4">{t('inventory.view.colLocation')}</th>
                  <th className="py-2.5 px-4">{t('inventory.view.cfProdMat')}</th>
                  <th className="py-2.5 px-4">{t('inventory.view.colLotSerial')}</th>
                  <th className="py-2.5 px-4 text-right">{t('inventory.view.colOnHand')}</th>
                  <th className="py-2.5 px-4 text-right">{t('inventory.view.colCountedQty')}</th>
                  <th className="py-2.5 px-4 text-right">{t('inventory.view.colAction')}</th>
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
                                  {busyId === `adj-lot-${lot.id}`
                                    ? t('common.saving')
                                    : t('inventory.view.btnApply')}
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
                {t('inventory.view.scrapSecTitle')}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                      <th className="py-2.5 px-4">Lot</th>
                      <th className="py-2.5 px-4">{t('inventory.view.cfProdMat')}</th>
                      <th className="py-2.5 px-4">{t('inventory.view.colLocation')}</th>
                      <th className="py-2.5 px-4 text-right">{t('inventory.view.colAvailStock')}</th>
                      <th className="py-2.5 px-4 text-right">{t('inventory.view.colScrapQty')}</th>
                      <th className="py-2.5 px-4">{t('inventory.view.colReason')}</th>
                      <th className="py-2.5 px-4 text-right">{t('inventory.view.colAction')}</th>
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
                              placeholder={t('inventory.view.scrapReasonPlaceholder')}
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
                                <span>
                                  {isBusy
                                    ? t('inventory.view.processing')
                                    : t('inventory.view.btnScrapStock')}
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
            </div>

            {/* Riwayat Dokumen Pembuangan (stock_scraps) */}
            <div className="bg-white border border-slate-200 rounded overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800">
                {t('inventory.view.scrapHistoryTitle', { n: (data.stockScraps || []).length })}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                      <th className="py-2.5 px-4">{t('inventory.view.colScrapNo')}</th>
                      <th className="py-2.5 px-4">Lot</th>
                      <th className="py-2.5 px-4">{t('inventory.moves.colProduct')}</th>
                      <th className="py-2.5 px-4">{t('inventory.view.colLocRoute')}</th>
                      <th className="py-2.5 px-4 text-right">Qty</th>
                      <th className="py-2.5 px-4">{t('inventory.view.colReason')}</th>
                      <th className="py-2.5 px-4">{t('inventory.view.colBy')}</th>
                      <th className="py-2.5 px-4">{t('common.date')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {isLoading ? (
                      <SkeletonTable bodyOnly rows={5} cols={8} />
                    ) : (data.stockScraps || []).length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-6 px-4 text-center text-slate-500">
                          {t('inventory.view.scrapEmpty')}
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
                    {t('inventory.view.moFilterTitle')}{' '}
                    <span className="font-mono">
                      {activeFilterMo?.moNumber || `MO #${filterMoId}`}
                    </span>
                  </span>
                  <span className="text-[11px] text-teal-800">
                    {t('inventory.view.moFilterPrDesc')}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {activeFilterMo && onJumpToMo && (
                    <button
                      type="button"
                      onClick={() => onJumpToMo(activeFilterMo.id)}
                      className="px-2.5 py-1 rounded bg-white border border-teal-300 text-teal-900 font-semibold text-[11px] hover:bg-teal-100/60"
                    >
                      {t('inventory.view.backToMoDetail')}
                    </button>
                  )}
                  {onClearFilterMoId && (
                    <button
                      type="button"
                      onClick={onClearFilterMoId}
                      className="px-2.5 py-1 rounded text-white font-semibold text-[11px] hover:opacity-95"
                      style={{ backgroundColor: accentColor }}
                    >
                      {t('inventory.view.showAllMo')}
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
                    {t('inventory.view.prSecTitle')}
                  </div>
                  <div className="text-[11px] text-slate-600 mt-0.5">
                    {t('inventory.view.prSecDesc')}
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
                                label: t('inventory.view.convertPrBtn', { n: prSelection.count }),
                                onClick: () => openConvertPrModal(selectedPrObjects),
                              },
                            ]
                          : []
                      }
                      menuActions={[
                        {
                          id: 'export-pr',
                          label: t('inventory.view.exportPrMenu'),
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
                      <span>{t('inventory.view.exportPrBtn')}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Status Tabs */}
              <div className="px-4 py-2 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center gap-2 text-[11px]">
                {(
                  [
                    { key: 'all', label: t('inventory.view.prTabAll', { n: prCounts.all }) },
                    {
                      key: 'pending_approval',
                      label: t('inventory.view.prTabPending', { n: prCounts.pending_approval }),
                    },
                    {
                      key: 'approved',
                      label: t('inventory.view.prTabApproved', { n: prCounts.approved }),
                    },
                    {
                      key: 'converted_to_po',
                      label: t('inventory.view.prTabConverted', { n: prCounts.converted_to_po }),
                    },
                    {
                      key: 'rejected',
                      label: t('inventory.view.prTabRejected', { n: prCounts.rejected }),
                    },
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
                          title={t('inventory.view.selectAllApprovedPr')}
                        />
                      </th>
                      <th className="py-2.5 px-3">{t('inventory.view.prExpNo')}</th>
                      <th className="py-2.5 px-3">{t('inventory.view.prExpRefMo')}</th>
                      <th className="py-2.5 px-3">{t('inventory.view.prExpComponent')}</th>
                      <th className="py-2.5 px-3">{t('inventory.view.colLegalBuyer')}</th>
                      <th className="py-2.5 px-3">{t('inventory.view.colPhysicalShipTo')}</th>
                      <th className="py-2.5 px-3 text-right">{t('inventory.view.prExpRequired')}</th>
                      <th className="py-2.5 px-3 text-right">{t('inventory.view.prExpAvailable')}</th>
                      <th className="py-2.5 px-3 text-right">{t('inventory.view.prExpShortage')}</th>
                      <th className="py-2.5 px-3">{t('common.status')}</th>
                      <th className="py-2.5 px-4 text-right">{t('inventory.view.colAction')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {isLoading ? (
                      <SkeletonTable bodyOnly rows={5} cols={11} />
                    ) : filteredPrs.length === 0 ? (
                      <tr>
                        <td colSpan={11} className="py-8 text-center text-slate-500">
                          {filterMoId
                            ? t('inventory.view.emptyPrMo', {
                                mo: activeFilterMo?.moNumber || `#${filterMoId}`,
                              })
                            : t('inventory.view.emptyPr')}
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
                                {comp?.name ||
                                  pr.componentName ||
                                  t('inventory.view.compFallback', { id: pr.componentId })}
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
                              {t('inventory.view.whPrefix', {
                                name: physicalCo?.shortName || physicalCo?.code || 'PT SHI',
                              })}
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
                              <div>{getStateLabel(PR_STATUS_LABEL, pr.approvalStatus, language).label}</div>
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
                                      {busyId === `approve-pr-${pr.id}`
                                        ? t('inventory.view.processing')
                                        : t('inventory.view.btnApprovePr')}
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
                                      {t('inventory.view.btnReject')}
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
                                      {t('inventory.view.btnConvertOnePr')}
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
                    {t('inventory.view.reorderSecTitle')}
                  </span>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {t('inventory.view.reorderSecDesc')}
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
                    <span>
                      {busyId === 'run-scheduler'
                        ? t('inventory.view.runningScheduler')
                        : t('inventory.view.runScheduler')}
                    </span>
                  </button>
                )}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                      <th className="py-2.5 px-4">SKU</th>
                      <th className="py-2.5 px-4">{t('inventory.view.cfProdMat')}</th>
                      <th className="py-2.5 px-4 text-right">{t('inventory.view.colOnHand')}</th>
                      <th className="py-2.5 px-4 text-right">Min Qty</th>
                      <th className="py-2.5 px-4 text-right">Max Qty</th>
                      <th className="py-2.5 px-4 text-right">{t('inventory.view.colLeadDays')}</th>
                      <th className="py-2.5 px-4">{t('inventory.view.colSchedulerAction')}</th>
                      <th className="py-2.5 px-4 text-right">{t('inventory.view.colSuggested')}</th>
                      <th className="py-2.5 px-4 text-right">{t('inventory.view.colAction')}</th>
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
                              <option value="auto">{t('inventory.view.optAuto')}</option>
                              <option value="buy">{t('inventory.view.optBuy')}</option>
                              <option value="manufacture">{t('inventory.view.optMfg')}</option>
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
                                {busyId === `reorder-rule-${p.id}` ? '...' : t('common.save')}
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
                                <span>{t('inventory.view.btnOrder')}</span>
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
                      {t('inventory.view.convertModalTitle', { n: selectedPrObjects.length })}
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
                      {t('inventory.view.convertModalBanner1')} <strong>Trading Company</strong>{' '}
                      {t('inventory.view.convertModalBanner2')}{' '}
                      <strong>{t('inventory.view.convertModalBanner3')}</strong>.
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
                          {t('inventory.view.convertVendorLabel')}
                        </label>
                        <OdooMany2One<LookupPartnerItem>
                          entity="partners"
                          source="inventory"
                          value={convertSupplierId > 0 ? convertSupplierId : null}
                          selectedLabel={
                            supplierChoices.find((s) => s.id === convertSupplierId)?.name
                          }
                          extraParams={INVENTORY_SUPPLIER_PARAMS}
                          placeholder={t('inventory.view.convertVendorLabel')}
                          getLabel={(p) => p.name}
                          getSublabel={(p) => p.city || p.partnerType || undefined}
                          onChange={(id) => setConvertSupplierId(id ?? 0)}
                          inputClassName="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          {t('inventory.view.convertBuyerLabel')}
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
                          {t('inventory.view.convertDeadlineLabel')}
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
                          {t('inventory.view.convertStateLabel')}
                        </label>
                        <select
                          value={convertState}
                          onChange={(e) => setConvertState(e.target.value as 'rfq' | 'ordered')}
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                        >
                          <option value="rfq">{t('inventory.view.optRfq')}</option>
                          <option value="ordered">{t('inventory.view.optOrdered')}</option>
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        {t('inventory.view.convertNotesLabel')}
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
                      {t('common.cancel')}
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
                        ? t('inventory.view.creatingPo')
                        : t('inventory.view.btnIssueTradingPo')}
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
                { key: 'all', label: t('inventory.view.allLocations') },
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
                      <th className="py-2.5 px-4">{t('inventory.view.cfLotNo')}</th>
                      <th className="py-2.5 px-4">{t('inventory.view.cfProdMat')}</th>
                      <th className="py-2.5 px-4">{t('inventory.view.cfWhLoc')}</th>
                      <th className="py-2.5 px-4">{t('inventory.view.colOwnerCompClient')}</th>
                      <th className="py-2.5 px-4">{t('inventory.view.colStockStatus')}</th>
                      <th className="py-2.5 px-4 text-right">{t('inventory.view.colPhysicalStock')}</th>
                      <th className="py-2.5 px-4 text-right">{t('inventory.view.colReserved')}</th>
                      <th className="py-2.5 px-4">{t('inventory.view.colExpiry')}</th>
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
                                    : t('inventory.view.ownerFactoryShort')}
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
                                {lot.qcStatus === 'passed'
                                  ? t('inventory.view.qcPassed')
                                  : lot.qcStatus}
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
                    <th className="py-2.5 px-4">{t('inventory.view.cfProdName')}</th>
                    <th className="py-2.5 px-4">{t('inventory.view.colCategory')}</th>
                    <th className="py-2.5 px-4">{t('inventory.view.colOwnership')}</th>
                    <th className="py-2.5 px-4 text-right">{t('inventory.view.colPhysicalStock')}</th>
                    <th className="py-2.5 px-4 text-right">{t('inventory.view.colBuyPrice')}</th>
                    <th className="py-2.5 px-4 text-right">{t('inventory.view.colAction')}</th>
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
                                {p.ownership === 'client_consigned'
                                  ? t('inventory.view.groupOwnerClient')
                                  : t('inventory.view.groupFactoryStock')}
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
                                  {t('inventory.view.btnAddLot')}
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
                <div className="text-xs text-slate-500">{t('inventory.view.kpiValuation')}</div>
                <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
                  {formatIDR(totalInventoryValuation)}
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded p-5">
                <div className="text-xs text-slate-500">{t('inventory.view.kpiLotBreakdown')}</div>
                <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[#017E84]">
                  {factoryLots.length} / {clientLots.length} / {fgLots.length}
                </div>
              </div>
              <div className="bg-white border border-slate-200 rounded p-5">
                <div className="text-xs text-slate-500">{t('inventory.view.kpiTotalProdMoves')}</div>
                <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
                  {t('inventory.view.rowsCount', { n: data.moMaterialMoves.length })}
                </div>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded overflow-hidden space-y-4">
              {subMenu === 'report_moves' || subMenu === 'report_move_analysis' ? (
                <div className="divide-y divide-slate-200">
                  <div>
                    <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-800">
                      {t('inventory.view.movesLedgerTitle', { n: stockMoves.length })}
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                            <th className="py-2.5 px-4">{t('inventory.view.colSourceDoc')}</th>
                            <th className="py-2.5 px-4">{t('inventory.view.cfProdMat')}</th>
                            <th className="py-2.5 px-4">{t('inventory.view.colFromLoc')}</th>
                            <th className="py-2.5 px-4">{t('inventory.view.colToLoc')}</th>
                            <th className="py-2.5 px-4">{t('inventory.quarantine.colOwner')}</th>
                            <th className="py-2.5 px-4 text-right">Qty</th>
                            <th className="py-2.5 px-4">{t('inventory.view.colStockStatus')}</th>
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
                              const isConsumed =
                                sm.toLocation === 'Repair/Consumed' ||
                                sm.toLocation === 'Production/Consumed' ||
                                sm.stockStatus === 'consumed';
                              return (
                                (sm.sourceDocNumber || '').toLowerCase().includes(q) ||
                                prodName.includes(q) ||
                                sm.fromLocation.toLowerCase().includes(q) ||
                                sm.toLocation.toLowerCase().includes(q) ||
                                (isConsumed &&
                                  (q.includes('consum') ||
                                    q.includes('konsum') ||
                                    q.includes('keluar')))
                              );
                            })
                            .map((sm) => {
                              const prod = productMap.get(sm.productId);
                              const ownerCompany = sm.ownerCompanyId
                                ? companyMap.get(sm.ownerCompanyId)
                                : null;
                              const isConsumed =
                                sm.toLocation === 'Repair/Consumed' ||
                                sm.toLocation === 'Production/Consumed' ||
                                sm.stockStatus === 'consumed';
                              return (
                                <tr key={sm.id} className="hover:bg-slate-50">
                                  <td className="py-2.5 px-4 font-mono text-[#017E84]">
                                    {sm.sourceDocNumber || `${sm.sourceDocType} #${sm.sourceDocId}`}
                                  </td>
                                  <td className="py-2.5 px-4 font-medium">
                                    {prod?.name ||
                                      t('inventory.quarantine.productFallback', { id: sm.productId })}
                                  </td>
                                  <td className="py-2.5 px-4 font-mono text-slate-600">
                                    {sm.fromLocation}
                                  </td>
                                  <td className="py-2.5 px-4 font-mono text-slate-800">
                                    <div className="inline-flex items-center gap-1.5 flex-wrap">
                                      <span>{sm.toLocation}</span>
                                      {isConsumed && (
                                        <span className="px-1.5 py-0.5 rounded text-[10px] font-sans font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300 border border-amber-200 dark:border-amber-700/60">
                                          {t('inventory.view.colConsumed')}
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                  <td className="py-2.5 px-4 text-slate-700">
                                    {ownerCompany?.shortName ||
                                      t('inventory.view.ownerFactoryShort')}
                                  </td>
                                  <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">
                                    {formatQty(sm.qty)} {prod?.uom}
                                  </td>
                                  <td className="py-2.5 px-4 font-mono text-[11px] text-slate-600">
                                    {isConsumed ? (
                                      <span className="font-semibold text-amber-700 dark:text-amber-300">
                                        {sm.stockStatus}
                                      </span>
                                    ) : (
                                      sm.stockStatus
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          {stockMoves.length === 0 && (
                            <tr>
                              <td colSpan={7} className="py-6 text-center text-slate-400">
                                {t('inventory.view.movesEmpty')}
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
                      {t('inventory.view.moMatMovesTitle', { n: filteredMoves.length })}
                    </div>
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                          <th className="py-2.5 px-4">{t('inventory.view.prExpRefMo')}</th>
                          <th className="py-2.5 px-4">{t('inventory.view.prExpComponent')}</th>
                          <th className="py-2.5 px-4">{t('inventory.view.colSupplySource')}</th>
                          <th className="py-2.5 px-4 text-right">{t('inventory.view.colRequired')}</th>
                          <th className="py-2.5 px-4 text-right">{t('inventory.view.colConsumed')}</th>
                          <th className="py-2.5 px-4">{t('common.status')}</th>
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
                                  ? t('inventory.view.groupOwnerClient')
                                  : mv.supplySource === 'trading_owned'
                                    ? t('inventory.view.ownerTrading')
                                    : t('inventory.view.groupFactoryStock')}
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
                      <th className="py-2.5 px-4">{t('inventory.view.colReturnNo')}</th>
                      <th className="py-2.5 px-4">{t('inventory.view.prExpRefMo')}</th>
                      <th className="py-2.5 px-4">{t('inventory.quarantine.colOwner')}</th>
                      <th className="py-2.5 px-4">{t('inventory.view.colFromTo')}</th>
                      <th className="py-2.5 px-4">{t('inventory.view.colRetDetail')}</th>
                      <th className="py-2.5 px-4">{t('common.status')}</th>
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
                          <td className={`py-2.5 px-4 font-semibold ${st.tone}`}>
                            {getStateLabel(MATERIAL_RETURN_STATUS_LABEL, mr.status, language).label}
                          </td>
                        </tr>
                      );
                    })}
                    {materialReturns.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-slate-400">
                          {t('inventory.view.returnsReportEmpty')}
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
                      <th className="py-2.5 px-4">{t('inventory.view.cfWhLoc')}</th>
                      <th className="py-2.5 px-4">Lot</th>
                      <th className="py-2.5 px-4">{t('inventory.view.cfProdMat')}</th>
                      <th className="py-2.5 px-4">{t('inventory.quarantine.colOwner')}</th>
                      <th className="py-2.5 px-4 text-right">Qty</th>
                      <th className="py-2.5 px-4 text-right">{t('inventory.view.colValuation')}</th>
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
                                {ownerCompany?.shortName ||
                                  (isClient
                                    ? t('inventory.view.groupOwnerClient')
                                    : t('inventory.view.ownerFactoryShort'))}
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
              {t(SUB_TITLE_KEYS[subMenu])}
            </div>

            {subMenu === 'config_settings' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <div className="font-semibold text-slate-800">
                      {t('inventory.view.cfgLotTitle')}
                    </div>
                    <div className="text-slate-500 mt-0.5">
                      {t('inventory.view.cfgLotDesc')}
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
                      {t('inventory.view.cfgMultiLocTitle')}
                    </div>
                    <div className="text-slate-500 mt-0.5">
                      {t('inventory.view.cfgMultiLocDesc')}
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
                  <span className="font-semibold">{t('inventory.view.whShiRm')}</span>
                  <span className="font-mono text-[#017E84]">WH-SHI/RM</span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span className="font-semibold">{t('inventory.view.whShiProd')}</span>
                  <span className="font-mono text-[#017E84]">WH-SHI/Production</span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span className="font-semibold">{t('inventory.view.whShiFg')}</span>
                  <span className="font-mono text-[#017E84]">WH-SHI/FG</span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span className="font-semibold">{t('inventory.view.whShiQuarantine')}</span>
                  <span className="font-mono text-[#017E84]">WH-SHI/Quarantine</span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span className="font-semibold">{t('inventory.view.whShiReject')}</span>
                  <span className="font-mono text-[#017E84]">WH-SHI/Reject</span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span className="font-semibold">{t('inventory.view.whShiScrap')}</span>
                  <span className="font-mono text-[#017E84]">WH-SHI/Scrap</span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span className="font-semibold">{t('inventory.view.whLegFactory')}</span>
                  <span className="font-mono text-slate-500">WH/Stock/Factory</span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span className="font-semibold">{t('inventory.view.whLegClient')}</span>
                  <span className="font-mono text-slate-500">WH/Stock/Client-Consigned</span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span className="font-semibold">{t('inventory.view.whLegFg')}</span>
                  <span className="font-mono text-slate-500">WH/Finished-Goods</span>
                </div>
              </div>
            )}

            {subMenu === 'config_operation_types' && (
              <div className="divide-y divide-slate-100">
                {[
                  t('inventory.view.subReceipts'),
                  t('inventory.view.subDeliveries'),
                  t('inventory.view.cardTitleMfg'),
                  t('inventory.view.cardTitleSubcontract'),
                ].map((op) => (
                  <div key={op} className="py-2.5 flex justify-between">
                    <span className="font-semibold">{op}</span>
                    <span className="text-emerald-700 inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> {t('common.active')}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {(subMenu === 'config_categories' || subMenu === 'config_barcodes') && (
              <div className="divide-y divide-slate-100">
                <div className="py-2.5 flex justify-between">
                  <span>{t('inventory.view.catFgLabel')}</span>
                  <span className="font-mono font-semibold">
                    {data.products.filter((p) => p.category === 'finished_good').length}
                  </span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span>{t('inventory.view.catRmLabel')}</span>
                  <span className="font-mono font-semibold">
                    {data.products.filter((p) => p.category === 'raw_material').length}
                  </span>
                </div>
                <div className="py-2.5 flex justify-between">
                  <span>{t('inventory.view.catPkgLabel')}</span>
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
            {t('common.close')}
          </button>
        </div>
      )}

      <OdooExportDialog<PurchaseRequest>
        isOpen={showPrExportModal}
        moduleKey="inventory"
        moduleLabel={t('inventory.view.prExportLabel')}
        filePrefix={t('inventory.view.prExportFilePrefix')}
        sheetName={t('inventory.view.prExportSheetName')}
        fields={prExportFields}
        rows={filteredPrsForSelection}
        selectedRows={selectedPrRowsForExport}
        accentColor={accentColor}
        onClose={() => setShowPrExportModal(false)}
        onExported={(msg) => setPrExportNotice(msg)}
      />

      {!isTradingCompany && canImportData && (
        <OdooImportDialog
          isOpen={showProductImportModal}
          entity="products"
          entityLabel={t('inventory.view.subProducts')}
          activeCompanyCode={data.activeCompany?.code || '-'}
          accentColor={accentColor}
          getToken={getToken}
          onClose={() => setShowProductImportModal(false)}
          onImportComplete={() => {
            onImportComplete?.();
          }}
          onToast={onToast}
        />
      )}
    </div>
  );
}
