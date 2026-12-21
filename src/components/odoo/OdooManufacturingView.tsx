import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  Clock,
  Columns3,
  Download,
  List,
  Lock,
  MoreVertical,
  Plus,
  Settings,
  SquarePen,
  Star,
  Table2,
  Trash2,
  TrendingUp,
  Calendar as CalendarIcon,
} from 'lucide-react';
import { Bom, ErpWorkspace, ManufacturingOrder, Product, Workcenter } from '../../types/erp';
import {
  formatDate,
  formatIDR,
  formatQty,
  MO_MATERIAL_LABEL,
  MO_STAGE_LABEL,
} from '../../lib/format';
import { useI18n } from '../../lib/i18n';
import { OdooAppKey } from './OdooAppSwitcher';
import { OdooProductFormSheet, ProductFormPayload } from './OdooProductFormSheet';
import { SalesOrderPayload } from './OdooSalesFormSheet';
import { CustomFilterRule, OdooSearchBar } from './OdooSearchBar';
import { ManufacturingOrderDetailView } from './ManufacturingOrderDetailView';
import { SkeletonCards, SkeletonForm, SkeletonStat, SkeletonTable } from '../ui/Skeleton';
import {
  deriveMoNextActivity,
  formatMoSource,
  formatRelativeScheduleLabel,
  getMoComponentPresentation,
  getMoStatusPresentation,
  ManufacturingActivityView,
  ManufacturingCalendarView,
  ManufacturingConfigView,
  ManufacturingGraphView,
  ManufacturingPivotView,
  ManufacturingPlanningView,
  NewManufacturingOrderModal,
} from './ManufacturingSubViews';
import { useRowSelection } from '../../lib/useRowSelection';
import { OdooSelectionBar, SELECTED_ROW_CLASS, SELECTED_STICKY_CELL_CLASS } from './OdooSelectionBar';
import { ExportDialogField, OdooExportDialog } from './OdooExportDialog';

export type ManufacturingSubMenu =
  | 'operations'
  | 'planning'
  | 'bom'
  | 'products'
  | 'reporting'
  | 'config';

interface OdooManufacturingViewProps {
  data: ErpWorkspace;
  subMenu: ManufacturingSubMenu;
  busyId: string | null;
  isLoading?: boolean;
  initialMoId?: number | null;
  onChangeSubMenu?: (sub: ManufacturingSubMenu) => void;
  onOpenNewBom: () => void;
  onCreateProduct: (payload: ProductFormPayload) => Promise<number | void>;
  onUpdateProduct: (productId: number, payload: ProductFormPayload) => Promise<void>;
  onAdvanceStage: (moId: number, nextStage: string, qcNotes?: string) => Promise<void>;
  onScheduleMo?: (
    moId: number,
    payload: {
      scheduledDate?: string;
      planningNotes?: string | null;
      batchLotNumber?: string | null;
      expiryDate?: string | null;
      confirmSchedule?: boolean;
    }
  ) => Promise<void>;
  onJumpToApp: (app: OdooAppKey) => void;
  onOpenPurchasePr?: (moId?: number) => void;
  onOpenInventoryReplenishment?: (moId?: number) => void;
  onOpenInventoryPicking?: (moId?: number) => void;
  onOpenSalesOrder?: (soId: number) => void;
  onCreateBomVersion?: (
    bomId: number,
    payload?: {
      version?: string;
      activate?: boolean;
      batchSize?: number;
      maklonFeePerUnit?: number;
      notes?: string;
    }
  ) => Promise<void>;
  onActivateBomVersion?: (bomId: number) => Promise<void>;
  onRecalculateMoMaterials?: (moId: number) => Promise<void>;
  onCreateComponentPicking?: (moId: number) => Promise<void>;
  onCheckComponentPicking?: (pickingId: number) => Promise<void>;
  onPickComponent?: (
    pickingId: number,
    payload?: {
      lines?: Array<{ lineId: number; qtyPicked?: number; lotId?: number; substituteComponentId?: number }>;
      notes?: string;
    }
  ) => Promise<void>;
  onConfirmPickingReceipt?: (pickingId: number, notes?: string) => Promise<void>;
  onCancelComponentPicking?: (pickingId: number, reason?: string) => Promise<void>;
  onCancelMo?: (moId: number, reason?: string) => Promise<void>;
  onReportProductionOutput?: (
    moId: number,
    payload: {
      actualQtyProduced: number;
      rejectQty?: number;
      wasteQty?: number;
      batchLotNumber?: string;
      expiryDate?: string;
      notes?: string;
    }
  ) => Promise<void>;
  onValidateMoCompletion?: (
    moId: number,
    payload?: {
      outputId?: number;
      actualQtyProduced?: number;
      rejectQty?: number;
      wasteQty?: number;
      batchLotNumber?: string;
      expiryDate?: string;
      notes?: string;
      consumedMoves?: Array<{ moveId: number; qtyConsumed: number }>;
      confirmShortage?: boolean;
      confirmConsumptionVariance?: boolean;
      createBackorder?: boolean;
      backorderLotNumber?: string;
    }
  ) => Promise<void>;
  onUpdateMoConsumption?: (
    moId: number,
    payload: {
      qtyProduced?: number;
      moves: Array<{ moveId: number; qtyConsumed: number }>;
    }
  ) => Promise<void>;
  onAddMoComponentLine?: (
    moId: number,
    payload: {
      componentId: number;
      qtyRequired: number;
      qtyConsumed?: number;
      supplySource?: 'factory_stock' | 'client_provided' | 'trading_owned' | string;
    }
  ) => Promise<void>;
  onCreateMaterialReturn?: (payload: {
    moId: number;
    pickingRequestId?: number | null;
    notes?: string;
    lines: Array<{
      componentId: number;
      lotId?: number | null;
      lotNumber?: string;
      qtyReturned: number;
      conditionStatus?: 'good' | 'damaged';
      notes?: string;
    }>;
  }) => Promise<void>;
  onUpdateDraftSo?: (soId: number, payload: SalesOrderPayload) => Promise<void>;
  onConfirmSo?: (soId: number) => Promise<void>;
  onCancelSo?: (soId: number) => Promise<void>;
  onDeliverSo?: (soId: number) => Promise<void>;
  onUnlockSo?: (soId: number) => Promise<void>;
  onLockSo?: (soId: number) => Promise<void>;
  onCreateInvoiceForSo?: (soId: number) => Promise<void>;
  onCreateMaklonPoFromSo?: (
    soId: number,
    payload?: { expectedDate?: string; autoSend?: boolean; notes?: string }
  ) => Promise<number | void>;
  onCreateMoFromSo?: (
    soId: number,
    payload?: {
      plans?: Array<{
        salesOrderLineId?: number | null;
        productId?: number | null;
        bomId?: number | null;
        batches: Array<{
          qtyToProduce: number;
          scheduledDate: string;
          batchLotNumber?: string;
          notes?: string;
        }>;
      }>;
      bomId?: number | null;
      qtyToProduce?: number;
      scheduledDate?: string;
      batchLotNumber?: string;
      notes?: string;
    }
  ) => Promise<number | void>;
  onOpenPurchaseOrder?: (poId: number) => void;
  onCreateTradingSalesInvoiceDraft?: (payload: {
    customerDoId?: number | null;
    internalWarehouseDoId?: number | null;
    salesOrderId?: number | null;
  }) => Promise<number | void>;
  onCreateShiServiceInvoiceDraft?: (payload: {
    internalWarehouseDoId?: number | null;
    salesOrderId?: number | null;
  }) => Promise<number | void>;
  onOpenNewPartner?: () => void;
  onOpenDelivery?: () => void;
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
  onSaveBomOperations?: (
    bomId: number,
    operations: Array<{
      sequence: number;
      name: string;
      workcenterId: number;
      durationExpectedMin: number;
      notes?: string | null;
    }>
  ) => Promise<void>;
  onCreateMoWorkorder?: (
    moId: number,
    payload: {
      sequence?: number;
      name: string;
      workcenterId: number;
      durationExpectedMin?: number;
      scheduledStart?: string | null;
      notes?: string | null;
    }
  ) => Promise<void>;
  onStartMoWorkorder?: (workorderId: number) => Promise<void>;
  onPauseMoWorkorder?: (workorderId: number) => Promise<void>;
  onDoneMoWorkorder?: (
    workorderId: number,
    payload?: { durationRealMin?: number; notes?: string }
  ) => Promise<void>;
  onUpdateBomConsumption?: (
    bomId: number,
    consumption: 'flexible' | 'warning' | 'strict'
  ) => Promise<void>;
  onUpdateMoQtyToProduce?: (moId: number, qtyToProduce: number) => Promise<void>;
  onResetMoToDraft?: (moId: number) => Promise<void>;
  onSplitMo?: (
    moId: number,
    payload: {
      maxBatchSize?: number;
      lines: Array<{
        qty: number;
        responsibleName?: string | null;
        scheduledDate: string;
        batchLotNumber?: string | null;
        expiryDate?: string | null;
      }>;
    }
  ) => Promise<void>;
  onUpdateBomType?: (
    bomId: number,
    payload: { bomType: 'manufacture' | 'kit' | 'subcontract'; subcontractVendorId?: number | null }
  ) => Promise<void>;
  onSaveBomByproducts?: (
    bomId: number,
    byproducts: Array<{
      productId: number;
      qtyPerBatch: number;
      costSharePct: number;
      notes?: string | null;
    }>
  ) => Promise<void>;
  onUpdateBomLineAlternativeGroup?: (
    bomLineId: number,
    alternativeGroup: string | null
  ) => Promise<void>;
  onCreateSubcontractPo?: (
    bomId: number,
    payload: { qty: number; vendorId?: number | null; unitCost?: number; expectedDate?: string }
  ) => Promise<void>;
  onResupplySubcontractPo?: (poId: number) => Promise<void>;
  onReceiveSubcontractPo?: (poId: number, payload?: { lotNumber?: string }) => Promise<void>;
  onBulkReplaceBomComponent?: (payload: {
    fromComponentId: number;
    toComponentId: number;
    bomIds?: number[];
    ratioMultiplier?: number;
    reason?: string;
  }) => Promise<void>;
}

const MO_STAGES = [
  { key: 'draft', label: 'Draft (PPIC)' },
  { key: 'material_check', label: 'Cek Bahan' },
  { key: 'weighing_mixing', label: 'Timbang & Ekstraksi' },
  { key: 'filling_packaging', label: 'Filling & Kemas' },
  { key: 'qc_passed', label: 'Lolos QC' },
  { key: 'done', label: 'Selesai' },
];

type MoColumnKey =
  | 'start'
  | 'product'
  | 'nextActivity'
  | 'source'
  | 'batchLot'
  | 'bomCode'
  | 'clientName'
  | 'componentStatus'
  | 'qty'
  | 'unit'
  | 'status';

const MO_OPTIONAL_COLUMNS: Array<{
  key: MoColumnKey;
  label: string;
  defaultVisible: boolean;
}> = [
  { key: 'start', label: 'Mulai', defaultVisible: true },
  { key: 'product', label: 'Produk', defaultVisible: true },
  { key: 'nextActivity', label: 'Aktivitas Berikutnya', defaultVisible: true },
  { key: 'source', label: 'Sumber', defaultVisible: true },
  { key: 'batchLot', label: 'Lot / Batch', defaultVisible: false },
  { key: 'bomCode', label: 'Formula BoM', defaultVisible: false },
  { key: 'clientName', label: 'Klien Maklon', defaultVisible: false },
  { key: 'componentStatus', label: 'Status Komponen', defaultVisible: true },
  { key: 'qty', label: 'Kuantitas', defaultVisible: true },
  { key: 'unit', label: 'Unit', defaultVisible: true },
  { key: 'status', label: 'Status', defaultVisible: true },
];

const STORAGE_MO_COLS_KEY = 'herbamaklon_mrp_list_cols_v1';
const STORAGE_MO_STARS_KEY = 'herbamaklon_mrp_stars_v1';
const MO_PAGE_SIZE = 15;

