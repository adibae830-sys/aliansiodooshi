import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Columns3,
  Copy,
  Download,
  GripVertical,
  List,
  Loader2,
  Lock,
  MoreVertical,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Settings,
  SquarePen,
  Star,
  Table2,
  Trash2,
  TrendingUp,
  Upload,
  X,
  Calendar as CalendarIcon,
} from 'lucide-react';
import { ApiError, apiRequest } from '../../lib/api';
import { Bom, ErpWorkspace, ManufacturingOrder, Product, Workcenter } from '../../types/erp';
import {
  formatDate,
  formatIDR,
  formatQty,
  getStateLabel,
  MO_MATERIAL_LABEL,
  MO_STAGE_LABEL,
} from '../../lib/format';
import { useI18n } from '../../lib/i18n';
import { OdooAppKey } from './OdooAppSwitcher';
import { OdooProductFormSheet, ProductFormPayload } from './OdooProductFormSheet';
import { SalesOrderPayload } from './OdooSalesFormSheet';
import { CustomFilterRule, OdooSearchBar } from './OdooSearchBar';
import { ManufacturingOrderDetailView } from './ManufacturingOrderDetailView';
import { OdooBomChatter } from './OdooBomChatter';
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
import { SELECTED_ROW_CLASS, SELECTED_STICKY_CELL_CLASS } from './OdooSelectionBar';
import { ExportDialogField, OdooExportDialog } from './OdooExportDialog';
import { OdooImportDialog } from './OdooImportDialog';
import { OdooBomsBrowser } from './OdooBomsBrowser';
import {
  getOdooListRowPad,
  ODOO_LIST_GROUP_ROW_CLASS,
  ODOO_LIST_ROW_HOVER_CLASS,
  ODOO_LIST_STICKY_BODY_CELL_CLASS,
  ODOO_LIST_STICKY_HEADER_CELL_CLASS,
  ODOO_LIST_TBODY_CLASS,
  ODOO_LIST_THEAD_ROW_CLASS,
  OdooListPage,
} from './OdooListPage';
import { UI_CONTRAST } from '../../lib/uiContrastTokens';
import {
  OdooMany2One,
  type LookupPartnerItem,
  type LookupProductItem,
} from './OdooMany2One';

const MFG_SUPPLIER_PARAMS = { type: 'supplier' } as const;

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
  canImportData?: boolean;
  getToken?: () => Promise<string | null>;
  onImportComplete?: () => void;
  onToast?: (type: 'ok' | 'err', text: string) => void;
}

const MO_STAGES = [
  { key: 'draft', labelKey: 'manufacturing.sub.stageDraftFull' },
  { key: 'material_check', labelKey: 'manufacturing.sub.stageCheckMat' },
  { key: 'weighing_mixing', labelKey: 'manufacturing.sub.stageWeighing' },
  { key: 'filling_packaging', labelKey: 'manufacturing.sub.stageFilling' },
  { key: 'qc_passed', labelKey: 'manufacturing.sub.stageQcPassed' },
  { key: 'done', labelKey: 'manufacturing.sub.stageDone' },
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
  labelKey: string;
  defaultVisible: boolean;
}> = [
  { key: 'start', labelKey: 'manufacturing.view.colStart', defaultVisible: true },
  { key: 'product', labelKey: 'manufacturing.view.colProduct', defaultVisible: true },
  { key: 'nextActivity', labelKey: 'manufacturing.view.colNextActivity', defaultVisible: true },
  { key: 'source', labelKey: 'manufacturing.view.colSource', defaultVisible: true },
  { key: 'batchLot', labelKey: 'manufacturing.view.colBatchLot', defaultVisible: false },
  { key: 'bomCode', labelKey: 'manufacturing.view.colBomCode', defaultVisible: false },
  { key: 'clientName', labelKey: 'manufacturing.view.colClientName', defaultVisible: false },
  { key: 'componentStatus', labelKey: 'manufacturing.view.colComponentStatus', defaultVisible: true },
  { key: 'qty', labelKey: 'manufacturing.view.colQty', defaultVisible: true },
  { key: 'unit', labelKey: 'manufacturing.view.colUnit', defaultVisible: true },
  { key: 'status', labelKey: 'common.status', defaultVisible: true },
];

const STORAGE_MO_COLS_KEY = 'herbamaklon_mrp_list_cols_v1';
const STORAGE_MO_STARS_KEY = 'herbamaklon_mrp_stars_v1';
const STORAGE_BOM_DETAIL_TAB_KEY = 'shi_bom_detail_tab_session';
const MO_PAGE_SIZE = 15;
const BOM_DOSAGE_FORMS = [
  'Kapsul',
  'Sirup',
  'Teh Celup',
  'Serbuk Instan',
  'Minyak Balur',
] as const;
const BOM_BPOM_STATUSES = ['Draft R&D', 'Uji Stabilitas', 'Terdaftar'] as const;

type BomDetailTab = 'components' | 'operations' | 'byproducts' | 'miscellaneous';

interface BomNavContext {
  ids: number[];
  offset: number;
  total: number;
}

interface BomEditHeaderDraft {
  batchSize: string;
  bomType: 'manufacture' | 'kit' | 'subcontract';
  clientId: number | null;
  dosageForm: string;
  bpomStatus: string;
  consumption: 'flexible' | 'warning' | 'strict';
}

interface BomEditLineDraft {
  key: string;
  id: number | null;
  componentId: number;
  sku: string;
  name: string;
  uom: string;
  unitCost: number;
  qtyPerBatch: string;
  allowancePct: string;
  supplySource: 'factory_stock' | 'client_provided' | 'trading_owned';
  alternativeGroup: string;
  notes: string;
}

function serializeBomEditDraft(
  header: BomEditHeaderDraft | null,
  lines: BomEditLineDraft[]
): string {
  if (!header) return '';
  return JSON.stringify({
    header: {
      batchSize: Number(header.batchSize),
      bomType: header.bomType,
      clientId: header.clientId ?? null,
      dosageForm: header.dosageForm,
      bpomStatus: header.bpomStatus,
      consumption: header.consumption,
    },
    lines: lines.map((l) => ({
      id: l.id ?? null,
      componentId: l.componentId,
      qtyPerBatch: Number(l.qtyPerBatch),
      allowancePct: Number(l.allowancePct || 0),
      supplySource: l.supplySource,
      alternativeGroup: l.alternativeGroup.trim(),
      notes: l.notes.trim(),
    })),
  });
}

function readSavedBomDetailTab(): BomDetailTab {
  try {
    if (typeof sessionStorage === 'undefined') return 'components';
    const raw = sessionStorage.getItem(STORAGE_BOM_DETAIL_TAB_KEY);
    if (raw === 'operations' || raw === 'byproducts' || raw === 'miscellaneous') {
      return raw;
    }
    return 'components';
  } catch {
    return 'components';
  }
}