export function OdooManufacturingView({
  data,
  subMenu,
  busyId,
  isLoading = false,
  initialMoId,
  onChangeSubMenu,
  onOpenNewBom,
  onCreateProduct,
  onUpdateProduct,
  onAdvanceStage,
  onScheduleMo,
  onJumpToApp,
  onOpenPurchasePr,
  onOpenInventoryReplenishment,
  onOpenInventoryPicking,
  onOpenSalesOrder,
  onCreateBomVersion,
  onActivateBomVersion,
  onRecalculateMoMaterials,
  onCreateComponentPicking,
  onCheckComponentPicking,
  onPickComponent,
  onConfirmPickingReceipt,
  onCancelComponentPicking,
  onCancelMo,
  onReportProductionOutput,
  onValidateMoCompletion,
  onUpdateMoConsumption,
  onAddMoComponentLine,
  onCreateMaterialReturn,
  onUpdateDraftSo,
  onConfirmSo,
  onCancelSo,
  onDeliverSo,
  onUnlockSo,
  onLockSo,
  onCreateInvoiceForSo,
  onCreateMaklonPoFromSo,
  onCreateMoFromSo,
  onOpenPurchaseOrder,
  onCreateTradingSalesInvoiceDraft,
  onCreateShiServiceInvoiceDraft,
  onOpenNewPartner,
  onOpenDelivery,
  onCreateWorkcenter,
  onUpdateWorkcenter,
  onSaveBomOperations,
  onCreateMoWorkorder,
  onStartMoWorkorder,
  onPauseMoWorkorder,
  onDoneMoWorkorder,
  onUpdateBomConsumption,
  onUpdateMoQtyToProduce,
  onResetMoToDraft,
  onSplitMo,
  onUpdateBomType,
  onSaveBomByproducts,
  onUpdateBomLineAlternativeGroup,
  onCreateSubcontractPo,
  onResupplySubcontractPo,
  onReceiveSubcontractPo,
  onBulkReplaceBomComponent,
}: OdooManufacturingViewProps) {
  useI18n();
  const [viewMode, setViewMode] = useState<
    'list' | 'kanban' | 'calendar' | 'pivot' | 'graph' | 'activity' | 'form'
  >(initialMoId ? 'form' : 'list');
  const [selectedMoId, setSelectedMoId] = useState<number | null>(initialMoId ?? null);
  const [selectedBomId, setSelectedBomId] = useState<number | null>(null);
  const [productFormMode, setProductFormMode] = useState<'list' | 'new' | 'edit'>('list');
  const [selectedProductId, setSelectedProductId] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [activeFilters, setActiveFilters] = useState<string[]>(() => {
    if (subMenu === 'operations' && !initialMoId) {
      const hasTodo = data.manufacturingOrders.some(
        (m) => m.stage !== 'done' && m.stage !== 'cancelled'
      );
      return hasTodo ? ['todo'] : [];
    }
    return [];
  });
  const [customFilters, setCustomFilters] = useState<CustomFilterRule[]>([]);
  const [groupBy, setGroupBy] = useState('');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  // List table UX state (stars, pagination, column settings, options menu, create modal)
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const moHeaderCheckboxRef = useRef<HTMLInputElement | null>(null);
  const [starredMoIds, setStarredMoIds] = useState<Record<number, boolean>>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_MO_STARS_KEY);
      return raw ? (JSON.parse(raw) as Record<number, boolean>) : {};
    } catch {
      return {};
    }
  });
  const [visibleCols, setVisibleCols] = useState<Record<MoColumnKey, boolean>>(() => {
    const defaults: Record<MoColumnKey, boolean> = {
      start: true,
      product: true,
      nextActivity: true,
      source: true,
      batchLot: false,
      bomCode: false,
      clientName: false,
      componentStatus: true,
      qty: true,
      unit: true,
      status: true,
    };
    try {
      const raw = localStorage.getItem(STORAGE_MO_COLS_KEY);
      if (raw) {
        return { ...defaults, ...(JSON.parse(raw) as Partial<Record<MoColumnKey, boolean>>) };
      }
    } catch {
      // ignore
    }
    return defaults;
  });
  const [currentPage, setCurrentPage] = useState(1);
  const [colMenuOpen, setColMenuOpen] = useState(false);
  const [optionsMenuOpen, setOptionsMenuOpen] = useState(false);
  const [newMoModalOpen, setNewMoModalOpen] = useState(false);

  const colMenuRef = useRef<HTMLTableHeaderCellElement | null>(null);
  const optionsMenuRef = useRef<HTMLDivElement | null>(null);

  // BOM New Version state
  const [bomVerOpen, setBomVerOpen] = useState(false);
  const [bomVerName, setBomVerName] = useState('');
  const [bomVerBatchSize, setBomVerBatchSize] = useState<number>(100);
  const [bomVerFee, setBomVerFee] = useState<number>(0);
  const [bomVerActivate, setBomVerActivate] = useState<boolean>(true);
  const [bomVerNotes, setBomVerNotes] = useState('');

  // BOM Routing Operations inline editor state
  const [bomRoutingEditing, setBomRoutingEditing] = useState(false);
  const [bomRoutingDraft, setBomRoutingDraft] = useState<
    Array<{
      sequence: number;
      name: string;
      workcenterId: number;
      durationExpectedMin: number;
      notes: string;
    }>
  >([]);

  // TAHAP 3: Byproduct editor, alternative group draft, subcontract PO & bulk replace
  const [bpEditing, setBpEditing] = useState(false);
  const [bpDraft, setBpDraft] = useState<
    Array<{ productId: number; qtyPerBatch: number; costSharePct: number; notes: string }>
  >([]);
  const [bpErr, setBpErr] = useState<string | null>(null);
  const [altGroupDraft, setAltGroupDraft] = useState<Record<number, string>>({});
  const [subPoQty, setSubPoQty] = useState<string>('100');
  const [subPoCost, setSubPoCost] = useState<string>('');
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkFromId, setBulkFromId] = useState<number>(0);
  const [bulkToId, setBulkToId] = useState<number>(0);
  const [bulkRatio, setBulkRatio] = useState<string>('1');
  const [bulkReason, setBulkReason] = useState<string>('');
  const [bulkBomIds, setBulkBomIds] = useState<number[]>([]);
  const [reportFilter, setReportFilter] = useState<'all' | 'late' | 'material_ready' | 'material_shortage'>('all');

  const workcenterMap = useMemo(
    () => new Map<number, Workcenter>((data.workcenters || []).map((w) => [w.id, w])),
    [data.workcenters]
  );

  const activeWorkcenters = useMemo(
    () => (data.workcenters || []).filter((w) => w.isActive !== false),
    [data.workcenters]
  );

  useEffect(() => {
    setBomRoutingEditing(false);
    setBomRoutingDraft([]);
    setBpEditing(false);
    setBpDraft([]);
    setBpErr(null);
    setAltGroupDraft({});
  }, [selectedBomId]);

  const isTradingCompany = data.activeCompany?.companyRole === 'trading';
  const canCreateMo = useMemo(() => {
    if (isTradingCompany) return false;
    if (data.user?.role === 'admin' || data.activeCompany?.role === 'admin') return true;
    const actions = data.activeCompany?.allowedActions?.manufacturing;
    if (!actions || actions.length === 0) return true;
    return actions.includes('create_mo');
  }, [isTradingCompany, data.user?.role, data.activeCompany]);

  const companyMap = useMemo(
    () => new Map([...(data.allCompanies || []), ...(data.companies || [])].map((c) => [c.id, c])),
    [data.allCompanies, data.companies]
  );

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_MO_STARS_KEY, JSON.stringify(starredMoIds));
    } catch {
      // ignore
    }
  }, [starredMoIds]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_MO_COLS_KEY, JSON.stringify(visibleCols));
    } catch {
      // ignore
    }
  }, [visibleCols]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (colMenuRef.current && !colMenuRef.current.contains(e.target as Node)) {
        setColMenuOpen(false);
      }
      if (optionsMenuRef.current && !optionsMenuRef.current.contains(e.target as Node)) {
        setOptionsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (initialMoId) {
      setSelectedMoId(initialMoId);
      setViewMode('form');
    }
  }, [initialMoId]);

  useEffect(() => {
    if (!initialMoId) {
      setViewMode('list');
      setSelectedMoId(null);
      setSelectedBomId(null);
      setProductFormMode('list');
      setSelectedProductId(null);
    }
    if (subMenu === 'operations' && !initialMoId) {
      const hasTodo = data.manufacturingOrders.some(
        (m) => m.stage !== 'done' && m.stage !== 'cancelled'
      );
      setActiveFilters(hasTodo ? ['todo'] : []);
    } else {
      setActiveFilters([]);
    }
    setCustomFilters([]);
    setGroupBy('');
    setCollapsedGroups({});
    setSearch('');
    setCurrentPage(1);
  }, [subMenu, initialMoId]);

  const partnerMap = new Map(data.partners.map((p) => [p.id, p]));
  const productMap = new Map(data.products.map((p) => [p.id, p]));
  const bomMap = new Map(data.boms.map((b) => [b.id, b]));
  const soMap = new Map(data.salesOrders.map((s) => [s.id, s]));
  const accentColor = data.appSettings?.accentColor || '#2E7D32';
  const todayIso = new Date().toISOString().slice(0, 10);
  const sevenDaysAgo = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
  const monthPrefix = todayIso.slice(0, 7);
  const yearPrefix = todayIso.slice(0, 4);

  const selectedMo: ManufacturingOrder | null =
    selectedMoId !== null
      ? data.manufacturingOrders.find((m) => m.id === selectedMoId) || null
      : null;

  const selectedBom: Bom | null =
    selectedBomId !== null
      ? data.boms.find((b) => b.id === selectedBomId) || null
      : null;

  useEffect(() => {
    if (selectedBom) {
      setBomVerName('');
      setBomVerBatchSize(Number(selectedBom.batchSize || 100));
      setBomVerFee(Number(selectedBom.maklonFeePerUnit || 0));
      setBomVerActivate(true);
      setBomVerNotes(selectedBom.notes || '');
      setBomVerOpen(false);
    }
  }, [selectedBom?.id]);

  const filteredMos = data.manufacturingOrders.filter((mo) => {
    const prod = productMap.get(mo.productId)?.name || '';
    const sku = productMap.get(mo.productId)?.sku || '';
    const client = partnerMap.get(mo.clientId)?.name || '';
    const sourceText = formatMoSource(mo, soMap, partnerMap, data);
    for (const fk of activeFilters) {
      if (fk === 'todo' && (mo.stage === 'done' || mo.stage === 'cancelled')) return false;
      if (fk === 'starred' && !starredMoIds[mo.id]) return false;
      if (
        [
          'draft',
          'material_check',
          'weighing_mixing',
          'filling_packaging',
          'qc_passed',
          'done',
          'cancelled',
        ].includes(fk) &&
        mo.stage !== fk
      ) {
        return false;
      }
      if (fk === 'material_ready' && mo.materialStatus !== 'ready') return false;
      if (fk === 'waiting_material' && mo.materialStatus === 'ready') return false;
      if (
        fk === 'late' &&
        !(mo.stage !== 'done' && mo.stage !== 'cancelled' && mo.scheduledDate < todayIso)
      )
        return false;
      if (fk === 'date_today' && mo.scheduledDate !== todayIso) return false;
      if (fk === 'date_7d' && mo.scheduledDate < sevenDaysAgo) return false;
      if (fk === 'date_month' && !mo.scheduledDate.startsWith(monthPrefix)) return false;
      if (fk === 'date_year' && !mo.scheduledDate.startsWith(yearPrefix)) return false;
    }
    for (const cf of customFilters) {
      const needle = cf.value.trim().toLowerCase();
      if (!needle) continue;
      const target =
        cf.field === 'product'
          ? `${sku} ${prod}`
          : cf.field === 'client'
            ? client
            : cf.field === 'batchLot'
              ? mo.batchLotNumber
              : mo.moNumber;
      if (!target.toLowerCase().includes(needle)) return false;
    }
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      mo.moNumber.toLowerCase().includes(q) ||
      mo.batchLotNumber.toLowerCase().includes(q) ||
      prod.toLowerCase().includes(q) ||
      sku.toLowerCase().includes(q) ||
      client.toLowerCase().includes(q) ||
      sourceText.toLowerCase().includes(q)
    );
  });

  const totalPages = Math.max(1, Math.ceil(filteredMos.length / MO_PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedMos = useMemo(() => {
    const start = (safePage - 1) * MO_PAGE_SIZE;
    return filteredMos.slice(start, start + MO_PAGE_SIZE);
  }, [filteredMos, safePage]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, activeFilters, customFilters, groupBy]);

  const totalFilteredQty = useMemo(
    () => filteredMos.reduce((acc, m) => acc + Number(m.qtyToProduce || 0), 0),
    [filteredMos]
  );

  const visibleMoIds = useMemo(() => paginatedMos.map((m) => m.id), [paginatedMos]);
  const moSelection = useRowSelection<number>(visibleMoIds, [
    subMenu,
    search,
    activeFilters,
    customFilters,
    groupBy,
    safePage,
  ]);
  const allPageSelected = moSelection.isAllOnPage;
  const selectedCount = moSelection.count;
  const toggleSelectAllOnPage = moSelection.togglePage;

  useEffect(() => {
    if (moHeaderCheckboxRef.current) {
      moHeaderCheckboxRef.current.indeterminate = moSelection.isSomeOnPage;
    }
  }, [moSelection.isSomeOnPage]);

  const selectedMos = useMemo(
    () => filteredMos.filter((m) => moSelection.selectedIds.has(m.id)),
    [filteredMos, moSelection.selectedIds]
  );

  const moExportFields = useMemo<Array<ExportDialogField<ManufacturingOrder>>>(
    () => [
      { id: 'reference', label: 'Referensi', defaultSelected: true, getter: (mo) => mo.moNumber },
      { id: 'startDate', label: 'Mulai', defaultSelected: true, getter: (mo) => mo.scheduledDate || '' },
      {
        id: 'product',
        label: 'Produk',
        defaultSelected: true,
        getter: (mo) => {
          const prod = productMap.get(mo.productId);
          return prod?.sku ? `${prod.sku} • ${prod.name}` : prod?.name || '';
        },
      },
      {
        id: 'nextActivity',
        label: 'Aktivitas Berikutnya',
        defaultSelected: true,
        getter: (mo) => deriveMoNextActivity(mo, data),
      },
      {
        id: 'source',
        label: 'Sumber',
        defaultSelected: true,
        getter: (mo) => formatMoSource(mo, soMap, partnerMap, data),
      },
      {
        id: 'componentStatus',
        label: 'Status Komponen',
        defaultSelected: true,
        getter: (mo) => getMoComponentPresentation(mo.materialStatus).label,
      },
      {
        id: 'qty',
        label: 'Kuantitas',
        defaultSelected: true,
        getter: (mo) => Number(mo.qtyToProduce || 0),
      },
      {
        id: 'unit',
        label: 'Unit',
        defaultSelected: true,
        getter: (mo) => productMap.get(mo.productId)?.uom || 'Unit',
      },
      {
        id: 'status',
        label: 'Status',
        defaultSelected: true,
        getter: (mo) => getMoStatusPresentation(mo.stage).label,
      },
      {
        id: 'batchLot',
        label: 'Lot / Batch',
        getter: (mo) => mo.batchLotNumber || '',
      },
      {
        id: 'bomCode',
        label: 'Kode BoM',
        getter: (mo) => (mo.bomId ? bomMap.get(mo.bomId)?.code || '' : ''),
      },
      {
        id: 'clientName',
        label: 'Klien / Brand',
        getter: (mo) => {
          const so = mo.salesOrderId ? soMap.get(mo.salesOrderId) : undefined;
          return so ? partnerMap.get(so.clientId)?.name || '' : '';
        },
      },
    ],
    [data, productMap, soMap, partnerMap, bomMap]
  );

  const groupedMos = useMemo(() => {
    const sourceRows = groupBy ? filteredMos : paginatedMos;
    if (!groupBy) return [{ label: '', rows: sourceRows }];
    const map = new Map<string, ManufacturingOrder[]>();
    sourceRows.forEach((mo) => {
      let label = 'Lainnya';
      if (groupBy === 'product') {
        label = productMap.get(mo.productId)?.name || 'Produk';
      } else if (groupBy === 'client') {
        label = partnerMap.get(mo.clientId)?.name || 'Klien';
      } else if (groupBy === 'stage') {
        label = MO_STAGE_LABEL[mo.stage]?.label || mo.stage;
      } else if (groupBy === 'materialStatus') {
        label = MO_MATERIAL_LABEL[mo.materialStatus]?.label || mo.materialStatus;
      } else if (groupBy === 'bom') {
        label = bomMap.get(mo.bomId)?.code || 'Formula BoM';
      } else if (groupBy === 'date_year') {
        label = mo.scheduledDate.slice(0, 4);
      } else if (groupBy === 'date_month') {
        label = mo.scheduledDate.slice(0, 7);
      } else if (groupBy === 'date_day') {
        label = mo.scheduledDate;
      }
      const list = map.get(label) || [];
      list.push(mo);
      map.set(label, list);
    });
    return Array.from(map.entries()).map(([label, rows]) => ({ label, rows }));
  }, [filteredMos, paginatedMos, groupBy, data.products, data.partners, data.boms]);

  const filteredBoms = data.boms.filter((b) => {
    const fg = productMap.get(b.productId)?.name || '';
    const client = b.clientId ? partnerMap.get(b.clientId)?.name || '' : '';
    for (const fk of activeFilters) {
      if (fk === 'has_client' && !b.clientId) return false;
      if (fk === 'general' && Boolean(b.clientId)) return false;
      if (fk === 'bpom_ok' && !/terdaftar|bpom/i.test(b.bpomStatus)) return false;
      if (fk === 'capsule_tablet' && !/kapsul|tablet/i.test(b.dosageForm)) return false;
    }
    for (const cf of customFilters) {
      const needle = cf.value.trim().toLowerCase();
      if (!needle) continue;
      const target =
        cf.field === 'product'
          ? fg
          : cf.field === 'client'
            ? client
            : cf.field === 'dosageForm'
              ? b.dosageForm
              : b.code;
      if (!target.toLowerCase().includes(needle)) return false;
    }
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      b.code.toLowerCase().includes(q) ||
      fg.toLowerCase().includes(q) ||
      client.toLowerCase().includes(q)
    );
  });

  const groupedBoms = useMemo(() => {
    if (!groupBy) return [{ label: '', rows: filteredBoms }];
    const map = new Map<string, Bom[]>();
    filteredBoms.forEach((b) => {
      let label = 'Lainnya';
      if (groupBy === 'product') label = productMap.get(b.productId)?.name || 'Produk';
      else if (groupBy === 'client')
        label = b.clientId ? partnerMap.get(b.clientId)?.name || 'Klien' : 'Formula Umum';
      else if (groupBy === 'dosageForm') label = b.dosageForm || 'Lainnya';
      else if (groupBy === 'bpomStatus') label = b.bpomStatus || 'Belum Terdaftar';
      const list = map.get(label) || [];
      list.push(b);
      map.set(label, list);
    });
    return Array.from(map.entries()).map(([label, rows]) => ({ label, rows }));
  }, [filteredBoms, groupBy, data.products, data.partners]);

  const filteredProducts = data.products.filter((p) => {
    for (const fk of activeFilters) {
      if (fk === 'finished_good' && p.category !== 'finished_good') return false;
      if (fk === 'raw_material' && p.category !== 'raw_material') return false;
      if (fk === 'packaging' && p.category !== 'packaging') return false;
      if (fk === 'factory' && p.ownership !== 'factory') return false;
      if (fk === 'client_consigned' && p.ownership !== 'client_consigned') return false;
    }
    for (const cf of customFilters) {
      const needle = cf.value.trim().toLowerCase();
      if (!needle) continue;
      const target =
        cf.field === 'sku' ? p.sku : cf.field === 'uom' ? p.uom : p.name;
      if (!target.toLowerCase().includes(needle)) return false;
    }
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      p.name.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q)
    );
  });

  const groupedProducts = useMemo(() => {
    if (!groupBy) return [{ label: '', rows: filteredProducts }];
    const map = new Map<string, Product[]>();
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

  const openMoForm = (mo: ManufacturingOrder) => {
    setSelectedMoId(mo.id);
    setViewMode('form');
  };

  const subTitleMap: Record<ManufacturingSubMenu, string> = {
    operations: 'Manufacturing Orders',
    planning: 'Perencanaan Produksi (PPIC)',
    bom: 'Bills of Materials (Formula Herbal)',
    products: 'Produk & Bahan Baku',
    reporting: 'Laporan Produksi',
    config: 'Konfigurasi Produksi & Workcenter',
  };

  if (subMenu === 'products' && productFormMode !== 'list') {
    const selectedProduct =
      selectedProductId !== null ? productMap.get(selectedProductId) || null : null;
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
        onJumpToApp={onJumpToApp}
      />
    );
  }

  const showSearchBar =
    viewMode !== 'form' &&
    (subMenu === 'operations' || subMenu === 'bom' || subMenu === 'products');

  const activeColumnCount =
    3 + MO_OPTIONAL_COLUMNS.filter((c) => visibleCols[c.key]).length;
  const pageStartItem = filteredMos.length === 0 ? 0 : (safePage - 1) * MO_PAGE_SIZE + 1;
  const pageEndItem = Math.min(safePage * MO_PAGE_SIZE, filteredMos.length);

  if (subMenu === 'operations' && viewMode === 'form' && !selectedMo && isLoading) {
    return (
      <div className="min-h-[calc(100vh-48px)] w-full min-w-0 bg-transparent p-4 sm:p-6">
        <SkeletonForm fields={8} />
      </div>
    );
  }

  if (subMenu === 'operations' && viewMode === 'form' && selectedMo) {
    return (
      <div className="min-h-[calc(100vh-48px)] w-full min-w-0 bg-transparent flex flex-col relative z-10">
        <ManufacturingOrderDetailView
          data={data}
          selectedMo={selectedMo}
          busyId={busyId}
          isTradingCompany={isTradingCompany}
          isStarred={Boolean(starredMoIds[selectedMo.id])}
          todayIso={todayIso}
          productMap={productMap}
          bomMap={bomMap}
          partnerMap={partnerMap}
          soMap={soMap}
          companyMap={companyMap}
          onBackToList={() => {
            setViewMode('list');
            setSelectedMoId(null);
          }}
          onToggleStar={(moId) =>
            setStarredMoIds((prev) => ({
              ...prev,
              [moId]: !prev[moId],
            }))
          }
          onJumpToApp={onJumpToApp}
          onChangeSubMenu={onChangeSubMenu}
          onOpenPurchasePr={onOpenPurchasePr}
          onOpenInventoryReplenishment={onOpenInventoryReplenishment}
          onOpenInventoryPicking={onOpenInventoryPicking}
          onOpenSalesOrder={onOpenSalesOrder}
          onAdvanceStage={onAdvanceStage}
          onScheduleMo={onScheduleMo}
          onRecalculateMoMaterials={onRecalculateMoMaterials}
          onCreateComponentPicking={onCreateComponentPicking}
          onCheckComponentPicking={onCheckComponentPicking}
          onPickComponent={onPickComponent}
          onConfirmPickingReceipt={onConfirmPickingReceipt}
          onCancelComponentPicking={onCancelComponentPicking}
          onCancelMo={onCancelMo}
          onReportProductionOutput={onReportProductionOutput}
          onValidateMoCompletion={onValidateMoCompletion}
          onUpdateMoConsumption={onUpdateMoConsumption}
          onAddMoComponentLine={onAddMoComponentLine}
          onCreateMaterialReturn={onCreateMaterialReturn}
          onSelectMo={(moId) => {
            setSelectedMoId(moId);
            setViewMode('form');
          }}
          onUpdateDraftSo={onUpdateDraftSo}
          onConfirmSo={onConfirmSo}
          onCancelSo={onCancelSo}
          onDeliverSo={onDeliverSo}
          onUnlockSo={onUnlockSo}
          onLockSo={onLockSo}
          onCreateInvoiceForSo={onCreateInvoiceForSo}
          onCreateMaklonPoFromSo={onCreateMaklonPoFromSo}
          onCreateMoFromSo={onCreateMoFromSo}
          onOpenPurchaseOrder={onOpenPurchaseOrder}
          onCreateTradingSalesInvoiceDraft={onCreateTradingSalesInvoiceDraft}
          onCreateShiServiceInvoiceDraft={onCreateShiServiceInvoiceDraft}
          onOpenNewPartner={onOpenNewPartner}
          onOpenDelivery={onOpenDelivery}
          onCreateMoWorkorder={onCreateMoWorkorder}
          onStartMoWorkorder={onStartMoWorkorder}
          onPauseMoWorkorder={onPauseMoWorkorder}
          onDoneMoWorkorder={onDoneMoWorkorder}
          onUpdateMoQtyToProduce={onUpdateMoQtyToProduce}
          onResetMoToDraft={onResetMoToDraft}
          onSplitMo={onSplitMo}
        />
        <NewManufacturingOrderModal
          open={newMoModalOpen}
          data={data}
          productMap={productMap}
          onClose={() => setNewMoModalOpen(false)}
          onOpenNewBom={onOpenNewBom}
        />
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-48px)] w-full min-w-0 bg-transparent flex flex-col relative z-10">
      {/* Control Panel */}
      <div className="erp-sticky-controlbar w-full min-w-0 border-b border-slate-200 dark:border-slate-700 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {canCreateMo && (subMenu === 'operations' || subMenu === 'planning') && (
            <button
              type="button"
              onClick={() => setNewMoModalOpen(true)}
              style={{ backgroundColor: accentColor }}
              className="px-3.5 py-1.5 text-xs font-semibold hover:opacity-95 text-white rounded-md inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-xs transition-opacity"
            >
              <Plus className="w-3.5 h-3.5" /> Baru
            </button>
          )}
          {subMenu === 'operations' && viewMode === 'list' && selectedCount > 0 && (
            <OdooSelectionBar
              count={selectedCount}
              onClear={moSelection.clear}
              menuActions={[
                {
                  id: 'export',
                  label: 'Ekspor (XLSX / CSV)',
                  icon: <Download className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />,
                  onClick: () => setShowExportModal(true),
                },
              ]}
            />
          )}
          {canCreateMo && subMenu === 'bom' && (
            <button
              type="button"
              onClick={onOpenNewBom}
              style={{ backgroundColor: accentColor }}
              className="px-3.5 py-1.5 text-xs font-semibold hover:opacity-95 text-white rounded-md inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-xs transition-opacity"
            >
              <Plus className="w-3.5 h-3.5" /> Baru
            </button>
          )}
          {!isTradingCompany && subMenu === 'products' && (
            <button
              type="button"
              onClick={() => {
                setSelectedProductId(null);
                setProductFormMode('new');
              }}
              style={{ backgroundColor: accentColor }}
              className="px-3.5 py-1.5 text-xs font-semibold hover:opacity-95 text-white rounded-md inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-xs transition-opacity"
            >
              <Plus className="w-3.5 h-3.5" /> Baru
            </button>
          )}
          {isTradingCompany && (
            <span className="px-2.5 py-1 rounded bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-semibold inline-flex items-center gap-1.5">
              <Lock className="w-3 h-3" /> Read-Only Trading (Dikelola PT SHI)
            </span>
          )}

          <div className="flex items-center gap-1.5 text-sm min-w-0">
            <button
              type="button"
              onClick={() => {
                setViewMode('list');
                setSelectedMoId(null);
                setSelectedBomId(null);
              }}
              className={`font-semibold truncate ${
                viewMode === 'form'
                  ? 'text-[#017E84] hover:underline'
                  : 'text-slate-900 text-[15px]'
              }`}
            >
              {subTitleMap[subMenu]}
            </button>
            {viewMode === 'form' && subMenu === 'operations' && selectedMo && (
              <>
                <span className="text-slate-400">/</span>
                <span className="font-mono font-semibold text-slate-900">
                  {selectedMo.moNumber}
                </span>
              </>
            )}
            {viewMode === 'form' && subMenu === 'bom' && selectedBom && (
              <>
                <span className="text-slate-400">/</span>
                <span className="font-mono font-semibold text-slate-900">
                  {selectedBom.code}
                </span>
              </>
            )}

            {subMenu === 'operations' && viewMode !== 'form' && (
              <div ref={optionsMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setOptionsMenuOpen((prev) => !prev)}
                  aria-label="Opsi Manufacturing Orders"
                  title="Opsi Daftar Manufacturing Orders"
                  className="p-1 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors"
                >
                  <MoreVertical className="w-4 h-4" />
                </button>
                {optionsMenuOpen && (
                  <div className="absolute left-0 top-full mt-1 w-56 bg-white border border-slate-200 rounded-md shadow-xl py-1 z-40 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setOptionsMenuOpen(false);
                        setShowExportModal(true);
                      }}
                      className="w-full text-left px-3 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center gap-2"
                    >
                      <Download className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                      <span>Ekspor Data ({selectedCount > 0 ? `${selectedCount} dipilih` : `${filteredMos.length} MO`})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOptionsMenuOpen(false);
                        setActiveFilters((prev) =>
                          prev.includes('todo')
                            ? prev.filter((x) => x !== 'todo')
                            : ['todo', ...prev]
                        );
                      }}
                      className="w-full text-left px-3 py-1.5 hover:bg-slate-50 text-slate-700"
                    >
                      {activeFilters.includes('todo')
                        ? 'Tampilkan Semua (Termasuk Selesai)'
                        : 'Aktifkan Filter Todo'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOptionsMenuOpen(false);
                        setActiveFilters([]);
                        setCustomFilters([]);
                        setGroupBy('');
                        setSearch('');
                      }}
                      className="w-full text-left px-3 py-1.5 hover:bg-slate-50 text-slate-700"
                    >
                      Reset Filter &amp; Pencarian
                    </button>
                    {onChangeSubMenu && (
                      <>
                        <div className="my-1 border-t border-slate-100" />
                        <button
                          type="button"
                          onClick={() => {
                            setOptionsMenuOpen(false);
                            onChangeSubMenu('bom');
                          }}
                          className="w-full text-left px-3 py-1.5 hover:bg-slate-50 text-slate-700"
                        >
                          Buka Formula (BoM)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOptionsMenuOpen(false);
                            onChangeSubMenu('reporting');
                          }}
                          className="w-full text-left px-3 py-1.5 hover:bg-slate-50 text-slate-700"
                        >
                          Buka Laporan Produksi
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {showSearchBar && (
          <OdooSearchBar
            storageKey={`herbamaklon_mrp_${subMenu}`}
            accentColor={accentColor}
            search={search}
            onSearchChange={setSearch}
            filterChipTags={{ todo: 'T' }}
            filterSections={
              subMenu === 'operations'
                ? [
                    [
                      { key: 'todo', label: 'Todo' },
                      { key: 'starred', label: 'Favorit / Berbintang' },
                    ],
                    [
                      { key: 'draft', label: 'Draft (PPIC)' },
                      { key: 'material_check', label: 'Dikonfirmasi / Cek Bahan' },
                      { key: 'weighing_mixing', label: 'Timbang & Ekstraksi' },
                      { key: 'filling_packaging', label: 'Filling & Kemas' },
                      { key: 'qc_passed', label: 'Lolos QC' },
                      { key: 'done', label: 'Selesai' },
                      { key: 'cancelled', label: 'Dibatalkan' },
                    ],
                    [
                      { key: 'material_ready', label: 'Bahan Tersedia' },
                      { key: 'waiting_material', label: 'Kurang Bahan' },
                      { key: 'late', label: 'Terlambat' },
                    ],
                    [
                      {
                        key: 'scheduled_date',
                        label: 'Tanggal Terjadwal',
                        children: [
                          { key: 'date_today', label: 'Hari Ini' },
                          { key: 'date_7d', label: '7 Hari Terakhir' },
                          { key: 'date_month', label: 'Bulan Ini' },
                          { key: 'date_year', label: 'Tahun Ini' },
                        ],
                      },
                    ],
                  ]
                : subMenu === 'bom'
                  ? [
                      [
                        { key: 'has_client', label: 'Formula Khusus Klien' },
                        { key: 'general', label: 'Formula Umum' },
                      ],
                      [
                        { key: 'bpom_ok', label: 'Terdaftar BPOM' },
                        { key: 'capsule_tablet', label: 'Kapsul / Tablet' },
                      ],
                    ]
                  : [
                      [
                        { key: 'finished_good', label: 'Produk Jadi' },
                        { key: 'raw_material', label: 'Bahan Baku Herbal' },
                        { key: 'packaging', label: 'Kemasan & Botol' },
                      ],
                      [
                        { key: 'factory', label: 'Milik Pabrik' },
                        { key: 'client_consigned', label: 'Titipan Klien' },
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
              subMenu === 'operations'
                ? [
                    { key: 'moNumber', label: 'Referensi MO' },
                    { key: 'product', label: 'Produk Jadi' },
                    { key: 'client', label: 'Klien Maklon' },
                    { key: 'batchLot', label: 'Nomor Lot Batch' },
                  ]
                : subMenu === 'bom'
                  ? [
                      { key: 'code', label: 'Kode BoM' },
                      { key: 'product', label: 'Produk Jadi' },
                      { key: 'client', label: 'Klien Pemilik' },
                      { key: 'dosageForm', label: 'Bentuk Sediaan' },
                    ]
                  : [
                      { key: 'name', label: 'Nama Produk / Bahan' },
                      { key: 'sku', label: 'SKU' },
                      { key: 'uom', label: 'Satuan' },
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
              subMenu === 'operations'
                ? [
                    { key: 'product', label: 'Produk' },
                    { key: 'client', label: 'Klien Maklon' },
                    { key: 'stage', label: 'Tahap Produksi' },
                    { key: 'materialStatus', label: 'Kesiapan Bahan' },
                    {
                      key: 'scheduled_grp',
                      label: 'Tanggal Terjadwal',
                      children: [
                        { key: 'date_year', label: 'Tahun' },
                        { key: 'date_month', label: 'Bulan' },
                        { key: 'date_day', label: 'Hari' },
                      ],
                    },
                    { key: 'bom', label: 'Formula BoM', section: 'custom' },
                  ]
                : subMenu === 'bom'
                  ? [
                      { key: 'product', label: 'Produk Jadi' },
                      { key: 'client', label: 'Klien Pemilik' },
                      { key: 'dosageForm', label: 'Bentuk Sediaan' },
                      { key: 'bpomStatus', label: 'Status BPOM' },
                    ]
                  : [
                      { key: 'category', label: 'Kategori' },
                      { key: 'ownership', label: 'Kepemilikan Stok' },
                      { key: 'uom', label: 'Satuan' },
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

        <div className="flex items-center gap-2.5 shrink-0">
          {viewMode === 'form' && (
            <button
              type="button"
              onClick={() => {
                setViewMode('list');
                setSelectedMoId(null);
                setSelectedBomId(null);
              }}
              className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-md inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Kembali ke Daftar</span>
            </button>
          )}

          {subMenu === 'operations' && viewMode !== 'form' && (
            <div
              role="group"
              aria-label="Mode tampilan Manufacturing Orders"
              className="inline-flex items-center border border-slate-200 rounded-md overflow-hidden bg-white"
            >
              {(
                [
                  { key: 'list', icon: List, title: 'Tampilan Daftar' },
                  { key: 'kanban', icon: Columns3, title: 'Tampilan Kanban' },
                  { key: 'calendar', icon: CalendarIcon, title: 'Tampilan Kalender' },
                  { key: 'pivot', icon: Table2, title: 'Tampilan Pivot' },
                  { key: 'graph', icon: TrendingUp, title: 'Tampilan Grafik' },
                  { key: 'activity', icon: Clock, title: 'Tampilan Aktivitas' },
                ] as const
              ).map((item, idx) => {
                const Icon = item.icon;
                const active = viewMode === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    title={item.title}
                    aria-label={item.title}
                    onClick={() => setViewMode(item.key)}
                    style={
                      active
                        ? { backgroundColor: `${accentColor}1A`, color: accentColor }
                        : undefined
                    }
                    className={`p-1.5 transition-colors ${
                      idx > 0 ? 'border-l border-slate-200' : ''
                    } ${
                      active
                        ? 'font-semibold'
                        : 'bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-800'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Body */}
      <div className="p-4 sm:p-6 flex-1 w-full min-w-0 flex flex-col">
        {subMenu === 'operations' && (
          <>
            {viewMode === 'list' && (
              <div className="flex-1 flex flex-col justify-between gap-4 w-full min-w-0">
                <div className="w-full bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden shadow-xs">
                  <div className="erp-table-scroll max-h-[calc(100vh-195px)]">
                    <table className="w-full text-left border-collapse">
                      <thead className="erp-sticky-thead">
                        <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                          <th className="py-2.5 pl-4 pr-2 w-9">
                            <input
                              ref={moHeaderCheckboxRef}
                              type="checkbox"
                              aria-label="Pilih semua Manufacturing Order di halaman ini"
                              checked={allPageSelected}
                              onChange={toggleSelectAllOnPage}
                              className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 accent-[#017E84] cursor-pointer"
                            />
                          </th>
                          <th className="py-2.5 px-2 w-8" title="Favorit" />
                          <th className="py-2.5 px-3 whitespace-nowrap">Referensi</th>
                          {visibleCols.start && (
                            <th className="py-2.5 px-3 whitespace-nowrap">Mulai</th>
                          )}
                          {visibleCols.product && (
                            <th className="py-2.5 px-3 whitespace-nowrap">Produk</th>
                          )}
                          {visibleCols.nextActivity && (
                            <th className="py-2.5 px-3 whitespace-nowrap">Aktivitas Berikutnya</th>
                          )}
                          {visibleCols.source && (
                            <th className="py-2.5 px-3 whitespace-nowrap">Sumber</th>
                          )}
                          {visibleCols.batchLot && (
                            <th className="py-2.5 px-3 whitespace-nowrap">Lot / Batch</th>
                          )}
                          {visibleCols.bomCode && (
                            <th className="py-2.5 px-3 whitespace-nowrap">Formula BoM</th>
                          )}
                          {visibleCols.clientName && (
                            <th className="py-2.5 px-3 whitespace-nowrap">Klien Maklon</th>
                          )}
                          {visibleCols.componentStatus && (
                            <th className="py-2.5 px-3 whitespace-nowrap">Status Komponen</th>
                          )}
                          {visibleCols.qty && (
                            <th className="py-2.5 px-3 text-right whitespace-nowrap">Kuantitas</th>
                          )}
                          {visibleCols.unit && (
                            <th className="py-2.5 px-3 whitespace-nowrap">Unit</th>
                          )}
                          {visibleCols.status && (
                            <th className="py-2.5 px-3 whitespace-nowrap">Status</th>
                          )}
                          <th ref={colMenuRef} className="py-2.5 pl-2 pr-4 w-10 text-right relative">
                            <button
                              type="button"
                              onClick={() => setColMenuOpen((prev) => !prev)}
                              title="Atur kolom tabel"
                              aria-label="Atur kolom tabel"
                              className={`p-1 rounded transition-colors ${
                                colMenuOpen
                                  ? 'bg-slate-200 text-[#2E7D32]'
                                  : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
                              }`}
                            >
                              <Settings className="w-3.5 h-3.5" />
                            </button>

                            {colMenuOpen && (
                              <div className="absolute right-3 top-full mt-1 w-60 bg-white border border-slate-200 rounded-md shadow-xl py-2 z-50 text-left font-normal">
                                <div className="px-3 pb-1.5 mb-1 border-b border-slate-100 text-[11px] font-semibold text-slate-700">
                                  Kolom Tabel Ditampilkan
                                </div>
                                <div className="max-h-72 overflow-y-auto px-2 space-y-0.5">
                                  {MO_OPTIONAL_COLUMNS.map((col) => (
                                    <label
                                      key={col.key}
                                      className="flex items-center gap-2 px-2 py-1 rounded hover:bg-slate-50 cursor-pointer text-xs text-slate-700 select-none"
                                    >
                                      <input
                                        type="checkbox"
                                        checked={Boolean(visibleCols[col.key])}
                                        onChange={() =>
                                          setVisibleCols((prev) => ({
                                            ...prev,
                                            [col.key]: !prev[col.key],
                                          }))
                                        }
                                        className="w-3.5 h-3.5 rounded accent-[#2E7D32]"
                                      />
                                      <span>{col.label}</span>
                                    </label>
                                  ))}
                                </div>
                                <div className="mt-1.5 pt-1.5 border-t border-slate-100 px-3">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const reset: Record<MoColumnKey, boolean> = {
                                        start: true,
                                        product: true,
                                        nextActivity: true,
                                        source: true,
                                        batchLot: false,
                                        bomCode: false,
                                        clientName: false,
                                        componentStatus: true,
                                        qty: true,
                                        unit: true,
                                        status: true,
                                      };
                                      setVisibleCols(reset);
                                    }}
                                    className="text-[11px] font-medium text-[#017E84] hover:underline"
                                  >
                                    Reset Kolom Default
                                  </button>
                                </div>
                              </div>
                            )}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {isLoading ? (
                          <SkeletonTable bodyOnly rows={6} cols={activeColumnCount} />
                        ) : filteredMos.length === 0 ? (
                          <tr>
                            <td colSpan={activeColumnCount} className="py-12 px-6 text-center">
                              <div className="max-w-md mx-auto space-y-3">
                                <div className="text-sm font-semibold text-slate-800">
                                  Tidak ada Manufacturing Order ditemukan
                                </div>
                                <p className="text-xs text-slate-500">
                                  {activeFilters.includes('todo')
                                    ? 'Filter "Todo" aktif dan menyembunyikan order yang sudah selesai atau dibatalkan.'
                                    : 'Sesuaikan kata kunci pencarian atau buat Manufacturing Order baru.'}
                                </p>
                                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                                  {(activeFilters.length > 0 ||
                                    customFilters.length > 0 ||
                                    search.trim() ||
                                    groupBy) && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setActiveFilters([]);
                                        setCustomFilters([]);
                                        setGroupBy('');
                                        setSearch('');
                                      }}
                                      className="px-3.5 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-md"
                                    >
                                      Tampilkan Semua Order
                                    </button>
                                  )}
                                  {canCreateMo && (
                                    <button
                                      type="button"
                                      onClick={() => setNewMoModalOpen(true)}
                                      style={{ backgroundColor: accentColor }}
                                      className="px-3.5 py-1.5 text-xs font-semibold hover:opacity-95 text-white rounded-md inline-flex items-center gap-1.5 transition-opacity"
                                    >
                                      <Plus className="w-3.5 h-3.5" />
                                      <span>Buat Manufacturing Order</span>
                                    </button>
                                  )}
                                </div>
                              </div>
                            </td>
                          </tr>
                        ) : (
                          groupedMos.map((grp) => {
                            const isCollapsed = Boolean(collapsedGroups[grp.label]);
                            return (
                              <Fragment key={grp.label || 'all'}>
                                {groupBy && (
                                  <tr className="bg-slate-50/90 border-b border-slate-200 font-semibold text-slate-800">
                                    <td colSpan={activeColumnCount} className="py-2 px-4">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setCollapsedGroups((prev) => ({
                                            ...prev,
                                            [grp.label]: !prev[grp.label],
                                          }))
                                        }
                                        className="flex items-center gap-2 hover:text-[#2E7D32]"
                                      >
                                        <ChevronDown
                                          className={`w-3.5 h-3.5 transition-transform ${
                                            isCollapsed ? '-rotate-90' : ''
                                          }`}
                                        />
                                        <span>
                                          {grp.label} ({grp.rows.length})
                                        </span>
                                      </button>
                                    </td>
                                  </tr>
                                )}
                                {!isCollapsed &&
                                  grp.rows.map((mo) => {
                                    const prod = productMap.get(mo.productId);
                                    const client = partnerMap.get(mo.clientId);
                                    const bom = bomMap.get(mo.bomId);
                                    const comp = getMoComponentPresentation(mo.materialStatus);
                                    const st = getMoStatusPresentation(mo.stage);
                                    const isOverdue =
                                      mo.stage !== 'done' &&
                                      mo.stage !== 'cancelled' &&
                                      Boolean(mo.scheduledDate) &&
                                      mo.scheduledDate < todayIso;
                                    const isStarred = Boolean(starredMoIds[mo.id]);
                                    const isChecked = moSelection.isSelected(mo.id);

                                    return (
                                      <tr
                                        key={mo.id}
                                        onClick={() => openMoForm(mo)}
                                        className={`group cursor-pointer transition-colors ${
                                          isChecked
                                            ? SELECTED_ROW_CLASS
                                            : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/70'
                                        }`}
                                      >
                                        <td
                                          className={`py-2.5 pl-4 pr-2 w-9 sticky left-0 z-10 ${
                                            isChecked
                                              ? SELECTED_STICKY_CELL_CLASS
                                              : 'bg-white dark:bg-slate-900/95'
                                          }`}
                                          onClick={(e) => e.stopPropagation()}
                                        >
                                          <input
                                            type="checkbox"
                                            aria-label={`Pilih ${mo.moNumber}`}
                                            checked={isChecked}
                                            onChange={() => moSelection.toggle(mo.id)}
                                            className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 accent-[#017E84] cursor-pointer"
                                          />
                                        </td>
                                        <td
                                          className="py-2.5 px-2 w-8"
                                          onClick={(e) => e.stopPropagation()}
                                        >
                                          <button
                                            type="button"
                                            aria-label={
                                              isStarred
                                                ? `Hapus ${mo.moNumber} dari favorit`
                                                : `Tandai ${mo.moNumber} sebagai favorit`
                                            }
                                            onClick={() =>
                                              setStarredMoIds((prev) => ({
                                                ...prev,
                                                [mo.id]: !prev[mo.id],
                                              }))
                                            }
                                            className={`transition-colors ${
                                              isStarred
                                                ? 'text-amber-500'
                                                : 'text-slate-300 hover:text-amber-400'
                                            }`}
                                          >
                                            <Star
                                              className={`w-3.5 h-3.5 ${
                                                isStarred ? 'fill-amber-400' : ''
                                              }`}
                                            />
                                          </button>
                                        </td>
                                        <td className="py-2.5 px-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                                          <div className="inline-flex items-center gap-1.5">
                                            <span>{mo.moNumber}</span>
                                            {mo.parentMoId && (
                                              <span
                                                title={`Backorder dari MO #${mo.parentMoId}`}
                                                className="px-1.5 py-0.5 rounded bg-sky-50 border border-sky-200 text-sky-700 font-sans text-[10px] font-semibold"
                                              >
                                                Backorder
                                              </span>
                                            )}
                                          </div>
                                        </td>
                                        {visibleCols.start && (
                                          <td
                                            title={formatDate(mo.scheduledDate)}
                                            className={`py-2.5 px-3 whitespace-nowrap ${
                                              isOverdue
                                                ? 'text-red-600 dark:text-rose-400 font-medium'
                                                : 'text-slate-600 dark:text-slate-300'
                                            }`}
                                          >
                                            {formatRelativeScheduleLabel(mo.scheduledDate, todayIso)}
                                          </td>
                                        )}
                                        {visibleCols.product && (
                                          <td className="py-2.5 px-3 font-medium text-slate-900 max-w-[260px] truncate">
                                            {prod?.sku ? `${prod.sku} • ` : ''}
                                            {prod?.name || `Produk #${mo.productId}`}
                                          </td>
                                        )}
                                        {visibleCols.nextActivity && (
                                          <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                                            {deriveMoNextActivity(mo, data)}
                                          </td>
                                        )}
                                        {visibleCols.source && (
                                          <td className="py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap">
                                            {formatMoSource(mo, soMap, partnerMap, data)}
                                          </td>
                                        )}
                                        {visibleCols.batchLot && (
                                          <td className="py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap">
                                            {mo.batchLotNumber}
                                          </td>
                                        )}
                                        {visibleCols.bomCode && (
                                          <td className="py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap">
                                            {bom?.code || '-'}
                                          </td>
                                        )}
                                        {visibleCols.clientName && (
                                          <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                                            {client?.name || '-'}
                                          </td>
                                        )}
                                        {visibleCols.componentStatus && (
                                          <td className="py-2.5 px-3 whitespace-nowrap">
                                            <span
                                              className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium ${comp.badgeClass}`}
                                            >
                                              {comp.label}
                                            </span>
                                          </td>
                                        )}
                                        {visibleCols.qty && (
                                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                                            {formatQty(mo.qtyToProduce)}
                                          </td>
                                        )}
                                        {visibleCols.unit && (
                                          <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                                            {prod?.uom || 'Unit'}
                                          </td>
                                        )}
                                        {visibleCols.status && (
                                          <td className="py-2.5 px-3 whitespace-nowrap">
                                            <span
                                              className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold ${st.badgeClass}`}
                                            >
                                              {st.label}
                                            </span>
                                          </td>
                                        )}
                                        <td className="py-2.5 pl-2 pr-4 w-10" />
                                      </tr>
                                    );
                                  })}
                              </Fragment>
                            );
                          })
                        )}
                      </tbody>
                      {filteredMos.length > 0 && (
                        <tfoot>
                          <tr className="bg-slate-50/70 border-t border-slate-200 text-xs font-semibold text-slate-800">
                            <td className="py-2.5 pl-4 pr-2" />
                            <td className="py-2.5 px-2" />
                            <td className="py-2.5 px-3">Total</td>
                            {visibleCols.start && <td className="py-2.5 px-3" />}
                            {visibleCols.product && <td className="py-2.5 px-3" />}
                            {visibleCols.nextActivity && <td className="py-2.5 px-3" />}
                            {visibleCols.source && <td className="py-2.5 px-3" />}
                            {visibleCols.batchLot && <td className="py-2.5 px-3" />}
                            {visibleCols.bomCode && <td className="py-2.5 px-3" />}
                            {visibleCols.clientName && <td className="py-2.5 px-3" />}
                            {visibleCols.componentStatus && <td className="py-2.5 px-3" />}
                            {visibleCols.qty && (
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900">
                                {formatQty(totalFilteredQty)}
                              </td>
                            )}
                            {visibleCols.unit && <td className="py-2.5 px-3" />}
                            {visibleCols.status && <td className="py-2.5 px-3" />}
                            <td className="py-2.5 pl-2 pr-4" />
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </div>
                </div>

                {/* Pagination & Summary Footer */}
                <div className="w-full flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200/80 text-xs text-slate-600">
                  <div className="flex flex-wrap items-center gap-3">
                    <span>
                      Menampilkan{' '}
                      <span className="font-mono font-semibold text-slate-900">
                        {pageStartItem}-{pageEndItem}
                      </span>{' '}
                      dari{' '}
                      <span className="font-mono font-semibold text-slate-900">
                        {filteredMos.length}
                      </span>{' '}
                      Manufacturing Orders
                    </span>
                    {selectedCount > 0 && (
                      <button
                        type="button"
                        onClick={moSelection.clear}
                        className="px-2 py-0.5 rounded border border-[#017E84]/60 bg-[#E6F4F5] text-[#017E84] dark:border-teal-400/50 dark:bg-teal-950/60 dark:text-teal-200 font-medium hover:bg-[#d5ecee] dark:hover:bg-teal-900/70"
                      >
                        {selectedCount} dipilih · Batal pilih
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={safePage <= 1 || Boolean(groupBy)}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      className="px-3 py-1 rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      Prev
                    </button>
                    {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => (
                      <button
                        key={pageNum}
                        type="button"
                        disabled={Boolean(groupBy)}
                        onClick={() => setCurrentPage(pageNum)}
                        className={`min-w-[30px] px-2 py-1 rounded border font-mono text-xs transition-colors ${
                          safePage === pageNum
                            ? 'bg-slate-100 border-slate-300 text-slate-900 font-semibold'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {pageNum}
                      </button>
                    ))}
                    <button
                      type="button"
                      disabled={safePage >= totalPages || Boolean(groupBy)}
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      className="px-3 py-1 rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      Next
                    </button>
                  </div>
                </div>
              </div>
            )}

            {viewMode === 'kanban' && (
              isLoading ? (
                <SkeletonCards count={6} columnsClassName="grid-cols-1 md:grid-cols-3 xl:grid-cols-6" />
              ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-6 gap-3 w-full">
                {MO_STAGES.map((col) => {
                  const items = filteredMos.filter((m) => m.stage === col.key);
                  return (
                    <div key={col.key} className="bg-slate-100/80 border border-slate-200 rounded-lg p-2.5 space-y-2">
                      <div className="flex items-center justify-between px-1">
                        <span className="text-[11px] font-semibold text-slate-800 truncate">
                          {col.label}
                        </span>
                        <span className="text-[11px] font-mono text-slate-500">
                          {items.length}
                        </span>
                      </div>
                      {items.map((mo) => {
                        const prod = productMap.get(mo.productId);
                        const comp = getMoComponentPresentation(mo.materialStatus);
                        return (
                          <button
                            key={mo.id}
                            type="button"
                            onClick={() => openMoForm(mo)}
                            className="w-full text-left bg-white border border-slate-200 hover:border-[#2E7D32] rounded-md p-3 transition-colors space-y-1.5"
                          >
                            <div className="text-xs font-mono font-semibold text-slate-900">
                              {mo.moNumber}
                            </div>
                            <div className="text-xs font-medium text-slate-800 truncate">
                              {prod?.sku ? `${prod.sku} • ` : ''}
                              {prod?.name}
                            </div>
                            <div className="text-[11px] font-mono text-slate-500">
                              {formatQty(mo.qtyToProduce)} {prod?.uom} ·{' '}
                              {formatRelativeScheduleLabel(mo.scheduledDate, todayIso)}
                            </div>
                            <div>
                              <span
                                className={`inline-flex px-1.5 py-0.5 rounded text-[10px] font-medium ${comp.badgeClass}`}
                              >
                                {comp.label}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
              )
            )}

            {viewMode === 'calendar' && (
              <ManufacturingCalendarView
                mos={filteredMos}
                productMap={productMap}
                partnerMap={partnerMap}
                soMap={soMap}
                data={data}
                todayIso={todayIso}
                isLoading={isLoading}
                onOpenMo={openMoForm}
              />
            )}

            {viewMode === 'pivot' && (
              <ManufacturingPivotView mos={filteredMos} productMap={productMap} />
            )}

            {viewMode === 'graph' && (
              <ManufacturingGraphView mos={filteredMos} productMap={productMap} isLoading={isLoading} />
            )}

            {viewMode === 'activity' && (
              <ManufacturingActivityView
                mos={filteredMos}
                productMap={productMap}
                partnerMap={partnerMap}
                soMap={soMap}
                data={data}
                todayIso={todayIso}
                isLoading={isLoading}
                onOpenMo={openMoForm}
              />
            )}

          </>
        )}

        {subMenu === 'bom' && (
          <>
            {viewMode === 'list' && (
              <div className="space-y-3">
                {!isTradingCompany && onBulkReplaceBomComponent && (
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setBulkFromId(data.products[0]?.id || 0);
                        setBulkToId(data.products[1]?.id || data.products[0]?.id || 0);
                        setBulkRatio('1');
                        setBulkReason('');
                        setBulkBomIds([]);
                        setBulkOpen((v) => !v);
                      }}
                      className="px-3.5 py-1.5 text-xs font-semibold border border-[#017E84] text-[#017E84] bg-white hover:bg-[#017E84]/5 rounded"
                    >
                      {bulkOpen ? 'Tutup Ganti Komponen Massal' : 'Ganti Komponen Massal'}
                    </button>
                  </div>
                )}

                {bulkOpen && onBulkReplaceBomComponent && (
                  <div className="bg-white border border-[#017E84]/40 rounded p-4 space-y-3 text-xs shadow-xs">
                    <div className="font-semibold text-slate-900">
                      Ganti Komponen Massal (Lintas Banyak BoM)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Komponen Lama
                        </label>
                        <select
                          value={bulkFromId}
                          onChange={(e) => setBulkFromId(Number(e.target.value))}
                          className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white"
                        >
                          {data.products.map((p) => (
                            <option key={p.id} value={p.id}>
                              [{p.sku}] {p.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Komponen Pengganti
                        </label>
                        <select
                          value={bulkToId}
                          onChange={(e) => setBulkToId(Number(e.target.value))}
                          className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white"
                        >
                          {data.products.map((p) => (
                            <option key={p.id} value={p.id}>
                              [{p.sku}] {p.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Rasio Qty
                        </label>
                        <input
                          type="number"
                          min="0.001"
                          step="0.001"
                          value={bulkRatio}
                          onChange={(e) => setBulkRatio(e.target.value)}
                          className="w-full px-2 py-1.5 border border-slate-300 rounded font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Alasan Perubahan
                        </label>
                        <input
                          type="text"
                          value={bulkReason}
                          onChange={(e) => setBulkReason(e.target.value)}
                          placeholder="Mis. ganti supplier bahan baku"
                          className="w-full px-2 py-1.5 border border-slate-300 rounded"
                        />
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] text-slate-500">
                        {bulkBomIds.length > 0
                          ? `Dibatasi ke ${bulkBomIds.length} BoM terpilih.`
                          : 'Berlaku untuk seluruh BoM aktif yang memakai komponen lama.'}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setBulkOpen(false)}
                          className="px-3 py-1.5 border border-slate-300 rounded bg-white hover:bg-slate-50"
                        >
                          Batal
                        </button>
                        <button
                          type="button"
                          disabled={
                            busyId === 'bom-bulk-replace' ||
                            !bulkFromId ||
                            !bulkToId ||
                            bulkFromId === bulkToId
                          }
                          onClick={async () => {
                            await onBulkReplaceBomComponent({
                              fromComponentId: bulkFromId,
                              toComponentId: bulkToId,
                              bomIds: bulkBomIds.length > 0 ? bulkBomIds : undefined,
                              ratioMultiplier: Number(bulkRatio) || 1,
                              reason: bulkReason.trim() || undefined,
                            });
                            setBulkOpen(false);
                          }}
                          className="px-3.5 py-1.5 bg-[#017E84] text-white font-semibold rounded hover:bg-[#01666b] disabled:opacity-60"
                        >
                          {busyId === 'bom-bulk-replace'
                            ? 'Memproses...'
                            : 'Jalankan Ganti Massal'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                <div className="bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 rounded overflow-hidden">
                <div className="erp-table-scroll max-h-[calc(100vh-205px)]">
                  <table className="w-full text-left border-collapse">
                    <thead className="erp-sticky-thead">
                      <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                        <th className="py-2.5 px-4">Kode BoM</th>
                        <th className="py-2.5 px-4">Tipe</th>
                        <th className="py-2.5 px-4">Versi &amp; Status</th>
                        <th className="py-2.5 px-4">Produk Jadi</th>
                        <th className="py-2.5 px-4">Klien</th>
                        <th className="py-2.5 px-4">Sediaan</th>
                        <th className="py-2.5 px-4">Status BPOM</th>
                        <th className="py-2.5 px-4 text-right">Basis Batch</th>
                        <th className="py-2.5 px-4 text-right">Jasa Maklon / Unit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {isLoading ? (
                        <SkeletonTable bodyOnly rows={6} cols={9} />
                      ) : groupedBoms.map((grp) => (
                        <Fragment key={grp.label || 'all'}>
                          {groupBy && (
                            <tr className="bg-slate-50/90 font-semibold text-slate-800">
                              <td colSpan={8} className="py-2 px-4">
                                {grp.label} ({grp.rows.length})
                              </td>
                            </tr>
                          )}
                          {grp.rows.map((b) => {
                            const fg = productMap.get(b.productId);
                            const client = b.clientId ? partnerMap.get(b.clientId) : null;
                            const isActiveVer = b.isActive !== false && b.versionStatus !== 'archived';
                            return (
                              <tr
                                key={b.id}
                                onClick={() => {
                                  setSelectedBomId(b.id);
                                  setViewMode('form');
                                }}
                                className="hover:bg-[#714B67]/5 cursor-pointer transition-colors"
                              >
                                <td className="py-2.5 px-4 font-mono font-semibold text-[#017E84]">
                                  {b.code}
                                </td>
                                <td className="py-2.5 px-4">
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border capitalize ${
                                      b.bomType === 'kit'
                                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                                        : b.bomType === 'subcontract'
                                          ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                                          : 'bg-slate-50 text-slate-700 border-slate-200'
                                    }`}
                                  >
                                    {b.bomType || 'manufacture'}
                                  </span>
                                </td>
                                <td className="py-2.5 px-4">
                                  <span className="font-mono font-semibold text-slate-800">
                                    {b.version || 'v1.0'}
                                  </span>{' '}
                                  <span
                                    className={`ml-1 px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                      isActiveVer
                                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                        : 'bg-slate-100 text-slate-500 border border-slate-200'
                                    }`}
                                  >
                                    {isActiveVer ? 'Aktif' : b.versionStatus || 'Arsip'}
                                  </span>
                                </td>
                                <td className="py-2.5 px-4 font-medium text-slate-900">
                                  {fg?.name}
                                </td>
                                <td className="py-2.5 px-4 text-slate-700">
                                  {client?.name || 'Formula Umum'}
                                </td>
                                <td className="py-2.5 px-4 text-slate-600">{b.dosageForm}</td>
                                <td className="py-2.5 px-4 text-slate-700">{b.bpomStatus}</td>
                                <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                                  {formatQty(b.batchSize)} {fg?.uom}
                                </td>
                                <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium">
                                  {formatIDR(b.maklonFeePerUnit)}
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

            {viewMode === 'form' && selectedBom && (
              <div className="w-full min-w-0 space-y-3">
                {!isTradingCompany && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {onCreateBomVersion && (
                        <button
                          type="button"
                          onClick={() => setBomVerOpen((p) => !p)}
                          className="px-3.5 py-1.5 text-xs font-semibold bg-[#017E84] text-white rounded hover:bg-[#01666b]"
                        >
                          {bomVerOpen ? 'Tutup Form Versi Baru' : '+ Buat Versi Baru BoM'}
                        </button>
                      )}
                      {onActivateBomVersion && selectedBom.isActive === false && (
                        <button
                          type="button"
                          disabled={busyId === `bom-act-${selectedBom.id}`}
                          onClick={() => onActivateBomVersion(selectedBom.id)}
                          style={{ backgroundColor: accentColor }}
                          className="px-3.5 py-1.5 text-xs font-semibold text-white rounded hover:opacity-95 disabled:opacity-60 transition-opacity"
                        >
                          {busyId === `bom-act-${selectedBom.id}`
                            ? 'Mengaktifkan...'
                            : 'Aktifkan Versi Ini'}
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {bomVerOpen && onCreateBomVersion && (
                  <div className="bg-white border border-[#017E84]/40 rounded p-4 space-y-3 text-xs">
                    <div className="font-semibold text-slate-900">
                      Buat Versi Baru dari {selectedBom.code} ({selectedBom.version || 'v1.0'})
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-[11px] text-slate-600 mb-1">
                          Nomor Versi (Opsional)
                        </label>
                        <input
                          type="text"
                          placeholder="Auto (mis. v2.0)"
                          value={bomVerName}
                          onChange={(e) => setBomVerName(e.target.value)}
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-600 mb-1">Basis Batch</label>
                        <input
                          type="number"
                          min={1}
                          value={bomVerBatchSize}
                          onChange={(e) => setBomVerBatchSize(Number(e.target.value))}
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono text-right"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-600 mb-1">
                          Jasa Maklon / Unit
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={bomVerFee}
                          onChange={(e) => setBomVerFee(Number(e.target.value))}
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono text-right"
                        />
                      </div>
                      <div className="flex items-end pb-1">
                        <label className="inline-flex items-center gap-2 text-slate-700 font-medium">
                          <input
                            type="checkbox"
                            checked={bomVerActivate}
                            onChange={(e) => setBomVerActivate(e.target.checked)}
                            className="w-4 h-4 accent-[#2E7D32]"
                          />
                          Langsung Aktifkan Versi Ini
                        </label>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <input
                        type="text"
                        placeholder="Catatan perubahan formula..."
                        value={bomVerNotes}
                        onChange={(e) => setBomVerNotes(e.target.value)}
                        className="flex-1 min-w-[220px] px-3 py-1.5 border border-slate-300 rounded"
                      />
                      <button
                        type="button"
                        disabled={busyId === `bom-ver-${selectedBom.id}`}
                        onClick={async () => {
                          await onCreateBomVersion(selectedBom.id, {
                            version: bomVerName.trim() || undefined,
                            batchSize: bomVerBatchSize,
                            maklonFeePerUnit: bomVerFee,
                            activate: bomVerActivate,
                            notes: bomVerNotes.trim() || undefined,
                          });
                          setBomVerOpen(false);
                        }}
                        className="px-4 py-1.5 bg-[#017E84] text-white font-semibold rounded hover:bg-[#01666b] disabled:opacity-60"
                      >
                        {busyId === `bom-ver-${selectedBom.id}`
                          ? 'Menyimpan...'
                          : 'Simpan Versi Baru'}
                      </button>
                    </div>
                  </div>
                )}

                <div className="bg-white border border-slate-300 rounded shadow-xs p-6 sm:p-8">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs text-slate-500 font-medium">Bill of Materials</div>
                      <h2 className="text-2xl font-bold font-mono text-slate-900 mt-0.5">
                        {selectedBom.code} — {productMap.get(selectedBom.productId)?.name}
                      </h2>
                    </div>
                    <span
                      className={`px-3 py-1 rounded text-xs font-semibold border ${
                        selectedBom.isActive !== false
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-slate-100 border-slate-200 text-slate-600'
                      }`}
                    >
                      {selectedBom.version || 'v1.0'} ·{' '}
                      {selectedBom.isActive !== false ? 'Versi Aktif' : selectedBom.versionStatus || 'Arsip'}
                    </span>
                  </div>
                  <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-3 text-xs">
                    <div className="grid grid-cols-3 border-b border-slate-100 pb-2">
                      <span className="font-semibold text-slate-700">Produk</span>
                      <span className="col-span-2 text-[#017E84] font-medium">
                        {productMap.get(selectedBom.productId)?.name}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 border-b border-slate-100 pb-2">
                      <span className="font-semibold text-slate-700">Basis Batch</span>
                      <span className="col-span-2 font-mono tabular-nums">
                        {formatQty(selectedBom.batchSize)}{' '}
                        {productMap.get(selectedBom.productId)?.uom}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 border-b border-slate-100 pb-2">
                      <span className="font-semibold text-slate-700">Klien Pemilik</span>
                      <span className="col-span-2">
                        {selectedBom.clientId
                          ? partnerMap.get(selectedBom.clientId)?.name
                          : 'Formula Umum'}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 border-b border-slate-100 pb-2">
                      <span className="font-semibold text-slate-700">Sediaan &amp; BPOM</span>
                      <span className="col-span-2">
                        {selectedBom.dosageForm} · {selectedBom.bpomStatus}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 border-b border-slate-100 pb-2 items-center">
                      <span className="font-semibold text-slate-700">Kontrol Konsumsi</span>
                      <div className="col-span-2 flex items-center gap-2">
                        {onUpdateBomConsumption ? (
                          <select
                            aria-label="Kebijakan konsumsi bahan BoM"
                            value={
                              selectedBom.consumption === 'warning' ||
                              selectedBom.consumption === 'strict'
                                ? selectedBom.consumption
                                : 'flexible'
                            }
                            disabled={busyId === `bom-cons-${selectedBom.id}`}
                            onChange={(e) =>
                              onUpdateBomConsumption(
                                selectedBom.id,
                                e.target.value as 'flexible' | 'warning' | 'strict'
                              )
                            }
                            className="px-2 py-1 border border-slate-300 rounded bg-white text-xs font-medium text-slate-800 disabled:opacity-60"
                          >
                            <option value="flexible">Flexible (Lanjut)</option>
                            <option value="warning">Warning (Dialog Konfirmasi)</option>
                            <option value="strict">Strict (Blokir non-Manager)</option>
                          </select>
                        ) : (
                          <span className="px-2 py-0.5 rounded border border-slate-200 bg-slate-50 font-medium capitalize">
                            {selectedBom.consumption || 'flexible'}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-3 border-b border-slate-100 pb-2 items-center">
                      <span className="font-semibold text-slate-700">Tipe BoM</span>
                      <div className="col-span-2 flex flex-wrap items-center gap-2">
                        {onUpdateBomType && !isTradingCompany ? (
                          <>
                            <select
                              aria-label="Tipe BoM"
                              value={
                                selectedBom.bomType === 'kit' ||
                                selectedBom.bomType === 'subcontract'
                                  ? selectedBom.bomType
                                  : 'manufacture'
                              }
                              disabled={busyId === `bom-type-${selectedBom.id}`}
                              onChange={(e) =>
                                onUpdateBomType(selectedBom.id, {
                                  bomType: e.target.value as 'manufacture' | 'kit' | 'subcontract',
                                  subcontractVendorId: selectedBom.subcontractVendorId ?? null,
                                })
                              }
                              className="px-2 py-1 border border-slate-300 rounded bg-white text-xs font-medium text-slate-800"
                            >
                              <option value="manufacture">Manufacture</option>
                              <option value="kit">Kit (Phantom)</option>
                              <option value="subcontract">Subcontract</option>
                            </select>
                            {selectedBom.bomType === 'subcontract' && (
                              <select
                                aria-label="Vendor Subkontrak"
                                value={selectedBom.subcontractVendorId || ''}
                                disabled={busyId === `bom-type-${selectedBom.id}`}
                                onChange={(e) =>
                                  onUpdateBomType(selectedBom.id, {
                                    bomType: 'subcontract',
                                    subcontractVendorId: e.target.value
                                      ? Number(e.target.value)
                                      : null,
                                  })
                                }
                                className="px-2 py-1 border border-slate-300 rounded bg-white text-xs text-slate-800"
                              >
                                <option value="">— Pilih Vendor —</option>
                                {data.partners.map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {p.name}
                                  </option>
                                ))}
                              </select>
                            )}
                          </>
                        ) : (
                          <span className="px-2 py-0.5 rounded border border-slate-200 bg-slate-50 font-medium capitalize">
                            {selectedBom.bomType || 'manufacture'}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {selectedBom.bomType === 'subcontract' && !isTradingCompany && (
                    <div className="mt-5 p-4 rounded border border-indigo-200 bg-indigo-50/50 space-y-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-semibold text-indigo-900">
                            Alur Subkontrak (PO Subkontrak → Resupply Komponen → Terima Produk Jadi)
                          </div>
                          <div className="text-[11px] text-indigo-700">
                            Vendor:{' '}
                            {selectedBom.subcontractVendorId
                              ? partnerMap.get(selectedBom.subcontractVendorId)?.name || '-'
                              : 'Belum dipilih'}
                          </div>
                        </div>
                        {onCreateSubcontractPo && (
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="number"
                              min="1"
                              value={subPoQty}
                              onChange={(e) => setSubPoQty(e.target.value)}
                              className="w-20 px-2 py-1 border border-indigo-200 rounded bg-white font-mono text-right"
                              placeholder="Qty"
                            />
                            <input
                              type="number"
                              min="0"
                              value={subPoCost}
                              onChange={(e) => setSubPoCost(e.target.value)}
                              className="w-28 px-2 py-1 border border-indigo-200 rounded bg-white font-mono text-right"
                              placeholder="Biaya/unit"
                            />
                            <button
                              type="button"
                              disabled={
                                busyId === `sub-po-${selectedBom.id}` ||
                                !selectedBom.subcontractVendorId
                              }
                              onClick={() =>
                                onCreateSubcontractPo(selectedBom.id, {
                                  qty: Number(subPoQty) || 1,
                                  vendorId: selectedBom.subcontractVendorId,
                                  unitCost: subPoCost ? Number(subPoCost) : undefined,
                                })
                              }
                              className="px-3 py-1.5 bg-indigo-700 text-white rounded font-semibold hover:bg-indigo-800 disabled:opacity-50"
                            >
                              {busyId === `sub-po-${selectedBom.id}`
                                ? 'Membuat...'
                                : '+ Buat PO Subkontrak'}
                            </button>
                          </div>
                        )}
                      </div>
                      {(() => {
                        const subPos = data.purchaseOrders.filter(
                          (po) =>
                            po.poScope === 'subcontract' &&
                            (String(po.notes || '').includes(`[SUBCONTRACT_BOM:${selectedBom.id}]`) ||
                              po.productId === selectedBom.productId)
                        );
                        if (subPos.length === 0) return null;
                        return (
                          <div className="space-y-1.5">
                            {subPos.map((po) => {
                              const resupplied = String(po.notes || '').includes('[RESUPPLIED:');
                              return (
                                <div
                                  key={po.id}
                                  className="flex flex-wrap items-center justify-between gap-2 bg-white border border-indigo-100 rounded px-3 py-2"
                                >
                                  <div>
                                    <span className="font-mono font-bold text-slate-900">
                                      {po.poNumber}
                                    </span>{' '}
                                    · {formatQty(po.qty)} unit ·{' '}
                                    <span className="capitalize font-medium text-indigo-800">
                                      {po.state}
                                    </span>
                                    {resupplied && (
                                      <span className="ml-2 px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px]">
                                        Resupplied
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-2">
                                    {onResupplySubcontractPo && !resupplied && po.state !== 'received' && (
                                      <button
                                        type="button"
                                        disabled={busyId === `sub-resupply-${po.id}`}
                                        onClick={() => onResupplySubcontractPo(po.id)}
                                        className="px-2.5 py-1 border border-amber-300 bg-amber-50 text-amber-900 rounded font-semibold hover:bg-amber-100 disabled:opacity-50"
                                      >
                                        Kirim Komponen (Resupply)
                                      </button>
                                    )}
                                    {onReceiveSubcontractPo && po.state !== 'received' && (
                                      <button
                                        type="button"
                                        disabled={busyId === `sub-receive-${po.id}`}
                                        onClick={() => onReceiveSubcontractPo(po.id)}
                                        className="px-2.5 py-1 bg-emerald-700 text-white rounded font-semibold hover:bg-emerald-800 disabled:opacity-50"
                                      >
                                        Terima Produk Jadi
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        );
                      })()}
                    </div>
                  )}

                  <div className="mt-8">
                    <div className="border-b border-slate-200 pb-2 text-xs font-semibold text-[#714B67]">
                      Komposisi Bahan (dengan Allowance / Susut)
                    </div>
                    <table className="w-full text-left border-collapse text-xs mt-3">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                          <th className="py-2 pr-4">Komponen</th>
                          <th className="py-2 px-4">Sumber Penyediaan</th>
                          <th className="py-2 px-4">Grup Alternatif</th>
                          <th className="py-2 px-4 text-right">Takaran</th>
                          <th className="py-2 px-4 text-right">Allowance (%)</th>
                          <th className="py-2 pl-4 text-right">Biaya Bahan Pabrik</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {data.bomLines
                          .filter((l) => l.bomId === selectedBom.id)
                          .map((line) => {
                            const comp = productMap.get(line.componentId);
                            const isClient = line.supplySource === 'client_provided';
                            const isTradingOwned = line.supplySource === 'trading_owned';
                            const cost =
                              isClient || isTradingOwned
                                ? 0
                                : Math.round(Number(line.qtyPerBatch) * (comp?.unitCost || 0));
                            const altVal =
                              altGroupDraft[line.id] !== undefined
                                ? altGroupDraft[line.id]
                                : line.alternativeGroup || '';
                            return (
                              <tr key={line.id}>
                                <td className="py-2.5 pr-4 font-medium text-slate-900">
                                  {comp?.name}
                                </td>
                                <td className="py-2.5 px-4">
                                  <span
                                    className={
                                      isClient
                                        ? 'text-indigo-700 font-medium'
                                        : isTradingOwned
                                          ? 'text-teal-700 font-medium'
                                          : 'text-emerald-700 font-medium'
                                    }
                                  >
                                    {isClient
                                      ? 'Titipan Klien'
                                      : isTradingOwned
                                        ? 'Stok Milik Trading'
                                        : 'Stok Pabrik'}
                                  </span>
                                </td>
                                <td className="py-2.5 px-4">
                                  {onUpdateBomLineAlternativeGroup && !isTradingCompany ? (
                                    <div className="flex items-center gap-1">
                                      <input
                                        type="text"
                                        value={altVal}
                                        onChange={(e) =>
                                          setAltGroupDraft((prev) => ({
                                            ...prev,
                                            [line.id]: e.target.value,
                                          }))
                                        }
                                        onBlur={() => {
                                          const trimmed = altVal.trim();
                                          if (trimmed !== (line.alternativeGroup || '')) {
                                            onUpdateBomLineAlternativeGroup(
                                              line.id,
                                              trimmed || null
                                            );
                                          }
                                        }}
                                        placeholder="mis. GRP-PEMANIS"
                                        className="w-28 px-1.5 py-0.5 border border-slate-200 rounded text-[11px] font-mono"
                                      />
                                    </div>
                                  ) : (
                                    <span className="font-mono text-[11px] text-slate-600">
                                      {line.alternativeGroup || '—'}
                                    </span>
                                  )}
                                </td>
                                <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                                  {formatQty(line.qtyPerBatch)} {comp?.uom}
                                </td>
                                <td className="py-2.5 px-4 text-right font-mono tabular-nums text-amber-700">
                                  {Number(line.allowancePct || 0).toFixed(2)}%
                                </td>
                                <td className="py-2.5 pl-4 text-right font-mono tabular-nums">
                                  {isClient
                                    ? 'Rp 0 (Milik Klien)'
                                    : isTradingOwned
                                      ? 'Rp 0 (Milik Trading)'
                                      : formatIDR(cost)}
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>

                  {/* Operasi Routing (Workcenter & Durasi Ekspektasi) */}
                  <div className="mt-8">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                      <div>
                        <div className="text-xs font-semibold text-[#714B67]">
                          Operasi Routing (Workcenter &amp; Durasi Work Order)
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Otomatis menjadi daftar Work Order saat MO dikonfirmasi (urut sesuai sequence).
                        </div>
                      </div>
                      {!isTradingCompany && onSaveBomOperations && (
                        <div className="flex items-center gap-2">
                          {!bomRoutingEditing ? (
                            <>
                              {(data.bomOperations || []).filter((o) => o.bomId === selectedBom.id)
                                .length === 0 &&
                                activeWorkcenters.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const wcTimbang =
                                        activeWorkcenters.find((w) => w.code === 'WC-TIMBANG-01') ||
                                        activeWorkcenters[0];
                                      const wcFilling =
                                        activeWorkcenters.find((w) => w.code === 'WC-FILLING-02') ||
                                        activeWorkcenters[1] ||
                                        activeWorkcenters[0];
                                      const wcQc =
                                        activeWorkcenters.find((w) => w.code === 'WC-QC-LAB') ||
                                        activeWorkcenters[2] ||
                                        activeWorkcenters[0];
                                      setBomRoutingDraft([
                                        {
                                          sequence: 10,
                                          name: 'Penimbangan & Ekstraksi Herbal',
                                          workcenterId: wcTimbang.id,
                                          durationExpectedMin: 45,
                                          notes: 'Sesuai CPOBAB Ruang Kelas E',
                                        },
                                        {
                                          sequence: 20,
                                          name: 'Filling & Kemas Primer',
                                          workcenterId: wcFilling.id,
                                          durationExpectedMin: 60,
                                          notes: 'In-process check berat/segel',
                                        },
                                        {
                                          sequence: 30,
                                          name: 'Release Uji Lab QC & COA',
                                          workcenterId: wcQc.id,
                                          durationExpectedMin: 30,
                                          notes: 'Uji mikrobiologi & kadar air',
                                        },
                                      ]);
                                      setBomRoutingEditing(true);
                                    }}
                                    className="px-2.5 py-1 rounded border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 text-[11px] font-semibold"
                                  >
                                    + Isi Routing Standar CPOBAB
                                  </button>
                                )}
                              <button
                                type="button"
                                onClick={() => {
                                  const existingOps = (data.bomOperations || [])
                                    .filter((o) => o.bomId === selectedBom.id)
                                    .sort((a, b) => a.sequence - b.sequence || a.id - b.id);
                                  setBomRoutingDraft(
                                    existingOps.length > 0
                                      ? existingOps.map((o) => ({
                                          sequence: o.sequence,
                                          name: o.name,
                                          workcenterId: o.workcenterId,
                                          durationExpectedMin: Number(o.durationExpectedMin || 30),
                                          notes: o.notes || '',
                                        }))
                                      : [
                                          {
                                            sequence: 10,
                                            name: 'Mixing & Ekstraksi',
                                            workcenterId: activeWorkcenters[0]?.id || 0,
                                            durationExpectedMin: 30,
                                            notes: '',
                                          },
                                        ]
                                  );
                                  setBomRoutingEditing(true);
                                }}
                                className="px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1"
                              >
                                <SquarePen className="w-3 h-3" />
                                <span>Edit Routing</span>
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => setBomRoutingEditing(false)}
                                className="px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-semibold"
                              >
                                Batal
                              </button>
                              <button
                                type="button"
                                disabled={
                                  busyId === `bom-ops-${selectedBom.id}` ||
                                  bomRoutingDraft.some(
                                    (r) => !r.name.trim() || !r.workcenterId || r.durationExpectedMin <= 0
                                  )
                                }
                                onClick={async () => {
                                  await onSaveBomOperations(
                                    selectedBom.id,
                                    bomRoutingDraft.map((r) => ({
                                      sequence: Number(r.sequence) || 10,
                                      name: r.name.trim(),
                                      workcenterId: Number(r.workcenterId),
                                      durationExpectedMin: Number(r.durationExpectedMin) || 30,
                                      notes: r.notes.trim() || null,
                                    }))
                                  );
                                  setBomRoutingEditing(false);
                                }}
                                style={{ backgroundColor: accentColor }}
                                className="px-3 py-1 rounded text-white text-[11px] font-semibold hover:opacity-95 disabled:opacity-50"
                              >
                                {busyId === `bom-ops-${selectedBom.id}`
                                  ? 'Menyimpan...'
                                  : 'Simpan Routing BoM'}
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>

                    {!bomRoutingEditing ? (
                      (() => {
                        const ops = (data.bomOperations || [])
                          .filter((o) => o.bomId === selectedBom.id)
                          .sort((a, b) => a.sequence - b.sequence || a.id - b.id);
                        const totalMin = ops.reduce(
                          (s, o) => s + Number(o.durationExpectedMin || 0),
                          0
                        );
                        return (
                          <table className="w-full text-left border-collapse text-xs mt-3">
                            <thead>
                              <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                                <th className="py-2 pr-3 w-16">Seq</th>
                                <th className="py-2 px-3">Operasi</th>
                                <th className="py-2 px-3">Workcenter</th>
                                <th className="py-2 px-3 text-right">Durasi Ekspektasi</th>
                                <th className="py-2 pl-3">Catatan</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {ops.map((op) => {
                                const wc = workcenterMap.get(op.workcenterId);
                                return (
                                  <tr key={op.id}>
                                    <td className="py-2.5 pr-3 font-mono text-slate-600 tabular-nums">
                                      {op.sequence}
                                    </td>
                                    <td className="py-2.5 px-3 font-medium text-slate-900">
                                      {op.name}
                                    </td>
                                    <td className="py-2.5 px-3 text-slate-700">
                                      {wc ? (
                                        <span>
                                          <span className="font-mono text-[11px] font-semibold text-[#2E7D32] mr-1.5">
                                            {wc.code}
                                          </span>
                                          {wc.name}
                                        </span>
                                      ) : (
                                        `WC #${op.workcenterId}`
                                      )}
                                    </td>
                                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">
                                      {Number(op.durationExpectedMin || 0).toFixed(0)} menit
                                    </td>
                                    <td className="py-2.5 pl-3 text-slate-500">
                                      {op.notes || '—'}
                                    </td>
                                  </tr>
                                );
                              })}
                              {ops.length === 0 && (
                                <tr>
                                  <td colSpan={5} className="py-4 text-center text-slate-500">
                                    Belum ada operasi routing pada BoM ini. Klik &quot;Edit Routing&quot; atau &quot;Isi Routing Standar CPOBAB&quot;.
                                  </td>
                                </tr>
                              )}
                            </tbody>
                            {ops.length > 0 && (
                              <tfoot>
                                <tr className="border-t border-slate-200 bg-slate-50/70 font-semibold text-slate-800">
                                  <td colSpan={3} className="py-2 px-3 text-right">
                                    Total Durasi Routing
                                  </td>
                                  <td className="py-2 px-3 text-right font-mono tabular-nums">
                                    {totalMin.toFixed(0)} menit
                                  </td>
                                  <td />
                                </tr>
                              </tfoot>
                            )}
                          </table>
                        );
                      })()
                    ) : (
                      <div className="mt-3 space-y-2 text-xs">
                        {bomRoutingDraft.map((row, idx) => (
                          <div
                            key={idx}
                            className="grid grid-cols-12 gap-2 items-center bg-slate-50/70 p-2 rounded border border-slate-200"
                          >
                            <div className="col-span-2 sm:col-span-1">
                              <input
                                type="number"
                                min={1}
                                value={row.sequence}
                                onChange={(e) => {
                                  const next = [...bomRoutingDraft];
                                  next[idx].sequence = Number(e.target.value);
                                  setBomRoutingDraft(next);
                                }}
                                title="Urutan"
                                className="no-spinner w-full px-2 py-1 border border-slate-300 rounded bg-white font-mono text-right"
                              />
                            </div>
                            <div className="col-span-10 sm:col-span-4">
                              <input
                                type="text"
                                value={row.name}
                                placeholder="Nama operasi..."
                                onChange={(e) => {
                                  const next = [...bomRoutingDraft];
                                  next[idx].name = e.target.value;
                                  setBomRoutingDraft(next);
                                }}
                                className="w-full px-2 py-1 border border-slate-300 rounded bg-white"
                              />
                            </div>
                            <div className="col-span-6 sm:col-span-3">
                              <select
                                value={row.workcenterId}
                                onChange={(e) => {
                                  const next = [...bomRoutingDraft];
                                  next[idx].workcenterId = Number(e.target.value);
                                  setBomRoutingDraft(next);
                                }}
                                className="w-full px-2 py-1 border border-slate-300 rounded bg-white"
                              >
                                <option value={0}>Pilih Workcenter...</option>
                                {activeWorkcenters.map((wc) => (
                                  <option key={wc.id} value={wc.id}>
                                    {wc.code} — {wc.name}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className="col-span-4 sm:col-span-2">
                              <input
                                type="number"
                                min={1}
                                step="any"
                                value={row.durationExpectedMin}
                                onChange={(e) => {
                                  const next = [...bomRoutingDraft];
                                  next[idx].durationExpectedMin = Number(e.target.value);
                                  setBomRoutingDraft(next);
                                }}
                                placeholder="Menit"
                                title="Durasi ekspektasi (menit)"
                                className="no-spinner w-full px-2 py-1 border border-slate-300 rounded bg-white font-mono text-right"
                              />
                            </div>
                            <div className="col-span-2 sm:col-span-2 flex items-center justify-end gap-1">
                              <input
                                type="text"
                                value={row.notes}
                                placeholder="Catatan"
                                onChange={(e) => {
                                  const next = [...bomRoutingDraft];
                                  next[idx].notes = e.target.value;
                                  setBomRoutingDraft(next);
                                }}
                                className="hidden lg:block w-full px-2 py-1 border border-slate-300 rounded bg-white"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setBomRoutingDraft(bomRoutingDraft.filter((_, i) => i !== idx))
                                }
                                title="Hapus operasi"
                                className="p-1 text-slate-400 hover:text-rose-600 shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() => {
                            const maxSeq = bomRoutingDraft.reduce(
                              (mx, r) => Math.max(mx, Number(r.sequence) || 0),
                              0
                            );
                            setBomRoutingDraft([
                              ...bomRoutingDraft,
                              {
                                sequence: maxSeq + 10,
                                name: '',
                                workcenterId: activeWorkcenters[0]?.id || 0,
                                durationExpectedMin: 30,
                                notes: '',
                              },
                            ]);
                          }}
                          style={{ color: accentColor }}
                          className="inline-flex items-center gap-1 text-xs font-semibold hover:underline pt-1"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Tambah Operasi Routing</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Produk Sampingan (Byproducts) */}
                  <div className="mt-8">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                      <div>
                        <div className="text-xs font-semibold text-[#714B67]">
                          Byproduct (Produk Sampingan)
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Otomatis masuk stok WH-SHI/FG saat MO selesai (total cost share maks 100%).
                        </div>
                      </div>
                      {!isTradingCompany && onSaveBomByproducts && (
                        <div className="flex items-center gap-2">
                          {!bpEditing ? (
                            <button
                              type="button"
                              onClick={() => {
                                const cur = (data.bomByproducts || []).filter(
                                  (bp) => bp.bomId === selectedBom.id
                                );
                                setBpDraft(
                                  cur.map((bp) => ({
                                    productId: bp.productId,
                                    qtyPerBatch: Number(bp.qtyPerBatch),
                                    costSharePct: Number(bp.costSharePct),
                                    notes: bp.notes || '',
                                  }))
                                );
                                setBpErr(null);
                                setBpEditing(true);
                              }}
                              className="px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 text-[11px] font-semibold"
                            >
                              Edit Byproduct
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setBpEditing(false);
                                  setBpErr(null);
                                }}
                                className="px-2.5 py-1 rounded border border-slate-300 bg-white text-[11px]"
                              >
                                Batal
                              </button>
                              <button
                                type="button"
                                disabled={busyId === `bom-bp-${selectedBom.id}`}
                                onClick={async () => {
                                  const total = bpDraft.reduce(
                                    (s, r) => s + Math.max(0, Number(r.costSharePct || 0)),
                                    0
                                  );
                                  if (total > 100.001) {
                                    setBpErr(
                                      `Total cost_share_pct (${total.toFixed(2)}%) tidak boleh melebihi 100%.`
                                    );
                                    return;
                                  }
                                  setBpErr(null);
                                  await onSaveBomByproducts(
                                    selectedBom.id,
                                    bpDraft
                                      .filter((r) => r.productId > 0 && r.qtyPerBatch > 0)
                                      .map((r) => ({
                                        productId: r.productId,
                                        qtyPerBatch: r.qtyPerBatch,
                                        costSharePct: Math.max(0, r.costSharePct),
                                        notes: r.notes.trim() || null,
                                      }))
                                  );
                                  setBpEditing(false);
                                }}
                                style={{ backgroundColor: accentColor }}
                                className="px-3 py-1 rounded text-white text-[11px] font-semibold disabled:opacity-50"
                              >
                                Simpan Byproduct
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                    {bpErr && (
                      <div className="mt-2 px-3 py-2 rounded bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-medium">
                        {bpErr}
                      </div>
                    )}
                    {!bpEditing ? (
                      (() => {
                        const bps = (data.bomByproducts || []).filter(
                          (bp) => bp.bomId === selectedBom.id
                        );
                        const totalShare = bps.reduce(
                          (s, bp) => s + Number(bp.costSharePct || 0),
                          0
                        );
                        return (
                          <table className="w-full text-left border-collapse text-xs mt-3">
                            <thead>
                              <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                                <th className="py-2 pr-3">Produk Sampingan</th>
                                <th className="py-2 px-3 text-right">Qty / Batch</th>
                                <th className="py-2 px-3 text-right">Cost Share (%)</th>
                                <th className="py-2 pl-3">Catatan</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {bps.map((bp) => (
                                <tr key={bp.id}>
                                  <td className="py-2 pr-3 font-medium text-slate-900">
                                    {productMap.get(bp.productId)?.name || `Produk #${bp.productId}`}
                                  </td>
                                  <td className="py-2 px-3 text-right font-mono tabular-nums">
                                    {formatQty(bp.qtyPerBatch)}
                                  </td>
                                  <td className="py-2 px-3 text-right font-mono tabular-nums">
                                    {Number(bp.costSharePct || 0).toFixed(2)}%
                                  </td>
                                  <td className="py-2 pl-3 text-slate-500">{bp.notes || '—'}</td>
                                </tr>
                              ))}
                              {bps.length === 0 && (
                                <tr>
                                  <td colSpan={4} className="py-3 text-center text-slate-400">
                                    Belum ada byproduct pada BoM ini.
                                  </td>
                                </tr>
                              )}
                            </tbody>
                            {bps.length > 0 && (
                              <tfoot>
                                <tr className="border-t border-slate-200 bg-slate-50/70 font-semibold">
                                  <td colSpan={2} className="py-2 px-3 text-right">
                                    Total Cost Share
                                  </td>
                                  <td className="py-2 px-3 text-right font-mono">
                                    {totalShare.toFixed(2)}%
                                  </td>
                                  <td />
                                </tr>
                              </tfoot>
                            )}
                          </table>
                        );
                      })()
                    ) : (
                      <div className="mt-3 space-y-2 text-xs">
                        {bpDraft.map((row, idx) => (
                          <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                            <select
                              value={row.productId}
                              onChange={(e) => {
                                const next = [...bpDraft];
                                next[idx].productId = Number(e.target.value);
                                setBpDraft(next);
                              }}
                              className="col-span-5 px-2 py-1 border border-slate-300 rounded bg-white"
                            >
                              {data.products.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name} ({p.uom})
                                </option>
                              ))}
                            </select>
                            <input
                              type="number"
                              min="0.001"
                              step="0.001"
                              value={row.qtyPerBatch}
                              onChange={(e) => {
                                const next = [...bpDraft];
                                next[idx].qtyPerBatch = Number(e.target.value);
                                setBpDraft(next);
                              }}
                              className="col-span-2 px-2 py-1 border border-slate-300 rounded font-mono text-right"
                              placeholder="Qty"
                            />
                            <input
                              type="number"
                              min="0"
                              max="100"
                              step="0.5"
                              value={row.costSharePct}
                              onChange={(e) => {
                                const next = [...bpDraft];
                                next[idx].costSharePct = Number(e.target.value);
                                setBpDraft(next);
                              }}
                              className="col-span-2 px-2 py-1 border border-slate-300 rounded font-mono text-right"
                              placeholder="%"
                            />
                            <input
                              type="text"
                              value={row.notes}
                              onChange={(e) => {
                                const next = [...bpDraft];
                                next[idx].notes = e.target.value;
                                setBpDraft(next);
                              }}
                              className="col-span-2 px-2 py-1 border border-slate-300 rounded"
                              placeholder="Catatan"
                            />
                            <button
                              type="button"
                              onClick={() => setBpDraft(bpDraft.filter((_, i) => i !== idx))}
                              className="col-span-1 text-slate-400 hover:text-rose-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() =>
                            setBpDraft([
                              ...bpDraft,
                              {
                                productId: data.products[0]?.id || 0,
                                qtyPerBatch: 1,
                                costSharePct: 0,
                                notes: '',
                              },
                            ])
                          }
                          style={{ color: accentColor }}
                          className="inline-flex items-center gap-1 text-xs font-semibold hover:underline pt-1"
                        >
                          <Plus className="w-3.5 h-3.5" /> Tambah Byproduct
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Log Perubahan BoM */}
                  <div className="mt-8">
                    <div className="border-b border-slate-200 pb-2 text-xs font-semibold text-[#714B67]">
                      Log Perubahan BoM
                    </div>
                    <table className="w-full text-left border-collapse text-xs mt-3">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                          <th className="py-2 pr-3">Waktu</th>
                          <th className="py-2 px-3">Pengubah</th>
                          <th className="py-2 px-3">Field</th>
                          <th className="py-2 px-3">Nilai Lama</th>
                          <th className="py-2 pl-3">Nilai Baru</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(data.bomChangeLogs || [])
                          .filter((lg) => lg.bomId === selectedBom.id)
                          .slice(0, 20)
                          .map((lg) => (
                            <tr key={lg.id}>
                              <td className="py-2 pr-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                                {lg.changedAt ? formatDate(lg.changedAt) : '—'}
                              </td>
                              <td className="py-2 px-3 text-slate-800">
                                {lg.changedByName || `User #${lg.changedByUserId ?? lg.userId}`}
                              </td>
                              <td className="py-2 px-3 font-mono text-[11px] text-indigo-700">
                                {lg.fieldName}
                              </td>
                              <td className="py-2 px-3 text-slate-500">{lg.oldValue || '—'}</td>
                              <td className="py-2 pl-3 font-medium text-slate-900">
                                {lg.newValue || lg.summary || '—'}
                              </td>
                            </tr>
                          ))}
                        {(data.bomChangeLogs || []).filter((lg) => lg.bomId === selectedBom.id)
                          .length === 0 && (
                          <tr>
                            <td colSpan={5} className="py-3 text-center text-slate-400">
                              Belum ada catatan perubahan BoM.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {subMenu === 'products' && (
          <div className="bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 rounded overflow-hidden">
            <div className="erp-table-scroll max-h-[calc(100vh-205px)]">
              <table className="w-full text-left border-collapse">
                <thead className="erp-sticky-thead">
                  <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                    <th className="py-2.5 px-4">SKU</th>
                    <th className="py-2.5 px-4">Nama Produk / Bahan</th>
                    <th className="py-2.5 px-4">Kategori</th>
                    <th className="py-2.5 px-4">Kepemilikan</th>
                    <th className="py-2.5 px-4 text-right">Satuan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {isLoading ? (
                    <SkeletonTable bodyOnly rows={6} cols={5} />
                  ) : groupedProducts.map((grp) => (
                    <Fragment key={grp.label || 'all'}>
                      {groupBy && (
                        <tr className="bg-slate-50/90 font-semibold text-slate-800">
                          <td colSpan={5} className="py-2 px-4">
                            {grp.label} ({grp.rows.length})
                          </td>
                        </tr>
                      )}
                      {grp.rows.map((p) => (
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
                          <td className="py-2.5 px-4 text-right font-mono">{p.uom}</td>
                        </tr>
                      ))}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {subMenu === 'planning' && (
          <ManufacturingPlanningView
            data={data}
            productMap={productMap}
            partnerMap={partnerMap}
            soMap={soMap}
            todayIso={todayIso}
            onOpenMo={(mo) => {
              onChangeSubMenu?.('operations');
              openMoForm(mo);
            }}
          />
        )}

        {subMenu === 'reporting' && (() => {
          const isMatReady = (s?: string | null) =>
            s === 'ready' ||
            s === 'waiting_picking' ||
            s === 'picked_waiting_production' ||
            s === 'issued_to_production';
          const lateMos = data.manufacturingOrders.filter(
            (m) =>
              m.stage !== 'done' &&
              m.stage !== 'cancelled' &&
              Boolean(m.scheduledDate) &&
              String(m.scheduledDate).slice(0, 10) < todayIso
          );
          const readyMos = data.manufacturingOrders.filter(
            (m) => m.stage !== 'done' && m.stage !== 'cancelled' && isMatReady(m.materialStatus)
          );
          const shortageMos = data.manufacturingOrders.filter(
            (m) => m.stage !== 'done' && m.stage !== 'cancelled' && !isMatReady(m.materialStatus)
          );
          const filteredReportMos =
            reportFilter === 'late'
              ? lateMos
              : reportFilter === 'material_ready'
                ? readyMos
                : reportFilter === 'material_shortage'
                  ? shortageMos
                  : data.manufacturingOrders;

          const outByMo = new Map<number, { actual: number; reject: number; waste: number }>();
          (data.productionOutputs || []).forEach((o) => {
            const prev = outByMo.get(o.moId) || { actual: 0, reject: 0, waste: 0 };
            prev.actual += Number(o.actualQtyProduced || 0);
            prev.reject += Number(o.rejectQty || 0);
            prev.waste += Number(o.wasteQty || 0);
            outByMo.set(o.moId, prev);
          });
          const yieldByBomMap = new Map<
            number,
            {
              bomId: number;
              bomCode: string;
              productName: string;
              moCount: number;
              doneCount: number;
              plannedQty: number;
              producedQty: number;
              rejectQty: number;
              wasteQty: number;
            }
          >();
          filteredReportMos.forEach((mo) => {
            if (!mo.bomId) return;
            const bom = data.boms.find((b) => b.id === mo.bomId);
            if (!bom) return;
            const prod = productMap.get(bom.productId);
            const curr = yieldByBomMap.get(bom.id) || {
              bomId: bom.id,
              bomCode: bom.code,
              productName: prod?.name || `Produk #${bom.productId}`,
              moCount: 0,
              doneCount: 0,
              plannedQty: 0,
              producedQty: 0,
              rejectQty: 0,
              wasteQty: 0,
            };
            curr.moCount += 1;
            if (mo.stage === 'done') curr.doneCount += 1;
            const out = outByMo.get(mo.id);
            curr.plannedQty += Number(mo.qtyToProduce || 0);
            curr.producedQty += out && out.actual > 0 ? out.actual : Number(mo.qtyProduced || 0);
            curr.rejectQty += out?.reject || 0;
            curr.wasteQty += out?.waste || 0;
            yieldByBomMap.set(bom.id, curr);
          });
          const yieldByBomRows = Array.from(yieldByBomMap.values())
            .map((r) => ({
              ...r,
              yieldPct: r.plannedQty > 0 ? Number(((r.producedQty / r.plannedQty) * 100).toFixed(2)) : 0,
            }))
            .sort((a, b) => a.bomCode.localeCompare(b.bomCode));

          return (
            <div className="space-y-4 w-full min-w-0">
              {/* Filter Bar Laporan MO */}
              <div className="bg-white border border-slate-200 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="font-semibold text-slate-800">Filter Laporan MO</div>
                <div className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      { key: 'all', label: `Semua (${data.manufacturingOrders.length})` },
                      { key: 'late', label: `Terlambat / Late (${lateMos.length})` },
                      { key: 'material_ready', label: `Material Tersedia (${readyMos.length})` },
                      { key: 'material_shortage', label: `Kurang Bahan (${shortageMos.length})` },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setReportFilter(opt.key)}
                      className={`px-3 py-1 rounded border text-xs font-semibold transition-colors ${
                        reportFilter === opt.key
                          ? 'bg-[#017E84] text-white border-[#017E84]'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {isLoading ? (
                <SkeletonStat count={4} />
              ) : (
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-lg p-5">
                  <p className="text-xs text-slate-500">MO Terfilter</p>
                  <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
                    {filteredReportMos.length}
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-5">
                  <p className="text-xs text-slate-500">Batch Selesai Produksi</p>
                  <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-emerald-700">
                    {filteredReportMos.filter((m) => m.stage === 'done').length}
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-5">
                  <p className="text-xs text-slate-500">Terlambat (Late)</p>
                  <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-rose-700">
                    {lateMos.length}
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-5">
                  <p className="text-xs text-slate-500">Kurang Bahan</p>
                  <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-amber-700">
                    {shortageMos.length}
                  </p>
                </div>
              </div>
              )}

              {/* Tabel Yield per BoM */}
              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800">
                    Hitungan Yield per BoM
                  </span>
                  <span className="text-slate-500">
                    (Total Aktual / Total Rencana) × 100%
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                        <th className="py-2.5 px-4">Kode BoM</th>
                        <th className="py-2.5 px-4">Produk</th>
                        <th className="py-2.5 px-4 text-right">MO (Selesai/Total)</th>
                        <th className="py-2.5 px-4 text-right">Rencana</th>
                        <th className="py-2.5 px-4 text-right">Aktual</th>
                        <th className="py-2.5 px-4 text-right">Reject / Waste</th>
                        <th className="py-2.5 px-4 text-right">Yield %</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {isLoading ? (
                        <SkeletonTable bodyOnly rows={5} cols={7} />
                      ) : yieldByBomRows.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-6 px-4 text-center text-slate-500">
                            Tidak ada data MO pada filter ini.
                          </td>
                        </tr>
                      ) : (
                        yieldByBomRows.map((row) => (
                          <tr key={row.bomId}>
                            <td className="py-2.5 px-4 font-mono font-semibold text-[#017E84]">
                              {row.bomCode}
                            </td>
                            <td className="py-2.5 px-4 font-medium">{row.productName}</td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                              {row.doneCount}/{row.moCount}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                              {formatQty(row.plannedQty)}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">
                              {formatQty(row.producedQty)}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums text-rose-700">
                              {formatQty(row.rejectQty)} / {formatQty(row.wasteQty)}
                            </td>
                            <td className="py-2.5 px-4 text-right">
                              <span
                                className={`font-mono font-bold tabular-nums ${
                                  row.yieldPct >= 95
                                    ? 'text-emerald-700'
                                    : row.yieldPct >= 80
                                      ? 'text-amber-700'
                                      : 'text-rose-700'
                                }`}
                              >
                                {row.yieldPct.toFixed(2)}%
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Daftar MO sesuai filter */}
              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800">
                  Daftar MO ({filteredReportMos.length})
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                        <th className="py-2.5 px-4">No. MO</th>
                        <th className="py-2.5 px-4">Produk</th>
                        <th className="py-2.5 px-4">Jadwal</th>
                        <th className="py-2.5 px-4 text-right">Target</th>
                        <th className="py-2.5 px-4 text-right">Aktual</th>
                        <th className="py-2.5 px-4">Status Bahan</th>
                        <th className="py-2.5 px-4">Tahap</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {isLoading ? (
                        <SkeletonTable bodyOnly rows={5} cols={7} />
                      ) : filteredReportMos.slice(0, 50).map((m) => {
                        const prod = productMap.get(m.productId);
                        const isLate =
                          m.stage !== 'done' &&
                          m.stage !== 'cancelled' &&
                          Boolean(m.scheduledDate) &&
                          String(m.scheduledDate).slice(0, 10) < todayIso;
                        return (
                          <tr
                            key={m.id}
                            className="hover:bg-slate-50 cursor-pointer"
                            onClick={() => {
                              onChangeSubMenu?.('operations');
                              openMoForm(m);
                            }}
                          >
                            <td className="py-2.5 px-4 font-mono font-semibold text-[#017E84]">
                              {m.moNumber}
                            </td>
                            <td className="py-2.5 px-4 font-medium">{prod?.name || `#${m.productId}`}</td>
                            <td className={`py-2.5 px-4 font-mono ${isLate ? 'text-rose-700 font-semibold' : ''}`}>
                              {m.scheduledDate ? formatDate(m.scheduledDate) : '-'}
                              {isLate ? ' (Late)' : ''}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                              {formatQty(m.qtyToProduce)}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                              {formatQty(m.qtyProduced)}
                            </td>
                            <td className="py-2.5 px-4">
                              {MO_MATERIAL_LABEL[m.materialStatus]?.label || m.materialStatus}
                            </td>
                            <td className="py-2.5 px-4">{MO_STAGE_LABEL[m.stage]?.label || m.stage}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <ManufacturingGraphView mos={filteredReportMos} productMap={productMap} isLoading={isLoading} />
              <ManufacturingPivotView mos={filteredReportMos} productMap={productMap} />
            </div>
          );
        })()}

        {subMenu === 'config' && (
          <ManufacturingConfigView
            data={data}
            busyId={busyId}
            isLoading={isLoading}
            onCreateWorkcenter={onCreateWorkcenter}
            onUpdateWorkcenter={onUpdateWorkcenter}
            onSwitchSubMenu={onChangeSubMenu}
            onJumpToApp={onJumpToApp}
          />
        )}
      </div>

      <NewManufacturingOrderModal
        open={newMoModalOpen}
        data={data}
        productMap={productMap}
        onClose={() => setNewMoModalOpen(false)}
        onOpenNewBom={onOpenNewBom}
      />

      {exportNotice && (
        <div className="fixed bottom-4 right-4 z-40 px-4 py-2.5 rounded-md border border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/90 text-emerald-800 dark:text-emerald-200 text-xs shadow-lg flex items-center gap-3">
          <span>{exportNotice}</span>
          <button
            type="button"
            onClick={() => setExportNotice(null)}
            className="text-emerald-700 dark:text-emerald-300 font-semibold"
          >
            Tutup
          </button>
        </div>
      )}

      <OdooExportDialog<ManufacturingOrder>
        isOpen={showExportModal}
        moduleKey="manufacturing"
        moduleLabel="Manufacturing Order"
        filePrefix="manufacturing_orders"
        sheetName="Manufacturing Orders"
        fields={moExportFields}
        rows={filteredMos}
        selectedRows={selectedMos}
        accentColor={accentColor}
        onClose={() => setShowExportModal(false)}
        onExported={(msg) => setExportNotice(msg)}
      />
    </div>
  );
}