function saveBomDetailTab(tab: BomDetailTab): void {
  try {
    if (typeof sessionStorage === 'undefined') return;
    sessionStorage.setItem(STORAGE_BOM_DETAIL_TAB_KEY, tab);
  } catch {
    // ignore storage errors
  }
}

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
  canImportData = false,
  getToken,
  onImportComplete,
  onToast,
}: OdooManufacturingViewProps) {
  const { t, language } = useI18n();
  const [viewMode, setViewMode] = useState<
    'list' | 'kanban' | 'calendar' | 'pivot' | 'graph' | 'activity' | 'form'
  >(initialMoId ? 'form' : 'list');
  const [selectedMoId, setSelectedMoId] = useState<number | null>(initialMoId ?? null);
  const [selectedBomId, setSelectedBomId] = useState<number | null>(null);
  const [bomNavContext, setBomNavContext] = useState<BomNavContext | null>(null);
  const [bomDetailTab, setBomDetailTab] = useState<BomDetailTab>(() => readSavedBomDetailTab());
  const [bomActionMenuOpen, setBomActionMenuOpen] = useState(false);
  const [bomChatterNonce, setBomChatterNonce] = useState(0);
  const [bomActionBusy, setBomActionBusy] = useState(false);
  const [bomDeleteConfirmOpen, setBomDeleteConfirmOpen] = useState(false);
  const [bomDeleteBlockedMsg, setBomDeleteBlockedMsg] = useState<string | null>(null);
  const [bomEditHeader, setBomEditHeader] = useState<BomEditHeaderDraft | null>(null);
  const [bomEditLines, setBomEditLines] = useState<BomEditLineDraft[]>([]);
  const [bomEditBaseJson, setBomEditBaseJson] = useState('');
  const [bomEditSaving, setBomEditSaving] = useState(false);
  const [bomEditError, setBomEditError] = useState<string | null>(null);
  const [bomAddLineOpen, setBomAddLineOpen] = useState(false);
  const [bomDragIndex, setBomDragIndex] = useState<number | null>(null);
  const [bomDraftMoModalOpen, setBomDraftMoModalOpen] = useState(false);
  const [bomPendingNav, setBomPendingNav] = useState<(() => void) | null>(null);
  const bomLineKeySeqRef = useRef(1);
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
  const [showBomImportDialog, setShowBomImportDialog] = useState(false);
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
  const bomActionMenuRef = useRef<HTMLDivElement | null>(null);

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
    setBomActionMenuOpen(false);
    setBomDeleteConfirmOpen(false);
    setBomDeleteBlockedMsg(null);
  }, [selectedBomId]);

  const handleSelectBomDetailTab = (tab: BomDetailTab) => {
    setBomDetailTab(tab);
    saveBomDetailTab(tab);
  };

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
      if (bomActionMenuRef.current && !bomActionMenuRef.current.contains(e.target as Node)) {
        setBomActionMenuOpen(false);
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

  const bomNavIndex =
    selectedBom && bomNavContext ? bomNavContext.ids.indexOf(selectedBom.id) : -1;
  const showBomPager = Boolean(
    subMenu === 'bom' &&
      viewMode === 'form' &&
      selectedBom &&
      bomNavContext &&
      bomNavIndex >= 0 &&
      bomNavContext.total > 0
  );
  const bomIsArchived = selectedBom
    ? String(selectedBom.versionStatus || '').toLowerCase() === 'archived'
    : false;
  const canEditSelectedBom = Boolean(
    subMenu === 'bom' &&
      viewMode === 'form' &&
      selectedBom &&
      !isTradingCompany &&
      canCreateMo &&
      Boolean(getToken) &&
      !bomIsArchived
  );

  const buildBomDraftFromSource = (bom: Bom) => {
    const header: BomEditHeaderDraft = {
      batchSize: String(Number(bom.batchSize || 1)),
      bomType:
        bom.bomType === 'kit' || bom.bomType === 'subcontract' ? bom.bomType : 'manufacture',
      clientId: bom.clientId ?? null,
      dosageForm: bom.dosageForm || 'Kapsul',
      bpomStatus: bom.bpomStatus || 'Draft R&D',
      consumption:
        bom.consumption === 'warning' || bom.consumption === 'strict'
          ? bom.consumption
          : 'flexible',
    };
    const sourceLines = data.bomLines
      .filter((l) => l.bomId === bom.id)
      .slice()
      .sort((a, b) => a.id - b.id);
    const lines: BomEditLineDraft[] = sourceLines.map((l) => {
      const comp = productMap.get(l.componentId);
      return {
        key: `existing-${l.id}`,
        id: l.id,
        componentId: l.componentId,
        sku: comp?.sku || '',
        name: comp?.name || `#${l.componentId}`,
        uom: comp?.uom || '',
        unitCost: Number(comp?.unitCost || 0),
        qtyPerBatch: String(Number(l.qtyPerBatch || 0)),
        allowancePct: String(Number(l.allowancePct || 0)),
        supplySource:
          l.supplySource === 'client_provided' || l.supplySource === 'trading_owned'
            ? l.supplySource
            : 'factory_stock',
        alternativeGroup: l.alternativeGroup || '',
        notes: l.notes || '',
      };
    });
    return { header, lines, baseJson: serializeBomEditDraft(header, lines) };
  };

  useEffect(() => {
    if (!selectedBom) {
      setBomEditHeader(null);
      setBomEditLines([]);
      setBomEditBaseJson('');
      setBomEditError(null);
      setBomAddLineOpen(false);
      setBomDraftMoModalOpen(false);
      setBomPendingNav(null);
      return;
    }
    const next = buildBomDraftFromSource(selectedBom);
    setBomEditHeader(next.header);
    setBomEditLines(next.lines);
    setBomEditBaseJson(next.baseJson);
    setBomEditError(null);
    setBomAddLineOpen(false);
    setBomDraftMoModalOpen(false);
  }, [selectedBom?.id, data.bomLines, selectedBom?.batchSize, selectedBom?.bomType, selectedBom?.clientId, selectedBom?.dosageForm, selectedBom?.bpomStatus, selectedBom?.consumption]);

  const isBomDirty = Boolean(
    canEditSelectedBom &&
      bomEditHeader &&
      bomEditBaseJson &&
      serializeBomEditDraft(bomEditHeader, bomEditLines) !== bomEditBaseJson
  );

  const selectedBomDraftMoCount = useMemo(() => {
    if (!selectedBom) return 0;
    return data.manufacturingOrders.filter(
      (mo) => mo.bomId === selectedBom.id && (mo.stage === 'draft' || mo.state === 'draft')
    ).length;
  }, [data.manufacturingOrders, selectedBom?.id]);

  // Warn before closing/reloading browser tab with unsaved BoM edits
  useEffect(() => {
    if (!isBomDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isBomDirty]);

  const requestBomNavigation = (action: () => void) => {
    if (isBomDirty) {
      setBomPendingNav(() => action);
      return;
    }
    action();
  };

  const handleBomDiscard = () => {
    if (!selectedBom) return;
    const reset = buildBomDraftFromSource(selectedBom);
    setBomEditHeader(reset.header);
    setBomEditLines(reset.lines);
    setBomEditBaseJson(reset.baseJson);
    setBomEditError(null);
    setBomAddLineOpen(false);
    setBomDraftMoModalOpen(false);
  };

  const performBomSave = async () => {
    if (!selectedBom || !bomEditHeader || !getToken || bomEditSaving) return;
    setBomEditError(null);

    const batchNum = Number(bomEditHeader.batchSize);
    if (!Number.isFinite(batchNum) || batchNum <= 0) {
      setBomEditError(t('err.bom.invalidBatchSize'));
      return;
    }
    if (bomEditLines.length === 0) {
      setBomEditError(t('err.bom.emptyLines'));
      return;
    }
    const seenByComp = new Map<number, string[]>();
    for (let i = 0; i < bomEditLines.length; i += 1) {
      const ln = bomEditLines[i];
      if (ln.componentId === selectedBom.productId) {
        setBomEditError(t('err.bom.selfComponent'));
        return;
      }
      const q = Number(ln.qtyPerBatch);
      if (!Number.isFinite(q) || q <= 0) {
        setBomEditError(t('err.bom.lineQtyPositive'));
        return;
      }
      const allow = Number(ln.allowancePct || 0);
      if (!Number.isFinite(allow) || allow < 0 || allow > 100) {
        setBomEditError(t('err.bom.invalidAllowance'));
        return;
      }
      const list = seenByComp.get(ln.componentId) || [];
      list.push(ln.alternativeGroup.trim().toLowerCase());
      seenByComp.set(ln.componentId, list);
    }
    for (const [, groups] of seenByComp.entries()) {
      if (groups.length > 1) {
        const hasEmpty = groups.some((g) => !g);
        const uniq = new Set(groups);
        if (hasEmpty || uniq.size > 1) {
          setBomEditError(t('err.bom.duplicateComponent'));
          return;
        }
      }
    }

    setBomDraftMoModalOpen(false);
    setBomEditSaving(true);
    try {
      const res = await apiRequest<{
        ok: boolean;
        id: number;
        code: string;
        changeCount: number;
        draftMoCount: number;
      }>(`/api/boms/${selectedBom.id}`, getToken, {
        method: 'PATCH',
        body: JSON.stringify({
          batchSize: batchNum,
          bomType: bomEditHeader.bomType,
          clientId: bomEditHeader.clientId ?? null,
          dosageForm: bomEditHeader.dosageForm,
          bpomStatus: bomEditHeader.bpomStatus,
          consumption: bomEditHeader.consumption,
          lines: bomEditLines.map((ln) => ({
            id: ln.id ?? undefined,
            componentId: ln.componentId,
            qtyPerBatch: Number(ln.qtyPerBatch),
            allowancePct: Number(ln.allowancePct || 0),
            supplySource: ln.supplySource,
            alternativeGroup: ln.alternativeGroup.trim() || null,
            notes: ln.notes.trim() || null,
            uom: ln.uom,
          })),
        }),
      });
      setBomEditBaseJson(serializeBomEditDraft(bomEditHeader, bomEditLines));
      setBomAddLineOpen(false);
      setBomChatterNonce((n) => n + 1);
      onImportComplete?.();
      if (res.changeCount > 0) {
        onToast?.(
          'ok',
          t('bom.edit.saveSuccess', { code: selectedBom.code, count: res.changeCount })
        );
      } else {
        onToast?.('ok', t('bom.edit.noChanges'));
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('bom.edit.saveError');
      setBomEditError(msg);
      onToast?.('err', msg);
    } finally {
      setBomEditSaving(false);
    }
  };

  const handleBomSaveClick = () => {
    if (selectedBomDraftMoCount > 0) {
      setBomDraftMoModalOpen(true);
      return;
    }
    void performBomSave();
  };

  const moveBomLine = (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx || toIdx < 0 || toIdx >= bomEditLines.length) return;
    setBomEditLines((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };

  const handleBomArchiveToggle = async (action: 'archive' | 'unarchive') => {
    if (!selectedBom || !getToken || bomActionBusy) return;
    setBomActionMenuOpen(false);
    setBomActionBusy(true);
    try {
      const endpoint =
        action === 'archive' ? '/api/boms/bulk-archive' : '/api/boms/bulk-unarchive';
      await apiRequest<{ ok: boolean; count: number }>(endpoint, getToken, {
        method: 'POST',
        body: JSON.stringify({ selectAll: false, bomIds: [selectedBom.id] }),
      });
      setBomChatterNonce((n) => n + 1);
      onImportComplete?.();
      onToast?.(
        'ok',
        action === 'archive'
          ? t('bom.detail.archiveSuccess', { code: selectedBom.code })
          : t('bom.detail.unarchiveSuccess', { code: selectedBom.code })
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('bom.detail.actionError');
      onToast?.('err', msg);
    } finally {
      setBomActionBusy(false);
    }
  };

  const handleBomDuplicate = async () => {
    if (!selectedBom || !getToken || bomActionBusy) return;
    setBomActionMenuOpen(false);
    setBomActionBusy(true);
    try {
      const created = await apiRequest<{
        id: number;
        code: string;
        versionStatus: string;
        isActive: boolean;
      }>(`/api/boms/${selectedBom.id}/duplicate`, getToken, {
        method: 'POST',
      });
      onImportComplete?.();
      setBomNavContext(null);
      setSelectedBomId(created.id);
      setViewMode('form');
      onToast?.('ok', t('bom.detail.duplicateSuccess', { code: created.code }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : t('bom.detail.actionError');
      onToast?.('err', msg);
    } finally {
      setBomActionBusy(false);
    }
  };

  const handleBomDeleteConfirm = async () => {
    if (!selectedBom || !getToken || bomActionBusy) return;
    setBomActionBusy(true);
    setBomDeleteBlockedMsg(null);
    try {
      await apiRequest<{ ok: boolean; count: number }>('/api/boms/bulk-delete', getToken, {
        method: 'POST',
        body: JSON.stringify({ selectAll: false, bomIds: [selectedBom.id] }),
      });
      const deletedCode = selectedBom.code;
      setBomDeleteConfirmOpen(false);
      setSelectedBomId(null);
      setBomNavContext(null);
      setViewMode('list');
      onImportComplete?.();
      onToast?.('ok', t('bom.detail.deleteSuccess', { code: deletedCode }));
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setBomDeleteBlockedMsg(err.message);
      } else {
        setBomDeleteBlockedMsg(
          err instanceof Error ? err.message : t('bom.detail.actionError')
        );
      }
    } finally {
      setBomActionBusy(false);
    }
  };

  const filteredMos = data.manufacturingOrders.filter((mo) => {
    const prod = productMap.get(mo.productId)?.name || '';
    const sku = productMap.get(mo.productId)?.sku || '';
    const client = partnerMap.get(mo.clientId)?.name || '';
    const sourceText = formatMoSource(mo, soMap, partnerMap, data);
    for (const fk of activeFilters) {
      if (fk === 'todo' && (mo.stage === 'done' || mo.stage === 'cancelled')) return false;
      if (fk === 'starred' && !starredMoIds[mo.id]) return false;
      if (
        fk === 'in_progress' &&
        !['weighing_mixing', 'filling_packaging', 'qc_passed'].includes(mo.stage)
      ) {
        return false;
      }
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
        !(mo.stage !== 'done' && mo.stage !== 'cancelled' && Boolean(mo.scheduledDate) && mo.scheduledDate < todayIso)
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

  const countMoDraft = useMemo(
    () => data.manufacturingOrders.filter((m) => m.stage === 'draft').length,
    [data.manufacturingOrders]
  );
  const countMoConfirmed = useMemo(
    () => data.manufacturingOrders.filter((m) => m.stage === 'material_check').length,
    [data.manufacturingOrders]
  );
  const countMoInProgress = useMemo(
    () =>
      data.manufacturingOrders.filter((m) =>
        ['weighing_mixing', 'filling_packaging', 'qc_passed'].includes(m.stage)
      ).length,
    [data.manufacturingOrders]
  );
  const countMoLate = useMemo(
    () =>
      data.manufacturingOrders.filter(
        (m) =>
          m.stage !== 'done' &&
          m.stage !== 'cancelled' &&
          Boolean(m.scheduledDate) &&
          m.scheduledDate < todayIso
      ).length,
    [data.manufacturingOrders, todayIso]
  );

  const toggleMoKpiCard = (key: 'draft' | 'material_check' | 'in_progress' | 'late') => {
    const exclusive = new Set([
      'todo',
      'draft',
      'material_check',
      'in_progress',
      'weighing_mixing',
      'filling_packaging',
      'qc_passed',
      'done',
      'cancelled',
      'late',
    ]);
    setActiveFilters((prev) =>
      prev.includes(key)
        ? prev.filter((x) => x !== key)
        : [...prev.filter((x) => !exclusive.has(x)), key]
    );
  };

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
      { id: 'reference', label: t('manufacturing.view.colRef'), defaultSelected: true, getter: (mo) => mo.moNumber },
      { id: 'startDate', label: t('manufacturing.view.colStart'), defaultSelected: true, getter: (mo) => mo.scheduledDate || '' },
      {
        id: 'product',
        label: t('manufacturing.view.colProduct'),
        defaultSelected: true,
        getter: (mo) => {
          const prod = productMap.get(mo.productId);
          return prod?.sku ? `${prod.sku} • ${prod.name}` : prod?.name || '';
        },
      },
      {
        id: 'nextActivity',
        label: t('manufacturing.view.colNextActivity'),
        defaultSelected: true,
        getter: (mo) => deriveMoNextActivity(mo, data, language),
      },
      {
        id: 'source',
        label: t('manufacturing.view.colSource'),
        defaultSelected: true,
        getter: (mo) => formatMoSource(mo, soMap, partnerMap, data),
      },
      {
        id: 'componentStatus',
        label: t('manufacturing.view.colComponentStatus'),
        defaultSelected: true,
        getter: (mo) => getMoComponentPresentation(mo.materialStatus, language).label,
      },
      {
        id: 'qty',
        label: t('manufacturing.view.colQty'),
        defaultSelected: true,
        getter: (mo) => Number(mo.qtyToProduce || 0),
      },
      {
        id: 'unit',
        label: t('manufacturing.view.colUnit'),
        defaultSelected: true,
        getter: (mo) => productMap.get(mo.productId)?.uom || 'Unit',
      },
      {
        id: 'status',
        label: t('common.status'),
        defaultSelected: true,
        getter: (mo) => getMoStatusPresentation(mo.stage, language).label,
      },
      {
        id: 'batchLot',
        label: t('manufacturing.view.colBatchLot'),
        getter: (mo) => mo.batchLotNumber || '',
      },
      {
        id: 'bomCode',
        label: t('manufacturing.view.expBomCode'),
        getter: (mo) => (mo.bomId ? bomMap.get(mo.bomId)?.code || '' : ''),
      },
      {
        id: 'clientName',
        label: t('manufacturing.view.expClientBrand'),
        getter: (mo) => {
          const so = mo.salesOrderId ? soMap.get(mo.salesOrderId) : undefined;
          return so ? partnerMap.get(so.clientId)?.name || '' : '';
        },
      },
    ],
    [data, productMap, soMap, partnerMap, bomMap, t, language]
  );

  const groupedMos = useMemo(() => {
    const sourceRows = groupBy ? filteredMos : paginatedMos;
    if (!groupBy) return [{ label: '', rows: sourceRows }];
    const map = new Map<string, ManufacturingOrder[]>();
    sourceRows.forEach((mo) => {
      let label = t('manufacturing.view.grpOther');
      if (groupBy === 'product') {
        label = productMap.get(mo.productId)?.name || t('manufacturing.bom.fallbackProduct');
      } else if (groupBy === 'client') {
        label = partnerMap.get(mo.clientId)?.name || t('manufacturing.bom.fallbackClient');
      } else if (groupBy === 'stage') {
        label = getStateLabel(MO_STAGE_LABEL, mo.stage, language).label;
      } else if (groupBy === 'materialStatus') {
        label = getStateLabel(MO_MATERIAL_LABEL, mo.materialStatus, language).label;
      } else if (groupBy === 'bom') {
        label = bomMap.get(mo.bomId)?.code || t('manufacturing.view.colBomCode');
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
  }, [filteredMos, paginatedMos, groupBy, data.products, data.partners, data.boms, t, language]);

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
      let label = t('manufacturing.view.grpOther');
      if (groupBy === 'product') label = productMap.get(b.productId)?.name || t('manufacturing.bom.fallbackProduct');
      else if (groupBy === 'client')
        label = b.clientId ? partnerMap.get(b.clientId)?.name || t('manufacturing.bom.fallbackClient') : t('manufacturing.bom.generalFormula');
      else if (groupBy === 'dosageForm') label = b.dosageForm || t('manufacturing.view.grpOther');
      else if (groupBy === 'bpomStatus') label = b.bpomStatus || t('manufacturing.view.grpUnregistered');
      const list = map.get(label) || [];
      list.push(b);
      map.set(label, list);
    });
    return Array.from(map.entries()).map(([label, rows]) => ({ label, rows }));
  }, [filteredBoms, groupBy, data.products, data.partners, t]);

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
              ? t('manufacturing.bom.sourceClient')
              : t('manufacturing.bom.sourceFactory')
            : p.uom;
      const list = map.get(label) || [];
      list.push(p);
      map.set(label, list);
    });
    return Array.from(map.entries()).map(([label, rows]) => ({ label, rows }));
  }, [filteredProducts, groupBy, t]);

  const openMoForm = (mo: ManufacturingOrder) => {
    setSelectedMoId(mo.id);
    setViewMode('form');
  };

  const subTitleMap: Record<ManufacturingSubMenu, string> = {
    operations: t('manufacturing.view.titleOperations'),
    planning: t('manufacturing.view.titlePlanning'),
    bom: t('manufacturing.view.titleBom'),
    products: t('manufacturing.view.titleProducts'),
    reporting: t('manufacturing.view.titleReporting'),
    config: t('manufacturing.view.titleConfig'),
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

  if (subMenu === 'bom' && viewMode === 'list') {
    const bomCompanyIds =
      data.selectedCompanyIds && data.selectedCompanyIds.length > 0
        ? data.selectedCompanyIds
        : data.activeCompany?.id
          ? [data.activeCompany.id]
          : [];
    const bomCompanyIdsKey = Array.from(new Set(bomCompanyIds))
      .sort((a, b) => a - b)
      .join(',');

    return (
      <OdooBomsBrowser
        data={data}
        accentColor={accentColor}
        uiDensity={data.appSettings?.uiDensity}
        isTradingCompany={isTradingCompany}
        canCreateMo={canCreateMo}
        canImportData={canImportData}
        busyId={busyId}
        userId={data.user?.id ?? null}
        activeCompanyCode={data.activeCompany?.code || 'SHI'}
        activeCompanyIdsKey={bomCompanyIdsKey}
        getToken={getToken}
        onOpenNew={onOpenNewBom}
        onOpenBom={(bomId, navContext) => {
          setSelectedBomId(bomId);
          setBomNavContext(navContext ?? null);
          setViewMode('form');
        }}
        onBulkReplaceBomComponent={onBulkReplaceBomComponent}
        onImportComplete={onImportComplete}
        onToast={onToast}
      />
    );
  }

  const showSearchBar =
    viewMode !== 'form' &&
    (subMenu === 'operations' || subMenu === 'bom' || subMenu === 'products');

  const rowPad = getOdooListRowPad(data.appSettings?.uiDensity);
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

  const moKpiStrip = (
    <div className="flex flex-wrap items-center gap-2.5">
      <button
        type="button"
        onClick={() => toggleMoKpiCard('draft')}
        className={`${UI_CONTRAST.kpiCard.base} ${
          activeFilters.includes('draft')
            ? UI_CONTRAST.kpiCard.amber.active
            : UI_CONTRAST.kpiCard.amber.idle
        }`}
      >
        <div className={UI_CONTRAST.kpiCard.amber.value}>{countMoDraft}</div>
        <div className={UI_CONTRAST.kpiCard.amber.label}>
          {t('manufacturing.view.kpiDraft')}
        </div>
      </button>

      <button
        type="button"
        onClick={() => toggleMoKpiCard('material_check')}
        className={`${UI_CONTRAST.kpiCard.base} ${
          activeFilters.includes('material_check')
            ? UI_CONTRAST.kpiCard.indigo.active
            : UI_CONTRAST.kpiCard.indigo.idle
        }`}
      >
        <div className={UI_CONTRAST.kpiCard.indigo.value}>{countMoConfirmed}</div>
        <div className={UI_CONTRAST.kpiCard.indigo.label}>
          {t('manufacturing.view.kpiConfirmed')}
        </div>
      </button>

      <button
        type="button"
        onClick={() => toggleMoKpiCard('in_progress')}
        className={`${UI_CONTRAST.kpiCard.base} ${
          activeFilters.includes('in_progress')
            ? UI_CONTRAST.kpiCard.emerald.active
            : UI_CONTRAST.kpiCard.emerald.idle
        }`}
      >
        <div className={UI_CONTRAST.kpiCard.emerald.value}>{countMoInProgress}</div>
        <div className={UI_CONTRAST.kpiCard.emerald.label}>
          {t('manufacturing.view.kpiInProgress')}
        </div>
      </button>

      <button
        type="button"
        onClick={() => toggleMoKpiCard('late')}
        className={`${UI_CONTRAST.kpiCard.base} ${
          activeFilters.includes('late')
            ? 'bg-rose-100 border-rose-400 dark:bg-rose-500/20 dark:border-rose-400/70'
            : 'bg-rose-50 border-rose-200/80 hover:border-rose-300 dark:bg-slate-800/90 dark:border-slate-700 dark:hover:border-rose-500/50'
        }`}
      >
        <div className="text-sm font-bold font-mono tabular-nums text-rose-800 dark:text-rose-300">
          {countMoLate}
        </div>
        <div className="text-[11px] font-medium text-rose-900 dark:text-rose-200/90">
          {t('manufacturing.view.kpiLate')}
        </div>
      </button>
    </div>
  );

  return (
    <OdooListPage
      rawBody={!(subMenu === 'operations' && viewMode === 'list')}
      bodyClassName="p-4 sm:p-5 flex-1 w-full min-w-0 flex flex-col"
      tableScrollClassName="max-h-[calc(100vh-175px)]"
      kpiStrip={subMenu === 'operations' && viewMode === 'list' ? moKpiStrip : undefined}
      afterTable={
        <>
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
                {t('common.close')}
              </button>
            </div>
          )}

          <OdooExportDialog<ManufacturingOrder>
            isOpen={showExportModal}
            moduleKey="manufacturing"
            moduleLabel={t('manufacturing.view.expModuleLabel')}
            filePrefix={t('manufacturing.view.expFilePrefix')}
            sheetName={t('manufacturing.view.expSheetName')}
            fields={moExportFields}
            rows={filteredMos}
            selectedRows={selectedMos}
            accentColor={accentColor}
            onClose={() => setShowExportModal(false)}
            onExported={(msg) => setExportNotice(msg)}
          />
        </>
      }
      toolbar={{
        className: subMenu === 'bom' && viewMode === 'form' ? 'print:hidden' : undefined,
        selection:
          subMenu === 'operations' && viewMode === 'list'
            ? {
                count: selectedCount,
                onClear: moSelection.clear,
                menuActions: [
                  {
                    id: 'export',
                    label: t('manufacturing.view.exportAction'),
                    icon: <Download className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />,
                    onClick: () => setShowExportModal(true),
                  },
                ],
              }
            : undefined,
        leftContent: (
          <div className="flex items-center gap-3 min-w-0">
            {canCreateMo && (subMenu === 'operations' || subMenu === 'planning') && (
              <button
                type="button"
                onClick={() => setNewMoModalOpen(true)}
                style={{ backgroundColor: accentColor }}
                className="px-3.5 py-1.5 text-xs font-semibold hover:opacity-95 text-white rounded-md inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-xs transition-opacity"
              >
                <Plus className="w-3.5 h-3.5" /> {t('manufacturing.bom.newBtn')}
              </button>
            )}
            {canCreateMo && subMenu === 'bom' && (
              <button
                type="button"
                onClick={() => requestBomNavigation(onOpenNewBom)}
                style={{ backgroundColor: accentColor }}
                className="px-3.5 py-1.5 text-xs font-semibold hover:opacity-95 text-white rounded-md inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-xs transition-opacity"
              >
                <Plus className="w-3.5 h-3.5" /> {t('manufacturing.bom.newBtn')}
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
                <Plus className="w-3.5 h-3.5" /> {t('manufacturing.bom.newBtn')}
              </button>
            )}
            {isTradingCompany && (
              <span className="px-2.5 py-1 rounded bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-700/60 text-amber-900 dark:text-amber-200 text-[11px] font-semibold inline-flex items-center gap-1.5">
                <Lock className="w-3 h-3" /> {t('manufacturing.view.readOnlyTrading')}
              </span>
            )}

            <div className="flex items-center gap-1.5 text-sm min-w-0">
              <button
                type="button"
                onClick={() =>
                  requestBomNavigation(() => {
                    setViewMode('list');
                    setSelectedMoId(null);
                    setSelectedBomId(null);
                    setBomNavContext(null);
                  })
                }
                className={`font-semibold truncate ${
                  viewMode === 'form'
                    ? 'text-[#017E84] dark:text-teal-300 hover:underline'
                    : 'text-slate-900 dark:text-slate-100 text-[15px]'
                }`}
              >
                {subTitleMap[subMenu]}
              </button>
              {viewMode === 'form' && subMenu === 'operations' && selectedMo && (
                <>
                  <span className="text-slate-400">/</span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                    {selectedMo.moNumber}
                  </span>
                </>
              )}
              {viewMode === 'form' && subMenu === 'bom' && selectedBom && (
                <>
                  <span className="text-slate-400">/</span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                    {selectedBom.code}
                  </span>
                </>
              )}

              {subMenu === 'operations' && viewMode !== 'form' && (
                <div ref={optionsMenuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setOptionsMenuOpen((prev) => !prev)}
                    aria-label={t('manufacturing.view.optionsAria')}
                    title={t('manufacturing.view.optionsTitle')}
                    className="p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition-colors"
                  >
                    <MoreVertical className="w-4 h-4" />
                  </button>
                  {optionsMenuOpen && (
                    <div className="absolute left-0 top-full mt-1 w-56 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md shadow-xl py-1 z-40 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setOptionsMenuOpen(false);
                          setShowExportModal(true);
                        }}
                        className="w-full text-left px-3 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center gap-2"
                      >
                        <Download className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                        <span>
                          {t('manufacturing.view.exportDataCount', {
                            label:
                              selectedCount > 0
                                ? t('selection.countSelected', { count: selectedCount })
                                : `${filteredMos.length} MO`,
                          })}
                        </span>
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
                        className="w-full text-left px-3 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                      >
                        {activeFilters.includes('todo')
                          ? t('manufacturing.view.optShowAllTodo')
                          : t('manufacturing.view.optEnableTodo')}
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
                        className="w-full text-left px-3 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                      >
                        {t('manufacturing.view.optResetFilters')}
                      </button>
                      {onChangeSubMenu && (
                        <>
                          <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                          <button
                            type="button"
                            onClick={() => {
                              setOptionsMenuOpen(false);
                              onChangeSubMenu('bom');
                            }}
                            className="w-full text-left px-3 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                          >
                            {t('manufacturing.view.optOpenBom')}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setOptionsMenuOpen(false);
                              onChangeSubMenu('reporting');
                            }}
                            className="w-full text-left px-3 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                          >
                            {t('manufacturing.view.optOpenReporting')}
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        ),
        searchBar: showSearchBar ? (
          <OdooSearchBar
            storageKey={`herbamaklon_mrp_${subMenu}`}
            accentColor={accentColor}
            search={search}
            onSearchChange={setSearch}
            filterSections={
              subMenu === 'operations'
                ? [
                    [
                      { key: 'todo', label: t('manufacturing.view.fltTodo') },
                      { key: 'starred', label: t('manufacturing.view.fltStarred') },
                    ],
                    [
                      { key: 'draft', label: t('manufacturing.sub.stageDraftFull') },
                      { key: 'material_check', label: t('manufacturing.sub.stageConfirmedCheckMat') },
                      { key: 'in_progress', label: t('manufacturing.view.fltInProgress') },
                      { key: 'weighing_mixing', label: t('manufacturing.sub.stageWeighing') },
                      { key: 'filling_packaging', label: t('manufacturing.sub.stageFilling') },
                      { key: 'qc_passed', label: t('manufacturing.sub.stageQcPassed') },
                      { key: 'done', label: t('manufacturing.sub.stageDone') },
                      { key: 'cancelled', label: t('manufacturing.sub.stageCancelled') },
                    ],
                    [
                      { key: 'material_ready', label: t('manufacturing.view.fltMatReady') },
                      { key: 'waiting_material', label: t('manufacturing.view.fltWaitingMat') },
                      { key: 'late', label: t('manufacturing.view.fltLate') },
                    ],
                    [
                      {
                        key: 'scheduled_date',
                        label: t('manufacturing.view.fltScheduledDate'),
                        children: [
                          { key: 'date_today', label: t('manufacturing.view.fltToday') },
                          { key: 'date_7d', label: t('manufacturing.view.fltLast7d') },
                          { key: 'date_month', label: t('manufacturing.view.fltThisMonth') },
                          { key: 'date_year', label: t('manufacturing.view.fltThisYear') },
                        ],
                      },
                    ],
                  ]
                : subMenu === 'bom'
                  ? [
                      [
                        { key: 'has_client', label: t('manufacturing.bom.filterHasClient') },
                        { key: 'general', label: t('manufacturing.bom.generalFormula') },
                      ],
                      [
                        { key: 'bpom_ok', label: t('manufacturing.view.fltBpomOk') },
                        { key: 'capsule_tablet', label: t('manufacturing.bom.filterCapsuleTablet') },
                      ],
                    ]
                  : [
                      [
                        { key: 'finished_good', label: t('manufacturing.view.fltFinishedGood') },
                        { key: 'raw_material', label: t('manufacturing.view.fltRawMaterial') },
                        { key: 'packaging', label: t('manufacturing.view.fltPackaging') },
                      ],
                      [
                        { key: 'factory', label: t('manufacturing.view.fltFactory') },
                        { key: 'client_consigned', label: t('manufacturing.view.fltClientConsigned') },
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
                    { key: 'moNumber', label: t('manufacturing.view.cfMoRef') },
                    { key: 'product', label: t('manufacturing.view.cfFinishedGood') },
                    { key: 'client', label: t('manufacturing.view.colClientName') },
                    { key: 'batchLot', label: t('manufacturing.view.cfBatchLot') },
                  ]
                : subMenu === 'bom'
                  ? [
                      { key: 'code', label: t('manufacturing.view.cfBomCode') },
                      { key: 'product', label: t('manufacturing.view.cfFinishedGood') },
                      { key: 'client', label: t('manufacturing.bom.ownerClient') },
                      { key: 'dosageForm', label: t('manufacturing.bom.dosageForm') },
                    ]
                  : [
                      { key: 'name', label: t('manufacturing.view.cfProductName') },
                      { key: 'sku', label: 'SKU' },
                      { key: 'uom', label: t('manufacturing.view.cfUom') },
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
                    { key: 'product', label: t('manufacturing.view.colProduct') },
                    { key: 'client', label: t('manufacturing.view.colClientName') },
                    { key: 'stage', label: t('manufacturing.view.grpStage') },
                    { key: 'materialStatus', label: t('manufacturing.view.grpMatStatus') },
                    {
                      key: 'scheduled_grp',
                      label: t('manufacturing.view.fltScheduledDate'),
                      children: [
                        { key: 'date_year', label: t('manufacturing.view.grpYear') },
                        { key: 'date_month', label: t('manufacturing.view.grpMonth') },
                        { key: 'date_day', label: t('manufacturing.view.grpDay') },
                      ],
                    },
                    { key: 'bom', label: t('manufacturing.view.colBomCode'), section: 'custom' },
                  ]
                : subMenu === 'bom'
                  ? [
                      { key: 'product', label: t('manufacturing.view.cfFinishedGood') },
                      { key: 'client', label: t('manufacturing.bom.ownerClient') },
                      { key: 'dosageForm', label: t('manufacturing.bom.dosageForm') },
                      { key: 'bpomStatus', label: t('manufacturing.bom.bpomStatus') },
                    ]
                  : [
                      { key: 'category', label: t('manufacturing.view.grpCategory') },
                      { key: 'ownership', label: t('manufacturing.view.grpOwnership') },
                      { key: 'uom', label: t('manufacturing.view.cfUom') },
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
        ) : undefined,
        rightContent: (
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0 flex-wrap justify-end">
            {subMenu === 'bom' && viewMode === 'form' && selectedBom && (
              <>
                {isBomDirty && (
                  <div className="flex items-center gap-1.5 mr-1">
                    <button
                      type="button"
                      disabled={bomEditSaving}
                      onClick={handleBomSaveClick}
                      style={{ backgroundColor: accentColor }}
                      className="px-3 py-1.5 text-xs font-semibold text-white rounded-md inline-flex items-center gap-1.5 whitespace-nowrap hover:opacity-95 disabled:opacity-60 shadow-xs"
                    >
                      {bomEditSaving ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Save className="w-3.5 h-3.5" />
                      )}
                      <span>{bomEditSaving ? t('bom.edit.saving') : t('bom.edit.save')}</span>
                    </button>
                    <button
                      type="button"
                      disabled={bomEditSaving}
                      onClick={handleBomDiscard}
                      className="px-2.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md inline-flex items-center gap-1 whitespace-nowrap disabled:opacity-50"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{t('bom.edit.discard')}</span>
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-2.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{t('bom.detail.print')}</span>
                </button>

                {!isTradingCompany && canCreateMo && getToken && (
                  <div ref={bomActionMenuRef} className="relative">
                    <button
                      type="button"
                      disabled={bomActionBusy}
                      aria-haspopup="menu"
                      aria-expanded={bomActionMenuOpen}
                      onClick={() => setBomActionMenuOpen((prev) => !prev)}
                      className="px-2.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                    >
                      {bomActionBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Settings className="w-3.5 h-3.5" />
                      )}
                      <span>{t('bom.detail.actionMenu')}</span>
                      <ChevronDown className="w-3 h-3 text-slate-500" />
                    </button>
                    {bomActionMenuOpen && (
                      <div
                        role="menu"
                        className="absolute right-0 top-full mt-1 w-44 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md shadow-xl py-1 z-40 text-xs"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() =>
                            void handleBomArchiveToggle(bomIsArchived ? 'unarchive' : 'archive')
                          }
                          className="w-full text-left px-3 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center gap-2"
                        >
                          {bomIsArchived ? (
                            <ArchiveRestore className="w-3.5 h-3.5 text-slate-500" />
                          ) : (
                            <Archive className="w-3.5 h-3.5 text-slate-500" />
                          )}
                          <span>
                            {bomIsArchived ? t('bom.detail.unarchive') : t('bom.detail.archive')}
                          </span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => void handleBomDuplicate()}
                          className="w-full text-left px-3 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center gap-2"
                        >
                          <Copy className="w-3.5 h-3.5 text-slate-500" />
                          <span>{t('bom.detail.duplicate')}</span>
                        </button>
                        <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setBomActionMenuOpen(false);
                            setBomDeleteBlockedMsg(null);
                            setBomDeleteConfirmOpen(true);
                          }}
                          className="w-full text-left px-3 py-1.5 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-700 dark:text-rose-400 flex items-center gap-2"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{t('bom.detail.delete')}</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {showBomPager && bomNavContext && (
                  <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                    <span className="font-mono tabular-nums whitespace-nowrap">
                      {bomNavContext.offset + bomNavIndex + 1} / {bomNavContext.total}
                    </span>
                    <div className="flex items-center border border-slate-300 dark:border-slate-600 rounded overflow-hidden bg-white dark:bg-slate-800">
                      <button
                        type="button"
                        disabled={bomNavIndex <= 0}
                        onClick={() => {
                          if (bomNavIndex > 0) {
                            requestBomNavigation(() =>
                              setSelectedBomId(bomNavContext.ids[bomNavIndex - 1])
                            );
                          }
                        }}
                        aria-label={t('bom.detail.prevRecord')}
                        title={t('bom.detail.prevRecord')}
                        className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={bomNavIndex >= bomNavContext.ids.length - 1}
                        onClick={() => {
                          if (bomNavIndex < bomNavContext.ids.length - 1) {
                            requestBomNavigation(() =>
                              setSelectedBomId(bomNavContext.ids[bomNavIndex + 1])
                            );
                          }
                        }}
                        aria-label={t('bom.detail.nextRecord')}
                        title={t('bom.detail.nextRecord')}
                        className="p-1.5 border-l border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}

            {viewMode === 'form' && (
              <button
                type="button"
                onClick={() =>
                  requestBomNavigation(() => {
                    setViewMode('list');
                    setSelectedMoId(null);
                    setSelectedBomId(null);
                    setBomNavContext(null);
                  })
                }
                className="px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md inline-flex items-center gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{t('manufacturing.view.backToList')}</span>
              </button>
            )}

            {subMenu === 'operations' && viewMode !== 'form' && (
              <>
                <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                  <span className="font-mono tabular-nums whitespace-nowrap">
                    {filteredMos.length === 0
                      ? '0 / 0'
                      : `${pageStartItem}-${pageEndItem} / ${filteredMos.length}`}
                  </span>
                  <div className="flex items-center border border-slate-300 dark:border-slate-600 rounded overflow-hidden bg-white dark:bg-slate-800">
                    <button
                      type="button"
                      disabled={safePage <= 1 || Boolean(groupBy)}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      aria-label={t('common.previous')}
                      title={t('common.previous')}
                      className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={safePage >= totalPages || Boolean(groupBy)}
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      aria-label={t('common.next')}
                      title={t('common.next')}
                      className="p-1.5 border-l border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div
                  role="group"
                  aria-label={t('manufacturing.view.viewModeAria')}
                  className="flex items-center border border-slate-300 dark:border-slate-600 rounded overflow-hidden bg-white dark:bg-slate-800"
                >
                  {(
                    [
                      { key: 'list', icon: List, title: t('manufacturing.view.modeList') },
                      { key: 'kanban', icon: Columns3, title: t('manufacturing.view.modeKanban') },
                      { key: 'calendar', icon: CalendarIcon, title: t('manufacturing.view.modeCalendar') },
                      { key: 'pivot', icon: Table2, title: t('manufacturing.view.modePivot') },
                      { key: 'graph', icon: TrendingUp, title: t('manufacturing.view.modeGraph') },
                      { key: 'activity', icon: Clock, title: t('manufacturing.view.modeActivity') },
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
                          idx > 0 ? 'border-l border-slate-300 dark:border-slate-600' : ''
                        } ${
                          active
                            ? 'font-semibold'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        ),
      }}
    >
      {/* Body */}
      <>
        {subMenu === 'operations' && (
          <>
            {viewMode === 'list' && (
              <table className="w-full text-left border-collapse">
                <thead className="erp-sticky-thead">
                  <tr className={ODOO_LIST_THEAD_ROW_CLASS}>
                    <th className={`py-2.5 pl-4 pr-2 w-9 sticky left-0 z-20 ${ODOO_LIST_STICKY_HEADER_CELL_CLASS}`}>
                      <input
                        ref={moHeaderCheckboxRef}
                        type="checkbox"
                        aria-label={t('manufacturing.view.selectAllPageAria')}
                        checked={allPageSelected}
                        onChange={toggleSelectAllOnPage}
                        className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 accent-[#017E84] cursor-pointer"
                      />
                    </th>
                    <th className="py-2.5 px-2 w-8" title={t('manufacturing.view.favoriteTitle')} />
                    <th className="py-2.5 px-3.5 whitespace-nowrap">{t('manufacturing.view.colRef')}</th>
                    {visibleCols.start && (
                      <th className="py-2.5 px-3.5 whitespace-nowrap">{t('manufacturing.view.colStart')}</th>
                    )}
                    {visibleCols.product && (
                      <th className="py-2.5 px-3.5 whitespace-nowrap">{t('manufacturing.view.colProduct')}</th>
                    )}
                    {visibleCols.nextActivity && (
                      <th className="py-2.5 px-3.5 whitespace-nowrap">{t('manufacturing.view.colNextActivity')}</th>
                    )}
                    {visibleCols.source && (
                      <th className="py-2.5 px-3.5 whitespace-nowrap">{t('manufacturing.view.colSource')}</th>
                    )}
                    {visibleCols.batchLot && (
                      <th className="py-2.5 px-3.5 whitespace-nowrap">{t('manufacturing.view.colBatchLot')}</th>
                    )}
                    {visibleCols.bomCode && (
                      <th className="py-2.5 px-3.5 whitespace-nowrap">{t('manufacturing.view.colBomCode')}</th>
                    )}
                    {visibleCols.clientName && (
                      <th className="py-2.5 px-3.5 whitespace-nowrap">{t('manufacturing.view.colClientName')}</th>
                    )}
                    {visibleCols.componentStatus && (
                      <th className="py-2.5 px-3.5 whitespace-nowrap">{t('manufacturing.view.colComponentStatus')}</th>
                    )}
                    {visibleCols.qty && (
                      <th className="py-2.5 px-3.5 text-right whitespace-nowrap">{t('manufacturing.view.colQty')}</th>
                    )}
                    {visibleCols.unit && (
                      <th className="py-2.5 px-3.5 whitespace-nowrap">{t('manufacturing.view.colUnit')}</th>
                    )}
                    {visibleCols.status && (
                      <th className="py-2.5 px-3.5 whitespace-nowrap">{t('common.status')}</th>
                    )}
                    <th ref={colMenuRef} className="py-2.5 pl-2 pr-4 w-10 text-right relative">
                      <button
                        type="button"
                        onClick={() => setColMenuOpen((prev) => !prev)}
                        title={t('manufacturing.view.colsMenuTitle')}
                        aria-label={t('manufacturing.view.colsMenuTitle')}
                        className={`p-1 rounded transition-colors ${
                          colMenuOpen
                            ? 'bg-slate-200 dark:bg-slate-700 text-[#2E7D32] dark:text-emerald-300'
                            : 'text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-100'
                        }`}
                      >
                        <Settings className="w-3.5 h-3.5" />
                      </button>

                      {colMenuOpen && (
                        <div className="absolute right-3 top-full mt-1 w-60 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md shadow-xl py-2 z-50 text-left font-normal">
                          <div className="px-3 pb-1.5 mb-1 border-b border-slate-100 dark:border-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                            {t('manufacturing.view.colsMenuHeader')}
                          </div>
                          <div className="max-h-72 overflow-y-auto px-2 space-y-0.5">
                            {MO_OPTIONAL_COLUMNS.map((col) => (
                              <label
                                key={col.key}
                                className="flex items-center gap-2 px-2 py-1 rounded hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer text-xs text-slate-700 dark:text-slate-200 select-none"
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
                                <span>{t(col.labelKey)}</span>
                              </label>
                            ))}
                          </div>
                          <div className="mt-1.5 pt-1.5 border-t border-slate-100 dark:border-slate-800 px-3">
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
                              className="text-[11px] font-medium text-[#017E84] dark:text-teal-300 hover:underline"
                            >
                              {t('manufacturing.view.resetColsDefault')}
                            </button>
                          </div>
                        </div>
                      )}
                    </th>
                  </tr>
                </thead>
                <tbody className={ODOO_LIST_TBODY_CLASS}>
                  {isLoading ? (
                    <SkeletonTable bodyOnly rows={6} cols={activeColumnCount} />
                  ) : filteredMos.length === 0 ? (
                    <tr>
                      <td colSpan={activeColumnCount} className="py-12 px-6 text-center">
                        <div className="max-w-md mx-auto space-y-3">
                          <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                            {t('manufacturing.view.emptyTitle')}
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {activeFilters.includes('todo')
                              ? t('manufacturing.view.emptyTodoDesc')
                              : t('manufacturing.view.emptySearchDesc')}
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
                                className="px-3.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-md"
                              >
                                {t('manufacturing.view.showAllOrders')}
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
                                <span>{t('manufacturing.sub.newMoSubmit')}</span>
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
                            <tr className={ODOO_LIST_GROUP_ROW_CLASS}>
                              <td colSpan={activeColumnCount} className="py-2 px-4">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCollapsedGroups((prev) => ({
                                      ...prev,
                                      [grp.label]: !prev[grp.label],
                                    }))
                                  }
                                  className="flex items-center gap-2 hover:text-[#2E7D32] dark:hover:text-emerald-300"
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
                              const comp = getMoComponentPresentation(mo.materialStatus, language);
                              const st = getMoStatusPresentation(mo.stage, language);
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
                                    isChecked ? SELECTED_ROW_CLASS : ODOO_LIST_ROW_HOVER_CLASS
                                  }`}
                                >
                                  <td
                                    className={`py-2 pl-4 pr-2 w-9 sticky left-0 z-10 ${
                                      isChecked
                                        ? SELECTED_STICKY_CELL_CLASS
                                        : ODOO_LIST_STICKY_BODY_CELL_CLASS
                                    }`}
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <input
                                      type="checkbox"
                                      aria-label={t('manufacturing.view.selectMoAria', { doc: mo.moNumber })}
                                      checked={isChecked}
                                      onChange={() => moSelection.toggle(mo.id)}
                                      className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 accent-[#017E84] cursor-pointer"
                                    />
                                  </td>
                                  <td
                                    className="py-2 px-2 w-8"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <button
                                      type="button"
                                      aria-label={
                                        isStarred
                                          ? t('manufacturing.view.unstarAria', { doc: mo.moNumber })
                                          : t('manufacturing.view.starAria', { doc: mo.moNumber })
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
                                          : 'text-slate-300 dark:text-slate-600 hover:text-amber-400'
                                      }`}
                                    >
                                      <Star
                                        className={`w-3.5 h-3.5 ${
                                          isStarred ? 'fill-amber-400' : ''
                                        }`}
                                      />
                                    </button>
                                  </td>
                                  <td className={`${rowPad} font-mono font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap`}>
                                    <div className="inline-flex items-center gap-1.5">
                                      <span>{mo.moNumber}</span>
                                      {mo.parentMoId && (
                                        <span
                                          title={t('manufacturing.view.backorderTitle', { id: mo.parentMoId })}
                                          className="px-1.5 py-0.5 rounded bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-700/60 text-sky-700 dark:text-sky-300 font-sans text-[10px] font-semibold"
                                        >
                                          Backorder
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                  {visibleCols.start && (
                                    <td
                                      title={formatDate(mo.scheduledDate)}
                                      className={`${rowPad} whitespace-nowrap ${
                                        isOverdue
                                          ? 'text-red-600 dark:text-rose-400 font-medium'
                                          : 'text-slate-600 dark:text-slate-300'
                                      }`}
                                    >
                                      {formatRelativeScheduleLabel(mo.scheduledDate, todayIso, language)}
                                    </td>
                                  )}
                                  {visibleCols.product && (
                                    <td
                                      title={`${prod?.sku ? `${prod.sku} • ` : ''}${prod?.name || t('manufacturing.sub.productFallback', { id: mo.productId })}`}
                                      className={`${rowPad} font-medium text-slate-900 dark:text-slate-100 max-w-[260px] truncate`}
                                    >
                                      {prod?.sku ? `${prod.sku} • ` : ''}
                                      {prod?.name || t('manufacturing.sub.productFallback', { id: mo.productId })}
                                    </td>
                                  )}
                                  {visibleCols.nextActivity && (
                                    <td
                                      title={deriveMoNextActivity(mo, data, language)}
                                      className={`${rowPad} text-slate-600 dark:text-slate-300 max-w-[220px] truncate whitespace-nowrap`}
                                    >
                                      {deriveMoNextActivity(mo, data, language)}
                                    </td>
                                  )}
                                  {visibleCols.source && (
                                    <td className={`${rowPad} font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap`}>
                                      {formatMoSource(mo, soMap, partnerMap, data)}
                                    </td>
                                  )}
                                  {visibleCols.batchLot && (
                                    <td className={`${rowPad} font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap`}>
                                      {mo.batchLotNumber}
                                    </td>
                                  )}
                                  {visibleCols.bomCode && (
                                    <td className={`${rowPad} font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap`}>
                                      {bom?.code || '-'}
                                    </td>
                                  )}
                                  {visibleCols.clientName && (
                                    <td
                                      title={client?.name || '-'}
                                      className={`${rowPad} text-slate-700 dark:text-slate-200 max-w-[200px] truncate whitespace-nowrap`}
                                    >
                                      {client?.name || '-'}
                                    </td>
                                  )}
                                  {visibleCols.componentStatus && (
                                    <td className={`${rowPad} whitespace-nowrap`}>
                                      <span
                                        className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium ${comp.badgeClass}`}
                                      >
                                        {comp.label}
                                      </span>
                                    </td>
                                  )}
                                  {visibleCols.qty && (
                                    <td className={`${rowPad} text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap`}>
                                      {formatQty(mo.qtyToProduce)}
                                    </td>
                                  )}
                                  {visibleCols.unit && (
                                    <td className={`${rowPad} text-slate-600 dark:text-slate-300 whitespace-nowrap`}>
                                      {prod?.uom || 'Unit'}
                                    </td>
                                  )}
                                  {visibleCols.status && (
                                    <td className={`${rowPad} whitespace-nowrap`}>
                                      <span
                                        className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold ${st.badgeClass}`}
                                      >
                                        {st.label}
                                      </span>
                                    </td>
                                  )}
                                  <td className="py-2 pl-2 pr-4 w-10" />
                                </tr>
                              );
                            })}
                        </Fragment>
                      );
                    })
                  )}
                </tbody>
                {filteredMos.length > 0 && (
                  <tfoot className="erp-sticky-tfoot">
                    <tr className={`${UI_CONTRAST.tableFooter.row} font-semibold text-slate-800 dark:text-slate-100`}>
                      <td className="py-2.5 pl-4 pr-2" />
                      <td className="py-2.5 px-2" />
                      <td className="py-2.5 px-3.5">{t('common.total')}</td>
                      {visibleCols.start && <td className="py-2.5 px-3.5" />}
                      {visibleCols.product && <td className="py-2.5 px-3.5" />}
                      {visibleCols.nextActivity && <td className="py-2.5 px-3.5" />}
                      {visibleCols.source && <td className="py-2.5 px-3.5" />}
                      {visibleCols.batchLot && <td className="py-2.5 px-3.5" />}
                      {visibleCols.bomCode && <td className="py-2.5 px-3.5" />}
                      {visibleCols.clientName && <td className="py-2.5 px-3.5" />}
                      {visibleCols.componentStatus && <td className="py-2.5 px-3.5" />}
                      {visibleCols.qty && (
                        <td className={UI_CONTRAST.tableFooter.totalCell}>
                          {formatQty(totalFilteredQty)}
                        </td>
                      )}
                      {visibleCols.unit && <td className="py-2.5 px-3.5" />}
                      {visibleCols.status && <td className="py-2.5 px-3.5" />}
                      <td className="py-2.5 pl-2 pr-4" />
                    </tr>
                  </tfoot>
                )}
              </table>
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
                          {t(col.labelKey)}
                        </span>
                        <span className="text-[11px] font-mono text-slate-500">
                          {items.length}
                        </span>
                      </div>
                      {items.map((mo) => {
                        const prod = productMap.get(mo.productId);
                        const comp = getMoComponentPresentation(mo.materialStatus, language);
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
                              {formatRelativeScheduleLabel(mo.scheduledDate, todayIso, language)}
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
                {!isTradingCompany && (onBulkReplaceBomComponent || (canImportData && getToken)) && (
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    {canImportData && getToken && (
                      <button
                        type="button"
                        onClick={() => setShowBomImportDialog(true)}
                        className="px-3.5 py-1.5 text-xs font-semibold border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 rounded inline-flex items-center gap-1.5"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        {t('manufacturing.bom.importBtn')}
                      </button>
                    )}
                    {onBulkReplaceBomComponent && (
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
                        {bulkOpen ? t('manufacturing.view.bulkReplaceClose') : t('manufacturing.view.bulkReplaceOpen')}
                      </button>
                    )}
                  </div>
                )}

                {bulkOpen && onBulkReplaceBomComponent && (
                  <div className="bg-white border border-[#017E84]/40 rounded p-4 space-y-3 text-xs shadow-xs">
                    <div className="font-semibold text-slate-900">
                      {t('manufacturing.view.bulkReplaceTitle')}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          {t('manufacturing.view.bulkOldComp')}
                        </label>
                        <OdooMany2One<LookupProductItem>
                          entity="products"
                          source="manufacturing"
                          value={bulkFromId || null}
                          selectedLabel={(() => {
                            const p = data.products.find((item) => item.id === bulkFromId);
                            return p ? `[${p.sku}] ${p.name}` : '';
                          })()}
                          onChange={(id) => setBulkFromId(id ?? 0)}
                          getLabel={(p) => `[${p.sku}] ${p.name}`}
                          getSublabel={(p) => p.uom}
                          inputClassName="w-full px-2 py-1.5 border border-slate-300 rounded bg-white text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          {t('manufacturing.view.bulkNewComp')}
                        </label>
                        <OdooMany2One<LookupProductItem>
                          entity="products"
                          source="manufacturing"
                          value={bulkToId || null}
                          selectedLabel={(() => {
                            const p = data.products.find((item) => item.id === bulkToId);
                            return p ? `[${p.sku}] ${p.name}` : '';
                          })()}
                          onChange={(id) => setBulkToId(id ?? 0)}
                          getLabel={(p) => `[${p.sku}] ${p.name}`}
                          getSublabel={(p) => p.uom}
                          inputClassName="w-full px-2 py-1.5 border border-slate-300 rounded bg-white text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          {t('manufacturing.view.bulkRatio')}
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
                          {t('manufacturing.view.bulkReason')}
                        </label>
                        <input
                          type="text"
                          value={bulkReason}
                          onChange={(e) => setBulkReason(e.target.value)}
                          placeholder={t('manufacturing.view.bulkReasonPlaceholder')}
                          className="w-full px-2 py-1.5 border border-slate-300 rounded"
                        />
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] text-slate-500">
                        {bulkBomIds.length > 0
                          ? t('manufacturing.view.bulkScopeSelected', { n: bulkBomIds.length })
                          : t('manufacturing.view.bulkScopeAll')}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setBulkOpen(false)}
                          className="px-3 py-1.5 border border-slate-300 rounded bg-white hover:bg-slate-50"
                        >
                          {t('common.cancel')}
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
                            ? t('manufacturing.view.bulkProcessing')
                            : t('manufacturing.view.bulkRunBtn')}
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
                        <th className="py-2.5 px-4">{t('manufacturing.view.expBomCode')}</th>
                        <th className="py-2.5 px-4">{t('manufacturing.view.bomColType')}</th>
                        <th className="py-2.5 px-4">{t('manufacturing.view.bomColVersionStatus')}</th>
                        <th className="py-2.5 px-4">{t('manufacturing.view.cfFinishedGood')}</th>
                        <th className="py-2.5 px-4">{t('manufacturing.view.bomColClient')}</th>
                        <th className="py-2.5 px-4">{t('manufacturing.view.bomColForm')}</th>
                        <th className="py-2.5 px-4">{t('manufacturing.bom.bpomStatus')}</th>
                        <th className="py-2.5 px-4 text-right">{t('manufacturing.view.bomColBatchBasis')}</th>
                        <th className="py-2.5 px-4 text-right">{t('manufacturing.bom.maklonFeePerUnit')}</th>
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
                                    {isActiveVer ? t('common.active') : b.versionStatus || t('manufacturing.view.bomArchived')}
                                  </span>
                                </td>
                                <td className="py-2.5 px-4 font-medium text-slate-900">
                                  {fg?.name}
                                </td>
                                <td className="py-2.5 px-4 text-slate-700">
                                  {client?.name || t('manufacturing.bom.generalFormula')}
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

            {viewMode === 'form' && selectedBomId !== null && !selectedBom && (
              <div className="bg-white border border-slate-200 rounded p-8 flex items-center justify-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{t('bom.detail.loadingCopy')}</span>
              </div>
            )}

            {viewMode === 'form' && selectedBom && (
              <div className="w-full min-w-0 space-y-3">
                {!isTradingCompany && (
                  <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
                    <div className="flex items-center gap-2">
                      {onCreateBomVersion && (
                        <button
                          type="button"
                          onClick={() => setBomVerOpen((p) => !p)}
                          className="px-3.5 py-1.5 text-xs font-semibold bg-[#017E84] text-white rounded hover:bg-[#01666b]"
                        >
                          {bomVerOpen ? t('manufacturing.view.bomCloseVerForm') : t('manufacturing.view.bomNewVerBtn')}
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
                            ? t('manufacturing.view.bomActivating')
                            : t('manufacturing.view.bomActivateBtn')}
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {bomVerOpen && onCreateBomVersion && (
                  <div className="bg-white border border-[#017E84]/40 rounded p-4 space-y-3 text-xs print:hidden">
                    <div className="font-semibold text-slate-900">
                      {t('manufacturing.view.bomNewVerTitle', {
                        code: selectedBom.code,
                        ver: selectedBom.version || 'v1.0',
                      })}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-[11px] text-slate-600 mb-1">
                          {t('manufacturing.view.bomVerNumLabel')}
                        </label>
                        <input
                          type="text"
                          placeholder={t('manufacturing.view.bomVerNumPlaceholder')}
                          value={bomVerName}
                          onChange={(e) => setBomVerName(e.target.value)}
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-600 mb-1">
                          {t('manufacturing.view.bomColBatchBasis')}
                        </label>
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
                          {t('manufacturing.bom.maklonFeePerUnit')}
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
                          {t('manufacturing.view.bomActivateNow')}
                        </label>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <input
                        type="text"
                        placeholder={t('manufacturing.view.bomVerNotesPlaceholder')}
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
                          ? t('common.saving')
                          : t('manufacturing.view.bomSaveNewVer')}
                      </button>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-4 items-start print:block">
                <div className="bg-white border border-slate-300 rounded shadow-xs p-6 sm:p-8 print:border-0 print:shadow-none print:p-0 min-w-0">
                  {bomIsArchived && (
                    <div className="mb-4 px-3 py-2 rounded border border-amber-200 bg-amber-50 text-amber-900 text-xs flex items-center gap-2 print:hidden">
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                      <span>{t('bom.edit.archivedReadOnly')}</span>
                    </div>
                  )}
                  {bomEditError && (
                    <div className="mb-4 px-3 py-2.5 rounded border border-rose-200 bg-rose-50 text-rose-800 text-xs flex items-start justify-between gap-2 print:hidden">
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                        <span>{bomEditError}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setBomEditError(null)}
                        className="text-rose-500 hover:text-rose-700"
                        aria-label={t('common.close')}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs text-slate-500 font-medium">Bill of Materials</div>
                      <h2 className="text-2xl font-bold font-mono text-slate-900 mt-0.5">
                        {selectedBom.code} — {productMap.get(selectedBom.productId)?.name}
                      </h2>
                    </div>
                    <div className="flex items-center gap-2">
                      {isBomDirty && (
                        <span className="px-2.5 py-1 rounded text-[11px] font-semibold bg-amber-50 border border-amber-200 text-amber-800 print:hidden">
                          {t('bom.edit.unsavedBadge')}
                        </span>
                      )}
                      <span
                        className={`px-3 py-1 rounded text-xs font-semibold border ${
                          selectedBom.isActive !== false && !bomIsArchived
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            : 'bg-slate-100 border-slate-200 text-slate-600'
                        }`}
                      >
                        {selectedBom.version || 'v1.0'} ·{' '}
                        {selectedBom.isActive !== false && !bomIsArchived
                          ? t('manufacturing.view.bomActiveVersion')
                          : selectedBom.versionStatus || t('manufacturing.view.bomArchived')}
                      </span>
                    </div>
                  </div>
                  <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-3 text-xs">
                    {/* Left column: Product, Quantity (Batch Basis), Reference, Company */}
                    <div className="space-y-3">
                      <div className="grid grid-cols-3 border-b border-slate-100 pb-2 items-center">
                        <span className="font-semibold text-slate-700">{t('manufacturing.view.colProduct')}</span>
                        <span className="col-span-2 text-[#017E84] font-medium">
                          {productMap.get(selectedBom.productId)?.sku ? (
                            <span className="font-mono text-slate-500 mr-1">
                              [{productMap.get(selectedBom.productId)?.sku}]
                            </span>
                          ) : null}
                          {productMap.get(selectedBom.productId)?.name}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 border-b border-slate-100 pb-2 items-center">
                        <span className="font-semibold text-slate-700">{t('manufacturing.view.bomColBatchBasis')}</span>
                        <div className="col-span-2 flex items-center gap-2">
                          {canEditSelectedBom && bomEditHeader ? (
                            <>
                              <input
                                type="number"
                                min="0.01"
                                step="any"
                                aria-label={t('manufacturing.view.bomColBatchBasis')}
                                value={bomEditHeader.batchSize}
                                onChange={(e) =>
                                  setBomEditHeader((prev) =>
                                    prev ? { ...prev, batchSize: e.target.value } : prev
                                  )
                                }
                                className="w-28 px-2 py-1 border border-slate-300 rounded bg-white font-mono text-right tabular-nums text-xs print:border-0 print:px-0"
                              />
                              <span className="text-slate-600">
                                {productMap.get(selectedBom.productId)?.uom}
                              </span>
                            </>
                          ) : (
                            <span className="font-mono tabular-nums">
                              {formatQty(selectedBom.batchSize)}{' '}
                              {productMap.get(selectedBom.productId)?.uom}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="grid grid-cols-3 border-b border-slate-100 pb-2 items-center">
                        <span className="font-semibold text-slate-700">{t('bom.detail.reference')}</span>
                        <span className="col-span-2 font-mono font-medium text-slate-900">
                          {selectedBom.code}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 border-b border-slate-100 pb-2 items-center">
                        <span className="font-semibold text-slate-700">{t('bom.detail.company')}</span>
                        <span className="col-span-2 text-slate-800">
                          {(() => {
                            const comp = selectedBom.companyId
                              ? companyMap.get(selectedBom.companyId)
                              : undefined;
                            if (comp) return comp.shortName || comp.legalName || comp.code;
                            if (selectedBom.isShared || !selectedBom.companyId) {
                              return t('boms.browser.companyShared');
                            }
                            return '-';
                          })()}
                        </span>
                      </div>
                    </div>

                    {/* Right column: BoM Type, Client Owner, Dosage Form & BPOM */}
                    <div className="space-y-3">
                      <div className="grid grid-cols-3 border-b border-slate-100 pb-2 items-center">
                        <span className="font-semibold text-slate-700">{t('manufacturing.view.bomTypeLabel')}</span>
                        <div className="col-span-2 flex flex-wrap items-center gap-2">
                          {canEditSelectedBom && bomEditHeader ? (
                            <>
                              <select
                                aria-label={t('manufacturing.view.bomTypeLabel')}
                                value={bomEditHeader.bomType}
                                onChange={(e) =>
                                  setBomEditHeader((prev) =>
                                    prev
                                      ? {
                                          ...prev,
                                          bomType: e.target.value as
                                            | 'manufacture'
                                            | 'kit'
                                            | 'subcontract',
                                        }
                                      : prev
                                  )
                                }
                                className="px-2 py-1 border border-slate-300 rounded bg-white text-xs font-medium text-slate-800 print:border-0 print:px-0 print:appearance-none"
                              >
                                <option value="manufacture">Manufacture</option>
                                <option value="kit">Kit (Phantom)</option>
                                {selectedBom.bomType === 'subcontract' && (
                                  <option value="subcontract">Subcontract</option>
                                )}
                              </select>
                              {onUpdateBomType && selectedBom.bomType === 'subcontract' && (
                                <div className="min-w-[200px] print:hidden">
                                  <OdooMany2One<LookupPartnerItem>
                                    entity="partners"
                                    source="manufacturing"
                                    value={selectedBom.subcontractVendorId || null}
                                    selectedLabel={
                                      selectedBom.subcontractVendorId
                                        ? data.partners.find(
                                            (p) => p.id === selectedBom.subcontractVendorId
                                          )?.name || ''
                                        : ''
                                    }
                                    disabled={busyId === `bom-type-${selectedBom.id}`}
                                    allowClear
                                    extraParams={MFG_SUPPLIER_PARAMS}
                                    placeholder={t('manufacturing.view.bomSelectVendor')}
                                    onChange={(id) =>
                                      onUpdateBomType(selectedBom.id, {
                                        bomType: 'subcontract',
                                        subcontractVendorId: id ?? null,
                                      })
                                    }
                                    getLabel={(p) => p.name}
                                    getSublabel={(p) => p.city || p.partnerType}
                                    inputClassName="w-full px-2 py-1 border border-slate-300 rounded bg-white text-xs text-slate-800"
                                  />
                                </div>
                              )}
                            </>
                          ) : (
                            <span className="px-2 py-0.5 rounded border border-slate-200 bg-slate-50 font-medium capitalize">
                              {selectedBom.bomType || 'manufacture'}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="grid grid-cols-3 border-b border-slate-100 pb-2 items-center">
                        <span className="font-semibold text-slate-700">{t('manufacturing.bom.ownerClient')}</span>
                        <div className="col-span-2">
                          {canEditSelectedBom && bomEditHeader ? (
                            <OdooMany2One<LookupPartnerItem>
                              entity="partners"
                              source="manufacturing"
                              value={bomEditHeader.clientId}
                              selectedLabel={
                                bomEditHeader.clientId
                                  ? partnerMap.get(bomEditHeader.clientId)?.name || ''
                                  : ''
                              }
                              allowClear
                              placeholder={t('bom.edit.clientGeneralOpt')}
                              onChange={(id) =>
                                setBomEditHeader((prev) =>
                                  prev ? { ...prev, clientId: id ?? null } : prev
                                )
                              }
                              getLabel={(p) => p.name}
                              getSublabel={(p) => p.city || p.partnerType}
                              inputClassName="w-full px-2 py-1 border border-slate-300 rounded bg-white text-xs text-slate-800 print:border-0 print:px-0"
                            />
                          ) : (
                            <span>
                              {selectedBom.clientId
                                ? partnerMap.get(selectedBom.clientId)?.name
                                : t('manufacturing.bom.generalFormula')}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="grid grid-cols-3 border-b border-slate-100 pb-2 items-center">
                        <span className="font-semibold text-slate-700">{t('manufacturing.view.bomDosageAndBpom')}</span>
                        <div className="col-span-2 flex flex-wrap items-center gap-2">
                          {canEditSelectedBom && bomEditHeader ? (
                            <>
                              <select
                                aria-label={t('manufacturing.bom.dosageForm')}
                                value={bomEditHeader.dosageForm}
                                onChange={(e) =>
                                  setBomEditHeader((prev) =>
                                    prev ? { ...prev, dosageForm: e.target.value } : prev
                                  )
                                }
                                className="px-2 py-1 border border-slate-300 rounded bg-white text-xs text-slate-800 print:border-0 print:px-0 print:appearance-none"
                              >
                                {!(BOM_DOSAGE_FORMS as readonly string[]).includes(
                                  bomEditHeader.dosageForm
                                ) && (
                                  <option value={bomEditHeader.dosageForm}>
                                    {bomEditHeader.dosageForm}
                                  </option>
                                )}
                                {BOM_DOSAGE_FORMS.map((opt) => (
                                  <option key={opt} value={opt}>
                                    {opt}
                                  </option>
                                ))}
                              </select>
                              <select
                                aria-label={t('manufacturing.bom.bpomStatus')}
                                value={bomEditHeader.bpomStatus}
                                onChange={(e) =>
                                  setBomEditHeader((prev) =>
                                    prev ? { ...prev, bpomStatus: e.target.value } : prev
                                  )
                                }
                                className="px-2 py-1 border border-slate-300 rounded bg-white text-xs text-slate-800 print:border-0 print:px-0 print:appearance-none"
                              >
                                {!(BOM_BPOM_STATUSES as readonly string[]).includes(
                                  bomEditHeader.bpomStatus
                                ) && (
                                  <option value={bomEditHeader.bpomStatus}>
                                    {bomEditHeader.bpomStatus}
                                  </option>
                                )}
                                {BOM_BPOM_STATUSES.map((opt) => (
                                  <option key={opt} value={opt}>
                                    {opt}
                                  </option>
                                ))}
                              </select>
                            </>
                          ) : (
                            <span>
                              {selectedBom.dosageForm} · {selectedBom.bpomStatus}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {selectedBom.bomType === 'subcontract' && !isTradingCompany && (
                    <div className="mt-5 p-4 rounded border border-indigo-200 bg-indigo-50/50 space-y-3 text-xs print:hidden">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-semibold text-indigo-900">
                            {t('manufacturing.view.bomSubFlowTitle')}
                          </div>
                          <div className="text-[11px] text-indigo-700">
                            Vendor:{' '}
                            {selectedBom.subcontractVendorId
                              ? partnerMap.get(selectedBom.subcontractVendorId)?.name || '-'
                              : t('manufacturing.view.bomVendorNotSet')}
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
                              placeholder={t('manufacturing.view.bomCostPerUnitPlaceholder')}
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
                                ? t('manufacturing.sub.newMoCreating')
                                : t('manufacturing.view.bomCreateSubPoBtn')}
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
                                        {t('manufacturing.view.bomResupplyBtn')}
                                      </button>
                                    )}
                                    {onReceiveSubcontractPo && po.state !== 'received' && (
                                      <button
                                        type="button"
                                        disabled={busyId === `sub-receive-${po.id}`}
                                        onClick={() => onReceiveSubcontractPo(po.id)}
                                        className="px-2.5 py-1 bg-emerald-700 text-white rounded font-semibold hover:bg-emerald-800 disabled:opacity-50"
                                      >
                                        {t('manufacturing.view.bomReceiveFgBtn')}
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

                  {/* Odoo-style BoM Notebook Tabs */}
                  <div
                    role="tablist"
                    aria-label={t('bom.detail.tabsAria')}
                    className="mt-8 border-b border-slate-200 flex items-center gap-1 overflow-x-auto print:hidden"
                  >
                    {(
                      [
                        { key: 'components', label: t('bom.detail.tabComponents') },
                        { key: 'operations', label: t('bom.detail.tabOperations') },
                        { key: 'byproducts', label: t('bom.detail.tabByproducts') },
                        { key: 'miscellaneous', label: t('bom.detail.tabMiscellaneous') },
                      ] as const
                    ).map((tab) => {
                      const active = bomDetailTab === tab.key;
                      return (
                        <button
                          key={tab.key}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => handleSelectBomDetailTab(tab.key)}
                          className={`px-4 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap -mb-px ${
                            active
                              ? 'border-[#714B67] text-[#714B67] bg-white'
                              : 'border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300'
                          }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Tab: Components */}
                  <div
                    role="tabpanel"
                    className={
                      bomDetailTab === 'components' ? 'mt-5 block print:block' : 'mt-5 hidden print:block'
                    }
                  >
                    <div className="hidden print:block border-b border-slate-200 pb-2 text-xs font-semibold text-[#714B67]">
                      {t('manufacturing.view.bomCompSectionTitle')}
                    </div>
                    <table className="w-full text-left border-collapse text-xs mt-3">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                          {canEditSelectedBom && <th className="py-2 pr-2 w-12 print:hidden" />}
                          <th className="py-2 pr-4">{t('manufacturing.bom.component')}</th>
                          <th className="py-2 px-4">{t('manufacturing.view.bomSupplySource')}</th>
                          <th className="py-2 px-4">{t('manufacturing.view.bomAltGroup')}</th>
                          <th className="py-2 px-4 text-right">{t('manufacturing.view.bomDosageAmount')}</th>
                          <th className="py-2 px-4 text-right">{t('manufacturing.view.bomAllowancePct')}</th>
                          <th className="py-2 pl-4 text-right">{t('manufacturing.view.bomFactoryCost')}</th>
                          {canEditSelectedBom && <th className="py-2 pl-2 w-8 print:hidden" />}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {bomEditLines.map((line, idx) => {
                          const comp = productMap.get(line.componentId);
                          const unitCost = comp?.unitCost ?? line.unitCost ?? 0;
                          const displaySku = comp?.sku || line.sku;
                          const displayName = comp?.name || line.name;
                          const displayUom = comp?.uom || line.uom;
                          const qtyNum = Number(line.qtyPerBatch || 0);
                          const isClient = line.supplySource === 'client_provided';
                          const isTradingOwned = line.supplySource === 'trading_owned';
                          const cost =
                            isClient || isTradingOwned
                              ? 0
                              : Math.round((Number.isFinite(qtyNum) ? qtyNum : 0) * unitCost);
                          return (
                            <tr
                              key={line.key}
                              draggable={canEditSelectedBom}
                              onDragStart={() => {
                                if (canEditSelectedBom) setBomDragIndex(idx);
                              }}
                              onDragOver={(e) => {
                                if (canEditSelectedBom) e.preventDefault();
                              }}
                              onDrop={() => {
                                if (canEditSelectedBom && bomDragIndex !== null) {
                                  moveBomLine(bomDragIndex, idx);
                                  setBomDragIndex(null);
                                }
                              }}
                              onDragEnd={() => setBomDragIndex(null)}
                              className={bomDragIndex === idx ? 'bg-slate-100/80 opacity-70' : ''}
                            >
                              {canEditSelectedBom && (
                                <td className="py-2 pr-2 align-middle print:hidden">
                                  <div className="flex items-center gap-0.5 text-slate-400">
                                    <span
                                      title={t('bom.edit.dragHandle')}
                                      className="cursor-grab active:cursor-grabbing hover:text-slate-600"
                                    >
                                      <GripVertical className="w-3.5 h-3.5" />
                                    </span>
                                    <div className="flex flex-col">
                                      <button
                                        type="button"
                                        disabled={idx === 0}
                                        onClick={() => moveBomLine(idx, idx - 1)}
                                        aria-label={t('bom.edit.moveUp')}
                                        title={t('bom.edit.moveUp')}
                                        className="hover:text-slate-700 disabled:opacity-25 leading-none"
                                      >
                                        <ArrowUp className="w-2.5 h-2.5" />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={idx === bomEditLines.length - 1}
                                        onClick={() => moveBomLine(idx, idx + 1)}
                                        aria-label={t('bom.edit.moveDown')}
                                        title={t('bom.edit.moveDown')}
                                        className="hover:text-slate-700 disabled:opacity-25 leading-none"
                                      >
                                        <ArrowDown className="w-2.5 h-2.5" />
                                      </button>
                                    </div>
                                  </div>
                                </td>
                              )}
                              <td className="py-2.5 pr-4 font-medium text-slate-900">
                                {displaySku ? (
                                  <span className="font-mono text-slate-500 mr-1">
                                    [{displaySku}]
                                  </span>
                                ) : null}
                                {displayName}
                              </td>
                              <td className="py-2.5 px-4">
                                {canEditSelectedBom ? (
                                  <select
                                    aria-label={t('manufacturing.view.bomSupplySource')}
                                    value={line.supplySource}
                                    onChange={(e) => {
                                      const val = e.target.value as
                                        | 'factory_stock'
                                        | 'client_provided'
                                        | 'trading_owned';
                                      setBomEditLines((prev) =>
                                        prev.map((row, i) =>
                                          i === idx ? { ...row, supplySource: val } : row
                                        )
                                      );
                                    }}
                                    className="px-1.5 py-1 border border-slate-200 rounded bg-white text-[11px] font-medium text-slate-800 print:border-0 print:px-0 print:appearance-none"
                                  >
                                    <option value="factory_stock">
                                      {t('manufacturing.bom.sourceFactory')}
                                    </option>
                                    <option value="client_provided">
                                      {t('manufacturing.bom.sourceClient')}
                                    </option>
                                    <option value="trading_owned">
                                      {t('manufacturing.view.bomSourceTrading')}
                                    </option>
                                  </select>
                                ) : (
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
                                      ? t('manufacturing.bom.sourceClient')
                                      : isTradingOwned
                                        ? t('manufacturing.view.bomSourceTrading')
                                        : t('manufacturing.bom.sourceFactory')}
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-4">
                                {canEditSelectedBom ? (
                                  <input
                                    type="text"
                                    value={line.alternativeGroup}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setBomEditLines((prev) =>
                                        prev.map((row, i) =>
                                          i === idx ? { ...row, alternativeGroup: val } : row
                                        )
                                      );
                                    }}
                                    placeholder={t('manufacturing.view.bomAltPlaceholder')}
                                    className="w-28 px-1.5 py-1 border border-slate-200 rounded text-[11px] font-mono bg-white print:border-0 print:px-0"
                                  />
                                ) : (
                                  <span className="font-mono text-[11px] text-slate-600">
                                    {line.alternativeGroup || '—'}
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                                {canEditSelectedBom ? (
                                  <div className="inline-flex items-center justify-end gap-1.5">
                                    <input
                                      type="number"
                                      min="0.001"
                                      step="any"
                                      aria-label={t('manufacturing.view.bomDosageAmount')}
                                      value={line.qtyPerBatch}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        setBomEditLines((prev) =>
                                          prev.map((row, i) =>
                                            i === idx ? { ...row, qtyPerBatch: val } : row
                                          )
                                        );
                                      }}
                                      className="w-24 px-1.5 py-1 border border-slate-200 rounded bg-white text-right text-[11px] font-mono print:border-0 print:px-0"
                                    />
                                    <span className="text-slate-500 font-sans text-[11px]">
                                      {displayUom}
                                    </span>
                                  </div>
                                ) : (
                                  <>
                                    {formatQty(line.qtyPerBatch)} {displayUom}
                                  </>
                                )}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono tabular-nums text-amber-700 whitespace-nowrap">
                                {canEditSelectedBom ? (
                                  <div className="inline-flex items-center justify-end gap-1">
                                    <input
                                      type="number"
                                      min="0"
                                      max="100"
                                      step="0.01"
                                      aria-label={t('manufacturing.view.bomAllowancePct')}
                                      value={line.allowancePct}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        setBomEditLines((prev) =>
                                          prev.map((row, i) =>
                                            i === idx ? { ...row, allowancePct: val } : row
                                          )
                                        );
                                      }}
                                      className="w-16 px-1.5 py-1 border border-slate-200 rounded bg-white text-right text-[11px] font-mono print:border-0 print:px-0"
                                    />
                                    <span>%</span>
                                  </div>
                                ) : (
                                  <>{Number(line.allowancePct || 0).toFixed(2)}%</>
                                )}
                              </td>
                              <td className="py-2.5 pl-4 text-right font-mono tabular-nums whitespace-nowrap">
                                {isClient
                                  ? t('manufacturing.view.bomCostClientZero')
                                  : isTradingOwned
                                    ? t('manufacturing.view.bomCostTradingZero')
                                    : formatIDR(cost)}
                              </td>
                              {canEditSelectedBom && (
                                <td className="py-2 pl-2 text-right print:hidden">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setBomEditLines((prev) => prev.filter((_, i) => i !== idx))
                                    }
                                    aria-label={t('bom.edit.removeLine')}
                                    title={t('bom.edit.removeLine')}
                                    className="p-1 text-slate-400 hover:text-rose-600 rounded"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </td>
                              )}
                            </tr>
                          );
                        })}
                        {canEditSelectedBom && (
                          <tr className="print:hidden">
                            <td colSpan={8} className="py-2.5">
                              {bomAddLineOpen ? (
                                <div className="flex flex-wrap items-center gap-2 max-w-lg">
                                  <div className="flex-1 min-w-[260px]">
                                    <OdooMany2One<LookupProductItem>
                                      entity="products"
                                      source="manufacturing"
                                      value={null}
                                      placeholder={t('bom.edit.selectComponentPh')}
                                      onChange={(_id, item) => {
                                        if (!item) return;
                                        const seq = bomLineKeySeqRef.current++;
                                        setBomEditLines((prev) => [
                                          ...prev,
                                          {
                                            key: `new-${seq}-${item.id}`,
                                            id: null,
                                            componentId: item.id,
                                            sku: item.sku || '',
                                            name: item.name,
                                            uom: item.uom || '',
                                            unitCost: Number(item.unitCost || 0),
                                            qtyPerBatch: '1',
                                            allowancePct: '0',
                                            supplySource: 'factory_stock',
                                            alternativeGroup: '',
                                            notes: '',
                                          },
                                        ]);
                                        setBomAddLineOpen(false);
                                      }}
                                      getLabel={(p) => `[${p.sku}] ${p.name}`}
                                      getSublabel={(p) => p.uom}
                                      inputClassName="w-full px-2.5 py-1.5 border border-[#017E84]/60 rounded bg-white text-xs text-slate-900"
                                    />
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => setBomAddLineOpen(false)}
                                    className="px-2.5 py-1.5 text-xs text-slate-600 border border-slate-300 rounded hover:bg-slate-50"
                                  >
                                    {t('bom.edit.cancelAddLine')}
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setBomAddLineOpen(true)}
                                  style={{ color: accentColor }}
                                  className="inline-flex items-center gap-1 text-xs font-semibold hover:underline"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>{t('bom.edit.addLine')}</span>
                                </button>
                              )}
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Tab: Operations (Workcenter & Durasi Ekspektasi) */}
                  <div
                    role="tabpanel"
                    className={
                      bomDetailTab === 'operations' ? 'mt-5 block print:block' : 'mt-5 hidden print:block'
                    }
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                      <div>
                        <div className="text-xs font-semibold text-[#714B67]">
                          {t('manufacturing.view.bomRoutingTitle')}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {t('manufacturing.view.bomRoutingDesc')}
                        </div>
                      </div>
                      {!isTradingCompany && onSaveBomOperations && (
                        <div className="flex items-center gap-2 print:hidden">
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
                                    {t('manufacturing.view.bomFillDefaultRouting')}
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
                                <span>{t('manufacturing.view.bomEditRouting')}</span>
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => setBomRoutingEditing(false)}
                                className="px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-semibold"
                              >
                                {t('common.cancel')}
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
                                  ? t('common.saving')
                                  : t('manufacturing.view.bomSaveRouting')}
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
                                <th className="py-2 px-3">{t('manufacturing.view.bomOpOperation')}</th>
                                <th className="py-2 px-3">Workcenter</th>
                                <th className="py-2 px-3 text-right">{t('manufacturing.view.bomOpExpectedDur')}</th>
                                <th className="py-2 pl-3">{t('common.notes')}</th>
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
                                      {t('manufacturing.view.bomMinutes', {
                                        n: Number(op.durationExpectedMin || 0).toFixed(0),
                                      })}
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
                                    {t('manufacturing.view.bomRoutingEmpty')}
                                  </td>
                                </tr>
                              )}
                            </tbody>
                            {ops.length > 0 && (
                              <tfoot>
                                <tr className="border-t border-slate-200 bg-slate-50/70 font-semibold text-slate-800">
                                  <td colSpan={3} className="py-2 px-3 text-right">
                                    {t('manufacturing.view.bomRoutingTotal')}
                                  </td>
                                  <td className="py-2 px-3 text-right font-mono tabular-nums">
                                    {t('manufacturing.view.bomMinutes', { n: totalMin.toFixed(0) })}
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
                                title={t('manufacturing.view.bomOpSeqTitle')}
                                className="no-spinner w-full px-2 py-1 border border-slate-300 rounded bg-white font-mono text-right"
                              />
                            </div>
                            <div className="col-span-10 sm:col-span-4">
                              <input
                                type="text"
                                value={row.name}
                                placeholder={t('manufacturing.view.bomOpNamePlaceholder')}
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
                                <option value={0}>{t('manufacturing.view.bomSelectWc')}</option>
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
                                placeholder={t('manufacturing.view.bomMinutesLabel')}
                                title={t('manufacturing.view.bomDurTitle')}
                                className="no-spinner w-full px-2 py-1 border border-slate-300 rounded bg-white font-mono text-right"
                              />
                            </div>
                            <div className="col-span-2 sm:col-span-2 flex items-center justify-end gap-1">
                              <input
                                type="text"
                                value={row.notes}
                                placeholder={t('common.notes')}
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
                                title={t('manufacturing.view.bomDeleteOpTitle')}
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
                          <span>{t('manufacturing.view.bomAddRoutingOp')}</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Tab: By-products (Produk Sampingan) */}
                  <div
                    role="tabpanel"
                    className={
                      bomDetailTab === 'byproducts' ? 'mt-5 block print:block' : 'mt-5 hidden print:block'
                    }
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                      <div>
                        <div className="text-xs font-semibold text-[#714B67]">
                          {t('manufacturing.view.bomByproductTitle')}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {t('manufacturing.view.bomByproductDesc')}
                        </div>
                      </div>
                      {!isTradingCompany && onSaveBomByproducts && (
                        <div className="flex items-center gap-2 print:hidden">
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
                              {t('manufacturing.view.bomEditByproduct')}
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
                                {t('common.cancel')}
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
                                      t('manufacturing.view.bomErrCostShare', {
                                        pct: total.toFixed(2),
                                      })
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
                                {t('manufacturing.view.bomSaveByproduct')}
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
                                <th className="py-2 pr-3">{t('manufacturing.view.bomByproductCol')}</th>
                                <th className="py-2 px-3 text-right">{t('manufacturing.view.bomByproductQtyBatch')}</th>
                                <th className="py-2 px-3 text-right">Cost Share (%)</th>
                                <th className="py-2 pl-3">{t('common.notes')}</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {bps.map((bp) => (
                                <tr key={bp.id}>
                                  <td className="py-2 pr-3 font-medium text-slate-900">
                                    {productMap.get(bp.productId)?.name ||
                                      t('manufacturing.sub.productFallback', { id: bp.productId })}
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
                                    {t('manufacturing.view.bomByproductEmpty')}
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
                            <div className="col-span-5">
                              <OdooMany2One<LookupProductItem>
                                entity="products"
                                source="manufacturing"
                                value={row.productId || null}
                                selectedLabel={(() => {
                                  const p = data.products.find((item) => item.id === row.productId);
                                  return p ? `${p.name} (${p.uom})` : '';
                                })()}
                                onChange={(id) => {
                                  const next = [...bpDraft];
                                  next[idx].productId = id ?? 0;
                                  setBpDraft(next);
                                }}
                                getLabel={(p) => `${p.name} (${p.uom})`}
                                getSublabel={(p) => p.sku}
                                inputClassName="w-full px-2 py-1 border border-slate-300 rounded bg-white text-xs"
                              />
                            </div>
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
                              placeholder={t('common.notes')}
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
                          <Plus className="w-3.5 h-3.5" /> {t('manufacturing.view.bomAddByproduct')}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Tab: Miscellaneous */}
                  <div
                    role="tabpanel"
                    className={
                      bomDetailTab === 'miscellaneous' ? 'mt-5 space-y-8 block print:hidden' : 'mt-5 hidden print:hidden'
                    }
                  >
                    <div>
                      <div className="border-b border-slate-200 pb-2 text-xs font-semibold text-[#714B67]">
                        {t('manufacturing.view.bomConsumptionCtrl')}
                      </div>
                      <div
                        role="radiogroup"
                        aria-label={t('manufacturing.view.bomConsumptionAria')}
                        className="mt-4 space-y-2.5 max-w-xl"
                      >
                        {(
                          [
                            {
                              value: 'flexible' as const,
                              label: t('bom.detail.consAllowed'),
                              hint: t('bom.detail.consAllowedHint'),
                            },
                            {
                              value: 'warning' as const,
                              label: t('bom.detail.consWarning'),
                              hint: t('bom.detail.consWarningHint'),
                            },
                            {
                              value: 'strict' as const,
                              label: t('bom.detail.consBlocked'),
                              hint: t('bom.detail.consBlockedHint'),
                            },
                          ] as const
                        ).map((opt) => {
                          const currentMode =
                            canEditSelectedBom && bomEditHeader
                              ? bomEditHeader.consumption
                              : selectedBom.consumption === 'warning' ||
                                  selectedBom.consumption === 'strict'
                                ? selectedBom.consumption
                                : 'flexible';
                          const checked = currentMode === opt.value;
                          const disabled = !canEditSelectedBom;
                          return (
                            <label
                              key={opt.value}
                              className={`flex items-start gap-2.5 p-3 rounded border text-xs transition-colors ${
                                checked
                                  ? 'border-[#714B67]/50 bg-[#714B67]/5 text-slate-900'
                                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                              } ${disabled ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer'}`}
                            >
                              <input
                                type="radio"
                                name={`bom-consumption-${selectedBom.id}`}
                                value={opt.value}
                                checked={checked}
                                disabled={disabled}
                                onChange={() => {
                                  if (canEditSelectedBom) {
                                    setBomEditHeader((prev) =>
                                      prev ? { ...prev, consumption: opt.value } : prev
                                    );
                                  }
                                }}
                                className="mt-0.5 accent-[#714B67]"
                              />
                              <span className="space-y-0.5">
                                <span className="block font-semibold">{opt.label}</span>
                                <span className="block text-[11px] text-slate-500">
                                  {opt.hint}
                                </span>
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    {/* Log Perubahan BoM */}
                    <div>
                      <div className="border-b border-slate-200 pb-2 text-xs font-semibold text-[#714B67]">
                        {t('manufacturing.view.bomLogTitle')}
                      </div>
                      <p className="mt-2 text-[11px] text-slate-500 print:hidden">
                        {t('bom.chatter.miscHint')}
                      </p>
                      <table className="w-full text-left border-collapse text-xs mt-3">
                        <thead>
                          <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                            <th className="py-2 pr-3">{t('manufacturing.view.bomLogTime')}</th>
                            <th className="py-2 px-3">{t('manufacturing.view.bomLogUser')}</th>
                            <th className="py-2 px-3">{t('manufacturing.view.bomLogField')}</th>
                            <th className="py-2 px-3">{t('manufacturing.view.bomLogOld')}</th>
                            <th className="py-2 pl-3">{t('manufacturing.view.bomLogNew')}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {(data.bomChangeLogs || [])
                            .filter((lg) => lg.bomId === selectedBom.id)
                            .slice(0, 50)
                            .map((lg) => {
                              const badgeCls =
                                lg.fieldName === 'Component +'
                                  ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                                  : lg.fieldName === 'Component -'
                                    ? 'text-rose-700 bg-rose-50 border-rose-200'
                                    : lg.fieldName === 'Component ~'
                                      ? 'text-amber-800 bg-amber-50 border-amber-200'
                                      : lg.fieldName === 'Component Order'
                                        ? 'text-indigo-700 bg-indigo-50 border-indigo-200'
                                        : 'text-slate-700 bg-slate-50 border-slate-200';
                              return (
                                <tr key={lg.id} className="align-top">
                                  <td className="py-2 pr-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                                    {lg.changedAt ? formatDate(lg.changedAt) : '—'}
                                  </td>
                                  <td className="py-2 px-3 text-slate-800 whitespace-nowrap">
                                    {lg.changedByName || `User #${lg.changedByUserId ?? lg.userId}`}
                                  </td>
                                  <td className="py-2 px-3 whitespace-nowrap">
                                    <span
                                      className={`inline-block px-1.5 py-0.5 rounded border font-medium text-[10px] ${badgeCls}`}
                                    >
                                      {lg.fieldName}
                                    </span>
                                  </td>
                                  <td className="py-2 px-3 text-slate-500 break-words max-w-[260px]">
                                    {lg.oldValue || '—'}
                                  </td>
                                  <td className="py-2 pl-3 font-medium text-slate-900 break-words max-w-[280px]">
                                    {lg.newValue || lg.summary || '—'}
                                  </td>
                                </tr>
                              );
                            })}
                          {(data.bomChangeLogs || []).filter((lg) => lg.bomId === selectedBom.id)
                            .length === 0 && (
                            <tr>
                              <td colSpan={5} className="py-3 text-center text-slate-400">
                                {t('manufacturing.view.bomLogEmpty')}
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
                {getToken && (
                  <OdooBomChatter
                    bomId={selectedBom.id}
                    bomCode={selectedBom.code}
                    getToken={getToken}
                    refreshNonce={bomChatterNonce}
                    onToast={onToast}
                  />
                )}
                </div>

                {bomDraftMoModalOpen && (
                  <div
                    className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4 print:hidden"
                    onClick={() => {
                      if (!bomEditSaving) setBomDraftMoModalOpen(false);
                    }}
                  >
                    <div
                      className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-2xl overflow-hidden"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-amber-700 dark:text-amber-400">
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          <h2 className="text-sm font-semibold">
                            {t('bom.edit.draftMoWarningTitle')}
                          </h2>
                        </div>
                        <button
                          type="button"
                          onClick={() => setBomDraftMoModalOpen(false)}
                          className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                          aria-label={t('common.cancel')}
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="px-5 py-4 space-y-2.5 text-xs text-slate-700 dark:text-slate-200">
                        <p className="font-semibold text-amber-900 dark:text-amber-200 leading-relaxed">
                          {t('bom.edit.draftMoWarning', { count: selectedBomDraftMoCount })}
                        </p>
                        <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
                          {t('bom.edit.draftMoConfirmedNote')}
                        </p>
                      </div>
                      <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setBomDraftMoModalOpen(false)}
                          className="px-3.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 rounded"
                        >
                          {t('common.cancel')}
                        </button>
                        <button
                          type="button"
                          disabled={bomEditSaving}
                          onClick={() => void performBomSave()}
                          style={{ backgroundColor: accentColor }}
                          className="px-3.5 py-1.5 text-xs font-semibold text-white rounded hover:opacity-95 disabled:opacity-50"
                        >
                          {t('bom.edit.draftMoProceedBtn')}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {bomPendingNav && (
                  <div
                    className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4 print:hidden"
                    onClick={() => setBomPendingNav(null)}
                  >
                    <div
                      className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-2xl overflow-hidden"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-700 flex items-center gap-2 text-amber-700 dark:text-amber-400">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <h2 className="text-sm font-semibold">{t('bom.edit.unsavedTitle')}</h2>
                      </div>
                      <div className="px-5 py-4 text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                        {t('bom.edit.unsavedMessage')}
                      </div>
                      <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setBomPendingNav(null)}
                          className="px-3.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 rounded"
                        >
                          {t('bom.edit.unsavedStay')}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const fn = bomPendingNav;
                            setBomPendingNav(null);
                            handleBomDiscard();
                            fn();
                          }}
                          className="px-3.5 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded"
                        >
                          {t('bom.edit.unsavedLeave')}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {bomDeleteConfirmOpen && (
                  <div
                    className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4 print:hidden"
                    onClick={() => {
                      if (!bomActionBusy) setBomDeleteConfirmOpen(false);
                    }}
                  >
                    <div
                      className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-2xl overflow-hidden"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-rose-700 dark:text-rose-400">
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          <h2 className="text-sm font-semibold">
                            {t('bom.detail.deleteModalTitle')}
                          </h2>
                        </div>
                        <button
                          type="button"
                          disabled={bomActionBusy}
                          onClick={() => setBomDeleteConfirmOpen(false)}
                          className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                          aria-label={t('common.cancel')}
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="px-5 py-4 space-y-3 text-xs text-slate-700 dark:text-slate-200">
                        <p className="leading-relaxed">
                          {t('bom.detail.deleteConfirm', { code: selectedBom.code })}
                        </p>
                        <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
                          {t('boms.browser.deleteGuardHint')}
                        </p>
                        {bomDeleteBlockedMsg && (
                          <div className="p-3 rounded border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 leading-relaxed">
                            {bomDeleteBlockedMsg}
                          </div>
                        )}
                      </div>
                      <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-end gap-2">
                        <button
                          type="button"
                          disabled={bomActionBusy}
                          onClick={() => setBomDeleteConfirmOpen(false)}
                          className="px-3.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 rounded disabled:opacity-50"
                        >
                          {t('common.cancel')}
                        </button>
                        <button
                          type="button"
                          disabled={bomActionBusy}
                          onClick={() => void handleBomDeleteConfirm()}
                          className="px-3.5 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded inline-flex items-center gap-1.5 disabled:opacity-50"
                        >
                          {bomActionBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          <span>{t('boms.browser.deleteConfirmBtn')}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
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
                    <th className="py-2.5 px-4">{t('manufacturing.view.prodColName')}</th>
                    <th className="py-2.5 px-4">{t('manufacturing.view.grpCategory')}</th>
                    <th className="py-2.5 px-4">{t('manufacturing.view.prodColOwnership')}</th>
                    <th className="py-2.5 px-4 text-right">{t('manufacturing.view.cfUom')}</th>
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
                              {p.ownership === 'client_consigned'
                                ? t('manufacturing.bom.sourceClient')
                                : t('manufacturing.bom.sourceFactory')}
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
              productName: prod?.name || t('manufacturing.sub.productFallback', { id: bom.productId }),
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
                <div className="font-semibold text-slate-800">{t('manufacturing.view.repFilterTitle')}</div>
                <div className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      { key: 'all', label: t('manufacturing.view.repFilterAll', { n: data.manufacturingOrders.length }) },
                      { key: 'late', label: t('manufacturing.view.repFilterLate', { n: lateMos.length }) },
                      { key: 'material_ready', label: t('manufacturing.view.repFilterReady', { n: readyMos.length }) },
                      { key: 'material_shortage', label: t('manufacturing.view.repFilterShort', { n: shortageMos.length }) },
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
                  <p className="text-xs text-slate-500">{t('manufacturing.view.repKpiFiltered')}</p>
                  <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
                    {filteredReportMos.length}
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-5">
                  <p className="text-xs text-slate-500">{t('manufacturing.view.repKpiDone')}</p>
                  <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-emerald-700">
                    {filteredReportMos.filter((m) => m.stage === 'done').length}
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-5">
                  <p className="text-xs text-slate-500">{t('manufacturing.view.repKpiLate')}</p>
                  <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-rose-700">
                    {lateMos.length}
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded-lg p-5">
                  <p className="text-xs text-slate-500">{t('manufacturing.view.fltWaitingMat')}</p>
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
                    {t('manufacturing.view.repYieldTitle')}
                  </span>
                  <span className="text-slate-500">
                    {t('manufacturing.view.repYieldFormula')}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                        <th className="py-2.5 px-4">{t('manufacturing.view.expBomCode')}</th>
                        <th className="py-2.5 px-4">{t('manufacturing.view.colProduct')}</th>
                        <th className="py-2.5 px-4 text-right">{t('manufacturing.view.repColMoDoneTotal')}</th>
                        <th className="py-2.5 px-4 text-right">{t('manufacturing.view.repColPlanned')}</th>
                        <th className="py-2.5 px-4 text-right">{t('manufacturing.view.repColActual')}</th>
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
                            {t('manufacturing.view.repEmpty')}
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
                  {t('manufacturing.view.repListTitle', { n: filteredReportMos.length })}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                        <th className="py-2.5 px-4">{t('manufacturing.view.repColMoNo')}</th>
                        <th className="py-2.5 px-4">{t('manufacturing.view.colProduct')}</th>
                        <th className="py-2.5 px-4">{t('manufacturing.view.repColSchedule')}</th>
                        <th className="py-2.5 px-4 text-right">{t('manufacturing.view.repColTarget')}</th>
                        <th className="py-2.5 px-4 text-right">{t('manufacturing.view.repColActual')}</th>
                        <th className="py-2.5 px-4">{t('manufacturing.view.repColMatStatus')}</th>
                        <th className="py-2.5 px-4">{t('manufacturing.view.repColStage')}</th>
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
                              {isLate ? ` (${t('manufacturing.view.fltLate')})` : ''}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                              {formatQty(m.qtyToProduce)}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                              {formatQty(m.qtyProduced)}
                            </td>
                            <td className="py-2.5 px-4">
                              {getStateLabel(MO_MATERIAL_LABEL, m.materialStatus, language).label}
                            </td>
                            <td className="py-2.5 px-4">
                              {getStateLabel(MO_STAGE_LABEL, m.stage, language).label}
                            </td>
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
        {canImportData && getToken && (
          <OdooImportDialog
            isOpen={showBomImportDialog}
            entity="bom"
            entityLabel={t('import.bom.entityLabel')}
            activeCompanyCode={data.activeCompany?.code || 'SHI'}
            accentColor="#017E84"
            getToken={getToken}
            onClose={() => setShowBomImportDialog(false)}
            onImportComplete={() => {
              onImportComplete?.();
            }}
            onToast={onToast}
          />
        )}
      </>
    </OdooListPage>
  );
}
