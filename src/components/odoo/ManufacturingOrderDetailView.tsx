import { Fragment, KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Box,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  CloudCheck,
  DollarSign,
  ExternalLink,
  Layers,
  Loader2,
  Lock,
  MessageSquare,
  NotebookPen,
  Package,
  PackageCheck,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  Send,
  Settings2,
  SlidersHorizontal,
  SquarePen,
  Star,
  Trash2,
  Truck,
  Wrench,
  X,
} from 'lucide-react';
import {
  Bom,
  CompanyAccessInfo,
  CompanyProfile,
  ErpWorkspace,
  ManufacturingOrder,
  MoWorkorder,
  Partner,
  Product,
  PreferenceLanguage,
  SalesOrder,
  Workcenter,
} from '../../types/erp';
import {
  FG_TRANSFER_STATUS_LABEL,
  formatDate,
  formatQty,
  getStateLabel,
  MATERIAL_RETURN_STATUS_LABEL,
  MO_MATERIAL_LABEL,
  MO_STAGE_LABEL,
  PICKING_STATUS_LABEL,
  PR_STATUS_LABEL,
} from '../../lib/format';
import { translate, useI18n } from '../../lib/i18n';
import { translateApiError } from '../../lib/apiErrors';
import { OdooAppKey } from './OdooAppSwitcher';
import { OdooMany2One, type LookupProductItem } from './OdooMany2One';
import { ManufacturingSubMenu } from './OdooManufacturingView';
import { OdooSalesFormSheet, SalesOrderPayload } from './OdooSalesFormSheet';
import { OdooComponentPickingSheet } from './OdooComponentPickingSheet';

interface ChatterMessage {
  id: string;
  mode: 'message' | 'note';
  authorName: string;
  body: string;
  createdAt: string;
}

interface TimelineItem {
  id: string;
  authorName: string;
  createdAt: string;
  summary: string;
  details?: string[];
  badge?: string;
  isInternalNote?: boolean;
}

export interface ManufacturingOrderDetailViewProps {
  data: ErpWorkspace;
  selectedMo: ManufacturingOrder;
  busyId: string | null;
  isTradingCompany: boolean;
  isStarred: boolean;
  todayIso: string;
  productMap: Map<number, Product>;
  bomMap: Map<number, Bom>;
  partnerMap: Map<number, Partner>;
  soMap: Map<number, SalesOrder>;
  companyMap: Map<number, CompanyProfile | CompanyAccessInfo>;
  onBackToList: () => void;
  onToggleStar: (moId: number) => void;
  onJumpToApp: (app: OdooAppKey) => void;
  onChangeSubMenu?: (sub: ManufacturingSubMenu) => void;
  onOpenPurchasePr?: (moId?: number) => void;
  onOpenInventoryReplenishment?: (moId?: number) => void;
  onOpenInventoryPicking?: (moId?: number) => void;
  onOpenSalesOrder?: (soId: number) => void;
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
  onRecalculateMoMaterials?: (moId: number) => Promise<void>;
  onCreateComponentPicking?: (moId: number) => Promise<void>;
  onCheckComponentPicking?: (pickingId: number) => Promise<void>;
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
  onSelectMo?: (moId: number) => void;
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
}

const PIPELINE_STAGES = [
  { key: 'draft', labelKey: 'manufacturing.detail.pipeDraft' },
  { key: 'confirmed', labelKey: 'manufacturing.detail.pipeConfirmed' },
  { key: 'progress', labelKey: 'manufacturing.detail.pipeProgress' },
  { key: 'to_close', labelKey: 'manufacturing.detail.pipeToClose' },
  { key: 'done', labelKey: 'manufacturing.detail.pipeDone' },
] as const;

function hasManufAction(
  data: ErpWorkspace,
  isTradingCompany: boolean,
  ...keys: string[]
): boolean {
  if (isTradingCompany) return false;
  if (data.user?.role === 'admin' || data.activeCompany?.role === 'admin') return true;
  const actions = data.activeCompany?.allowedActions?.manufacturing;
  if (!actions || actions.length === 0) {
    const role = data.activeCompany?.role || data.user?.role;
    if (keys.includes('validate_mo') || keys.includes('cancel_mo')) {
      return role === 'production_leader';
    }
    return true;
  }
  return keys.some((k) => actions.includes(k));
}

function addDaysIso(isoDate: string, days: number): string {
  if (!isoDate) return '';
  const dt = new Date(`${isoDate.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return isoDate;
  dt.setDate(dt.getDate() + Math.max(0, Math.round(days)));
  return dt.toISOString().slice(0, 10);
}

function formatRelativeTimeId(
  dateIso: string | null | undefined,
  lang: PreferenceLanguage
): string {
  if (!dateIso) return translate(lang, 'manufacturing.detail.timeJustNow');
  const parsed = new Date(dateIso);
  if (Number.isNaN(parsed.getTime())) return formatDate(dateIso);
  const diffMs = Date.now() - parsed.getTime();
  if (diffMs < 0) return formatDate(dateIso);
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return translate(lang, 'manufacturing.detail.timeJustNow');
  if (mins < 60) return translate(lang, 'manufacturing.detail.timeMinutesAgo', { n: mins });
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return translate(lang, 'manufacturing.detail.timeHoursAgo', { n: hrs });
  const days = Math.floor(hrs / 24);
  if (days === 1) return translate(lang, 'manufacturing.detail.timeOneDayAgo');
  if (days < 7) return translate(lang, 'manufacturing.detail.timeDaysAgo', { n: days });
  return formatDate(dateIso);
}

function getDateGroupLabel(
  dateIso: string | null | undefined,
  lang: PreferenceLanguage
): string {
  if (!dateIso) return translate(lang, 'manufacturing.detail.dateGroupHistory');
  const parsed = new Date(dateIso);
  if (Number.isNaN(parsed.getTime())) return dateIso.slice(0, 10);
  const now = new Date();
  const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
  const yest = new Date(now);
  yest.setDate(yest.getDate() - 1);
  const yestKey = `${yest.getFullYear()}-${String(yest.getMonth() + 1).padStart(2, '0')}-${String(
    yest.getDate()
  ).padStart(2, '0')}`;
  const dKey = `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(
    parsed.getDate()
  ).padStart(2, '0')}`;
  if (dKey === todayKey) return translate(lang, 'manufacturing.detail.dateGroupToday');
  if (dKey === yestKey) return translate(lang, 'manufacturing.detail.dateGroupYesterday');
  return new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(parsed);
}

function getAvatarTone(name: string): string {
  const palette = [
    'bg-emerald-600 text-white',
    'bg-teal-600 text-white',
    'bg-amber-600 text-white',
    'bg-sky-600 text-white',
    'bg-indigo-600 text-white',
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) % palette.length;
  }
  return palette[Math.abs(hash) % palette.length];
}

function parseJsonObject(raw: string | null | undefined): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function formatMmSs(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function ManufacturingOrderDetailView({
  data,
  selectedMo,
  busyId,
  isTradingCompany,
  isStarred,
  todayIso,
  productMap,
  bomMap,
  partnerMap,
  soMap,
  companyMap,
  onBackToList,
  onToggleStar,
  onJumpToApp,
  onChangeSubMenu,
  onOpenPurchasePr,
  onOpenInventoryReplenishment,
  onOpenInventoryPicking,
  onOpenSalesOrder,
  onAdvanceStage,
  onScheduleMo,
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
  onSelectMo,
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
  onCreateMoWorkorder,
  onStartMoWorkorder,
  onPauseMoWorkorder,
  onDoneMoWorkorder,
  onUpdateMoQtyToProduce,
  onResetMoToDraft,
  onSplitMo,
}: ManufacturingOrderDetailViewProps) {
  const { t, language } = useI18n();
  const accentColor = data.appSettings?.accentColor || '#2E7D32';
  const [detailSubView, setDetailSubView] = useState<'mo' | 'transfers' | 'sale' | 'backorders'>('mo');
  const [activeTab, setActiveTab] = useState<'components' | 'work_orders' | 'misc'>('components');
  const [transferSearch, setTransferSearch] = useState('');
  const [transferTypeFilter, setTransferTypeFilter] = useState<
    'all' | 'pick' | 'pr_shortage' | 'po_gr' | 'fg_transfer' | 'return' | 'cmr'
  >('all');
  const [transferGroupBy, setTransferGroupBy] = useState<'' | 'type' | 'status'>('');
  const [expandedTransferIds, setExpandedTransferIds] = useState<Record<string, boolean>>({});
  const [transferColMenuOpen, setTransferColMenuOpen] = useState(false);
  const [visibleTransferCols, setVisibleTransferCols] = useState({
    from: true,
    to: true,
    contact: true,
    vendors: true,
    scheduledDate: true,
    sourceDoc: true,
    company: true,
    status: true,
  });
  const transferColMenuRef = useRef<HTMLTableHeaderCellElement | null>(null);
  const [editingScheduleDate, setEditingScheduleDate] = useState(false);
  const [schedDate, setSchedDate] = useState(selectedMo.scheduledDate || '');
  const [moBatchLot, setMoBatchLot] = useState(selectedMo.batchLotNumber || '');
  const [moExpiry, setMoExpiry] = useState(selectedMo.expiryDate || '');
  const [lotExpiryError, setLotExpiryError] = useState<string | null>(null);
  const [qcInput, setQcInput] = useState(selectedMo.qcNotes || '');

  // Production output / completion state
  const [outActual, setOutActual] = useState<number>(Number(selectedMo.qtyToProduce || 0));
  const [outReject, setOutReject] = useState<number>(0);
  const [outWaste, setOutWaste] = useState<number>(0);
  const [outBatchLot, setOutBatchLot] = useState<string>(selectedMo.batchLotNumber || '');
  const [outExpiry, setOutExpiry] = useState<string>(selectedMo.expiryDate || '');
  const [outLotError, setOutLotError] = useState<string | null>(null);
  const [outNotes, setOutNotes] = useState<string>('');

  // Material return / scrap state
  const [retOpen, setRetOpen] = useState(false);
  const [retComponentId, setRetComponentId] = useState<number>(0);
  const [retLotId, setRetLotId] = useState<number | null>(null);
  const [retQty, setRetQty] = useState<number>(1);
  const [retCondition, setRetCondition] = useState<'good' | 'damaged'>('good');
  const [retNotes, setRetNotes] = useState<string>('');

  // Chatter / activity log state
  const chatterStorageKey = `herbamaklon_mo_chatter_v1_${selectedMo.id}`;
  const [chatterMode, setChatterMode] = useState<'message' | 'note'>('message');
  const [chatterDraft, setChatterDraft] = useState('');
  const [localChatter, setLocalChatter] = useState<ChatterMessage[]>([]);

  const outputCardRef = useRef<HTMLDivElement | null>(null);
  const returnCardRef = useRef<HTMLDivElement | null>(null);
  const schedDateInputRef = useRef<HTMLInputElement | null>(null);
  const tabsSectionRef = useRef<HTMLDivElement | null>(null);
  const [inspectProductId, setInspectProductId] = useState<number | null>(null);
  const [selectedPickingId, setSelectedPickingId] = useState<number | null>(null);
  const [shortageConfirmOpen, setShortageConfirmOpen] = useState(false);
  const [pendingValidatePayload, setPendingValidatePayload] = useState<{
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
  } | null>(null);
  const [backorderDialogOpen, setBackorderDialogOpen] = useState(false);
  const [backorderLotInput, setBackorderLotInput] = useState('');
  const [pendingBackorderPayload, setPendingBackorderPayload] = useState<{
    outputId?: number;
    actualQtyProduced?: number;
    rejectQty?: number;
    wasteQty?: number;
    batchLotNumber?: string;
    expiryDate?: string;
    notes?: string;
    consumedMoves?: Array<{ moveId: number; qtyConsumed: number }>;
    actualQty: number;
    targetQty: number;
    remainingQty: number;
  } | null>(null);
  const [changeQtyModalOpen, setChangeQtyModalOpen] = useState(false);
  const [newQtyToProduceInput, setNewQtyToProduceInput] = useState('');
  const [splitModalOpen, setSplitModalOpen] = useState(false);
  const [splitMaxBatchInput, setSplitMaxBatchInput] = useState('');
  const [splitRows, setSplitRows] = useState<
    Array<{
      id: string;
      qty: string;
      responsibleName: string;
      scheduledDate: string;
      batchLotNumber: string;
      expiryDate: string;
    }>
  >([]);
  const [splitError, setSplitError] = useState<string | null>(null);
  const [consumptionWarnOpen, setConsumptionWarnOpen] = useState(false);
  const [consumptionWarnBlocked, setConsumptionWarnBlocked] = useState(false);
  const [consumptionVarianceList, setConsumptionVarianceList] = useState<
    Array<{
      moveId: number;
      componentName: string;
      qtyRequired: number;
      allowancePct: number;
      maxAllowed: number;
      qtyConsumed: number;
      varianceQty: number;
    }>
  >([]);
  const [pendingConsumptionPayload, setPendingConsumptionPayload] = useState<{
    outputId?: number;
    actualQtyProduced?: number;
    rejectQty?: number;
    wasteQty?: number;
    batchLotNumber?: string;
    expiryDate?: string;
    notes?: string;
    consumedMoves?: Array<{ moveId: number; qtyConsumed: number }>;
    confirmShortage?: boolean;
    createBackorder?: boolean;
    backorderLotNumber?: string;
  } | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (transferColMenuRef.current && !transferColMenuRef.current.contains(e.target as Node)) {
        setTransferColMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Quantity & Component Consumption inline editing state
  const [moQtyInput, setMoQtyInput] = useState<string>(String(Number(selectedMo.qtyProduced || 0)));
  const [consumedByMoveId, setConsumedByMoveId] = useState<Record<number, string>>({});
  const [manualConsumedIds, setManualConsumedIds] = useState<Record<number, boolean>>({});
  const [consumptionDirty, setConsumptionDirty] = useState<boolean>(false);

  // Manual/optional Add a line state (MO-only, never alters master BoM)
  const [addLineOpen, setAddLineOpen] = useState<boolean>(false);
  const [addLineCompId, setAddLineCompId] = useState<number>(0);
  const [addLineQtyRequired, setAddLineQtyRequired] = useState<string>('1');
  const [addLineQtyConsumed, setAddLineQtyConsumed] = useState<string>('0');
  const [addLineSupplySource, setAddLineSupplySource] = useState<
    'factory_stock' | 'client_provided' | 'trading_owned'
  >('factory_stock');

  // Real PostgreSQL Work Orders state (live timer + Add-a-line form)
  const activeWorkcenters = useMemo(
    () => (data.workcenters || []).filter((w) => w.isActive !== false),
    [data.workcenters]
  );
  const workcenterMap = useMemo(
    () => new Map<number, Workcenter>((data.workcenters || []).map((w) => [w.id, w])),
    [data.workcenters]
  );
  const moWorkordersList = useMemo<MoWorkorder[]>(
    () =>
      (data.moWorkorders || [])
        .filter((w) => w.moId === selectedMo.id)
        .sort((a, b) => a.sequence - b.sequence || a.id - b.id),
    [data.moWorkorders, selectedMo.id]
  );

  const [woNowMs, setWoNowMs] = useState<number>(() => Date.now());
  const [woAddOpen, setWoAddOpen] = useState<boolean>(false);
  const [woAddOp, setWoAddOp] = useState<string>('');
  const [woAddWcId, setWoAddWcId] = useState<number>(() => activeWorkcenters[0]?.id || 0);
  const [woAddDurMin, setWoAddDurMin] = useState<number>(30);
  const [woAddDate, setWoAddDate] = useState<string>(selectedMo.scheduledDate || '');
  const [woAddNotes, setWoAddNotes] = useState<string>('');

  useEffect(() => {
    const hasActiveRunner = moWorkordersList.some(
      (w) => w.state === 'progress' && Boolean(w.startedAt)
    );
    if (!hasActiveRunner || selectedMo.stage === 'done' || selectedMo.stage === 'cancelled') {
      return;
    }
    setWoNowMs(Date.now());
    const timer = window.setInterval(() => setWoNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [moWorkordersList, selectedMo.stage]);

  // Sync form state whenever selected MO changes
  useEffect(() => {
    setDetailSubView('mo');
    setSelectedPickingId(null);
    setShortageConfirmOpen(false);
    setPendingValidatePayload(null);
    setBackorderDialogOpen(false);
    setPendingBackorderPayload(null);
    setExpandedTransferIds({});
    setTransferSearch('');
    setTransferTypeFilter('all');
    setEditingScheduleDate(false);
    setSchedDate(selectedMo.scheduledDate || '');
    setMoBatchLot(selectedMo.batchLotNumber || '');
    setMoExpiry(selectedMo.expiryDate || '');
    setLotExpiryError(null);
    setQcInput(selectedMo.qcNotes || '');
    setOutActual(
      Number(selectedMo.qtyProduced || 0) > 0
        ? Number(selectedMo.qtyProduced)
        : Number(selectedMo.qtyToProduce || 0)
    );
    setOutReject(Number(selectedMo.rejectQty || 0));
    setOutWaste(Number(selectedMo.wasteQty || 0));
    setOutBatchLot(selectedMo.batchLotNumber || '');
    setOutExpiry(selectedMo.expiryDate || '');
    setOutLotError(null);
    setOutNotes('');
    setRetOpen(false);
    setMoQtyInput(String(Number(selectedMo.qtyProduced || 0)));
    const nextConsumed: Record<number, string> = {};
    data.moMaterialMoves
      .filter((mv) => mv.moId === selectedMo.id)
      .forEach((mv) => {
        nextConsumed[mv.id] = String(Number(Number(mv.qtyConsumed || 0).toFixed(3)));
      });
    setConsumedByMoveId(nextConsumed);
    setManualConsumedIds({});
    setConsumptionDirty(false);
    setAddLineOpen(false);
    setAddLineCompId(0);
    setAddLineQtyRequired('1');
    setAddLineQtyConsumed('0');
    setAddLineSupplySource('factory_stock');
    setWoAddOpen(false);
    setWoAddOp('');
    setWoAddWcId(activeWorkcenters[0]?.id || 0);
    setWoAddDurMin(30);
    setWoAddDate(selectedMo.scheduledDate || '');
    setWoAddNotes('');
    try {
      const raw = localStorage.getItem(`herbamaklon_mo_chatter_v1_${selectedMo.id}`);
      setLocalChatter(raw ? (JSON.parse(raw) as ChatterMessage[]) : []);
    } catch {
      setLocalChatter([]);
    }
  }, [selectedMo.id]);

  useEffect(() => {
    if (!editingScheduleDate) {
      setSchedDate(selectedMo.scheduledDate || '');
    }
  }, [selectedMo.scheduledDate, editingScheduleDate]);

  useEffect(() => {
    setInspectProductId(null);
  }, [selectedMo.id]);

  useEffect(() => {
    if (inspectProductId === null) return;
    const handleEsc = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') setInspectProductId(null);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [inspectProductId]);

  const handleNumericKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (['e', 'E', '+', '-', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
      e.preventDefault();
    }
  };

  // Derived MO relations (strictly scoped to selectedMo.id AND active company scope)
  const scopedCompanyIds = useMemo(() => {
    const ids = new Set<number>();
    if (selectedMo.companyId) ids.add(selectedMo.companyId);
    if (selectedMo.ownerCompanyId) ids.add(selectedMo.ownerCompanyId);
    if (data.activeCompany?.id) ids.add(data.activeCompany.id);
    (data.selectedCompanyIds || []).forEach((id) => ids.add(id));
    return ids;
  }, [selectedMo.companyId, selectedMo.ownerCompanyId, data.activeCompany?.id, data.selectedCompanyIds]);

  const matchesCompanyScope = (
    companyId?: number | null,
    ownerCompanyId?: number | null,
    physicalCompanyId?: number | null
  ) => {
    if (scopedCompanyIds.size === 0) return true;
    const refs = [companyId, ownerCompanyId, physicalCompanyId].filter(
      (x): x is number => typeof x === 'number' && x > 0
    );
    if (refs.length === 0) return true;
    return refs.some((id) => scopedCompanyIds.has(id));
  };

  const moMoves = useMemo(
    () =>
      data.moMaterialMoves.filter(
        (mv) =>
          mv.moId === selectedMo.id &&
          matchesCompanyScope(mv.companyId, mv.ownerCompanyId)
      ),
    [data.moMaterialMoves, selectedMo.id, scopedCompanyIds]
  );

  // Preserve manual row edits across background refreshes; populate newly added moves or non-dirty rows
  useEffect(() => {
    setConsumedByMoveId((prev) => {
      const next: Record<number, string> = { ...prev };
      let changed = false;
      moMoves.forEach((mv) => {
        if (manualConsumedIds[mv.id]) return;
        const formatted = String(Number(Number(mv.qtyConsumed || 0).toFixed(3)));
        if (prev[mv.id] === undefined || !consumptionDirty) {
          if (prev[mv.id] !== formatted) {
            next[mv.id] = formatted;
            changed = true;
          }
        }
      });
      return changed ? next : prev;
    });
    if (!consumptionDirty) {
      setMoQtyInput(String(Number(selectedMo.qtyProduced || 0)));
    }
  }, [moMoves, selectedMo.qtyProduced, consumptionDirty, manualConsumedIds]);

  const formatEditableQty = (val: number): string => {
    const clean = Math.max(0, Number.isFinite(val) ? val : 0);
    return String(Number(clean.toFixed(3)));
  };

  const handleQuantityInputChange = (rawVal: string) => {
    setMoQtyInput(rawVal);
    setManualConsumedIds({});
    setConsumptionDirty(true);
    const parsedQty = Math.max(0, Number(rawVal) || 0);
    if (parsedQty > 0) {
      setOutActual(parsedQty);
    }
    const targetMoQty = Number(selectedMo.qtyToProduce || 0);
    const nextMap: Record<number, string> = {};
    moMoves.forEach((mv) => {
      const ratio = targetMoQty > 0 ? Number(mv.qtyRequired || 0) / targetMoQty : 0;
      nextMap[mv.id] = formatEditableQty(parsedQty * ratio);
    });
    setConsumedByMoveId(nextMap);
  };

  const handleManualConsumedChange = (moveId: number, rawVal: string) => {
    setConsumedByMoveId((prev) => ({ ...prev, [moveId]: rawVal }));
    setManualConsumedIds((prev) => ({ ...prev, [moveId]: true }));
    setConsumptionDirty(true);
  };

  const handleResetConsumedToAuto = () => {
    const parsedQty = Math.max(0, Number(moQtyInput) || 0);
    const targetMoQty = Number(selectedMo.qtyToProduce || 0);
    const nextMap: Record<number, string> = {};
    moMoves.forEach((mv) => {
      const ratio = targetMoQty > 0 ? Number(mv.qtyRequired || 0) / targetMoQty : 0;
      nextMap[mv.id] = formatEditableQty(parsedQty * ratio);
    });
    setConsumedByMoveId(nextMap);
    setManualConsumedIds({});
    setConsumptionDirty(true);
  };

  const buildConsumedMovesPayload = () =>
    moMoves.map((mv) => ({
      moveId: mv.id,
      qtyConsumed: Math.max(0, Number(consumedByMoveId[mv.id] ?? mv.qtyConsumed ?? 0) || 0),
    }));

  const handleSaveConsumption = async () => {
    if (!onUpdateMoConsumption) return;
    await onUpdateMoConsumption(selectedMo.id, {
      qtyProduced: Math.max(0, Number(moQtyInput) || 0),
      moves: buildConsumedMovesPayload(),
    });
    setManualConsumedIds({});
    setConsumptionDirty(false);
  };

  const candidateAddLineProducts = useMemo(() => {
    const filtered = data.products.filter(
      (p) => p.id !== selectedMo.productId && p.productType !== 'finished'
    );
    return filtered.length > 0 ? filtered : data.products.filter((p) => p.id !== selectedMo.productId);
  }, [data.products, selectedMo.productId]);

  const handleOpenAddLine = () => {
    const defaultProd = candidateAddLineProducts[0];
    setAddLineCompId(defaultProd?.id || 0);
    setAddLineQtyRequired('1');
    setAddLineQtyConsumed('0');
    setAddLineSupplySource('factory_stock');
    setAddLineOpen(true);
  };

  const handleSubmitAddLine = async () => {
    if (!onAddMoComponentLine || !addLineCompId) return;
    const reqQty = Math.max(0.001, Number(addLineQtyRequired) || 0);
    const consQty = Math.max(0, Number(addLineQtyConsumed) || 0);
    await onAddMoComponentLine(selectedMo.id, {
      componentId: addLineCompId,
      qtyRequired: reqQty,
      qtyConsumed: consQty,
      supplySource: addLineSupplySource,
    });
    setAddLineOpen(false);
  };

  const moPickings = useMemo(
    () =>
      (data.componentPickingRequests || []).filter(
        (p) =>
          p.moId === selectedMo.id &&
          p.status !== 'cancelled' &&
          matchesCompanyScope(p.companyId, p.ownerCompanyId)
      ),
    [data.componentPickingRequests, selectedMo.id, scopedCompanyIds]
  );

  const moPrs = useMemo(
    () =>
      (data.purchaseRequests || []).filter(
        (pr) =>
          pr.sourceMoId === selectedMo.id &&
          pr.approvalStatus !== 'cancelled' &&
          matchesCompanyScope(
            pr.companyId,
            pr.buyerCompanyId ?? pr.tradingOwnerId,
            pr.physicalCompanyId
          )
      ),
    [data.purchaseRequests, selectedMo.id, scopedCompanyIds]
  );

  const moOutputs = useMemo(
    () =>
      (data.productionOutputs || []).filter(
        (o) => o.moId === selectedMo.id && matchesCompanyScope(o.companyId)
      ),
    [data.productionOutputs, selectedMo.id, scopedCompanyIds]
  );

  const moFgTransfers = useMemo(
    () =>
      (data.fgReceiptTransfers || []).filter(
        (f) =>
          f.moId === selectedMo.id &&
          matchesCompanyScope(f.companyId, f.ownerCompanyId)
      ),
    [data.fgReceiptTransfers, selectedMo.id, scopedCompanyIds]
  );

  const moReturns = useMemo(
    () =>
      (data.materialReturns || []).filter(
        (r) =>
          r.moId === selectedMo.id &&
          r.status !== 'cancelled' &&
          matchesCompanyScope(r.companyId, r.ownerCompanyId)
      ),
    [data.materialReturns, selectedMo.id, scopedCompanyIds]
  );

  const linkedPos = useMemo(() => {
    const convertedPoIds = new Set(
      moPrs.map((pr) => pr.convertedPoId).filter((id): id is number => Boolean(id))
    );
    return data.purchaseOrders.filter(
      (p) =>
        (p.sourceMoId === selectedMo.id || convertedPoIds.has(p.id)) &&
        matchesCompanyScope(
          p.companyId,
          p.buyerCompanyId ?? p.ownerCompanyId,
          p.physicalCompanyId
        )
    );
  }, [data.purchaseOrders, selectedMo.id, moPrs, scopedCompanyIds]);

  const linkedGrs = useMemo(() => {
    const linkedPoIds = new Set(linkedPos.map((p) => p.id));
    if (linkedPoIds.size === 0) return [];
    return (data.goodsReceipts || []).filter(
      (gr) =>
        linkedPoIds.has(gr.poId) &&
        matchesCompanyScope(gr.companyId, gr.ownerCompanyId)
    );
  }, [data.goodsReceipts, linkedPos, scopedCompanyIds]);

  const linkedCmrs = useMemo(
    () => data.clientMaterialReceipts.filter((c) => c.sourceMoId === selectedMo.id),
    [data.clientMaterialReceipts, selectedMo.id]
  );

  const prod = productMap.get(selectedMo.productId);
  const bom = bomMap.get(selectedMo.bomId);
  const client = partnerMap.get(selectedMo.clientId);
  const ownerCo = selectedMo.ownerCompanyId ? companyMap.get(selectedMo.ownerCompanyId) : null;
  const sourceSo = selectedMo.salesOrderId ? soMap.get(selectedMo.salesOrderId) : null;

  const activeCompanyCode = data.activeCompany?.code || 'SHI';
  const defaultCompanyName =
    data.activeCompany?.legalName || ownerCo?.legalName || 'PT. Sentra Herbal Internasional';

  const moTransferRows = useMemo(() => {
    type TransferKind = 'pick' | 'pr_shortage' | 'po_gr' | 'fg_transfer' | 'return' | 'cmr';
    interface TransferLineDetail {
      id: string;
      name: string;
      lotNumber?: string;
      fromTo?: string;
      qtyText: string;
      extra?: string;
    }
    interface MoTransferRow {
      rowId: string;
      kind: TransferKind;
      kindLabel: string;
      reference: string;
      fromLocation: string;
      toLocation: string;
      contact: string;
      vendor: string;
      scheduledDate: string;
      isOverdue: boolean;
      sourceDocument: string;
      companyName: string;
      statusLabel: string;
      statusTone: string;
      itemCountLabel: string;
      pickingId?: number;
      pickingStatus?: string;
      prId?: number;
      poId?: number;
      lines: TransferLineDetail[];
    }

    const rows: MoTransferRow[] = [];

    // 1. Pick Komponen (1 document can contain all multi-line BoM components)
    moPickings.forEach((pk) => {
      const pkLines = (data.componentPickingLines || []).filter(
        (l) => l.pickingRequestId === pk.id
      );
      const fromSet = Array.from(new Set(pkLines.map((l) => l.fromLocation).filter(Boolean)));
      const toSet = Array.from(new Set(pkLines.map((l) => l.toLocation).filter(Boolean)));
      const statusLabel = getStateLabel(PICKING_STATUS_LABEL, pk.status, language).label;
      const isDone = pk.status === 'done' || pk.status === 'received_by_production';
      const isPicked = pk.status === 'picked_by_warehouse';
      const sched = pk.createdAt ? pk.createdAt.slice(0, 10) : selectedMo.scheduledDate;
      rows.push({
        rowId: `pick-${pk.id}`,
        kind: 'pick',
        kindLabel: t('manufacturing.detail.kindPick'),
        reference: pk.pickNumber,
        fromLocation: fromSet.join(', ') || `${activeCompanyCode}/RM`,
        toLocation: toSet.join(', ') || `${activeCompanyCode}/Production`,
        contact: client?.name || t('manufacturing.detail.contactProductionTeam'),
        vendor: '',
        scheduledDate: sched,
        isOverdue: !isDone && Boolean(sched) && sched < todayIso,
        sourceDocument: selectedMo.moNumber,
        companyName:
          (pk.companyId && companyMap.get(pk.companyId)?.legalName) || defaultCompanyName,
        statusLabel,
        statusTone: isDone
          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
          : isPicked
            ? 'bg-teal-50 border-teal-200 text-teal-800'
            : 'bg-amber-50 border-amber-200 text-amber-800',
        itemCountLabel: t('manufacturing.detail.itemCountComp', { n: pkLines.length }),
        pickingId: pk.id,
        pickingStatus: pk.status,
        lines: pkLines.map((pl) => {
          const comp = productMap.get(pl.componentId);
          return {
            id: `pl-${pl.id}`,
            name: `${comp?.sku ? `[${comp.sku}] ` : ''}${comp?.name || t('manufacturing.detail.compFallback', { id: pl.componentId })}`,
            lotNumber: pl.lotNumber || undefined,
            fromTo: `${pl.fromLocation} → ${pl.toLocation}`,
            qtyText: `${formatQty(pl.qtyPickedActual || 0)} / ${formatQty(pl.qtyRequested)} ${comp?.uom || ''}`,
          };
        }),
      });
    });

    // 2. Goods Receipts (IN) linked strictly to MO's POs
    const grPoIds = new Set<number>();
    linkedGrs.forEach((gr) => {
      grPoIds.add(gr.poId);
      const po = linkedPos.find((p) => p.id === gr.poId);
      const grLines = (data.goodsReceiptLines || []).filter((l) => l.goodsReceiptId === gr.id);
      const supplier = partnerMap.get(gr.supplierId);
      const isDone = gr.status === 'completed';
      const isRejected = gr.status === 'rejected';
      rows.push({
        rowId: `gr-${gr.id}`,
        kind: 'po_gr',
        kindLabel: t('manufacturing.detail.kindGr'),
        reference: gr.grNumber,
        fromLocation: t('manufacturing.detail.locVendors'),
        toLocation: gr.locationCode || `${activeCompanyCode}/Stock`,
        contact: client?.name || t('manufacturing.detail.contactWarehouseRm'),
        vendor: supplier?.name || po?.poNumber || '',
        scheduledDate: gr.receivedDate || selectedMo.scheduledDate,
        isOverdue: !isDone && !isRejected && Boolean(gr.receivedDate) && gr.receivedDate < todayIso,
        sourceDocument: po ? `${selectedMo.moNumber} (${po.poNumber})` : selectedMo.moNumber,
        companyName:
          (gr.companyId && companyMap.get(gr.companyId)?.legalName) || defaultCompanyName,
        statusLabel: isDone
          ? t('manufacturing.detail.grStatusDone')
          : isRejected
            ? t('manufacturing.detail.grStatusRejected')
            : gr.status === 'quarantined' || gr.status === 'qc_pending' || gr.status === 'qc_in_progress'
              ? t('manufacturing.detail.grStatusQc')
              : t('manufacturing.detail.grStatusReady'),
        statusTone: isDone
          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
          : isRejected
            ? 'bg-rose-50 border-rose-200 text-rose-700'
            : 'bg-sky-50 border-sky-200 text-sky-800',
        itemCountLabel: t('manufacturing.detail.itemCountItems', { n: grLines.length }),
        poId: po?.id,
        lines: grLines.map((gl) => {
          const comp = productMap.get(gl.productId);
          return {
            id: `gl-${gl.id}`,
            name: `${comp?.sku ? `[${comp.sku}] ` : ''}${comp?.name || t('manufacturing.detail.itemFallback', { id: gl.productId })}`,
            lotNumber: gl.lotNumber || undefined,
            fromTo: `Vendor → ${gr.locationCode}`,
            qtyText: `${formatQty(gl.qtyReceived)} / ${formatQty(gl.qtyOrderedRef)} ${gl.uom || comp?.uom || ''}`,
          };
        }),
      });
    });

    // 3. Linked POs without GR yet
    linkedPos.forEach((po) => {
      if (po.state === 'cancelled' || grPoIds.has(po.id)) return;
      const supplier = partnerMap.get(po.supplierId);
      const poLines = (data.purchaseOrderLines || []).filter(
        (l) => l.purchaseOrderId === po.id
      );
      const isDone = po.state === 'received';
      rows.push({
        rowId: `po-${po.id}`,
        kind: 'po_gr',
        kindLabel: t('manufacturing.detail.kindPo'),
        reference: po.poNumber,
        fromLocation: t('manufacturing.detail.locVendors'),
        toLocation: po.deliveryLocationCode || `${activeCompanyCode}/Stock`,
        contact: client?.name || t('manufacturing.detail.contactPurchasing'),
        vendor: supplier?.name || '',
        scheduledDate: po.expectedDate || selectedMo.scheduledDate,
        isOverdue: !isDone && Boolean(po.expectedDate) && po.expectedDate < todayIso,
        sourceDocument: selectedMo.moNumber,
        companyName:
          (po.companyId && companyMap.get(po.companyId)?.legalName) || defaultCompanyName,
        statusLabel: isDone
          ? t('manufacturing.detail.poStatusDone')
          : po.state === 'ordered'
            ? t('manufacturing.detail.poStatusOrdered')
            : t('manufacturing.detail.poStatusDraftRfq'),
        statusTone: isDone
          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
          : 'bg-sky-50 border-sky-200 text-sky-800',
        itemCountLabel:
          poLines.length > 0
            ? t('manufacturing.detail.itemCountLines', { n: poLines.length })
            : t('manufacturing.detail.oneItem'),
        poId: po.id,
        lines:
          poLines.length > 0
            ? poLines.map((pl) => {
                const comp = pl.productId ? productMap.get(pl.productId) : null;
                return {
                  id: `pol-${pl.id}`,
                  name: comp?.name || pl.description,
                  qtyText: `${formatQty(pl.qtyOrdered)} ${pl.uom}`,
                };
              })
            : po.productId
              ? [
                  {
                    id: `po-main-${po.id}`,
                    name: productMap.get(po.productId)?.name || `PO ${po.poNumber}`,
                    qtyText: `${formatQty(po.qty)} ${productMap.get(po.productId)?.uom || ''}`,
                  },
                ]
              : [],
      });
    });

    // 4. PR Shortage linked strictly to MO
    moPrs.forEach((pr) => {
      const comp = productMap.get(pr.componentId);
      const buyerCo = companyMap.get(pr.buyerCompanyId ?? pr.tradingOwnerId ?? 0);
      const convPo = pr.convertedPoId ? linkedPos.find((p) => p.id === pr.convertedPoId) : null;
      const prStatusLabel = getStateLabel(PR_STATUS_LABEL, pr.approvalStatus, language).label;
      const isConverted = pr.approvalStatus === 'converted_to_po';
      rows.push({
        rowId: `pr-${pr.id}`,
        kind: 'pr_shortage',
        kindLabel: t('manufacturing.detail.kindPr'),
        reference: pr.prNumber,
        fromLocation: t('manufacturing.detail.locProcurement', {
          co: buyerCo?.shortName || buyerCo?.code || 'Trading',
        }),
        toLocation: `${activeCompanyCode}/RM`,
        contact: client?.name || t('manufacturing.detail.contactPpic'),
        vendor: convPo
          ? `${partnerMap.get(convPo.supplierId)?.name || ''} (${convPo.poNumber})`.trim()
          : buyerCo?.shortName || buyerCo?.code || t('manufacturing.detail.waitingPo'),
        scheduledDate: pr.requiredDate || selectedMo.scheduledDate,
        isOverdue: !isConverted && Boolean(pr.requiredDate) && pr.requiredDate < todayIso,
        sourceDocument: selectedMo.moNumber,
        companyName:
          (pr.companyId && companyMap.get(pr.companyId)?.legalName) || defaultCompanyName,
        statusLabel: prStatusLabel,
        statusTone: isConverted
          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
          : 'bg-amber-50 border-amber-200 text-amber-800',
        itemCountLabel: t('manufacturing.detail.shortageQtyLabel', {
          qty: formatQty(pr.shortageQty),
          uom: comp?.uom || pr.uom,
        }),
        prId: pr.id,
        lines: [
          {
            id: `pr-line-${pr.id}`,
            name: `${comp?.sku ? `[${comp.sku}] ` : ''}${comp?.name || pr.componentName}`,
            fromTo: t('manufacturing.detail.prFromTo', {
              req: formatQty(pr.requiredQty),
              avail: formatQty(pr.availableQty),
            }),
            qtyText: t('manufacturing.detail.prShortageLine', {
              qty: formatQty(pr.shortageQty),
              uom: comp?.uom || pr.uom,
            }),
            extra: convPo ? `PO: ${convPo.poNumber}` : undefined,
          },
        ],
      });
    });

    // 5. FG Receipt Transfers (SFP)
    moFgTransfers.forEach((fgt) => {
      const fgProd = productMap.get(fgt.productId);
      const isReceived = fgt.status === 'received';
      const sched = fgt.receivedAt || fgt.createdAt || selectedMo.scheduledDate;
      rows.push({
        rowId: `fgt-${fgt.id}`,
        kind: 'fg_transfer',
        kindLabel: t('manufacturing.detail.kindFg'),
        reference: fgt.transferNumber,
        fromLocation: fgt.fromLocation || `${activeCompanyCode}/Post-Production`,
        toLocation: fgt.toLocation || `${activeCompanyCode}/Stock`,
        contact: client?.name || t('manufacturing.detail.contactWarehouseFg'),
        vendor: '',
        scheduledDate: sched ? sched.slice(0, 10) : selectedMo.scheduledDate,
        isOverdue: false,
        sourceDocument: sourceSo?.orderNumber || selectedMo.moNumber,
        companyName:
          (fgt.companyId && companyMap.get(fgt.companyId)?.legalName) || defaultCompanyName,
        statusLabel: getStateLabel(FG_TRANSFER_STATUS_LABEL, fgt.status, language).label,
        statusTone: isReceived
          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
          : 'bg-amber-50 border-amber-200 text-amber-800',
        itemCountLabel: t('manufacturing.detail.lotPrefix', { lot: fgt.lotNumber }),
        lines: [
          {
            id: `fgt-line-${fgt.id}`,
            name: `${fgProd?.sku ? `[${fgProd.sku}] ` : ''}${fgProd?.name || prod?.name || t('manufacturing.detail.fgFallback')}`,
            lotNumber: fgt.lotNumber,
            fromTo: `${fgt.fromLocation} → ${fgt.toLocation}`,
            qtyText: `${formatQty(isReceived ? fgt.actualQtyReceived : fgt.qtyExpected)} ${fgProd?.uom || prod?.uom || ''}`,
          },
        ],
      });
    });

    // 6. Material Returns / Scrap
    moReturns.forEach((mr) => {
      const mrLines = (data.materialReturnLines || []).filter(
        (l) => l.materialReturnId === mr.id
      );
      const isDone = mr.status === 'received_by_warehouse';
      const sched = mr.receivedAt || mr.requestedAt || mr.createdAt || selectedMo.scheduledDate;
      rows.push({
        rowId: `ret-${mr.id}`,
        kind: 'return',
        kindLabel: t('manufacturing.detail.kindReturn'),
        reference: mr.returnNumber,
        fromLocation: mr.fromLocation || `${activeCompanyCode}/Production`,
        toLocation: mr.toLocation || `${activeCompanyCode}/RM`,
        contact: client?.name || t('manufacturing.detail.contactProduction'),
        vendor: '',
        scheduledDate: sched ? sched.slice(0, 10) : selectedMo.scheduledDate,
        isOverdue: false,
        sourceDocument: selectedMo.moNumber,
        companyName:
          (mr.companyId && companyMap.get(mr.companyId)?.legalName) || defaultCompanyName,
        statusLabel: getStateLabel(MATERIAL_RETURN_STATUS_LABEL, mr.status, language).label,
        statusTone: isDone
          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
          : 'bg-amber-50 border-amber-200 text-amber-800',
        itemCountLabel: t('manufacturing.detail.itemCountItems', { n: mrLines.length }),
        lines: mrLines.map((rl) => {
          const comp = productMap.get(rl.componentId);
          return {
            id: `rl-${rl.id}`,
            name: comp?.name || t('manufacturing.detail.compFallback', { id: rl.componentId }),
            lotNumber: rl.lotNumber || undefined,
            qtyText: `${formatQty(rl.qtyReturned)} ${comp?.uom || ''}`,
            extra:
              rl.conditionStatus === 'damaged'
                ? t('manufacturing.detail.condScrap')
                : t('manufacturing.detail.condGood'),
          };
        }),
      });
    });

    // 7. Titipan Bahan Klien (CMR)
    linkedCmrs.forEach((cmr) => {
      const comp = productMap.get(cmr.productId);
      const partner = partnerMap.get(cmr.clientId);
      const isDone = cmr.state === 'received';
      rows.push({
        rowId: `cmr-${cmr.id}`,
        kind: 'cmr',
        kindLabel: t('manufacturing.detail.kindCmr'),
        reference: cmr.receiptNumber,
        fromLocation: t('manufacturing.detail.locClientMaterial'),
        toLocation: t('manufacturing.detail.locClientOwned', { code: activeCompanyCode }),
        contact: partner?.name || client?.name || '—',
        vendor: partner?.name || '',
        scheduledDate: selectedMo.scheduledDate,
        isOverdue: false,
        sourceDocument: selectedMo.moNumber,
        companyName: defaultCompanyName,
        statusLabel: isDone
          ? t('manufacturing.detail.cmrStatusDone')
          : cmr.state === 'qc_checking'
            ? t('manufacturing.detail.cmrStatusQc')
            : t('manufacturing.detail.cmrStatusWaiting'),
        statusTone: isDone
          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
          : 'bg-indigo-50 border-indigo-200 text-indigo-800',
        itemCountLabel: comp?.name || t('manufacturing.detail.clientMatFallback'),
        lines: [
          {
            id: `cmr-line-${cmr.id}`,
            name: comp?.name || t('manufacturing.detail.compFallback', { id: cmr.productId }),
            lotNumber: cmr.lotNumber || undefined,
            qtyText: `${formatQty(cmr.qtyReceived || 0)} / ${formatQty(cmr.qtyExpected)} ${comp?.uom || ''}`,
          },
        ],
      });
    });

    return rows;
  }, [
    moPickings,
    moPrs,
    linkedGrs,
    linkedPos,
    moFgTransfers,
    moReturns,
    linkedCmrs,
    data.componentPickingLines,
    data.goodsReceiptLines,
    data.purchaseOrderLines,
    data.materialReturnLines,
    activeCompanyCode,
    defaultCompanyName,
    selectedMo.id,
    selectedMo.moNumber,
    selectedMo.scheduledDate,
    sourceSo?.orderNumber,
    client?.name,
    prod?.name,
    prod?.uom,
    todayIso,
    productMap,
    partnerMap,
    companyMap,
    t,
    language,
  ]);

  const moTransfersCount = moTransferRows.length;

  const filteredTransferRows = useMemo(() => {
    const q = transferSearch.trim().toLowerCase();
    return moTransferRows.filter((row) => {
      if (transferTypeFilter !== 'all' && row.kind !== transferTypeFilter) return false;
      if (!q) return true;
      const hay = [
        row.reference,
        row.kindLabel,
        row.fromLocation,
        row.toLocation,
        row.contact,
        row.vendor,
        row.sourceDocument,
        row.companyName,
        row.statusLabel,
        ...row.lines.map((l) => `${l.name} ${l.lotNumber || ''}`),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [moTransferRows, transferSearch, transferTypeFilter]);

  const groupedTransferRows = useMemo(() => {
    if (!transferGroupBy) {
      return [{ label: '', rows: filteredTransferRows }];
    }
    const groups = new Map<string, typeof filteredTransferRows>();
    filteredTransferRows.forEach((row) => {
      const key = transferGroupBy === 'type' ? row.kindLabel : row.statusLabel;
      const list = groups.get(key) || [];
      list.push(row);
      groups.set(key, list);
    });
    return Array.from(groups.entries()).map(([label, rows]) => ({ label, rows }));
  }, [filteredTransferRows, transferGroupBy]);

  // User lookup map from registeredUsers + workspaceMembers + active user
  const userNameMap = useMemo(() => {
    const map = new Map<number, string>();
    if (data.user?.id) {
      map.set(
        data.user.id,
        data.user.displayName || data.user.email || t('manufacturing.detail.contactYou')
      );
    }
    (data.registeredUsers || []).forEach((u) => {
      if (u.id) map.set(u.id, u.displayName || u.email);
    });
    (data.workspaceMembers || []).forEach((m) => {
      if (m.id && !map.has(m.id)) map.set(m.id, m.fullName || m.email);
    });
    return map;
  }, [data.user, data.registeredUsers, data.workspaceMembers, t]);

  const hasShortage = moMoves.some(
    (m) =>
      m.status === 'shortage_pr' ||
      m.status === 'shortage_po' ||
      m.status === 'shortage_client'
  );
  const hasConfirmedPicking = moPickings.some(
    (p) => p.status === 'received_by_production' || p.status === 'done'
  );
  const hasPendingPicking = moPickings.some(
    (p) =>
      p.status === 'waiting_warehouse' ||
      p.status === 'partially_picked' ||
      p.status === 'picked_by_warehouse'
  );

  const childBackorders = useMemo(
    () =>
      data.manufacturingOrders
        .filter(
          (m) =>
            m.parentMoId === selectedMo.id &&
            matchesCompanyScope(m.companyId, m.ownerCompanyId)
        )
        .sort((a, b) => a.id - b.id),
    [data.manufacturingOrders, selectedMo.id, scopedCompanyIds]
  );

  const parentBackorderMo = useMemo(
    () =>
      selectedMo.parentMoId
        ? data.manufacturingOrders.find(
            (m) =>
              m.id === selectedMo.parentMoId &&
              matchesCompanyScope(m.companyId, m.ownerCompanyId)
          ) || null
        : null,
    [data.manufacturingOrders, selectedMo.parentMoId, scopedCompanyIds]
  );

  // RBAC capabilities
  const canPlanMo = hasManufAction(data, isTradingCompany, 'create_mo');
  const canProduce = hasManufAction(data, isTradingCompany, 'produce');
  const canReportOutput = hasManufAction(data, isTradingCompany, 'complete_output', 'validate_mo');
  const canValidateMo = hasManufAction(data, isTradingCompany, 'validate_mo');
  const canCancelByPerm = hasManufAction(data, isTradingCompany, 'cancel_mo');

  const canCancelMo =
    canCancelByPerm &&
    (selectedMo.stage === 'draft' || selectedMo.stage === 'material_check') &&
    !moPickings.some(
      (p) =>
        p.status === 'picked_by_warehouse' ||
        p.status === 'received_by_production' ||
        p.status === 'done'
    );

  // Server-computed Odoo MO state ('draft'|'confirmed'|'progress'|'to_close'|'done'|'cancel')
  const moState = useMemo(() => {
    const serverState = selectedMo.state;
    if (
      serverState === 'draft' ||
      serverState === 'confirmed' ||
      serverState === 'progress' ||
      serverState === 'to_close' ||
      serverState === 'done' ||
      serverState === 'cancel'
    ) {
      return serverState;
    }
    if (selectedMo.stage === 'draft') return 'draft';
    if (selectedMo.stage === 'material_check') return 'confirmed';
    if (selectedMo.stage === 'qc_passed') return 'to_close';
    if (selectedMo.stage === 'weighing_mixing' || selectedMo.stage === 'filling_packaging') {
      return 'progress';
    }
    if (selectedMo.stage === 'done') return 'done';
    return 'cancel';
  }, [selectedMo.state, selectedMo.stage]);

  const pipelineKey = moState;

  const bomConsumptionMode =
    bom?.consumption === 'warning' || bom?.consumption === 'strict'
      ? bom.consumption
      : 'flexible';

  const isManagerRole =
    data.user?.role === 'admin' ||
    data.activeCompany?.role === 'admin' ||
    data.user?.role === 'manager' ||
    data.activeCompany?.role === 'manager' ||
    (typeof data.activeCompany?.approvalLevel === 'number' && data.activeCompany.approvalLevel >= 2);

  const hasAnyConsumption = useMemo(
    () =>
      moMoves.some((m) => Number(m.qtyConsumed || 0) > 0 || m.status === 'consumed') ||
      moOutputs.length > 0 ||
      hasConfirmedPicking,
    [moMoves, moOutputs.length, hasConfirmedPicking]
  );

  const canChangeQtyToProduce =
    !isTradingCompany &&
    canPlanMo &&
    (moState === 'draft' || moState === 'confirmed') &&
    !hasAnyConsumption;

  const canSplitMo =
    !isTradingCompany &&
    canPlanMo &&
    (moState === 'draft' || moState === 'confirmed') &&
    !hasAnyConsumption &&
    Number(selectedMo.qtyProduced || 0) <= 0;

  const canResetToDraft =
    !isTradingCompany &&
    (canPlanMo || canCancelMo || canValidateMo) &&
    (moState === 'confirmed' || moState === 'cancel') &&
    !hasAnyConsumption;

  const isScheduleOverdue =
    Boolean(selectedMo.scheduledDate) &&
    selectedMo.scheduledDate < todayIso &&
    selectedMo.stage !== 'done' &&
    selectedMo.stage !== 'cancelled';

  const estCompletionDate = useMemo(
    () => addDaysIso(selectedMo.scheduledDate, prod?.manufLeadDays ?? 1),
    [selectedMo.scheduledDate, prod?.manufLeadDays]
  );

  const uniqueOperatorsCount = useMemo(() => {
    const ids = new Set<number>();
    moOutputs.forEach((o) => {
      if (o.operatorUserId) ids.add(o.operatorUserId);
    });
    return ids.size;
  }, [moOutputs]);

  const picName = useMemo(() => {
    if (selectedMo.validatedByUserId && userNameMap.has(selectedMo.validatedByUserId)) {
      return userNameMap.get(selectedMo.validatedByUserId)!;
    }
    if (selectedMo.userId && userNameMap.has(selectedMo.userId)) {
      return userNameMap.get(selectedMo.userId)!;
    }
    return data.user?.displayName || data.user?.email || t('manufacturing.detail.contactPpicProd');
  }, [selectedMo.validatedByUserId, selectedMo.userId, userNameMap, data.user, t]);

  const pickingLineByComponent = useMemo(() => {
    const map = new Map<number, string>();
    const pickIds = new Set(moPickings.map((p) => p.id));
    (data.componentPickingLines || []).forEach((line) => {
      if (pickIds.has(line.pickingRequestId) && !map.has(line.componentId)) {
        map.set(line.componentId, line.fromLocation);
      }
    });
    return map;
  }, [data.componentPickingLines, moPickings]);

  const inspectedProductDetail = useMemo(() => {
    if (inspectProductId === null) return null;
    const product = productMap.get(inspectProductId);
    if (!product) return null;

    const lots = (data.stockLots || []).filter(
      (lot) =>
        lot.productId === product.id &&
        matchesCompanyScope(lot.companyId, lot.ownerCompanyId, lot.physicalCompanyId)
    );
    const totalOnHand = lots.reduce((sum, lot) => sum + Math.max(0, Number(lot.qtyOnHand || 0)), 0);
    const totalReserved = lots.reduce(
      (sum, lot) => sum + Math.max(0, Number(lot.qtyReserved || 0)),
      0
    );
    const totalAvailable = Math.max(0, totalOnHand - totalReserved);

    const ownBoms = (data.boms || []).filter(
      (b) => b.productId === product.id && (b.isShared || matchesCompanyScope(b.companyId))
    );
    const usedInBomLines = (data.bomLines || []).filter((bl) => bl.componentId === product.id);
    const usedInBoms = Array.from(
      new Map(
        usedInBomLines
          .map((bl) => {
            const parentBom = bomMap.get(bl.bomId);
            if (!parentBom) return null;
            return [parentBom.id, { bom: parentBom, qtyPerBatch: bl.qtyPerBatch }] as const;
          })
          .filter((x): x is readonly [number, { bom: Bom; qtyPerBatch: string }] => x !== null)
      ).values()
    );
    const moMove = moMoves.find((mv) => mv.componentId === product.id) || null;
    const isFinishedProduct = product.id === selectedMo.productId;

    return {
      product,
      lots,
      totalOnHand,
      totalReserved,
      totalAvailable,
      ownBoms,
      usedInBoms,
      moMove,
      isFinishedProduct,
    };
  }, [
    inspectProductId,
    productMap,
    data.stockLots,
    data.boms,
    data.bomLines,
    bomMap,
    moMoves,
    selectedMo.productId,
    scopedCompanyIds,
  ]);

  const componentSummaryBadge = useMemo(() => {
    if (selectedMo.stage === 'done') {
      return {
        label: t('manufacturing.detail.compDone'),
        tone: 'bg-emerald-50 border-emerald-200 text-emerald-700',
        warn: false,
      };
    }
    if (selectedMo.stage === 'cancelled') {
      return {
        label: t('manufacturing.detail.compCancelled'),
        tone: 'bg-slate-100 border-slate-200 text-slate-600',
        warn: false,
      };
    }
    if (hasShortage) {
      return {
        label: MO_MATERIAL_LABEL[selectedMo.materialStatus]
          ? getStateLabel(MO_MATERIAL_LABEL, selectedMo.materialStatus, language).label
          : t('manufacturing.detail.compNotAvailable'),
        tone: 'bg-rose-50 border-rose-200 text-rose-700',
        warn: true,
      };
    }
    if (selectedMo.materialStatus === 'ready' || hasConfirmedPicking || moMoves.every((m) => m.status === 'ready' || m.status === 'picked' || m.status === 'consumed')) {
      return {
        label: t('manufacturing.detail.compReady'),
        tone: 'bg-emerald-50 border-emerald-200 text-emerald-700',
        warn: false,
      };
    }
    return {
      label: MO_MATERIAL_LABEL[selectedMo.materialStatus]
        ? getStateLabel(MO_MATERIAL_LABEL, selectedMo.materialStatus, language).label
        : t('manufacturing.detail.compWaitingCheck'),
      tone: 'bg-amber-50 border-amber-200 text-amber-800',
      warn: false,
    };
  }, [selectedMo.stage, selectedMo.materialStatus, hasShortage, hasConfirmedPicking, moMoves, t, language]);

  // Next sequential production stage action
  const nextWorkflowStep = useMemo(() => {
    if (selectedMo.stage === 'material_check' && canProduce) {
      return {
        nextStage: 'weighing_mixing',
        label: t('manufacturing.detail.stepStartProd'),
        blocked: hasShortage || (moMoves.length > 0 && (!hasConfirmedPicking || hasPendingPicking)),
      };
    }
    if (selectedMo.stage === 'weighing_mixing' && canProduce) {
      return {
        nextStage: 'filling_packaging',
        label: t('manufacturing.detail.stepNextFilling'),
        blocked: false,
      };
    }
    return null;
  }, [selectedMo.stage, canProduce, hasShortage, moMoves.length, hasConfirmedPicking, hasPendingPicking, t]);

  // Build grouped activity timeline from real auditLogs + MO milestones + local chatter notes
  const groupedTimeline = useMemo(() => {
    const items: TimelineItem[] = [];

    // 1. Real audit logs matching this MO
    (data.auditLogs || []).forEach((log) => {
      const matchesEntity =
        (log.entityType?.includes('manufacturing') || log.entityType?.includes('mo')) &&
        log.entityId === selectedMo.id;
      const matchesSummary =
        Boolean(selectedMo.moNumber) &&
        log.summary?.toLowerCase().includes(selectedMo.moNumber.toLowerCase());
      if (!matchesEntity && !matchesSummary) return;

      const before = parseJsonObject(log.beforeJson);
      const after = parseJsonObject(log.afterJson);
      const details: string[] = [];
      if (before && after) {
        Object.keys(after).forEach((key) => {
          const prevVal = before[key];
          const nextVal = after[key];
          if (prevVal !== nextVal && nextVal !== undefined) {
            details.push(`${String(prevVal ?? '—')} → ${String(nextVal)} (${key})`);
          }
        });
      }

      items.push({
        id: `audit-${log.id}`,
        authorName:
          (log.userId && userNameMap.get(log.userId)) ||
          t('manufacturing.detail.contactErpSystem'),
        createdAt: log.createdAt || selectedMo.scheduledDate,
        summary: log.summary,
        details: details.length > 0 ? details : undefined,
      });
    });

    // 2. Output, picking, FG transfer & return milestones (if not duplicated)
    moPickings.forEach((pk) => {
      items.push({
        id: `pick-${pk.id}`,
        authorName:
          (pk.productionReceivedByUserId && userNameMap.get(pk.productionReceivedByUserId)) ||
          (pk.pickedByUserId && userNameMap.get(pk.pickedByUserId)) ||
          t('manufacturing.detail.contactWhAndProd'),
        createdAt: pk.productionReceivedAt || pk.pickedAt || pk.createdAt || selectedMo.scheduledDate,
        summary: t('manufacturing.detail.tlPickSummary', {
          num: pk.pickNumber,
          status: getStateLabel(PICKING_STATUS_LABEL, pk.status, language).label,
        }),
      });
    });

    moOutputs.forEach((out) => {
      items.push({
        id: `out-${out.id}`,
        authorName:
          (out.leaderUserId && userNameMap.get(out.leaderUserId)) ||
          (out.operatorUserId && userNameMap.get(out.operatorUserId)) ||
          t('manufacturing.detail.contactProdOperator'),
        createdAt: out.validatedAt || out.reportedAt || selectedMo.scheduledDate,
        summary: t('manufacturing.detail.tlOutputSummary', {
          lot: out.batchLotNumber,
          qty: formatQty(out.actualQtyProduced),
          uom: prod?.uom || '',
          yield: out.yieldPercent ?? 0,
        }),
      });
    });

    moFgTransfers.forEach((fg) => {
      items.push({
        id: `fgt-${fg.id}`,
        authorName:
          (fg.receivedByUserId && userNameMap.get(fg.receivedByUserId)) ||
          (fg.createdByUserId && userNameMap.get(fg.createdByUserId)) ||
          t('manufacturing.detail.contactWarehouseFg'),
        createdAt: fg.receivedAt || fg.createdAt || selectedMo.scheduledDate,
        summary: t('manufacturing.detail.tlFgSummary', {
          num: fg.transferNumber,
          loc: fg.toLocation,
          status: getStateLabel(FG_TRANSFER_STATUS_LABEL, fg.status, language).label,
        }),
      });
    });

    moReturns.forEach((mr) => {
      items.push({
        id: `ret-${mr.id}`,
        authorName:
          (mr.requestedByUserId && userNameMap.get(mr.requestedByUserId)) ||
          t('manufacturing.detail.contactProductionTeam'),
        createdAt: mr.receivedAt || mr.requestedAt || mr.createdAt || selectedMo.scheduledDate,
        summary: t('manufacturing.detail.tlRetSummary', {
          num: mr.returnNumber,
          status: getStateLabel(MATERIAL_RETURN_STATUS_LABEL, mr.status, language).label,
        }),
      });
    });

    // Ensure at least baseline MO creation log if no audit log matched
    if (items.length === 0) {
      items.push({
        id: `created-${selectedMo.id}`,
        authorName:
          (selectedMo.userId && userNameMap.get(selectedMo.userId)) ||
          t('manufacturing.detail.contactPpic'),
        createdAt: selectedMo.scheduledDate,
        summary: t('manufacturing.detail.tlCreatedSummary', {
          num: selectedMo.moNumber,
          stage: getStateLabel(MO_STAGE_LABEL, selectedMo.stage, language).label,
        }),
      });
    }

    // 3. Local user messages / internal notes
    localChatter.forEach((msg) => {
      items.push({
        id: msg.id,
        authorName: msg.authorName,
        createdAt: msg.createdAt,
        summary: msg.body,
        badge:
          msg.mode === 'note'
            ? t('manufacturing.detail.badgeInternalNote')
            : t('manufacturing.detail.badgeMessage'),
        isInternalNote: msg.mode === 'note',
      });
    });

    // Sort newest first
    items.sort((a, b) => {
      const ta = new Date(a.createdAt).getTime();
      const tb = new Date(b.createdAt).getTime();
      if (Number.isNaN(ta) && Number.isNaN(tb)) return 0;
      if (Number.isNaN(ta)) return 1;
      if (Number.isNaN(tb)) return -1;
      return tb - ta;
    });

    const groups = new Map<string, TimelineItem[]>();
    items.forEach((item) => {
      const label = getDateGroupLabel(item.createdAt, language);
      const list = groups.get(label) || [];
      list.push(item);
      groups.set(label, list);
    });

    return Array.from(groups.entries()).map(([label, list]) => ({ label, list }));
  }, [
    data.auditLogs,
    selectedMo,
    userNameMap,
    moPickings,
    moOutputs,
    moFgTransfers,
    moReturns,
    prod?.uom,
    localChatter,
    t,
    language,
  ]);

  const handleSendChatter = () => {
    const trimmed = chatterDraft.trim();
    if (!trimmed) return;
    const nextMsg: ChatterMessage = {
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      mode: chatterMode,
      authorName:
        data.user?.displayName || data.user?.email || t('manufacturing.detail.contactActiveUser'),
      body: trimmed,
      createdAt: new Date().toISOString(),
    };
    const nextList = [nextMsg, ...localChatter];
    setLocalChatter(nextList);
    setChatterDraft('');
    try {
      localStorage.setItem(chatterStorageKey, JSON.stringify(nextList));
    } catch {
      // ignore storage quota errors
    }
  };

  const handleOpenScrapForm = () => {
    setActiveTab('work_orders');
    if (moMoves.length > 0) {
      setRetComponentId(moMoves[0].componentId);
    }
    setRetLotId(null);
    setRetQty(1);
    setRetCondition('damaged');
    setRetNotes(`Limbah / scrap produksi batch ${selectedMo.moNumber}`);
    setRetOpen(true);
    setTimeout(() => {
      returnCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  };

  const effectiveProcessedQty = Math.max(
    0,
    Number(moQtyInput || 0) > 0 ? Number(moQtyInput) : Number(selectedMo.qtyProduced || 0)
  );

  const handleOpenInlineScheduleEditor = () => {
    setSchedDate(selectedMo.scheduledDate || '');
    setEditingScheduleDate(true);
    setTimeout(() => {
      schedDateInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      schedDateInputRef.current?.focus();
    }, 40);
  };

  const normalizeClientLot = (raw: string): string =>
    raw.trim().replace(/\s+/g, ' ').toUpperCase();

  const isExpiryWithinSixMonths = (expDateStr: string): boolean => {
    const clean = expDateStr.trim().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return false;
    const baseStr = todayIso && /^\d{4}-\d{2}-\d{2}$/.test(todayIso)
      ? todayIso
      : new Date().toISOString().slice(0, 10);
    const [by, bm, bd] = baseStr.split('-').map(Number);
    const threshold = new Date(Date.UTC(by, bm - 1 + 6, bd)).toISOString().slice(0, 10);
    return clean < threshold;
  };

  const normalizedHeaderLot = normalizeClientLot(moBatchLot);
  const headerSameProductDupMos = useMemo(() => {
    if (!normalizedHeaderLot) return [];
    return data.manufacturingOrders.filter(
      (m) =>
        m.id !== selectedMo.id &&
        m.productId === selectedMo.productId &&
        normalizeClientLot(m.batchLotNumber || '') === normalizedHeaderLot
    );
  }, [data.manufacturingOrders, selectedMo.id, selectedMo.productId, normalizedHeaderLot]);

  const headerDiffProductConflictMo = useMemo(() => {
    if (!normalizedHeaderLot) return null;
    return (
      data.manufacturingOrders.find(
        (m) =>
          m.id !== selectedMo.id &&
          m.productId !== selectedMo.productId &&
          normalizeClientLot(m.batchLotNumber || '') === normalizedHeaderLot
      ) || null
    );
  }, [data.manufacturingOrders, selectedMo.id, selectedMo.productId, normalizedHeaderLot]);

  const headerExpirySoon = isExpiryWithinSixMonths(moExpiry || selectedMo.expiryDate || '');
  const headerLotDirty =
    normalizedHeaderLot !== normalizeClientLot(selectedMo.batchLotNumber || '') ||
    (moExpiry || '') !== (selectedMo.expiryDate || '');
  const canEditHeaderLotExpiry =
    !isTradingCompany &&
    canPlanMo &&
    Boolean(onScheduleMo) &&
    (selectedMo.stage === 'draft' || selectedMo.stage === 'material_check');

  const normalizedOutLot = normalizeClientLot(outBatchLot);
  const outSameProductDupMos = useMemo(() => {
    if (!normalizedOutLot) return [];
    return data.manufacturingOrders.filter(
      (m) =>
        m.id !== selectedMo.id &&
        m.productId === selectedMo.productId &&
        normalizeClientLot(m.batchLotNumber || '') === normalizedOutLot
    );
  }, [data.manufacturingOrders, selectedMo.id, selectedMo.productId, normalizedOutLot]);
  const outExpirySoon = isExpiryWithinSixMonths(outExpiry);

  const handleSaveHeaderLotExpiry = async () => {
    if (!onScheduleMo) return;
    setLotExpiryError(null);
    const cleanedLot = normalizeClientLot(moBatchLot);
    const cleanedExp = moExpiry.trim();
    if (selectedMo.stage === 'material_check' && !cleanedLot) {
      setLotExpiryError(t('manufacturing.detail.errLotRequired'));
      return;
    }
    if (cleanedExp && cleanedLot && !/^\d{4}-\d{2}-\d{2}$/.test(cleanedExp)) {
      setLotExpiryError(t('manufacturing.detail.errExpFormat'));
      return;
    }
    const prodDate = (schedDate || selectedMo.scheduledDate || '').trim();
    if (cleanedExp && prodDate && cleanedExp <= prodDate) {
      setLotExpiryError(
        t('manufacturing.detail.errExpAfterProd', {
          exp: cleanedExp,
          lot: cleanedLot || selectedMo.moNumber,
          prod: prodDate,
        })
      );
      return;
    }
    setMoBatchLot(cleanedLot);
    await onScheduleMo(selectedMo.id, {
      scheduledDate: schedDate || selectedMo.scheduledDate,
      batchLotNumber: cleanedLot,
      expiryDate: cleanedExp || null,
      planningNotes: selectedMo.planningNotes ?? undefined,
      confirmSchedule: false,
    });
  };

  const handleSaveHeaderScheduleDate = async () => {
    if (!onScheduleMo || !schedDate) return;
    setLotExpiryError(null);
    const cleanedLot = normalizeClientLot(moBatchLot);
    const cleanedExp = moExpiry.trim();
    await onScheduleMo(selectedMo.id, {
      scheduledDate: schedDate,
      batchLotNumber: cleanedLot,
      expiryDate: cleanedExp || null,
      planningNotes: selectedMo.planningNotes ?? undefined,
      confirmSchedule: false,
    });
    setEditingScheduleDate(false);
  };

  const buildSplitRowsFromBatchSize = (maxBatch: number) => {
    const totalQty = Math.max(0, Number(selectedMo.qtyToProduce || 0));
    const safeMax = Number.isFinite(maxBatch) && maxBatch > 0 ? maxBatch : totalQty;
    const count = safeMax > 0 ? Math.max(1, Math.ceil((totalQty - 1e-9) / safeMax)) : 1;
    const defaultResp =
      selectedMo.responsibleName ||
      data.user?.displayName ||
      data.user?.email ||
      '';
    const nextRows: Array<{
      id: string;
      qty: string;
      responsibleName: string;
      scheduledDate: string;
      batchLotNumber: string;
      expiryDate: string;
    }> = [];
    let remaining = totalQty;
    for (let i = 0; i < count; i += 1) {
      const partQty =
        i === count - 1
          ? Number(remaining.toFixed(2))
          : Number(Math.min(safeMax, remaining).toFixed(2));
      remaining = Number((remaining - partQty).toFixed(6));
      nextRows.push({
        id: `sp-${Date.now()}-${i}`,
        qty: String(Math.max(0, partQty)),
        responsibleName: defaultResp,
        scheduledDate: selectedMo.scheduledDate || todayIso || '',
        batchLotNumber: i === 0 ? selectedMo.batchLotNumber || '' : '',
        expiryDate: i === 0 ? selectedMo.expiryDate || '' : '',
      });
    }
    setSplitRows(nextRows);
  };

  const openSplitMoModal = () => {
    const defaultMaxBatch = Number(
      bom?.batchSize || selectedMo.bomBatchSizeSnapshot || selectedMo.qtyToProduce || 1
    );
    const totalQty = Math.max(0, Number(selectedMo.qtyToProduce || 0));
    const initialMax =
      Number.isFinite(defaultMaxBatch) && defaultMaxBatch > 0 ? defaultMaxBatch : totalQty;
    setSplitMaxBatchInput(String(initialMax));
    setSplitError(null);
    buildSplitRowsFromBatchSize(initialMax);
    setSplitModalOpen(true);
  };

  const splitTotalTarget = Number(selectedMo.qtyToProduce || 0);
  const splitMaxBatchNum = Number(splitMaxBatchInput);
  const splitCountComputed =
    Number.isFinite(splitMaxBatchNum) && splitMaxBatchNum > 0 && splitTotalTarget > 0
      ? Math.ceil((splitTotalTarget - 1e-9) / splitMaxBatchNum)
      : splitRows.length;
  const splitRowsSum = Number(
    splitRows.reduce((acc, r) => acc + (Number.isFinite(Number(r.qty)) ? Number(r.qty) : 0), 0).toFixed(2)
  );
  const splitDiff = Number((splitTotalTarget - splitRowsSum).toFixed(2));
  const splitAllPositive = splitRows.length >= 2 && splitRows.every((r) => Number(r.qty) > 0);
  const splitLotRequired = moState === 'confirmed';
  const splitCanSubmit =
    splitAllPositive &&
    Math.abs(splitDiff) <= 0.001 &&
    busyId !== `split-mo-${selectedMo.id}`;

  const responsibleOptions = useMemo(() => {
    const set = new Set<string>();
    if (data.user?.displayName) set.add(data.user.displayName);
    if (data.user?.email) set.add(data.user.email);
    if (selectedMo.responsibleName) set.add(selectedMo.responsibleName);
    (data.workspaceMembers || []).forEach((m) => {
      if (m.isActive && m.fullName) set.add(m.fullName);
    });
    return Array.from(set);
  }, [data.user, data.workspaceMembers, selectedMo.responsibleName]);

  const handleConfirmDraftPlan = async () => {
    if (isTradingCompany || selectedMo.stage !== 'draft' || !canPlanMo || !onScheduleMo) return;
    setLotExpiryError(null);
    const cleanedLot = normalizeClientLot(moBatchLot);
    const cleanedExp = moExpiry.trim();
    if (!cleanedLot) {
      setLotExpiryError(t('manufacturing.detail.errLotRequiredConfirm'));
      return;
    }
    const prodDate = (schedDate || selectedMo.scheduledDate || '').trim();
    if (cleanedExp && prodDate && cleanedExp <= prodDate) {
      setLotExpiryError(
        t('manufacturing.detail.errExpAfterProd', {
          exp: cleanedExp,
          lot: cleanedLot,
          prod: prodDate,
        })
      );
      return;
    }
    if (consumptionDirty && onUpdateMoConsumption) {
      await onUpdateMoConsumption(selectedMo.id, {
        qtyProduced: Math.max(0, Number(moQtyInput) || 0),
        moves: buildConsumedMovesPayload(),
      });
      setManualConsumedIds({});
      setConsumptionDirty(false);
    }
    setMoBatchLot(cleanedLot);
    await onScheduleMo(selectedMo.id, {
      scheduledDate: schedDate || selectedMo.scheduledDate,
      batchLotNumber: cleanedLot,
      expiryDate: cleanedExp || null,
      planningNotes: selectedMo.planningNotes ?? undefined,
      confirmSchedule: true,
    });
    setEditingScheduleDate(false);
  };

  const shortageOrUnpickedMoves = useMemo(() => {
    return moMoves
      .map((mv) => {
        const comp = productMap.get(mv.componentId);
        const reqQty = Number(mv.qtyRequired || 0);
        const pickedQty = Number(mv.qtyPicked || 0);
        const availQty = Number(mv.qtyAvailable || 0);
        const isShortageStatus =
          mv.status === 'shortage_pr' ||
          mv.status === 'shortage_po' ||
          mv.status === 'shortage_client';
        const unpickedShortfall = Number(Math.max(0, reqQty - pickedQty).toFixed(3));
        const hasIssue =
          isShortageStatus ||
          (unpickedShortfall > 0.001 && (moPickings.length === 0 || hasPendingPicking));
        if (!hasIssue) return null;
        return {
          moveId: mv.id,
          componentId: mv.componentId,
          componentName: comp
            ? `${comp.sku ? `[${comp.sku}] ` : ''}${comp.name}`
            : t('manufacturing.detail.compFallback', { id: mv.componentId }),
          uom: comp?.uom || '',
          qtyRequired: reqQty,
          qtyPicked: pickedQty,
          qtyAvailable: availQty,
          shortageQty: unpickedShortfall,
          status: mv.status,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [moMoves, productMap, moPickings.length, hasPendingPicking, t]);

  const submitValidationWithShortageCheck = async (payload: {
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
  }) => {
    if (!onValidateMoCompletion || !canValidateMo || isTradingCompany) return;
    if (shortageOrUnpickedMoves.length > 0 && !payload.confirmShortage) {
      setPendingValidatePayload(payload);
      setShortageConfirmOpen(true);
      return;
    }

    // Client-side pre-check matching server BoM consumption control (`flexible` | `warning` | `strict`)
    if (bomConsumptionMode !== 'flexible' && !payload.confirmConsumptionVariance) {
      const batchBase = Math.max(1, Number(selectedMo.bomBatchSizeSnapshot || bom?.batchSize || 1));
      const scale = Math.max(0, Number(selectedMo.qtyToProduce || 0)) / batchBase;
      const bomLineRows = data.bomLines.filter((bl) => bl.bomId === selectedMo.bomId);
      const blByComp = new Map(bomLineRows.map((bl) => [bl.componentId, bl]));
      const overrideMap = new Map(
        (payload.consumedMoves || []).map((cm) => [cm.moveId, Number(cm.qtyConsumed)])
      );
      const variances: Array<{
        moveId: number;
        componentName: string;
        qtyRequired: number;
        allowancePct: number;
        maxAllowed: number;
        qtyConsumed: number;
        varianceQty: number;
      }> = [];
      for (const mv of moMoves) {
        const overrideVal = overrideMap.get(mv.id);
        const savedConsumed = Number(mv.qtyConsumed || 0);
        const pickedNet = Math.max(0, Number(mv.qtyPicked || 0) - Number(mv.qtyReturned || 0));
        const plannedConsumed =
          overrideVal !== undefined
            ? overrideVal
            : savedConsumed > 0
              ? savedConsumed
              : pickedNet > 0
                ? pickedNet
                : Number(mv.qtyRequired || 0);
        const reqQty = Number(mv.qtyRequired || 0);
        const bl = blByComp.get(mv.componentId);
        const allowancePct = Math.max(0, Number(bl?.allowancePct || 0));
        const baseFromBom = bl ? Number((Number(bl.qtyPerBatch || 0) * scale).toFixed(3)) : reqQty;
        const maxAllowed = bl
          ? Number(Math.max(reqQty, baseFromBom * (1 + allowancePct / 100)).toFixed(3))
          : reqQty;
        const minExpected = bl ? Number(Math.min(baseFromBom, reqQty).toFixed(3)) : reqQty;
        if (plannedConsumed > maxAllowed + 0.001 || plannedConsumed < minExpected - 0.001) {
          const refQty = plannedConsumed > maxAllowed ? maxAllowed : minExpected;
          variances.push({
            moveId: mv.id,
            componentName:
              productMap.get(mv.componentId)?.name ||
              t('manufacturing.detail.compFallback', { id: mv.componentId }),
            qtyRequired: reqQty,
            allowancePct,
            maxAllowed,
            qtyConsumed: Number(plannedConsumed.toFixed(3)),
            varianceQty: Number((plannedConsumed - refQty).toFixed(3)),
          });
        }
      }
      if (variances.length > 0) {
        setConsumptionVarianceList(variances);
        setPendingConsumptionPayload(payload);
        setConsumptionWarnBlocked(bomConsumptionMode === 'strict' && !isManagerRole);
        setConsumptionWarnOpen(true);
        return;
      }
    }

    await onValidateMoCompletion(selectedMo.id, payload);
    setManualConsumedIds({});
    setConsumptionDirty(false);
  };

  const executeValidateWithShortageCheck = async (payload: {
    outputId?: number;
    actualQtyProduced?: number;
    rejectQty?: number;
    wasteQty?: number;
    batchLotNumber?: string;
    expiryDate?: string;
    notes?: string;
    consumedMoves?: Array<{ moveId: number; qtyConsumed: number }>;
  }) => {
    if (!onValidateMoCompletion || !canValidateMo || isTradingCompany) return;
    const targetQty = Math.max(0, Number(selectedMo.qtyToProduce || 0));
    const actualQty =
      payload.actualQtyProduced !== undefined
        ? Math.max(0, Number(payload.actualQtyProduced))
        : Math.max(0, Number(moQtyInput || 0)) || Math.max(0, Number(outActual || 0));

    if (targetQty > 0 && actualQty < targetQty - 0.001) {
      const remainingQty = Number(Math.max(0, targetQty - actualQty).toFixed(2));
      setBackorderLotInput('');
      setPendingBackorderPayload({
        ...payload,
        actualQtyProduced: actualQty,
        actualQty,
        targetQty,
        remainingQty,
      });
      setBackorderDialogOpen(true);
      return;
    }

    await submitValidationWithShortageCheck({
      ...payload,
      actualQtyProduced: actualQty,
      createBackorder: false,
    });
  };

  const handleValidateInProgressClick = async () => {
    if (
      isTradingCompany ||
      !canValidateMo ||
      !onValidateMoCompletion ||
      selectedMo.stage === 'draft' ||
      selectedMo.stage === 'done' ||
      selectedMo.stage === 'cancelled'
    ) {
      return;
    }

    const qtyForValidation =
      Math.max(0, Number(moQtyInput) || 0) ||
      Math.max(0, Number(outActual) || 0) ||
      Math.max(0, Number(selectedMo.qtyProduced || 0)) ||
      Math.max(0, Number(selectedMo.qtyToProduce || 0));

    // Persist dirty Quantity / Consumed edits seamlessly before validating completion
    if (consumptionDirty && onUpdateMoConsumption) {
      await onUpdateMoConsumption(selectedMo.id, {
        qtyProduced: Math.max(0, Number(moQtyInput) || 0),
        moves: buildConsumedMovesPayload(),
      });
      setManualConsumedIds({});
      setConsumptionDirty(false);
    }

    if (qtyForValidation > 0) {
      const cleanedLot = normalizeClientLot(outBatchLot || moBatchLot || selectedMo.batchLotNumber || '');
      const cleanedExp = (outExpiry || moExpiry || selectedMo.expiryDate || '').trim();
      await executeValidateWithShortageCheck({
        actualQtyProduced: qtyForValidation,
        rejectQty: outReject,
        wasteQty: outWaste,
        batchLotNumber: cleanedLot || undefined,
        expiryDate: cleanedExp || undefined,
        notes: outNotes || qcInput || undefined,
        consumedMoves: buildConsumedMovesPayload(),
      });
      return;
    }

    setActiveTab('work_orders');
    setTimeout(() => {
      outputCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  };

  // Real mo_workorders rows synced from PostgreSQL + live duration timer
  interface WorkOrderRowView {
    id: number;
    sequence: number;
    operation: string;
    workcenter: string;
    productLabel: string;
    remainingQty: number;
    scheduledDate: string;
    saleOrderNumber: string;
    customerName: string;
    commitmentDate: string;
    customerReference: string;
    expectedSec: number;
    realSec: number;
    state: 'pending' | 'ready' | 'progress' | 'done' | 'cancel' | string;
    blockerName: string | null;
    statusLabel: string;
    statusTone: string;
    notes?: string | null;
  }

  const workOrderRows = useMemo<WorkOrderRowView[]>(() => {
    const totalMoQty = Number(selectedMo.qtyToProduce || 0);
    const remainingBatchQty = Math.max(0, totalMoQty - effectiveProcessedQty);
    const productLabel = `${prod?.sku ? `[${prod.sku}] ` : ''}${prod?.name || '—'}`;
    const saleOrderNumber = sourceSo?.orderNumber || '—';
    const customerName = client?.name || ownerCo?.legalName || '—';
    const commitmentDate = sourceSo?.commitmentDate || '';
    const customerReference = sourceSo?.customerOrderRef || sourceSo?.tradingPoRef || '—';
    const woById = new Map(moWorkordersList.map((w) => [w.id, w]));

    return moWorkordersList.map((wo) => {
      const wc = wo.workcenterId ? workcenterMap.get(wo.workcenterId) : undefined;
      const blocker =
        wo.blockedByWorkorderId && woById.get(wo.blockedByWorkorderId)
          ? woById.get(wo.blockedByWorkorderId)!.name
          : moWorkordersList.find(
              (other) =>
                other.id !== wo.id &&
                other.state !== 'cancel' &&
                other.sequence < wo.sequence &&
                other.state !== 'done'
            )?.name || null;

      const baseRealSec = Math.round(Number(wo.durationRealMin || 0) * 60);
      const liveExtraSec =
        wo.state === 'progress' &&
        wo.startedAt &&
        selectedMo.stage !== 'done' &&
        selectedMo.stage !== 'cancelled'
          ? Math.max(0, Math.floor((woNowMs - new Date(wo.startedAt).getTime()) / 1000))
          : 0;

      let statusLabel = t('manufacturing.detail.woStatusReady');
      let statusTone = 'bg-sky-50 border-sky-200 text-sky-800';
      if (wo.state === 'done') {
        statusLabel = t('manufacturing.detail.woStatusDone');
        statusTone = 'bg-emerald-50 border-emerald-200 text-emerald-700';
      } else if (wo.state === 'cancel') {
        statusLabel = t('manufacturing.detail.woStatusCancelled');
        statusTone = 'bg-rose-50 border-rose-200 text-rose-700';
      } else if (wo.state === 'progress') {
        statusLabel = t('manufacturing.detail.woStatusProgress');
        statusTone = 'bg-teal-50 border-teal-200 text-teal-800';
      } else if (wo.state === 'pending') {
        statusLabel = blocker
          ? t('manufacturing.detail.woStatusPendingBlocker', { blocker })
          : t('manufacturing.detail.woStatusPendingPrev');
        statusTone = 'bg-amber-50 border-amber-200 text-amber-800';
      } else if (wo.state === 'ready') {
        statusLabel = t('manufacturing.detail.woStatusReady');
        statusTone = 'bg-sky-50 border-sky-200 text-sky-800';
      }

      return {
        id: wo.id,
        sequence: wo.sequence,
        operation: wo.name,
        workcenter: wc
          ? `${wc.code} — ${wc.name}`
          : wo.workcenterId
            ? t('manufacturing.detail.wcFallback', { id: wo.workcenterId })
            : '—',
        productLabel,
        remainingQty: wo.state === 'done' || wo.state === 'cancel' ? 0 : remainingBatchQty,
        scheduledDate: wo.scheduledStart || selectedMo.scheduledDate,
        saleOrderNumber,
        customerName,
        commitmentDate,
        customerReference,
        expectedSec: Math.round(Number(wo.durationExpectedMin || 0) * 60),
        realSec: baseRealSec + liveExtraSec,
        state: wo.state,
        blockerName: blocker,
        statusLabel,
        statusTone,
        notes: wo.notes,
      };
    });
  }, [
    moWorkordersList,
    workcenterMap,
    selectedMo.qtyToProduce,
    selectedMo.scheduledDate,
    selectedMo.stage,
    effectiveProcessedQty,
    prod?.sku,
    prod?.name,
    sourceSo?.orderNumber,
    sourceSo?.commitmentDate,
    sourceSo?.customerOrderRef,
    sourceSo?.tradingPoRef,
    client?.name,
    ownerCo?.legalName,
    woNowMs,
    t,
  ]);

  const woTotalExpectedSec = useMemo(
    () => workOrderRows.reduce((sum, r) => sum + (r.expectedSec || 0), 0),
    [workOrderRows]
  );
  const woTotalRealSec = useMemo(
    () => workOrderRows.reduce((sum, r) => sum + (r.realSec || 0), 0),
    [workOrderRows]
  );

  const activeMoWorkorders = useMemo(
    () => moWorkordersList.filter((w) => w.state !== 'cancel'),
    [moWorkordersList]
  );
  const allWorkordersDone =
    activeMoWorkorders.length > 0 && activeMoWorkorders.every((w) => w.state === 'done');

  const handleAddManualWo = async () => {
    if (!onCreateMoWorkorder || !woAddOp.trim() || !woAddWcId) return;
    await onCreateMoWorkorder(selectedMo.id, {
      name: woAddOp.trim(),
      workcenterId: woAddWcId,
      durationExpectedMin: Math.max(1, Number(woAddDurMin) || 30),
      scheduledStart: woAddDate || selectedMo.scheduledDate,
      notes: woAddNotes.trim() || null,
    });
    setWoAddOp('');
    setWoAddDurMin(30);
    setWoAddNotes('');
    setWoAddOpen(false);
  };

  const componentsLocationLabel = useMemo(() => {
    const firstFromLoc = pickingLineByComponent.values().next().value;
    return firstFromLoc || `${activeCompanyCode}/Pre-Production`;
  }, [pickingLineByComponent, activeCompanyCode]);

  const finishedLocationLabel = useMemo(
    () => moFgTransfers[0]?.toLocation || `${activeCompanyCode}/Post-Production`,
    [moFgTransfers, activeCompanyCode]
  );

  const componentEtaDate = useMemo(() => {
    const dates: string[] = [];
    linkedPos.forEach((po) => {
      if (po.state !== 'received' && po.state !== 'cancelled' && po.expectedDate) {
        dates.push(po.expectedDate);
      }
    });
    moPrs.forEach((pr) => {
      if (pr.approvalStatus !== 'converted_to_po' && pr.approvalStatus !== 'cancelled' && pr.requiredDate) {
        dates.push(pr.requiredDate);
      }
    });
    dates.sort();
    return dates[0] || '';
  }, [linkedPos, moPrs]);

  const handleBackArrowClick = () => {
    if (detailSubView !== 'mo') {
      setDetailSubView('mo');
      return;
    }
    onBackToList();
  };

  const renderBreadcrumbBar = () => (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2 text-sm min-w-0">
        <button
          type="button"
          onClick={handleBackArrowClick}
          title={
            detailSubView === 'mo'
              ? t('manufacturing.detail.bcBackListTitle')
              : t('manufacturing.detail.bcBackDetailTitle', { num: selectedMo.moNumber })
          }
          style={{ color: accentColor }}
          className="p-1.5 rounded-md hover:bg-slate-100 transition-colors shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onBackToList}
          style={{ color: accentColor }}
          className="font-semibold hover:underline truncate"
        >
          {t('manufacturing.detail.bcRoot')}
        </button>
        <span className="text-slate-400 font-medium">/</span>
        {detailSubView === 'mo' ? (
          <span className="font-mono font-bold text-slate-900 truncate">
            {selectedMo.moNumber}
          </span>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setDetailSubView('mo')}
              style={{ color: accentColor }}
              className="font-mono font-semibold hover:underline truncate"
            >
              {selectedMo.moNumber}
            </button>
            <span className="text-slate-400 font-medium">/</span>
            <span className="font-semibold text-slate-900 truncate">
              {detailSubView === 'transfers'
                ? t('manufacturing.detail.bcTransfers')
                : detailSubView === 'backorders'
                  ? t('manufacturing.detail.bcBackorders')
                  : sourceSo?.orderNumber || `SO #${selectedMo.salesOrderId}`}
            </span>
          </>
        )}
        <span
          title={t('manufacturing.detail.bcSyncedTitle')}
          className="inline-flex items-center text-slate-400 ml-0.5 shrink-0"
        >
          <CloudCheck className="w-4 h-4" />
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {detailSubView !== 'mo' && (
          <button
            type="button"
            onClick={() => setDetailSubView('mo')}
            className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-md inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{t('manufacturing.detail.bcBackToMo')}</span>
          </button>
        )}
        {detailSubView === 'sale' && sourceSo && onOpenSalesOrder && (
          <button
            type="button"
            onClick={() => onOpenSalesOrder(sourceSo.id)}
            className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-md inline-flex items-center gap-1.5"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>{t('manufacturing.detail.bcOpenInSales')}</span>
          </button>
        )}
        {isTradingCompany && (
          <span className="px-2.5 py-1 rounded bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-semibold inline-flex items-center gap-1.5">
            <Lock className="w-3 h-3" /> {t('manufacturing.view.readOnlyTrading')}
          </span>
        )}
      </div>
    </div>
  );

  // SUB-VIEW: INLINE SALES ORDER DETAIL (STAYS INSIDE MANUFACTURING NAVBAR & MO BREADCRUMB)
  if (detailSubView === 'sale' && sourceSo) {
    return (
      <div className="w-full min-w-0 flex flex-col">
        <div className="w-full min-w-0 bg-white/95 backdrop-blur-xs border-b border-slate-200 px-4 sm:px-6 py-3">
          {renderBreadcrumbBar()}
        </div>
        <div className="w-full min-w-0 p-4 sm:p-6">
          <OdooSalesFormSheet
            data={data}
            selectedSo={sourceSo}
            isNew={false}
            busyId={busyId}
            onSaveNewSo={async () => sourceSo.id}
            onUpdateDraftSo={onUpdateDraftSo || (async () => {})}
            onConfirmSo={onConfirmSo || (async () => {})}
            onCancelSo={onCancelSo || (async () => {})}
            onDeliverSo={onDeliverSo || (async () => {})}
            onUnlockSo={onUnlockSo}
            onLockSo={onLockSo}
            onCreateInvoiceForSo={onCreateInvoiceForSo}
            onCreateMaklonPoFromSo={onCreateMaklonPoFromSo}
            onCreateMoFromSo={onCreateMoFromSo}
            onOpenPurchaseOrder={onOpenPurchaseOrder}
            onCreateTradingSalesInvoiceDraft={onCreateTradingSalesInvoiceDraft}
            onCreateShiServiceInvoiceDraft={onCreateShiServiceInvoiceDraft}
            onOpenNewPartner={onOpenNewPartner || (() => {})}
            onJumpToMo={(moId) => {
              if (moId === selectedMo.id) {
                setDetailSubView('mo');
              } else if (onSelectMo) {
                setDetailSubView('mo');
                onSelectMo(moId);
              }
            }}
            onOpenDelivery={onOpenDelivery}
            onJumpToApp={onJumpToApp}
          />
        </div>
      </div>
    );
  }

  // SUB-VIEW: DEDICATED MO-SCOPED TRANSFERS LIST & INTERNAL TRANSFER FORM (STAYS INSIDE MANUFACTURING NAVBAR)
  if (detailSubView === 'transfers') {
    const activePicking =
      selectedPickingId !== null
        ? moPickings.find((pk) => pk.id === selectedPickingId) ||
          (data.componentPickingRequests || []).find((pk) => pk.id === selectedPickingId) ||
          null
        : null;

    if (activePicking) {
      return (
        <div className="w-full min-w-0 p-4 sm:p-6">
          <OdooComponentPickingSheet
            data={data}
            picking={activePicking}
            busyId={busyId}
            breadcrumbRootLabel={t('manufacturing.detail.bcPickBreadcrumbRoot', {
              num: selectedMo.moNumber,
            })}
            onBack={() => setSelectedPickingId(null)}
            onCheckAvailability={onCheckComponentPicking}
            onPickComponent={onPickComponent}
            onConfirmPickingReceipt={onConfirmPickingReceipt}
            onCancelPicking={onCancelComponentPicking}
            onOpenMo={() => {
              setSelectedPickingId(null);
              setDetailSubView('mo');
            }}
          />
        </div>
      );
    }

    const hasReservableMove = moMoves.some(
      (m) => Number(m.qtyReserved || 0) > 0 || m.status === 'ready'
    );
    const canCreatePickNow =
      canPlanMo &&
      selectedMo.stage === 'material_check' &&
      hasReservableMove &&
      moPickings.length === 0 &&
      Boolean(onCreateComponentPicking);

    const visibleTransferColCount =
      2 + Object.values(visibleTransferCols).filter(Boolean).length + 1;

    return (
      <div className="w-full min-w-0 flex flex-col">
        {/* Top Control Bar matching Reference Screenshot */}
        <div className="w-full min-w-0 bg-white/95 backdrop-blur-xs border-b border-slate-200 px-4 sm:px-6 py-3 space-y-3">
          {renderBreadcrumbBar()}

          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Left actions */}
            <div className="flex flex-wrap items-center gap-2">
              {canCreatePickNow && onCreateComponentPicking && (
                <button
                  type="button"
                  disabled={busyId === `create-pick-${selectedMo.id}`}
                  onClick={() => onCreateComponentPicking(selectedMo.id)}
                  style={{ backgroundColor: accentColor }}
                  className="px-3.5 py-1.5 text-xs font-semibold text-white rounded-md inline-flex items-center gap-1.5 hover:opacity-95 disabled:opacity-60 shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t('manufacturing.detail.trCreatePick')}</span>
                </button>
              )}
              {onOpenInventoryPicking && (
                <button
                  type="button"
                  onClick={() => onOpenInventoryPicking(selectedMo.id)}
                  className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-md inline-flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-[#017E84]" />
                  <span>{t('manufacturing.detail.trOpenWhQueue')}</span>
                </button>
              )}
              {moPrs.length > 0 && (onOpenInventoryReplenishment || onOpenPurchasePr) && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenInventoryReplenishment
                      ? onOpenInventoryReplenishment(selectedMo.id)
                      : onOpenPurchasePr?.(selectedMo.id)
                  }
                  className="px-3 py-1.5 text-xs font-medium bg-amber-50 border border-amber-300 text-amber-800 hover:bg-amber-100/70 rounded-md inline-flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>{t('manufacturing.detail.trPrShortageBtn', { n: moPrs.length })}</span>
                </button>
              )}
            </div>

            {/* Right search, filter, group & pager */}
            <div className="flex flex-wrap items-center gap-2 flex-1 justify-end min-w-[260px]">
              <div className="relative flex-1 max-w-md min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={transferSearch}
                  onChange={(e) => setTransferSearch(e.target.value)}
                  placeholder={t('manufacturing.detail.trSearchPlaceholder', {
                    num: selectedMo.moNumber,
                  })}
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-500"
                />
              </div>
              <select
                value={transferTypeFilter}
                onChange={(e) =>
                  setTransferTypeFilter(
                    e.target.value as
                      | 'all'
                      | 'pick'
                      | 'pr_shortage'
                      | 'po_gr'
                      | 'fg_transfer'
                      | 'return'
                      | 'cmr'
                  )
                }
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-700 focus:outline-none"
              >
                <option value="all">
                  {t('manufacturing.detail.trFilterAll', { n: moTransferRows.length })}
                </option>
                <option value="pick">
                  {t('manufacturing.detail.trFilterPick', { n: moPickings.length })}
                </option>
                <option value="pr_shortage">
                  {t('manufacturing.detail.trFilterPr', { n: moPrs.length })}
                </option>
                <option value="po_gr">
                  {t('manufacturing.detail.trFilterPoGr', {
                    n:
                      linkedGrs.length +
                      linkedPos.filter(
                        (p) => p.state !== 'cancelled' && !linkedGrs.some((g) => g.poId === p.id)
                      ).length,
                  })}
                </option>
                <option value="fg_transfer">
                  {t('manufacturing.detail.trFilterFg', { n: moFgTransfers.length })}
                </option>
                <option value="return">
                  {t('manufacturing.detail.trFilterRet', { n: moReturns.length })}
                </option>
                <option value="cmr">
                  {t('manufacturing.detail.trFilterCmr', { n: linkedCmrs.length })}
                </option>
              </select>
              <select
                value={transferGroupBy}
                onChange={(e) =>
                  setTransferGroupBy(e.target.value as '' | 'type' | 'status')
                }
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-700 focus:outline-none"
              >
                <option value="">{t('manufacturing.detail.trGroupNone')}</option>
                <option value="type">{t('manufacturing.detail.trGroupType')}</option>
                <option value="status">{t('manufacturing.detail.trGroupStatus')}</option>
              </select>
              <span className="text-xs font-mono text-slate-500 px-1.5 whitespace-nowrap">
                {filteredTransferRows.length === 0
                  ? '0 / 0'
                  : `1-${filteredTransferRows.length} / ${filteredTransferRows.length}`}
              </span>
            </div>
          </div>
        </div>

        {/* Full-width Transfers List Table */}
        <div className="p-4 sm:p-6 w-full min-w-0">
          <div className="w-full min-w-0 bg-white border border-slate-200 rounded-lg shadow-xs overflow-hidden">
            <div className="overflow-x-auto w-full">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                    <th className="py-2.5 pl-3 pr-1 w-8"></th>
                    <th className="py-2.5 px-3">{t('manufacturing.detail.trColRef')}</th>
                    {visibleTransferCols.from && (
                      <th className="py-2.5 px-3">{t('manufacturing.detail.trColFrom')}</th>
                    )}
                    {visibleTransferCols.to && (
                      <th className="py-2.5 px-3">{t('manufacturing.detail.trColTo')}</th>
                    )}
                    {visibleTransferCols.contact && (
                      <th className="py-2.5 px-3">{t('manufacturing.detail.trColContact')}</th>
                    )}
                    {visibleTransferCols.vendors && (
                      <th className="py-2.5 px-3">{t('manufacturing.detail.trColVendors')}</th>
                    )}
                    {visibleTransferCols.scheduledDate && (
                      <th className="py-2.5 px-3">{t('manufacturing.detail.trColSchedDate')}</th>
                    )}
                    {visibleTransferCols.sourceDoc && (
                      <th className="py-2.5 px-3">{t('manufacturing.detail.trColSourceDoc')}</th>
                    )}
                    {visibleTransferCols.company && (
                      <th className="py-2.5 px-3">{t('manufacturing.detail.trColCompany')}</th>
                    )}
                    {visibleTransferCols.status && (
                      <th className="py-2.5 px-3">{t('manufacturing.detail.trColStatus')}</th>
                    )}
                    <th
                      ref={transferColMenuRef}
                      className="py-2.5 pr-3 pl-2 text-right relative w-10"
                    >
                      <button
                        type="button"
                        onClick={() => setTransferColMenuOpen((prev) => !prev)}
                        title={t('manufacturing.detail.trColMenuTitle')}
                        className="p-1 rounded hover:bg-slate-200/70 text-slate-500 hover:text-slate-800 inline-flex items-center justify-center"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                      </button>
                      {transferColMenuOpen && (
                        <div className="absolute right-2 top-full mt-1 w-52 bg-white border border-slate-200 rounded-md shadow-xl py-2 px-2.5 z-40 text-left font-normal text-xs space-y-1.5">
                          {(
                            [
                              { key: 'from', label: t('manufacturing.detail.trColFrom') },
                              { key: 'to', label: t('manufacturing.detail.trColTo') },
                              { key: 'contact', label: t('manufacturing.detail.trColContact') },
                              { key: 'vendors', label: t('manufacturing.detail.trColVendors') },
                              {
                                key: 'scheduledDate',
                                label: t('manufacturing.detail.trColSchedDate'),
                              },
                              {
                                key: 'sourceDoc',
                                label: t('manufacturing.detail.trColSourceDoc'),
                              },
                              { key: 'company', label: t('manufacturing.detail.trColCompany') },
                              { key: 'status', label: t('manufacturing.detail.trColStatus') },
                            ] as const
                          ).map((col) => (
                            <label
                              key={col.key}
                              className="flex items-center gap-2 text-slate-700 cursor-pointer py-0.5"
                            >
                              <input
                                type="checkbox"
                                checked={visibleTransferCols[col.key]}
                                onChange={(e) =>
                                  setVisibleTransferCols((prev) => ({
                                    ...prev,
                                    [col.key]: e.target.checked,
                                  }))
                                }
                                style={{ accentColor }}
                                className="w-3.5 h-3.5 rounded"
                              />
                              <span>{col.label}</span>
                            </label>
                          ))}
                        </div>
                      )}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTransferRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={visibleTransferColCount}
                        className="py-10 text-center text-slate-400"
                      >
                        {t('manufacturing.detail.trEmptyPrefix')}{' '}
                        <span className="font-mono font-semibold text-slate-600">
                          {selectedMo.moNumber}
                        </span>
                        .
                      </td>
                    </tr>
                  ) : (
                    groupedTransferRows.map((grp) => (
                      <Fragment key={grp.label || 'all'}>
                        {transferGroupBy && (
                          <tr className="bg-slate-50/90 font-semibold text-slate-800">
                            <td colSpan={visibleTransferColCount} className="py-2 px-4">
                              {grp.label} ({grp.rows.length})
                            </td>
                          </tr>
                        )}
                        {grp.rows.map((row) => {
                          const isExpanded = Boolean(expandedTransferIds[row.rowId]);
                          return (
                            <Fragment key={row.rowId}>
                              <tr
                                onClick={() =>
                                  setExpandedTransferIds((prev) => ({
                                    ...prev,
                                    [row.rowId]: !prev[row.rowId],
                                  }))
                                }
                                className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                              >
                                <td className="py-2.5 pl-3 pr-1 text-slate-400">
                                  {isExpanded ? (
                                    <ChevronDown className="w-3.5 h-3.5" />
                                  ) : (
                                    <ChevronRight className="w-3.5 h-3.5" />
                                  )}
                                </td>
                                <td className="py-2.5 px-3">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="font-mono font-bold text-[#017E84]">
                                      {row.reference}
                                    </span>
                                    <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-semibold text-slate-600">
                                      {row.kindLabel}
                                    </span>
                                    <span className="text-[11px] text-slate-500">
                                      · {row.itemCountLabel}
                                    </span>
                                  </div>
                                </td>
                                {visibleTransferCols.from && (
                                  <td className="py-2.5 px-3 font-mono text-[11px] text-slate-700">
                                    {row.fromLocation}
                                  </td>
                                )}
                                {visibleTransferCols.to && (
                                  <td className="py-2.5 px-3 font-mono text-[11px] text-slate-700">
                                    {row.toLocation}
                                  </td>
                                )}
                                {visibleTransferCols.contact && (
                                  <td className="py-2.5 px-3 text-slate-800">{row.contact}</td>
                                )}
                                {visibleTransferCols.vendors && (
                                  <td className="py-2.5 px-3 text-slate-700">
                                    {row.vendor || '—'}
                                  </td>
                                )}
                                {visibleTransferCols.scheduledDate && (
                                  <td
                                    className={`py-2.5 px-3 font-mono ${
                                      row.isOverdue
                                        ? 'text-rose-600 font-semibold'
                                        : 'text-slate-700'
                                    }`}
                                  >
                                    {row.scheduledDate ? formatDate(row.scheduledDate) : '—'}
                                  </td>
                                )}
                                {visibleTransferCols.sourceDoc && (
                                  <td className="py-2.5 px-3 font-mono text-slate-800">
                                    {row.sourceDocument}
                                  </td>
                                )}
                                {visibleTransferCols.company && (
                                  <td className="py-2.5 px-3 text-slate-700">
                                    {row.companyName}
                                  </td>
                                )}
                                {visibleTransferCols.status && (
                                  <td className="py-2.5 px-3">
                                    <span
                                      className={`inline-flex px-2 py-0.5 rounded-full border text-[10px] font-semibold whitespace-nowrap ${row.statusTone}`}
                                    >
                                      {row.statusLabel}
                                    </span>
                                  </td>
                                )}
                                <td className="py-2.5 pr-3 pl-2 text-right">
                                  <div className="inline-flex items-center justify-end gap-1.5">
                                    {row.pickingId && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setSelectedPickingId(row.pickingId!);
                                        }}
                                        className="px-2.5 py-1 rounded border border-[#017E84] text-[#017E84] hover:bg-teal-50 text-[10px] font-semibold whitespace-nowrap"
                                        >
                                          {t('manufacturing.detail.trOpenTransfer')}
                                        </button>
                                      )}
                                      {row.pickingId &&
                                        row.pickingStatus === 'picked_by_warehouse' &&
                                        !isTradingCompany &&
                                        canProduce &&
                                        onConfirmPickingReceipt && (
                                          <button
                                            type="button"
                                            disabled={busyId === `confirm-pick-${row.pickingId}`}
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              onConfirmPickingReceipt(row.pickingId!);
                                            }}
                                            style={{ backgroundColor: accentColor }}
                                            className="px-2.5 py-1 rounded text-white hover:opacity-95 text-[10px] font-semibold whitespace-nowrap disabled:opacity-60"
                                          >
                                            {t('manufacturing.detail.trReceiveInProd')}
                                          </button>
                                        )}
                                    </div>
                                  </td>
                                </tr>
                                {isExpanded && (
                                  <tr className="bg-slate-50/70">
                                    <td colSpan={visibleTransferColCount} className="px-8 py-3">
                                      <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
                                        <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                          <span className="font-semibold text-slate-800">
                                            {t('manufacturing.detail.trLineHeader', {
                                              ref: row.reference,
                                              n: row.lines.length,
                                            })}
                                          </span>
                                          <div className="flex flex-wrap items-center gap-2">
                                            {row.pickingId && (
                                              <button
                                                type="button"
                                                onClick={() => setSelectedPickingId(row.pickingId!)}
                                                className="px-3 py-1 rounded border border-[#017E84] text-[#017E84] hover:bg-teal-50 font-semibold"
                                              >
                                                {t('manufacturing.detail.trOpenInternalForm')}
                                              </button>
                                            )}
                                            {row.pickingId &&
                                              row.pickingStatus === 'picked_by_warehouse' &&
                                              !isTradingCompany &&
                                              canProduce &&
                                              onConfirmPickingReceipt && (
                                                <button
                                                  type="button"
                                                  disabled={
                                                    busyId === `confirm-pick-${row.pickingId}`
                                                  }
                                                  onClick={() =>
                                                    onConfirmPickingReceipt(row.pickingId!)
                                                  }
                                                  style={{ backgroundColor: accentColor }}
                                                  className="px-3 py-1 rounded text-white hover:opacity-95 font-semibold disabled:opacity-60"
                                                >
                                                  {busyId === `confirm-pick-${row.pickingId}`
                                                    ? t('manufacturing.detail.trConfirming')
                                                    : t('manufacturing.detail.trConfirmReceiveProd')}
                                                </button>
                                              )}
                                            {row.poId && onOpenPurchaseOrder && (
                                              <button
                                                type="button"
                                                onClick={() => onOpenPurchaseOrder(row.poId!)}
                                                className="text-[#017E84] font-semibold hover:underline"
                                              >
                                                {t('manufacturing.detail.trOpenLinkedPo')}
                                              </button>
                                            )}
                                          </div>
                                        </div>
                                        {row.lines.length === 0 ? (
                                          <div className="px-3 py-2.5 text-[11px] text-slate-500">
                                            {t('manufacturing.detail.trNoExtraLines')}
                                          </div>
                                        ) : (
                                          <table className="w-full text-left border-collapse text-[11px]">
                                            <thead>
                                              <tr className="border-b border-slate-100 text-slate-500">
                                                <th className="py-1.5 px-3">
                                                  {t('manufacturing.detail.trSubColProduct')}
                                                </th>
                                                <th className="py-1.5 px-3">
                                                  {t('manufacturing.detail.trSubColLot')}
                                                </th>
                                                <th className="py-1.5 px-3">
                                                  {t('manufacturing.detail.trSubColRoute')}
                                                </th>
                                                <th className="py-1.5 px-3 text-right">
                                                  {t('manufacturing.detail.trSubColQty')}
                                                </th>
                                              </tr>
                                            </thead>
                                          <tbody className="divide-y divide-slate-100">
                                            {row.lines.map((line) => (
                                              <tr key={line.id}>
                                                <td className="py-1.5 px-3 font-medium text-slate-900">
                                                  {line.name}
                                                </td>
                                                <td className="py-1.5 px-3 font-mono text-slate-600">
                                                  {line.lotNumber || '—'}
                                                </td>
                                                <td className="py-1.5 px-3 text-slate-600">
                                                  {line.fromTo || line.extra || '—'}
                                                </td>
                                                <td className="py-1.5 px-3 text-right font-mono font-semibold text-slate-800">
                                                  {line.qtyText}
                                                </td>
                                              </tr>
                                            ))}
                                          </tbody>
                                        </table>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </Fragment>
                          );
                        })}
                      </Fragment>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // SUB-VIEW: BACKORDERS LINKED TO THIS MO (STAYS INSIDE MANUFACTURING NAVBAR & MO BREADCRUMB)
  if (detailSubView === 'backorders') {
    return (
      <div className="w-full min-w-0 flex flex-col">
        <div className="w-full min-w-0 bg-white/95 backdrop-blur-xs border-b border-slate-200 px-4 sm:px-6 py-3">
          {renderBreadcrumbBar()}
        </div>
        <div className="p-4 sm:p-6 w-full min-w-0 space-y-4">
          {parentBackorderMo && (
            <div className="bg-white border border-slate-200 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div>
                <div className="text-[11px] font-semibold text-slate-500">
                  {t('manufacturing.detail.boParentLabel')}
                </div>
                <div className="font-mono font-bold text-slate-900 mt-0.5">
                  {t('manufacturing.detail.boParentMeta', {
                    num: parentBackorderMo.moNumber,
                    produced: formatQty(parentBackorderMo.qtyProduced),
                    target: formatQty(parentBackorderMo.qtyToProduce),
                    uom: prod?.uom || '',
                  })}
                </div>
              </div>
              {onSelectMo && (
                <button
                  type="button"
                  onClick={() => {
                    setDetailSubView('mo');
                    onSelectMo(parentBackorderMo.id);
                  }}
                  style={{ color: accentColor }}
                  className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 rounded-md hover:bg-slate-50 inline-flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>{t('manufacturing.detail.boOpenParent')}</span>
                </button>
              )}
            </div>
          )}

          <div className="w-full min-w-0 bg-white border border-slate-200 rounded-lg shadow-xs overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-slate-900">
                {t('manufacturing.detail.boListTitle', {
                  num: selectedMo.moNumber,
                  n: childBackorders.length,
                })}
              </div>
            </div>
            <div className="overflow-x-auto w-full">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                    <th className="py-2.5 px-3">{t('manufacturing.detail.boColNo')}</th>
                    <th className="py-2.5 px-3">{t('manufacturing.view.colProduct')}</th>
                    <th className="py-2.5 px-3 text-right">
                      {t('manufacturing.detail.boColTargetQty')}
                    </th>
                    <th className="py-2.5 px-3 text-right">
                      {t('manufacturing.detail.boColProduced')}
                    </th>
                    <th className="py-2.5 px-3">{t('manufacturing.detail.boColSchedule')}</th>
                    <th className="py-2.5 px-3">{t('manufacturing.detail.boColMatStatus')}</th>
                    <th className="py-2.5 px-3">{t('manufacturing.detail.boColStage')}</th>
                    <th className="py-2.5 px-3 text-right">
                      {t('manufacturing.detail.boColAction')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {childBackorders.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 px-4 text-center text-slate-500">
                        {t('manufacturing.detail.boEmpty', { num: selectedMo.moNumber })}
                      </td>
                    </tr>
                  ) : (
                    childBackorders.map((bo) => {
                      const boProd = productMap.get(bo.productId);
                      const boStage = MO_STAGE_LABEL[bo.stage] || {
                        label: bo.stage,
                        tone: 'bg-slate-100 text-slate-700 border-slate-200',
                      };
                      const boMat = MO_MATERIAL_LABEL[bo.materialStatus] || {
                        label: bo.materialStatus,
                        tone: 'bg-slate-100 text-slate-700 border-slate-200',
                      };
                      return (
                        <tr key={bo.id} className="hover:bg-slate-50/80">
                          <td className="py-2.5 px-3 font-mono font-semibold text-slate-900">
                            {bo.moNumber}
                          </td>
                          <td className="py-2.5 px-3 text-slate-700">
                            {boProd?.sku ? `[${boProd.sku}] ` : ''}
                            {boProd?.name ||
                              t('manufacturing.detail.prodFallback', { id: bo.productId })}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                            {formatQty(bo.qtyToProduce)} {boProd?.uom || ''}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                            {formatQty(bo.qtyProduced)} {boProd?.uom || ''}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-600">
                            {formatDate(bo.scheduledDate)}
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-medium ${boMat.tone}`}
                            >
                              {getStateLabel(MO_MATERIAL_LABEL, bo.materialStatus, language).label}
                            </span>
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-medium ${boStage.tone}`}
                            >
                              {getStateLabel(MO_STAGE_LABEL, bo.stage, language).label}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            {onSelectMo && (
                              <button
                                type="button"
                                onClick={() => {
                                  setDetailSubView('mo');
                                  onSelectMo(bo.id);
                                }}
                                style={{ color: accentColor }}
                                className="px-2.5 py-1 text-xs font-semibold bg-white border border-slate-300 rounded hover:bg-slate-50"
                              >
                                {t('manufacturing.detail.boOpenMo')}
                              </button>
                            )}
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
      </div>
    );
  }

  return (
    <div className="w-full min-w-0 flex flex-col">
      {/* Top Detail Control Panel (Breadcrumb + Action Bar + Stage Pipeline) */}
      <div className="w-full min-w-0 bg-white/95 backdrop-blur-xs border-b border-slate-200 px-4 sm:px-6 py-3 space-y-3">
        {/* Row 1: Breadcrumb & Sync Status */}
        {renderBreadcrumbBar()}

        {/* Row 2: Dynamic Action Buttons by MO Status (Left) + Pipeline Stage Indicator (Right) */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {/* STATUS: DRAFT -> Confirm/Plan, Cancel */}
            {!isTradingCompany && selectedMo.stage === 'draft' && (
              <>
                {canPlanMo && onScheduleMo && (
                  <button
                    type="button"
                    disabled={
                      busyId === `schedule-mo-${selectedMo.id}` ||
                      busyId === `consume-mo-${selectedMo.id}`
                    }
                    onClick={handleConfirmDraftPlan}
                    title={t('manufacturing.detail.btnConfirmPlanTitle')}
                    style={{ backgroundColor: accentColor }}
                    className="px-3.5 py-1.5 text-xs font-semibold rounded-md inline-flex items-center gap-1.5 text-white shadow-xs hover:opacity-95 transition-opacity whitespace-nowrap disabled:opacity-50"
                  >
                    {(busyId === `schedule-mo-${selectedMo.id}` ||
                      busyId === `consume-mo-${selectedMo.id}`) && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    )}
                    <span>{t('manufacturing.detail.btnConfirmPlan')}</span>
                  </button>
                )}
                {canCancelMo && onCancelMo && (
                  <button
                    type="button"
                    disabled={busyId === `cancel-mo-${selectedMo.id}`}
                    onClick={() =>
                      onCancelMo(selectedMo.id, 'Dibatalkan pada tahap Draft')
                    }
                    className="px-3 py-1.5 text-xs font-semibold bg-white border border-rose-300 text-rose-700 hover:bg-rose-50 rounded-md inline-flex items-center gap-1 whitespace-nowrap disabled:opacity-60"
                  >
                    <span>
                      {busyId === `cancel-mo-${selectedMo.id}`
                        ? t('manufacturing.detail.btnCancelling')
                        : t('manufacturing.detail.btnCancel')}
                    </span>
                  </button>
                )}
              </>
            )}

            {/* STATUS: CONFIRMED (material_check) -> Check Availability, Plan/Ubah Jadwal, PR Shortage / Mulai Produksi, Cancel */}
            {!isTradingCompany && selectedMo.stage === 'material_check' && (
              <>
                {canPlanMo && onRecalculateMoMaterials && (
                  <button
                    type="button"
                    disabled={busyId === `recalc-mo-${selectedMo.id}`}
                    onClick={() => onRecalculateMoMaterials(selectedMo.id)}
                    style={hasShortage ? { backgroundColor: accentColor, color: '#ffffff', borderColor: accentColor } : undefined}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md border inline-flex items-center gap-1.5 whitespace-nowrap transition-colors disabled:opacity-60 ${
                      hasShortage
                        ? 'hover:opacity-95 shadow-xs'
                        : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {busyId === `recalc-mo-${selectedMo.id}` && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    )}
                    <span>
                      {busyId === `recalc-mo-${selectedMo.id}`
                        ? t('manufacturing.detail.btnChecking')
                        : t('manufacturing.detail.btnCheckAvail')}
                    </span>
                  </button>
                )}

                {canPlanMo && onScheduleMo && (
                  <button
                    type="button"
                    onClick={handleOpenInlineScheduleEditor}
                    className="px-3 py-1.5 text-xs font-semibold rounded-md bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 whitespace-nowrap transition-colors"
                  >
                    {t('manufacturing.detail.btnChangeSchedule')}
                  </button>
                )}

                {(hasShortage || moPrs.length > 0) && (
                  <button
                    type="button"
                    onClick={() => {
                      if (onOpenInventoryReplenishment) {
                        onOpenInventoryReplenishment(selectedMo.id);
                      } else if (onOpenPurchasePr) {
                        onOpenPurchasePr(selectedMo.id);
                      } else {
                        onJumpToApp('inventory');
                      }
                    }}
                    title={t('manufacturing.detail.btnPrShortageTitle')}
                    className="px-2.5 py-1.5 text-[11px] font-semibold bg-amber-50 border border-amber-300 text-amber-800 hover:bg-amber-100 rounded-md whitespace-nowrap inline-flex items-center gap-1.5"
                  >
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {t('manufacturing.detail.btnPrShortage', {
                        count: moPrs.length > 0 ? ` (${moPrs.length})` : '',
                      })}
                    </span>
                  </button>
                )}

                {canPlanMo &&
                  moMoves.some((m) => Number(m.qtyReserved || 0) > 0 || m.status === 'ready') &&
                  moPickings.length === 0 &&
                  onCreateComponentPicking && (
                    <button
                      type="button"
                      disabled={busyId === `create-pick-${selectedMo.id}`}
                      onClick={() => onCreateComponentPicking(selectedMo.id)}
                      className="px-3 py-1.5 text-xs font-semibold bg-[#017E84] hover:bg-[#01666b] text-white rounded-md inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-60"
                    >
                      <PackageCheck className="w-3.5 h-3.5" />
                      <span>{t('manufacturing.detail.btnCreatePicking')}</span>
                    </button>
                  )}

                {!hasShortage && canProduce && nextWorkflowStep && (
                  <button
                    type="button"
                    disabled={busyId === `advance-mo-${selectedMo.id}` || nextWorkflowStep.blocked}
                    onClick={() =>
                      onAdvanceStage(
                        selectedMo.id,
                        nextWorkflowStep.nextStage,
                        qcInput || selectedMo.qcNotes || undefined
                      )
                    }
                    title={
                      nextWorkflowStep.blocked
                        ? t('manufacturing.detail.stepStartBlockedTitle')
                        : t('manufacturing.detail.stepStartTitle')
                    }
                    style={!nextWorkflowStep.blocked ? { backgroundColor: accentColor } : undefined}
                    className={`px-3.5 py-1.5 text-xs font-semibold rounded-md inline-flex items-center gap-1.5 whitespace-nowrap transition-opacity disabled:opacity-50 disabled:cursor-not-allowed ${
                      !nextWorkflowStep.blocked
                        ? 'text-white shadow-xs hover:opacity-95'
                        : 'bg-white border border-slate-300 text-slate-700'
                    }`}
                  >
                    {busyId === `advance-mo-${selectedMo.id}` && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    )}
                    <span>{t('manufacturing.detail.btnStartProd')}</span>
                  </button>
                )}

                {canValidateMo && onValidateMoCompletion && (
                  <button
                    type="button"
                    disabled={
                      busyId === `validate-mo-${selectedMo.id}` ||
                      busyId === `consume-mo-${selectedMo.id}`
                    }
                    onClick={handleValidateInProgressClick}
                    title={t('manufacturing.detail.btnValidateTitle')}
                    style={{ backgroundColor: accentColor }}
                    className="px-3.5 py-1.5 text-xs font-semibold rounded-md text-white shadow-xs hover:opacity-95 inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-60"
                  >
                    {(busyId === `validate-mo-${selectedMo.id}` ||
                      busyId === `consume-mo-${selectedMo.id}`) && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    )}
                    <span>{t('manufacturing.detail.btnValidate')}</span>
                  </button>
                )}

                {canCancelMo && onCancelMo && (
                  <button
                    type="button"
                    disabled={busyId === `cancel-mo-${selectedMo.id}`}
                    onClick={() =>
                      onCancelMo(selectedMo.id, 'Dibatalkan sebelum picking komponen')
                    }
                    className="px-3 py-1.5 text-xs font-semibold bg-white border border-rose-300 text-rose-700 hover:bg-rose-50 rounded-md inline-flex items-center gap-1 whitespace-nowrap disabled:opacity-60"
                  >
                    <span>
                      {busyId === `cancel-mo-${selectedMo.id}`
                        ? t('manufacturing.detail.btnCancelling')
                        : t('manufacturing.detail.btnCancel')}
                    </span>
                  </button>
                )}
              </>
            )}

            {/* STATUS: IN PROGRESS -> Aksi Produksi / Output, Scrap, Validate (role-aware) */}
            {!isTradingCompany &&
              (selectedMo.stage === 'weighing_mixing' ||
                selectedMo.stage === 'filling_packaging' ||
                selectedMo.stage === 'qc_passed') && (
                <>
                  {selectedMo.stage === 'weighing_mixing' && canProduce && nextWorkflowStep && (
                    <button
                      type="button"
                      disabled={busyId === `advance-mo-${selectedMo.id}`}
                      onClick={() =>
                        onAdvanceStage(
                          selectedMo.id,
                          nextWorkflowStep.nextStage,
                          qcInput || selectedMo.qcNotes || undefined
                        )
                      }
                      style={{ backgroundColor: accentColor }}
                      className="px-3.5 py-1.5 text-xs font-semibold rounded-md text-white shadow-xs hover:opacity-95 inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-60"
                    >
                      {busyId === `advance-mo-${selectedMo.id}` && (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      )}
                      <span>{nextWorkflowStep.label}</span>
                    </button>
                  )}

                  {(selectedMo.stage === 'filling_packaging' || selectedMo.stage === 'qc_passed') &&
                    (canReportOutput || canProduce) && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab('work_orders');
                          setTimeout(() => {
                            outputCardRef.current?.scrollIntoView({
                              behavior: 'smooth',
                              block: 'center',
                            });
                          }, 60);
                        }}
                        className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 text-slate-800 hover:bg-slate-50 rounded-md whitespace-nowrap"
                      >
                        {t('manufacturing.detail.btnRecordOutput')}
                      </button>
                    )}

                  {canProduce && onCreateMaterialReturn && moMoves.length > 0 && (
                    <button
                      type="button"
                      onClick={handleOpenScrapForm}
                      className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-md whitespace-nowrap"
                    >
                      {t('manufacturing.detail.btnScrap')}
                    </button>
                  )}

                  {canValidateMo && onValidateMoCompletion && (
                    <button
                      type="button"
                      disabled={
                        busyId === `validate-mo-${selectedMo.id}` ||
                        busyId === `consume-mo-${selectedMo.id}`
                      }
                      onClick={handleValidateInProgressClick}
                      title={t('manufacturing.detail.btnValidateProgressTitle')}
                      style={{ backgroundColor: accentColor }}
                      className="px-3.5 py-1.5 text-xs font-semibold rounded-md text-white shadow-xs hover:opacity-95 inline-flex items-center gap-1.5 whitespace-nowrap transition-opacity disabled:opacity-50"
                    >
                      {(busyId === `validate-mo-${selectedMo.id}` ||
                        busyId === `consume-mo-${selectedMo.id}`) && (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      )}
                      <span>{t('manufacturing.detail.btnValidate')}</span>
                    </button>
                  )}
                </>
              )}

            {/* Tombol Ubah qty produksi (sebelum progress) */}
            {canChangeQtyToProduce && onUpdateMoQtyToProduce && (
              <button
                type="button"
                disabled={busyId === `qty-mo-${selectedMo.id}`}
                onClick={() => {
                  setNewQtyToProduceInput(String(Number(selectedMo.qtyToProduce || 0)));
                  setChangeQtyModalOpen(true);
                }}
                className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-md inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-60"
              >
                <SquarePen className="w-3.5 h-3.5" />
                <span>{t('manufacturing.detail.btnChangeQty')}</span>
              </button>
            )}

            {/* Tombol Pecah Produksi (Split MO sebelum progress) */}
            {canSplitMo && onSplitMo && (
              <button
                type="button"
                disabled={busyId === `split-mo-${selectedMo.id}`}
                onClick={openSplitMoModal}
                className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-md inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-60"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>{t('manufacturing.detail.btnSplitMo')}</span>
              </button>
            )}

            {/* Tombol Kembali ke Draft (untuk confirmed / cancel tanpa konsumsi) */}
            {!isTradingCompany &&
              onResetMoToDraft &&
              (moState === 'confirmed' || moState === 'cancel') && (
                <button
                  type="button"
                  disabled={!canResetToDraft || busyId === `reset-draft-mo-${selectedMo.id}`}
                  onClick={() => onResetMoToDraft(selectedMo.id)}
                  title={
                    hasAnyConsumption
                      ? t('manufacturing.detail.btnResetDraftDisabledTitle')
                      : t('manufacturing.detail.btnResetDraftTitle')
                  }
                  className="px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-md inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {busyId === `reset-draft-mo-${selectedMo.id}` ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RotateCcw className="w-3.5 h-3.5" />
                  )}
                  <span>{t('manufacturing.detail.btnResetDraft')}</span>
                </button>
              )}
          </div>

          {/* Pipeline Stages (Odoo computed state: Draft -> Confirmed -> In Progress -> To Close -> Done) */}
          <div className="flex items-center border border-slate-300 bg-white rounded-md overflow-hidden shrink-0">
            {pipelineKey === 'cancel' ? (
              <div className="px-3.5 py-1.5 text-[11px] font-bold bg-rose-600 text-white tracking-wide">
                {t('manufacturing.detail.pipeCancelled')}
              </div>
            ) : (
              PIPELINE_STAGES.map((st, idx) => {
                const isCurrent = pipelineKey === st.key;
                return (
                  <div
                    key={st.key}
                    title={t('manufacturing.detail.pipeTitle', {
                      state: moState,
                      stage: getStateLabel(MO_STAGE_LABEL, selectedMo.stage, language).label,
                    })}
                    style={isCurrent ? { backgroundColor: accentColor } : undefined}
                    className={`px-3 py-1.5 text-[11px] tracking-wide inline-flex items-center gap-1.5 transition-colors ${
                      idx > 0 ? 'border-l border-slate-200' : ''
                    } ${
                      isCurrent ? 'text-white font-bold' : 'text-slate-500 bg-white font-medium'
                    }`}
                  >
                    {isCurrent && (
                      <span className="w-1.5 h-1.5 rounded-full bg-white inline-block shrink-0" />
                    )}
                    <span>{t(st.labelKey)}</span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Main 2-Column Workspace */}
      <div className="p-4 sm:p-6 w-full min-w-0">
        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_360px] gap-4 w-full min-w-0 items-start">
          {/* LEFT: Main MO Sheet */}
          <div className="bg-white border border-slate-200 rounded-lg shadow-xs overflow-hidden min-w-0 w-full">
            {/* Smart / Stat Buttons Header Strip */}
            <div className="border-b border-slate-200 bg-slate-50/60 px-4 py-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                {ownerCo && (
                  <span className="px-2 py-0.5 rounded bg-teal-50 border border-teal-200 text-teal-800 font-semibold">
                    {t('manufacturing.detail.badgeStockOwner', {
                      co: ownerCo.shortName || ownerCo.code,
                    })}
                  </span>
                )}
                {selectedMo.bomVersionSnapshot && (
                  <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700 font-mono">
                    BoM {selectedMo.bomVersionSnapshot}
                  </span>
                )}
                <span
                  className={`px-2 py-0.5 rounded border font-semibold ${
                    bomConsumptionMode === 'strict'
                      ? 'bg-rose-50 border-rose-200 text-rose-800'
                      : bomConsumptionMode === 'warning'
                        ? 'bg-amber-50 border-amber-200 text-amber-800'
                        : 'bg-slate-100 border-slate-200 text-slate-700'
                  }`}
                >
                  {t('manufacturing.detail.badgeConsumption', { mode: bomConsumptionMode })}
                </span>
                {selectedMo.splitSequence && selectedMo.splitSequence > 1 && (
                  <span className="px-2 py-0.5 rounded bg-sky-50 border border-sky-200 text-sky-800 font-mono">
                    {t('manufacturing.detail.badgeSplit', { seq: selectedMo.splitSequence })}
                  </span>
                )}
                {parentBackorderMo && (
                  <button
                    type="button"
                    onClick={() => onSelectMo?.(parentBackorderMo.id)}
                    className="px-2 py-0.5 rounded bg-sky-50 border border-sky-200 text-sky-800 font-semibold hover:bg-sky-100/70 inline-flex items-center gap-1"
                  >
                    <span>
                      {t('manufacturing.detail.badgeBackorderFrom', {
                        num: parentBackorderMo.moNumber,
                      })}
                    </span>
                  </button>
                )}
              </div>

              {/* Segmented Smart Buttons */}
              <div className="flex flex-wrap items-stretch border border-slate-200 rounded-md overflow-hidden bg-white divide-x divide-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('components');
                    setTimeout(() => {
                      tabsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }, 50);
                  }}
                  className="px-3 py-1.5 hover:bg-slate-50 flex items-center gap-2 text-xs transition-colors"
                >
                  <ClipboardList className="w-3.5 h-3.5 text-slate-500" />
                  <div className="text-left leading-tight">
                    <div className="font-mono font-bold text-slate-900">{moMoves.length}</div>
                    <div className="text-[10px] text-slate-500">
                      {t('manufacturing.detail.statAllocation')}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={!selectedMo.salesOrderId || !sourceSo}
                  onClick={() => {
                    if (!selectedMo.salesOrderId || !sourceSo) return;
                    setDetailSubView('sale');
                  }}
                  title={
                    sourceSo
                      ? t('manufacturing.detail.statSalesTitle', { num: sourceSo.orderNumber })
                      : t('manufacturing.detail.statSalesEmptyTitle')
                  }
                  className="px-3 py-1.5 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-default flex items-center gap-2 text-xs transition-colors"
                >
                  <DollarSign className="w-3.5 h-3.5 text-[#EA580C]" />
                  <div className="text-left leading-tight">
                    <div className="font-mono font-bold text-slate-900">
                      {selectedMo.salesOrderId ? 1 : 0}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      {t('manufacturing.detail.statSales')}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setDetailSubView('transfers')}
                  className="px-3 py-1.5 hover:bg-slate-50 flex items-center gap-2 text-xs transition-colors"
                >
                  <Wrench className="w-3.5 h-3.5 text-[#0284C7]" />
                  <div className="text-left leading-tight">
                    <div className="font-mono font-bold text-slate-900">
                      {linkedPos.length + linkedCmrs.length + moPrs.length}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      {t('manufacturing.detail.statMoSource')}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setDetailSubView('backorders')}
                  title={t('manufacturing.detail.statBackordersTitle', {
                    n: childBackorders.length,
                  })}
                  className="px-3 py-1.5 hover:bg-slate-50 flex items-center gap-2 text-xs transition-colors"
                >
                  <Box className="w-3.5 h-3.5 text-slate-500" />
                  <div className="text-left leading-tight">
                    <div className="font-mono font-bold text-slate-900">{childBackorders.length}</div>
                    <div className="text-[10px] text-slate-500">
                      {t('manufacturing.detail.statBackorders')}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setDetailSubView('transfers')}
                  title={t('manufacturing.detail.statTransfersTitle')}
                  className="px-3 py-1.5 hover:bg-slate-50 flex items-center gap-2 text-xs transition-colors"
                >
                  <Truck className="w-3.5 h-3.5 text-[#017E84]" />
                  <div className="text-left leading-tight">
                    <div className="font-mono font-bold text-slate-900">{moTransfersCount}</div>
                    <div className="text-[10px] text-slate-500">
                      {t('manufacturing.detail.statTransfers')}
                    </div>
                  </div>
                </button>
              </div>
            </div>

            {/* Sheet Body */}
            <div className="p-5 sm:p-7">
              {/* MO Number + Star */}
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onToggleStar(selectedMo.id)}
                  title={
                    isStarred
                      ? t('manufacturing.detail.starRemove')
                      : t('manufacturing.detail.starAdd')
                  }
                  className="p-1 rounded hover:bg-slate-100 transition-colors shrink-0"
                >
                  <Star
                    className={`w-5 h-5 ${
                      isStarred
                        ? 'fill-amber-400 text-amber-400'
                        : 'text-slate-300 hover:text-amber-400'
                    }`}
                  />
                </button>
                <h2 className="text-xl sm:text-2xl font-bold font-mono text-slate-900 tracking-tight">
                  {selectedMo.moNumber}
                </h2>
              </div>

              {/* 2-Column Metadata Grid */}
              <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-2.5 text-xs">
                {/* Left Info Column */}
                <div className="space-y-2.5">
                  <div className="grid grid-cols-[150px_minmax(0,1fr)] items-baseline gap-2 border-b border-slate-100 pb-1.5">
                    <span className="font-semibold text-slate-500">
                      {t('manufacturing.detail.metaProduct')}
                    </span>
                    {prod ? (
                      <button
                        type="button"
                        onClick={() => setInspectProductId(prod.id)}
                        title={t('manufacturing.detail.metaProductTitle')}
                        className="text-left font-semibold text-[#017E84] hover:underline truncate cursor-pointer"
                      >
                        {prod.sku ? `[${prod.sku}] ` : ''}
                        {prod.name}
                      </button>
                    ) : (
                      <span className="font-semibold text-slate-500 truncate">—</span>
                    )}
                  </div>
                  <div className="grid grid-cols-[150px_minmax(0,1fr)] items-baseline gap-2 border-b border-slate-100 pb-1.5">
                    <span className="font-semibold text-slate-500">
                      {t('manufacturing.detail.metaBom')}
                    </span>
                    <span className="text-slate-900 font-medium truncate">
                      {bom?.code ? `[${bom.code}] ` : ''}
                      {prod?.name || t('manufacturing.detail.formulaFallback')} (
                      {selectedMo.bomVersionSnapshot || bom?.version || 'v1.0'})
                    </span>
                  </div>
                  <div className="grid grid-cols-[150px_minmax(0,1fr)] items-center gap-2 border-b border-slate-100 pb-1.5">
                    <span className="font-semibold text-slate-500">
                      {t('manufacturing.detail.metaQty')}
                    </span>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {!isTradingCompany &&
                      selectedMo.stage !== 'done' &&
                      selectedMo.stage !== 'cancelled' &&
                      onUpdateMoConsumption ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <input
                            type="number"
                            inputMode="decimal"
                            min={0}
                            step="any"
                            value={moQtyInput}
                            onKeyDown={handleNumericKeyDown}
                            onWheel={(e) => e.currentTarget.blur()}
                            onChange={(e) => handleQuantityInputChange(e.target.value)}
                            aria-label={t('manufacturing.detail.metaQtyAria')}
                            className="no-spinner w-24 px-2 py-0.5 border border-slate-300 rounded font-mono tabular-nums font-semibold text-slate-900 bg-white focus:outline-none focus:ring-1 focus:ring-emerald-600"
                          />
                          <span className="font-mono tabular-nums font-semibold text-slate-700">
                            / {formatQty(selectedMo.qtyToProduce)} {prod?.uom || ''}
                          </span>
                          {(consumptionDirty || Object.keys(manualConsumedIds).length > 0) && (
                            <>
                              <button
                                type="button"
                                disabled={busyId === `consume-mo-${selectedMo.id}`}
                                onClick={handleSaveConsumption}
                                style={{ backgroundColor: accentColor }}
                                className="px-2 py-0.5 rounded text-white text-[11px] font-semibold hover:opacity-95 disabled:opacity-60 inline-flex items-center gap-1"
                              >
                                {busyId === `consume-mo-${selectedMo.id}` ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <Check className="w-3 h-3" />
                                )}
                                <span>{t('common.save')}</span>
                              </button>
                              <button
                                type="button"
                                onClick={handleResetConsumedToAuto}
                                title={t('manufacturing.detail.metaResetTitle')}
                                className="px-1.5 py-0.5 rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 text-[11px] font-medium inline-flex items-center gap-1"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>{t('common.reset')}</span>
                              </button>
                            </>
                          )}
                        </div>
                      ) : (
                        <span className="font-mono tabular-nums font-semibold text-slate-900">
                          {formatQty(selectedMo.qtyProduced || 0)} /{' '}
                          {formatQty(selectedMo.qtyToProduce)} {prod?.uom || ''}
                        </span>
                      )}
                      <span className="text-[11px] text-slate-500 shrink-0">
                        {Number(moQtyInput || selectedMo.qtyProduced || 0) > 0 &&
                        Number(selectedMo.qtyToProduce) > 0
                          ? t('manufacturing.detail.metaYield', {
                              pct: (
                                (Number(moQtyInput || selectedMo.qtyProduced || 0) /
                                  Number(selectedMo.qtyToProduce)) *
                                100
                              ).toFixed(1),
                            })
                          : t('manufacturing.detail.metaToProduce')}
                      </span>
                    </div>
                  </div>
                  <div className="grid grid-cols-[150px_minmax(0,1fr)] items-baseline gap-2 border-b border-slate-100 pb-1.5">
                    <span className="font-semibold text-slate-500">
                      {t('manufacturing.detail.metaOperators')}
                    </span>
                    <span className="font-medium text-slate-900">
                      {uniqueOperatorsCount > 0
                        ? t('manufacturing.detail.metaOperatorsVal', {
                            ops: uniqueOperatorsCount,
                            reps: moOutputs.length,
                          })
                        : '0'}
                    </span>
                  </div>
                  {selectedMo.responsibleName && (
                    <div className="grid grid-cols-[150px_minmax(0,1fr)] items-baseline gap-2 border-b border-slate-100 pb-1.5">
                      <span className="font-semibold text-slate-500">
                        {t('manufacturing.detail.metaResponsible')}
                      </span>
                      <span className="font-medium text-slate-900">
                        {selectedMo.responsibleName}
                      </span>
                    </div>
                  )}
                  <div className="border-b border-slate-100 pb-2 space-y-1.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          {t('manufacturing.detail.metaLotNo')}{' '}
                          <span className="text-rose-600">*</span>
                        </label>
                        {canEditHeaderLotExpiry ? (
                          <input
                            type="text"
                            required
                            value={moBatchLot}
                            onChange={(e) => {
                              setMoBatchLot(e.target.value);
                              setLotExpiryError(null);
                            }}
                            onBlur={() => setMoBatchLot((prev) => normalizeClientLot(prev))}
                            placeholder={t('manufacturing.detail.metaLotPlaceholder')}
                            className="w-full px-2 py-1 text-xs border border-slate-300 rounded font-mono font-semibold bg-white text-slate-900 uppercase"
                          />
                        ) : (
                          <div className="font-mono font-semibold text-slate-900 px-1 py-0.5">
                            {selectedMo.batchLotNumber || '—'}
                          </div>
                        )}
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          {t('manufacturing.detail.metaExpDate')}{' '}
                          <span className="text-rose-600">*</span>
                        </label>
                        {canEditHeaderLotExpiry ? (
                          <input
                            type="date"
                            required
                            value={moExpiry}
                            onChange={(e) => {
                              setMoExpiry(e.target.value);
                              setLotExpiryError(null);
                            }}
                            className="w-full px-2 py-1 text-xs border border-slate-300 rounded font-mono bg-white text-slate-900"
                          />
                        ) : (
                          <div className="font-mono text-slate-900 px-1 py-0.5">
                            {selectedMo.expiryDate ? formatDate(selectedMo.expiryDate) : '—'}
                          </div>
                        )}
                      </div>
                    </div>
                    {canEditHeaderLotExpiry && headerLotDirty && (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          disabled={busyId === `schedule-mo-${selectedMo.id}`}
                          onClick={handleSaveHeaderLotExpiry}
                          style={{ backgroundColor: accentColor }}
                          className="px-2.5 py-1 rounded text-white text-[11px] font-semibold hover:opacity-95 disabled:opacity-60 inline-flex items-center gap-1"
                        >
                          {busyId === `schedule-mo-${selectedMo.id}` ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Check className="w-3 h-3" />
                          )}
                          <span>{t('manufacturing.detail.metaSaveLotEd')}</span>
                        </button>
                      </div>
                    )}
                    {lotExpiryError && (
                      <div className="text-[11px] px-2 py-1 rounded border border-rose-200 bg-rose-50 text-rose-700">
                        {lotExpiryError}
                      </div>
                    )}
                    {headerDiffProductConflictMo && (
                      <div className="text-[11px] px-2 py-1 rounded border border-rose-200 bg-rose-50 text-rose-700">
                        {t('manufacturing.detail.warnLotDiffProdPrefix')}
                        <strong>{normalizedHeaderLot}</strong>
                        {t('manufacturing.detail.warnLotDiffProdMid')}
                        <strong>{headerDiffProductConflictMo.moNumber}</strong>.
                      </div>
                    )}
                    {!headerDiffProductConflictMo && headerSameProductDupMos.length > 0 && (
                      <div className="text-[11px] px-2 py-1 rounded border border-amber-200 bg-amber-50 text-amber-800">
                        {t('manufacturing.detail.warnLotSameProdPrefix')}
                        <strong>{normalizedHeaderLot}</strong>
                        {t('manufacturing.detail.warnLotSameProdBody', {
                          count: headerSameProductDupMos.length,
                          mos: headerSameProductDupMos.map((m) => m.moNumber).join(', '),
                        })}
                      </div>
                    )}
                    {headerExpirySoon && (
                      <div className="text-[11px] px-2 py-1 rounded border border-amber-300 bg-amber-50 text-amber-800 font-medium">
                        {t('manufacturing.detail.warnExpUnder6m')}
                      </div>
                    )}
                  </div>
                </div>

                {/* Right Info Column */}
                <div className="space-y-2.5">
                  <div className="grid grid-cols-[140px_minmax(0,1fr)] items-baseline gap-2 border-b border-slate-100 pb-1.5">
                    <span className="font-semibold text-slate-500">
                      {t('manufacturing.detail.metaCreatedAt')}
                    </span>
                    <span className="font-mono text-slate-900">
                      {selectedMo.createdAt ? formatDate(selectedMo.createdAt) : '—'}
                    </span>
                  </div>
                  <div className="grid grid-cols-[140px_minmax(0,1fr)] items-center gap-2 border-b border-slate-100 pb-1.5">
                    <span className="font-semibold text-slate-500">
                      {t('manufacturing.detail.metaSchedDate')}
                    </span>
                    {editingScheduleDate &&
                    canPlanMo &&
                    (selectedMo.stage === 'draft' || selectedMo.stage === 'material_check') &&
                    onScheduleMo ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <input
                          ref={schedDateInputRef}
                          type="date"
                          value={schedDate}
                          onChange={(e) => setSchedDate(e.target.value)}
                          className="px-2 py-0.5 text-xs border border-slate-300 rounded font-mono bg-white text-slate-900"
                        />
                        <button
                          type="button"
                          disabled={busyId === `schedule-mo-${selectedMo.id}` || !schedDate}
                          onClick={handleSaveHeaderScheduleDate}
                          style={{ backgroundColor: accentColor }}
                          className="px-2 py-0.5 rounded text-white text-[11px] font-semibold hover:opacity-95 disabled:opacity-60 inline-flex items-center gap-1"
                        >
                          {busyId === `schedule-mo-${selectedMo.id}` ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Check className="w-3 h-3" />
                          )}
                          <span>{t('common.save')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSchedDate(selectedMo.scheduledDate || '');
                            setEditingScheduleDate(false);
                          }}
                          className="px-1.5 py-0.5 rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 text-[11px] font-medium"
                        >
                          {t('common.cancel')}
                        </button>
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-1.5 font-mono text-slate-900">
                        <span>{formatDate(selectedMo.scheduledDate)}</span>
                        {(isScheduleOverdue || hasShortage) && (
                          <AlertTriangle
                            className="w-3.5 h-3.5 text-rose-500 shrink-0"
                            aria-label={t('manufacturing.detail.metaSchedAlertAria')}
                          />
                        )}
                        {canPlanMo &&
                          (selectedMo.stage === 'draft' || selectedMo.stage === 'material_check') &&
                          onScheduleMo && (
                            <button
                              type="button"
                              onClick={handleOpenInlineScheduleEditor}
                              title={t('manufacturing.detail.metaEditSchedTitle')}
                              className="p-0.5 text-slate-400 hover:text-slate-700 rounded transition-colors"
                            >
                              <SquarePen className="w-3.5 h-3.5" />
                            </button>
                          )}
                      </div>
                    )}
                  </div>
                  <div className="grid grid-cols-[140px_minmax(0,1fr)] items-baseline gap-2 border-b border-slate-100 pb-1.5">
                    <span className="font-semibold text-slate-500">
                      {t('manufacturing.detail.metaEstFinish')}
                    </span>
                    <span className="font-mono text-slate-900">
                      {estCompletionDate ? formatDate(estCompletionDate) : '—'}
                    </span>
                  </div>
                  <div className="grid grid-cols-[140px_minmax(0,1fr)] items-baseline gap-2 border-b border-slate-100 pb-1.5">
                    <span className="font-semibold text-slate-500">
                      {t('manufacturing.detail.metaCompletedAt')}
                    </span>
                    <span className="font-mono text-slate-900">
                      {selectedMo.completedAt ? formatDate(selectedMo.completedAt) : '—'}
                    </span>
                  </div>
                  <div className="grid grid-cols-[140px_minmax(0,1fr)] items-center gap-2 border-b border-slate-100 pb-1.5">
                    <span className="font-semibold text-slate-500">
                      {t('manufacturing.detail.metaCompStatus')}
                    </span>
                    <div>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-semibold ${componentSummaryBadge.tone}`}
                      >
                        {componentSummaryBadge.warn && (
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                        )}
                        <span>{componentSummaryBadge.label}</span>
                      </span>
                    </div>
                  </div>
                  <div className="grid grid-cols-[140px_minmax(0,1fr)] items-baseline gap-2 border-b border-slate-100 pb-1.5">
                    <span className="font-semibold text-slate-500">
                      {t('manufacturing.detail.metaResponsible')}
                    </span>
                    <span className="text-slate-900 font-medium truncate">{picName}</span>
                  </div>
                  <div className="grid grid-cols-[140px_minmax(0,1fr)] items-baseline gap-2 border-b border-slate-100 pb-1.5">
                    <span className="font-semibold text-slate-500">
                      {t('manufacturing.detail.metaCompany')}
                    </span>
                    <span className="text-slate-900 font-medium truncate">
                      {data.activeCompany?.legalName || '—'}
                    </span>
                  </div>
                  <div className="grid grid-cols-[140px_minmax(0,1fr)] items-baseline gap-2 border-b border-slate-100 pb-1.5">
                    <span className="font-semibold text-slate-500">
                      {t('manufacturing.detail.metaAccessOwner')}
                    </span>
                    <span className="text-slate-900 font-medium truncate">
                      {ownerCo?.legalName || client?.name || data.activeCompany?.legalName || '—'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Bottom Tabs (Components, Work Orders, Miscellaneous) */}
              <div ref={tabsSectionRef} className="mt-7">
                <div className="flex flex-wrap border-b border-slate-200 gap-6 text-xs">
                  <button
                    type="button"
                    onClick={() => setActiveTab('components')}
                    style={
                      activeTab === 'components'
                        ? { borderBottomColor: accentColor, color: accentColor }
                        : undefined
                    }
                    className={`pb-2.5 px-1 font-semibold border-b-2 inline-flex items-center gap-1.5 transition-colors ${
                      activeTab === 'components'
                        ? ''
                        : 'border-transparent text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    {activeTab === 'components' && <Check className="w-3.5 h-3.5" />}
                    <span>{t('manufacturing.detail.tabComponents')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('work_orders')}
                    style={
                      activeTab === 'work_orders'
                        ? { borderBottomColor: accentColor, color: accentColor }
                        : undefined
                    }
                    className={`pb-2.5 px-1 font-semibold border-b-2 inline-flex items-center gap-1.5 transition-colors ${
                      activeTab === 'work_orders'
                        ? ''
                        : 'border-transparent text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    {activeTab === 'work_orders' && <Check className="w-3.5 h-3.5" />}
                    <span>{t('manufacturing.detail.tabWorkOrders')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('misc')}
                    style={
                      activeTab === 'misc'
                        ? { borderBottomColor: accentColor, color: accentColor }
                        : undefined
                    }
                    className={`pb-2.5 px-1 font-semibold border-b-2 inline-flex items-center gap-1.5 transition-colors ${
                      activeTab === 'misc'
                        ? ''
                        : 'border-transparent text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    {activeTab === 'misc' && <Check className="w-3.5 h-3.5" />}
                    <span>{t('manufacturing.detail.tabMisc')}</span>
                  </button>
                </div>

                {/* TAB 1: KOMPONEN (COMPONENTS) */}
                {activeTab === 'components' && (
                  <div className="mt-3 space-y-3">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                            <th className="py-2.5 pr-3">{t('manufacturing.detail.compColProduct')}</th>
                            <th className="py-2.5 px-3">{t('manufacturing.detail.compColFromLoc')}</th>
                            <th className="py-2.5 px-3 text-right">{t('manufacturing.detail.compColTarget')}</th>
                            <th className="py-2.5 px-3">{t('manufacturing.detail.compColUom')}</th>
                            <th className="py-2.5 px-3 text-right">{t('manufacturing.detail.compColReserved')}</th>
                            <th className="py-2.5 px-3 text-right">{t('manufacturing.detail.compColConsumed')}</th>
                            <th className="py-2.5 pl-3">{t('manufacturing.detail.compColStockStatus')}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {moMoves.length === 0 ? (
                            <tr>
                              <td colSpan={7} className="py-6 text-center text-slate-400">
                                {t('manufacturing.detail.compEmpty')}
                              </td>
                            </tr>
                          ) : (
                            moMoves.map((mv) => {
                              const comp = productMap.get(mv.componentId);
                              const fromLoc =
                                pickingLineByComponent.get(mv.componentId) ||
                                (mv.supplySource === 'client_provided'
                                  ? t('manufacturing.detail.locClientOwned', { code: activeCompanyCode })
                                  : mv.supplySource === 'trading_owned'
                                    ? t('manufacturing.detail.locTradingOwned', { code: activeCompanyCode })
                                    : `${activeCompanyCode}/Pre-Production`);
                              const reservedQty = Number(
                                mv.qtyReserved ??
                                  (mv.status === 'picked' || mv.status === 'consumed'
                                    ? mv.qtyPicked || mv.qtyRequired
                                    : mv.qtyAvailable)
                              );
                              const requiredQty = Number(mv.qtyRequired || 0);
                              const isShort =
                                mv.status === 'shortage_pr' ||
                                mv.status === 'shortage_po' ||
                                mv.status === 'shortage_client' ||
                                (reservedQty < requiredQty &&
                                  mv.status !== 'picked' &&
                                  mv.status !== 'consumed');
                              const consumedInputVal =
                                consumedByMoveId[mv.id] ??
                                String(Number(Number(mv.qtyConsumed || 0).toFixed(3)));
                              const effectiveConsumedNum = Math.max(
                                0,
                                Number(consumedInputVal) || 0
                              );
                              const canEditRow =
                                !isTradingCompany &&
                                selectedMo.stage !== 'done' &&
                                selectedMo.stage !== 'cancelled';

                              return (
                                <tr key={mv.id} className="hover:bg-slate-50/70">
                                  <td className="py-2.5 pr-3 font-medium text-slate-900">
                                    <button
                                      type="button"
                                      onClick={() => setInspectProductId(mv.componentId)}
                                      title={t('manufacturing.detail.compDetailTitle')}
                                      className="text-left hover:text-[#017E84] hover:underline transition-colors cursor-pointer"
                                    >
                                      <span className="font-mono text-slate-500 mr-1">
                                        {comp?.sku ? `[${comp.sku}]` : ''}
                                      </span>
                                      <span className="font-medium">
                                        {comp?.name || t('manufacturing.detail.compFallback', { id: mv.componentId })}
                                      </span>
                                    </button>
                                  </td>
                                  <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600">
                                    {fromLoc}
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">
                                    {formatQty(effectiveConsumedNum)} / {formatQty(mv.qtyRequired)}
                                  </td>
                                  <td className="py-2.5 px-3 text-slate-600">{comp?.uom || '-'}</td>
                                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900">
                                    <span className="inline-flex items-center justify-end gap-1">
                                      <span>{formatQty(reservedQty)}</span>
                                      {isShort && (
                                        <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                                      )}
                                    </span>
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                                    {canEditRow ? (
                                      <div className="inline-flex items-center justify-end gap-1">
                                        {manualConsumedIds[mv.id] && (
                                          <span
                                            title={t('manufacturing.detail.compManualChangedTitle')}
                                            className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0"
                                          />
                                        )}
                                        <input
                                          type="number"
                                          inputMode="decimal"
                                          min={0}
                                          step="any"
                                          value={consumedInputVal}
                                          onKeyDown={handleNumericKeyDown}
                                          onWheel={(e) => e.currentTarget.blur()}
                                          onChange={(e) =>
                                            handleManualConsumedChange(mv.id, e.target.value)
                                          }
                                          aria-label={t('manufacturing.detail.compConsumedAria', { name: comp?.name || String(mv.componentId) })}
                                          className={`no-spinner w-24 px-2 py-0.5 border border-slate-200 hover:border-slate-300 focus:border-emerald-600 rounded font-mono tabular-nums text-right bg-white focus:outline-none ${
                                            effectiveConsumedNum > 0
                                              ? 'text-emerald-600 font-semibold'
                                              : 'text-slate-700'
                                          }`}
                                        />
                                      </div>
                                    ) : (
                                      <span
                                        className={
                                          effectiveConsumedNum > 0
                                            ? 'text-emerald-600 font-semibold'
                                            : 'text-slate-700'
                                        }
                                      >
                                        {formatQty(effectiveConsumedNum)}
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-2.5 pl-3">
                                    {mv.status === 'ready' && (
                                      <span className="inline-flex px-2 py-0.5 rounded border border-emerald-200 bg-emerald-50 text-emerald-700 text-[11px] font-semibold">
                                        {t('manufacturing.detail.compStReady')}
                                      </span>
                                    )}
                                    {mv.status === 'picked' && (
                                      <span className="inline-flex px-2 py-0.5 rounded border border-teal-200 bg-teal-50 text-teal-800 text-[11px] font-semibold">
                                        {t('manufacturing.detail.compStPicked')}
                                      </span>
                                    )}
                                    {mv.status === 'consumed' && (
                                      <span className="inline-flex px-2 py-0.5 rounded border border-emerald-200 bg-emerald-50 text-emerald-700 text-[11px] font-semibold">
                                        {t('manufacturing.detail.compStConsumed')}
                                      </span>
                                    )}
                                    {mv.status === 'shortage_pr' && (
                                      <span className="inline-flex px-2 py-0.5 rounded border border-rose-200 bg-rose-50 text-rose-700 text-[11px] font-semibold">
                                        {t('manufacturing.detail.compStShortagePr')}
                                      </span>
                                    )}
                                    {mv.status === 'shortage_po' && (
                                      <span className="inline-flex px-2 py-0.5 rounded border border-amber-200 bg-amber-50 text-amber-800 text-[11px] font-semibold">
                                        {t('manufacturing.detail.compStShortagePo')}
                                      </span>
                                    )}
                                    {mv.status === 'shortage_client' && (
                                      <span className="inline-flex px-2 py-0.5 rounded border border-rose-200 bg-rose-50 text-rose-700 text-[11px] font-semibold">
                                        {t('manufacturing.detail.compStShortageClient')}
                                      </span>
                                    )}
                                    {mv.status === 'cancelled' && (
                                      <span className="inline-flex px-2 py-0.5 rounded border border-slate-200 bg-slate-100 text-slate-600 text-[11px] font-semibold">
                                        {t('manufacturing.detail.compStCancelled')}
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>

                    {/* + Add a line (MO-only manual/optional component — never modifies master BoM) */}
                    {!isTradingCompany &&
                      selectedMo.stage !== 'done' &&
                      selectedMo.stage !== 'cancelled' &&
                      onAddMoComponentLine && (
                        <div className="pt-1 border-t border-slate-100">
                          {!addLineOpen ? (
                            <button
                              type="button"
                              onClick={handleOpenAddLine}
                              style={{ color: accentColor }}
                              className="inline-flex items-center gap-1.5 text-xs font-semibold hover:underline"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>{t('manufacturing.detail.compAddLine')}</span>
                            </button>
                          ) : (
                            <div className="mt-1 p-3 rounded-lg border border-slate-200 bg-slate-50/70 space-y-2.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-semibold text-slate-800">
                                  {t('manufacturing.detail.compAddTitle')}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setAddLineOpen(false)}
                                  className="text-[11px] text-slate-500 hover:text-slate-800"
                                >
                                  {t('common.close')}
                                </button>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end text-xs">
                                <div className="sm:col-span-5">
                                  <label className="block text-[11px] text-slate-600 mb-1">
                                    {t('manufacturing.detail.compAddProduct')}
                                  </label>
                                  <div className="px-2.5 py-0.5 border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800">
                                    <OdooMany2One<LookupProductItem>
                                      entity="products"
                                      source="manufacturing"
                                      value={addLineCompId || null}
                                      selectedLabel={(() => {
                                        const found = candidateAddLineProducts.find(
                                          (p) => p.id === addLineCompId
                                        );
                                        return found
                                          ? `${found.sku ? `[${found.sku}] ` : ''}${found.name} (${found.uom})`
                                          : '';
                                      })()}
                                      placeholder={t('manufacturing.detail.compAddProduct')}
                                      modalTitle={t('manufacturing.detail.compAddProduct')}
                                      getLabel={(p) =>
                                        `${p.sku ? `[${p.sku}] ` : ''}${p.name} (${p.uom})`
                                      }
                                      getSublabel={(p) => p.category || undefined}
                                      onChange={(nextId) => setAddLineCompId(nextId || 0)}
                                    />
                                  </div>
                                </div>
                                <div className="sm:col-span-2">
                                  <label className="block text-[11px] text-slate-600 mb-1">
                                    {t('manufacturing.detail.compAddTargetQty')}
                                  </label>
                                  <input
                                    type="number"
                                    inputMode="decimal"
                                    min={0.001}
                                    step="any"
                                    value={addLineQtyRequired}
                                    onKeyDown={handleNumericKeyDown}
                                    onWheel={(e) => e.currentTarget.blur()}
                                    onChange={(e) => setAddLineQtyRequired(e.target.value)}
                                    className="no-spinner w-full px-2 py-1.5 border border-slate-300 rounded font-mono text-right bg-white text-slate-900"
                                  />
                                </div>
                                <div className="sm:col-span-2">
                                  <label className="block text-[11px] text-slate-600 mb-1">
                                    {t('manufacturing.detail.compAddConsumed')}
                                  </label>
                                  <input
                                    type="number"
                                    inputMode="decimal"
                                    min={0}
                                    step="any"
                                    value={addLineQtyConsumed}
                                    onKeyDown={handleNumericKeyDown}
                                    onWheel={(e) => e.currentTarget.blur()}
                                    onChange={(e) => setAddLineQtyConsumed(e.target.value)}
                                    className="no-spinner w-full px-2 py-1.5 border border-slate-300 rounded font-mono text-right bg-white text-slate-900"
                                  />
                                </div>
                                <div className="sm:col-span-3">
                                  <label className="block text-[11px] text-slate-600 mb-1">
                                    {t('manufacturing.bom.supplySource')}
                                  </label>
                                  <select
                                    value={addLineSupplySource}
                                    onChange={(e) =>
                                      setAddLineSupplySource(
                                        e.target.value as
                                          | 'factory_stock'
                                          | 'client_provided'
                                          | 'trading_owned'
                                      )
                                    }
                                    className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white text-slate-900"
                                  >
                                    <option value="factory_stock">{t('manufacturing.bom.sourceFactory')}</option>
                                    <option value="client_provided">{t('manufacturing.bom.sourceClient')}</option>
                                    <option value="trading_owned">{t('manufacturing.detail.prdOwnTrading')}</option>
                                  </select>
                                </div>
                              </div>
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setAddLineOpen(false)}
                                  className="px-3 py-1 rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 text-[11px] font-semibold"
                                >
                                  {t('common.cancel')}
                                </button>
                                <button
                                  type="button"
                                  disabled={
                                    !addLineCompId || busyId === `add-comp-mo-${selectedMo.id}`
                                  }
                                  onClick={handleSubmitAddLine}
                                  style={{ backgroundColor: accentColor }}
                                  className="px-3 py-1 rounded text-white hover:opacity-95 text-[11px] font-semibold disabled:opacity-60 inline-flex items-center gap-1"
                                >
                                  {busyId === `add-comp-mo-${selectedMo.id}` ? (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  ) : (
                                    <Plus className="w-3 h-3" />
                                  )}
                                  <span>{t('manufacturing.detail.compAddSaveToMo')}</span>
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                  </div>
                )}

                {/* Stacked Component Picking Request, PR Shortage, and Transfers tab removed — accessible via Smart Buttons & Action Bar */}

                {/* TAB 2: REAL WORK ORDERS (PostgreSQL mo_workorders + Start/Pause/Done + Sequential Blocking), OUTPUT, FG TRANSFER & RETUR */}
                {activeTab === 'work_orders' && (
                  <div className="mt-4 space-y-5 text-xs">
                    {!isTradingCompany &&
                      allWorkordersDone &&
                      (selectedMo.stage === 'weighing_mixing' ||
                        selectedMo.stage === 'filling_packaging') &&
                      canProduce &&
                      onAdvanceStage && (
                        <div className="border border-emerald-200 bg-emerald-50/70 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                          <div className="text-xs text-emerald-950">
                            <span className="font-semibold">{t('manufacturing.detail.woAllDoneBannerTitle')}</span>{' '}
                            {t('manufacturing.detail.woAllDoneBannerDesc')}
                          </div>
                          <button
                            type="button"
                            disabled={busyId === `advance-mo-${selectedMo.id}`}
                            onClick={() =>
                              onAdvanceStage(
                                selectedMo.id,
                                'qc_passed',
                                qcInput || selectedMo.qcNotes || undefined
                              )
                            }
                            style={{ backgroundColor: accentColor }}
                            className="px-3.5 py-1.5 rounded text-white text-xs font-semibold hover:opacity-95 disabled:opacity-60 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{t('manufacturing.detail.woPassQcBtn')}</span>
                          </button>
                        </div>
                      )}

                    {/* Odoo-style Real Work Orders Table */}
                    <div className="border border-slate-200 rounded-lg overflow-hidden bg-white">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] text-slate-600 font-semibold whitespace-nowrap">
                              <th className="py-2.5 px-3">{t('manufacturing.detail.woColSeq')}</th>
                              <th className="py-2.5 px-3">{t('manufacturing.detail.woColOp')}</th>
                              <th className="py-2.5 px-3">{t('manufacturing.detail.woColWc')}</th>
                              <th className="py-2.5 px-3">{t('manufacturing.detail.woColProduct')}</th>
                              <th className="py-2.5 px-3 text-right">{t('manufacturing.detail.woColRemQty')}</th>
                              <th className="py-2.5 px-3">{t('manufacturing.detail.woColSchedStart')}</th>
                              <th className="py-2.5 px-3">{t('manufacturing.detail.woColSo')}</th>
                              <th className="py-2.5 px-3">{t('manufacturing.detail.woColCustomer')}</th>
                              <th className="py-2.5 px-3 text-right">{t('manufacturing.detail.woColExpDur')}</th>
                              <th className="py-2.5 px-3 text-right">{t('manufacturing.detail.woColRealDur')}</th>
                              <th className="py-2.5 px-3">{t('manufacturing.detail.woColStatus')}</th>
                              <th className="py-2.5 px-3 text-right">{t('manufacturing.detail.woColAction')}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {workOrderRows.length === 0 && (
                              <tr>
                                <td colSpan={12} className="py-6 px-4 text-center text-slate-500">
                                  {selectedMo.stage === 'draft'
                                    ? t('manufacturing.detail.woEmptyDraft')
                                    : t('manufacturing.detail.woEmptyActive')}
                                </td>
                              </tr>
                            )}
                            {workOrderRows.map((row) => {
                              const isBusyRow =
                                busyId === `wo-start-${row.id}` ||
                                busyId === `wo-pause-${row.id}` ||
                                busyId === `wo-done-${row.id}`;
                              const canMutateRow =
                                !isTradingCompany &&
                                selectedMo.stage !== 'done' &&
                                selectedMo.stage !== 'cancelled' &&
                                selectedMo.stage !== 'draft' &&
                                (canProduce || canPlanMo);
                              return (
                                <tr key={row.id} className="hover:bg-slate-50/70 align-middle">
                                  <td className="py-2 px-3 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                                    {row.sequence}
                                  </td>
                                  <td className="py-2 px-3 font-medium text-slate-900 whitespace-nowrap">
                                    <div>{row.operation}</div>
                                    {row.notes && (
                                      <div className="text-[10px] font-normal text-slate-500">
                                        {row.notes}
                                      </div>
                                    )}
                                  </td>
                                  <td className="py-2 px-3 text-slate-700 whitespace-nowrap">
                                    {row.workcenter}
                                  </td>
                                  <td
                                    className="py-2 px-3 text-slate-700 max-w-[180px] truncate"
                                    title={row.productLabel}
                                  >
                                    {prod ? (
                                      <button
                                        type="button"
                                        onClick={() => setInspectProductId(prod.id)}
                                        className="text-left hover:text-[#017E84] hover:underline truncate max-w-full cursor-pointer"
                                      >
                                        {row.productLabel}
                                      </button>
                                    ) : (
                                      row.productLabel
                                    )}
                                  </td>
                                  <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                                    {formatQty(row.remainingQty)}
                                  </td>
                                  <td className="py-2 px-3 font-mono text-slate-600 whitespace-nowrap">
                                    {row.scheduledDate ? formatDate(row.scheduledDate) : '—'}
                                  </td>
                                  <td className="py-2 px-3 font-mono text-slate-800 whitespace-nowrap">
                                    {row.saleOrderNumber}
                                  </td>
                                  <td
                                    className="py-2 px-3 text-slate-700 max-w-[160px] truncate"
                                    title={row.customerName}
                                  >
                                    {row.customerName}
                                  </td>
                                  <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                                    {formatMmSs(row.expectedSec)}
                                  </td>
                                  <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                                    {formatMmSs(row.realSec)}
                                  </td>
                                  <td className="py-2 px-3 whitespace-nowrap">
                                    <span
                                      className={`inline-flex px-2 py-0.5 rounded border text-[10px] font-semibold ${row.statusTone}`}
                                    >
                                      {row.statusLabel}
                                    </span>
                                  </td>
                                  <td className="py-2 px-3 text-right whitespace-nowrap">
                                    <div className="inline-flex items-center justify-end gap-1">
                                      {!isTradingCompany &&
                                        selectedMo.stage !== 'done' &&
                                        selectedMo.stage !== 'cancelled' &&
                                        row.state !== 'done' &&
                                        row.state !== 'cancel' && (
                                          <>
                                            {(row.state === 'ready' || row.state === 'pending') &&
                                              onStartMoWorkorder && (
                                                <button
                                                  type="button"
                                                  disabled={
                                                    !canMutateRow ||
                                                    row.state === 'pending' ||
                                                    isBusyRow
                                                  }
                                                  onClick={() => onStartMoWorkorder(row.id)}
                                                  title={
                                                    row.state === 'pending'
                                                      ? row.blockerName
                                                        ? t('manufacturing.detail.woStartWaitBlocker', { name: row.blockerName })
                                                        : t('manufacturing.detail.woStartWaitPrev')
                                                      : selectedMo.stage === 'draft'
                                                        ? t('manufacturing.detail.woStartConfirmFirst')
                                                        : t('manufacturing.detail.woStartTitle')
                                                  }
                                                  className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold disabled:opacity-40 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                                                >
                                                  <Play className="w-3 h-3" />
                                                  <span>{t('manufacturing.detail.woBtnStart')}</span>
                                                </button>
                                              )}
                                            {row.state === 'progress' && onPauseMoWorkorder && (
                                              <button
                                                type="button"
                                                disabled={!canMutateRow || isBusyRow}
                                                onClick={() => onPauseMoWorkorder(row.id)}
                                                title={t('manufacturing.detail.woPauseTitle')}
                                                className="px-2 py-0.5 rounded bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold disabled:opacity-40 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                                              >
                                                <Pause className="w-3 h-3" />
                                                <span>{t('manufacturing.detail.woBtnPause')}</span>
                                              </button>
                                            )}
                                            {(row.state === 'progress' || row.state === 'ready') &&
                                              onDoneMoWorkorder && (
                                                <button
                                                  type="button"
                                                  disabled={!canMutateRow || isBusyRow}
                                                  onClick={() => onDoneMoWorkorder(row.id)}
                                                  title={t('manufacturing.detail.woDoneTitle')}
                                                  className="px-2 py-0.5 rounded bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-semibold disabled:opacity-40 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                                                >
                                                  <Check className="w-3 h-3" />
                                                  <span>{t('manufacturing.detail.woBtnDone')}</span>
                                                </button>
                                              )}
                                          </>
                                        )}
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                          <tfoot>
                            {!isTradingCompany &&
                              selectedMo.stage !== 'done' &&
                              selectedMo.stage !== 'cancelled' &&
                              onCreateMoWorkorder && (
                                <tr className="border-t border-slate-100">
                                  <td colSpan={12} className="px-3 py-2">
                                    {!woAddOpen ? (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setWoAddWcId(activeWorkcenters[0]?.id || 0);
                                          setWoAddOpen(true);
                                        }}
                                        style={{ color: accentColor }}
                                        className="inline-flex items-center gap-1.5 text-xs font-semibold hover:underline"
                                      >
                                        <Plus className="w-3.5 h-3.5" />
                                        <span>{t('manufacturing.detail.compAddLine')}</span>
                                      </button>
                                    ) : (
                                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end bg-slate-50/70 p-2.5 rounded border border-slate-200">
                                        <div className="sm:col-span-4">
                                          <label className="block text-[11px] text-slate-600 mb-1">
                                            {t('manufacturing.detail.woColOp')}
                                          </label>
                                          <input
                                            type="text"
                                            value={woAddOp}
                                            onChange={(e) => setWoAddOp(e.target.value)}
                                            placeholder={t('manufacturing.detail.woAddOpPlaceholder')}
                                            className="w-full px-2.5 py-1 border border-slate-300 rounded bg-white text-slate-900"
                                          />
                                        </div>
                                        <div className="sm:col-span-3">
                                          <label className="block text-[11px] text-slate-600 mb-1">
                                            {t('manufacturing.detail.woColWc')}
                                          </label>
                                          <select
                                            value={woAddWcId}
                                            onChange={(e) => setWoAddWcId(Number(e.target.value))}
                                            className="w-full px-2.5 py-1 border border-slate-300 rounded bg-white text-slate-900"
                                          >
                                            <option value={0}>{t('manufacturing.detail.woAddWcPlaceholder')}</option>
                                            {activeWorkcenters.map((wc) => (
                                              <option key={wc.id} value={wc.id}>
                                                {wc.code} — {wc.name}
                                              </option>
                                            ))}
                                          </select>
                                        </div>
                                        <div className="sm:col-span-2">
                                          <label className="block text-[11px] text-slate-600 mb-1">
                                            {t('manufacturing.detail.woAddExpMin')}
                                          </label>
                                          <input
                                            type="number"
                                            min={1}
                                            step="any"
                                            value={woAddDurMin}
                                            onKeyDown={handleNumericKeyDown}
                                            onWheel={(e) => e.currentTarget.blur()}
                                            onChange={(e) => setWoAddDurMin(Number(e.target.value))}
                                            className="no-spinner w-full px-2 py-1 border border-slate-300 rounded font-mono text-right bg-white text-slate-900"
                                          />
                                        </div>
                                        <div className="sm:col-span-3 flex items-center justify-end gap-1.5">
                                          <button
                                            type="button"
                                            onClick={() => setWoAddOpen(false)}
                                            className="px-2.5 py-1 rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 font-semibold"
                                          >
                                            {t('common.cancel')}
                                          </button>
                                          <button
                                            type="button"
                                            disabled={
                                              !woAddOp.trim() ||
                                              !woAddWcId ||
                                              busyId === `wo-add-${selectedMo.id}`
                                            }
                                            onClick={handleAddManualWo}
                                            style={{ backgroundColor: accentColor }}
                                            className="px-3 py-1 rounded text-white font-semibold hover:opacity-95 disabled:opacity-50"
                                          >
                                            {busyId === `wo-add-${selectedMo.id}`
                                              ? t('common.saving')
                                              : t('manufacturing.detail.woAddSaveLine')}
                                          </button>
                                        </div>
                                      </div>
                                    )}
                                  </td>
                                </tr>
                              )}
                            {/* Duration Total Summary Row */}
                            <tr className="bg-slate-100/80 border-t border-slate-200 font-mono font-bold text-slate-900">
                              <td
                                colSpan={8}
                                className="py-2.5 px-3 text-right text-[11px] font-sans font-semibold text-slate-600"
                              >
                                {t('manufacturing.detail.woTotalDurLabel')}
                              </td>
                              <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap">
                                {formatMmSs(woTotalExpectedSec)}
                              </td>
                              <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap">
                                {formatMmSs(woTotalRealSec)}
                              </td>
                              <td colSpan={2} />
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    </div>

                    {/* Output & Leader Validation Form */}
                    {!isTradingCompany &&
                      selectedMo.stage !== 'done' &&
                      selectedMo.stage !== 'cancelled' && (
                        <div
                          ref={outputCardRef}
                          className="border border-slate-200 rounded-lg p-4 space-y-3 bg-slate-50/70"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="font-semibold text-slate-900">
                              {t('manufacturing.detail.outCardTitle')}
                            </div>
                            <span className="text-[11px] text-slate-500">
                              {t('manufacturing.detail.outCurrentStage')}{' '}
                              <strong>
                                {getStateLabel(MO_STAGE_LABEL, selectedMo.stage, language).label}
                              </strong>
                            </span>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                            <div>
                              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                {t('manufacturing.detail.outActualQty')}
                              </label>
                              <input
                                type="number"
                                inputMode="decimal"
                                min={0}
                                step="any"
                                value={outActual}
                                onKeyDown={handleNumericKeyDown}
                                onWheel={(e) => e.currentTarget.blur()}
                                onChange={(e) => setOutActual(Number(e.target.value))}
                                className="no-spinner w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono text-right bg-white text-slate-900"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                {t('manufacturing.detail.outReject')}
                              </label>
                              <input
                                type="number"
                                inputMode="decimal"
                                min={0}
                                step="any"
                                value={outReject}
                                onKeyDown={handleNumericKeyDown}
                                onWheel={(e) => e.currentTarget.blur()}
                                onChange={(e) => setOutReject(Number(e.target.value))}
                                className="no-spinner w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono text-right bg-white text-slate-900"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                {t('manufacturing.detail.outWaste')}
                              </label>
                              <input
                                type="number"
                                inputMode="decimal"
                                min={0}
                                step="any"
                                value={outWaste}
                                onKeyDown={handleNumericKeyDown}
                                onWheel={(e) => e.currentTarget.blur()}
                                onChange={(e) => setOutWaste(Number(e.target.value))}
                                className="no-spinner w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono text-right bg-white text-slate-900"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                {t('manufacturing.detail.metaLotNo')} <span className="text-rose-600">*</span>
                              </label>
                              <input
                                type="text"
                                required
                                value={outBatchLot}
                                onChange={(e) => {
                                  setOutBatchLot(e.target.value);
                                  setOutLotError(null);
                                }}
                                onBlur={() => setOutBatchLot((prev) => normalizeClientLot(prev))}
                                placeholder={t('manufacturing.detail.metaLotPlaceholder')}
                                className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono bg-white text-slate-900 uppercase"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                {t('manufacturing.detail.metaExpDate')} <span className="text-rose-600">*</span>
                              </label>
                              <input
                                type="date"
                                required
                                value={outExpiry}
                                onChange={(e) => {
                                  setOutExpiry(e.target.value);
                                  setOutLotError(null);
                                }}
                                className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono bg-white text-slate-900"
                              />
                            </div>
                          </div>
                          {outLotError && (
                            <div className="text-[11px] px-2.5 py-1.5 rounded border border-rose-200 bg-rose-50 text-rose-700">
                              {outLotError}
                            </div>
                          )}
                          {outSameProductDupMos.length > 0 && (
                            <div className="text-[11px] px-2.5 py-1.5 rounded border border-amber-200 bg-amber-50 text-amber-800">
                              {t('manufacturing.detail.warnLotSameProdPrefix')}
                              <strong>{normalizedOutLot}</strong>
                              {t('manufacturing.detail.warnLotSameProdShort', {
                                mos: outSameProductDupMos.map((m) => m.moNumber).join(', '),
                              })}
                            </div>
                          )}
                          {outExpirySoon && (
                            <div className="text-[11px] px-2.5 py-1.5 rounded border border-amber-300 bg-amber-50 text-amber-800 font-medium">
                              {t('manufacturing.detail.warnExpUnder6m')}
                            </div>
                          )}
                          <input
                            type="text"
                            placeholder={t('manufacturing.detail.outNotesPlaceholder')}
                            value={outNotes}
                            onChange={(e) => setOutNotes(e.target.value)}
                            className="w-full px-3 py-1.5 border border-slate-300 rounded bg-white text-slate-900"
                          />
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="text-[11px] font-mono text-slate-600">
                              {t('manufacturing.detail.outEstYield')}{' '}
                              <span className="font-bold" style={{ color: accentColor }}>
                                {Number(selectedMo.qtyToProduce) > 0
                                  ? ((outActual / Number(selectedMo.qtyToProduce)) * 100).toFixed(2)
                                  : '0.00'}
                                %
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {canReportOutput && onReportProductionOutput && (
                                <button
                                  type="button"
                                  disabled={busyId === `output-mo-${selectedMo.id}` || outActual <= 0}
                                  onClick={() => {
                                    const cleanedLot = normalizeClientLot(outBatchLot);
                                    const cleanedExp = outExpiry.trim();
                                    if (!cleanedLot) {
                                      setOutLotError(t('manufacturing.detail.errLotRequired'));
                                      return;
                                    }
                                    if (!cleanedExp) {
                                      setOutLotError(
                                        t('manufacturing.detail.errExpRequiredForLot', { lot: cleanedLot })
                                      );
                                      return;
                                    }
                                    const prodDate = (selectedMo.scheduledDate || todayIso || '').trim();
                                    if (prodDate && cleanedExp <= prodDate) {
                                      setOutLotError(
                                        t('manufacturing.detail.errExpAfterProd', {
                                          exp: cleanedExp,
                                          lot: cleanedLot,
                                          prod: prodDate,
                                        })
                                      );
                                      return;
                                    }
                                    setOutLotError(null);
                                    setOutBatchLot(cleanedLot);
                                    onReportProductionOutput(selectedMo.id, {
                                      actualQtyProduced: outActual,
                                      rejectQty: outReject,
                                      wasteQty: outWaste,
                                      batchLotNumber: cleanedLot,
                                      expiryDate: cleanedExp,
                                      notes: outNotes || undefined,
                                    });
                                  }}
                                  className="px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold rounded disabled:opacity-60"
                                >
                                  {busyId === `output-mo-${selectedMo.id}`
                                    ? t('common.saving')
                                    : t('manufacturing.detail.outReportBtn')}
                                </button>
                              )}
                              {canValidateMo && onValidateMoCompletion && (
                                <button
                                  type="button"
                                  disabled={
                                    busyId === `validate-mo-${selectedMo.id}` ||
                                    selectedMo.stage === 'draft' ||
                                    selectedMo.stage === 'done' ||
                                    selectedMo.stage === 'cancelled'
                                  }
                                  onClick={() => {
                                    const cleanedLot = normalizeClientLot(outBatchLot);
                                    const cleanedExp = outExpiry.trim();
                                    if (!cleanedLot) {
                                      setOutLotError(t('manufacturing.detail.errLotRequired'));
                                      return;
                                    }
                                    if (!cleanedExp) {
                                      setOutLotError(
                                        t('manufacturing.detail.errExpRequiredForLot', { lot: cleanedLot })
                                      );
                                      return;
                                    }
                                    const prodDate = (selectedMo.scheduledDate || todayIso || '').trim();
                                    if (prodDate && cleanedExp <= prodDate) {
                                      setOutLotError(
                                        t('manufacturing.detail.errExpAfterProd', {
                                          exp: cleanedExp,
                                          lot: cleanedLot,
                                          prod: prodDate,
                                        })
                                      );
                                      return;
                                    }
                                    setOutLotError(null);
                                    setOutBatchLot(cleanedLot);
                                    executeValidateWithShortageCheck({
                                      actualQtyProduced: outActual,
                                      rejectQty: outReject,
                                      wasteQty: outWaste,
                                      batchLotNumber: cleanedLot,
                                      expiryDate: cleanedExp,
                                      notes: outNotes || undefined,
                                      consumedMoves: buildConsumedMovesPayload(),
                                    });
                                  }}
                                  style={{ backgroundColor: accentColor }}
                                  className="px-3.5 py-1.5 hover:opacity-95 text-white font-semibold rounded disabled:opacity-50 inline-flex items-center gap-1.5 transition-opacity"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>
                                    {busyId === `validate-mo-${selectedMo.id}`
                                      ? t('manufacturing.detail.outValidating')
                                      : t('manufacturing.detail.outLeaderValidateBtn')}
                                  </span>
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      )}

                    {/* Production Outputs History */}
                    {moOutputs.length > 0 && (
                      <div className="border border-slate-200 rounded-lg overflow-hidden">
                        <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 font-semibold text-slate-700">
                          {t('manufacturing.detail.outHistoryTitle', { n: moOutputs.length })}
                        </div>
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="border-b border-slate-200 text-[11px] text-slate-500">
                              <th className="py-2 px-3">{t('manufacturing.detail.outHistColLot')}</th>
                              <th className="py-2 px-3 text-right">{t('manufacturing.detail.outHistColActual')}</th>
                              <th className="py-2 px-3 text-right">{t('manufacturing.detail.outHistColReject')}</th>
                              <th className="py-2 px-3 text-right">{t('manufacturing.detail.outHistColWaste')}</th>
                              <th className="py-2 px-3 text-right">{t('manufacturing.detail.outHistColYield')}</th>
                              <th className="py-2 px-3">{t('manufacturing.detail.outHistColStatus')}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {moOutputs.map((out) => (
                              <tr key={out.id}>
                                <td className="py-2 px-3 font-mono">{out.batchLotNumber}</td>
                                <td className="py-2 px-3 text-right font-mono">
                                  {formatQty(out.actualQtyProduced)}
                                </td>
                                <td className="py-2 px-3 text-right font-mono text-rose-700">
                                  {formatQty(out.rejectQty)}
                                </td>
                                <td className="py-2 px-3 text-right font-mono text-amber-700">
                                  {formatQty(out.wasteQty ?? 0)}
                                </td>
                                <td className="py-2 px-3 text-right font-mono font-semibold">
                                  {out.yieldPercent ?? 0}%
                                </td>
                                <td className="py-2 px-3 font-semibold text-emerald-700">
                                  {out.status === 'validated'
                                    ? t('manufacturing.detail.outStatusValidated')
                                    : t('manufacturing.detail.outStatusReported')}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {/* Linked FG Receipt Transfers */}
                    {moFgTransfers.length > 0 && (
                      <div className="border border-emerald-200 rounded-lg p-4 bg-emerald-50/50 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-emerald-900">
                              {t('manufacturing.detail.fgCardTitle')}
                            </span>
                            {selectedMo.stage === 'done' &&
                              moFgTransfers.some((f) => f.status === 'pending_warehouse') && (
                                <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-semibold">
                                  {t('manufacturing.detail.fgStagingBadge')}
                                </span>
                              )}
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              onOpenInventoryPicking
                                ? onOpenInventoryPicking(selectedMo.id)
                                : onJumpToApp('inventory')
                            }
                            className="text-[11px] font-semibold text-[#017E84] hover:underline"
                          >
                            {t('manufacturing.detail.fgReceiveInInv')}
                          </button>
                        </div>
                        {moFgTransfers.map((fgt) => {
                          const fStTone = FG_TRANSFER_STATUS_LABEL[fgt.status]?.tone || 'text-slate-700';
                          const fStLabel = getStateLabel(FG_TRANSFER_STATUS_LABEL, fgt.status, language).label;
                          return (
                            <div
                              key={fgt.id}
                              className="bg-white border border-emerald-200 rounded px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                            >
                              <div>
                                <span className="font-mono font-semibold text-[#017E84]">
                                  {fgt.transferNumber}
                                </span>{' '}
                                · {t('manufacturing.detail.fgLotLabel')} <span className="font-mono">{fgt.lotNumber}</span> · {t('manufacturing.detail.fgQtyTransferLabel')}{' '}
                                <strong>
                                  {formatQty(
                                    fgt.status === 'received'
                                      ? fgt.actualQtyReceived
                                      : fgt.qtyExpected
                                  )}
                                </strong>{' '}
                                · {t('manufacturing.detail.fgLocLabel')} <span className="font-mono">{fgt.toLocation}</span>
                              </div>
                              <span className={`font-semibold text-[11px] ${fStTone}`}>
                                {fStLabel}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Material Return / Scrap & Waste */}
                    <div
                      ref={returnCardRef}
                      className="border border-slate-200 rounded-lg p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                          <RotateCcw className="w-3.5 h-3.5 text-[#017E84]" />
                          {t('manufacturing.detail.retCardTitle', { n: moReturns.length })}
                        </div>
                        {canProduce && onCreateMaterialReturn && moMoves.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              const firstMv = moMoves[0];
                              setRetComponentId(firstMv.componentId);
                              setRetLotId(null);
                              setRetQty(1);
                              setRetCondition('good');
                              setRetNotes('');
                              setRetOpen((prev) => !prev);
                            }}
                            className="px-2.5 py-1 rounded border border-[#017E84] text-[#017E84] hover:bg-teal-50 font-semibold text-[11px]"
                          >
                            {retOpen
                              ? t('manufacturing.detail.retCloseForm')
                              : t('manufacturing.detail.retOpenForm')}
                          </button>
                        )}
                      </div>

                      {retOpen && onCreateMaterialReturn && (
                        <div className="p-3 rounded bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-5 gap-2.5 items-end">
                          <div className="sm:col-span-2">
                            <label className="block text-[11px] text-slate-600 mb-1">
                              {t('manufacturing.detail.retCompLabel')}
                            </label>
                            <select
                              value={retComponentId}
                              onChange={(e) => setRetComponentId(Number(e.target.value))}
                              className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white text-slate-900"
                            >
                              {moMoves.map((mv) => (
                                <option key={mv.id} value={mv.componentId}>
                                  {productMap.get(mv.componentId)?.name} ({t('manufacturing.detail.retPickedLabel')}{' '}
                                  {formatQty(mv.qtyPicked || 0)})
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-[11px] text-slate-600 mb-1">
                              {t('manufacturing.detail.retQtyLabel')}
                            </label>
                            <input
                              type="number"
                              inputMode="decimal"
                              min={0.01}
                              step="any"
                              value={retQty}
                              onKeyDown={handleNumericKeyDown}
                              onWheel={(e) => e.currentTarget.blur()}
                              onChange={(e) => setRetQty(Number(e.target.value))}
                              className="no-spinner w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono text-right bg-white text-slate-900"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-slate-600 mb-1">
                              {t('manufacturing.detail.retCondLabel')}
                            </label>
                            <select
                              value={retCondition}
                              onChange={(e) =>
                                setRetCondition(e.target.value as 'good' | 'damaged')
                              }
                              className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white text-slate-900"
                            >
                              <option value="good">{t('manufacturing.detail.retCondGood')}</option>
                              <option value="damaged">{t('manufacturing.detail.retCondDamaged')}</option>
                            </select>
                          </div>
                          <button
                            type="button"
                            disabled={busyId === `return-mo-${selectedMo.id}` || retQty <= 0}
                            onClick={async () => {
                              await onCreateMaterialReturn({
                                moId: selectedMo.id,
                                pickingRequestId: moPickings[0]?.id ?? null,
                                notes: retNotes || undefined,
                                lines: [
                                  {
                                    componentId: retComponentId,
                                    lotId: retLotId,
                                    qtyReturned: retQty,
                                    conditionStatus: retCondition,
                                  },
                                ],
                              });
                              setRetOpen(false);
                            }}
                            className="px-3 py-1.5 bg-[#017E84] text-white font-semibold rounded hover:bg-[#01666b] disabled:opacity-60"
                          >
                            {t('manufacturing.detail.retSubmitBtn')}
                          </button>
                        </div>
                      )}

                      {moReturns.map((mr) => {
                        const rStTone = MATERIAL_RETURN_STATUS_LABEL[mr.status]?.tone || 'text-slate-700';
                        const rStLabel = getStateLabel(MATERIAL_RETURN_STATUS_LABEL, mr.status, language).label;
                        return (
                          <div
                            key={mr.id}
                            className="bg-slate-50 border border-slate-200 rounded px-3 py-2 flex items-center justify-between"
                          >
                            <div>
                              <span className="font-mono font-semibold">{mr.returnNumber}</span> ·{' '}
                              {mr.notes || t('manufacturing.detail.retDefaultNote')}
                            </div>
                            <span className={`font-semibold text-[11px] ${rStTone}`}>
                              {rStLabel}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* TAB 3: LAIN-LAIN (MISCELLANEOUS & QC CPOBAB) */}
                {activeTab === 'misc' && (
                  <div className="mt-4 space-y-5 text-xs">
                    {/* Clean 2-Column Odoo Miscellaneous Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-2.5 py-2">
                      {/* Left Column */}
                      <div className="space-y-2.5">
                        <div className="grid grid-cols-[165px_minmax(0,1fr)] items-baseline gap-2 border-b border-slate-100 pb-1.5">
                          <span className="font-semibold text-slate-500">{t('manufacturing.detail.miscOpType')}</span>
                          <span className="font-medium text-[#017E84] truncate">
                            {t('manufacturing.detail.miscOpTypeVal', { co: data.activeCompany?.legalName || 'PT. Sentra Herbal Internasional' })}
                          </span>
                        </div>
                        <div className="grid grid-cols-[165px_minmax(0,1fr)] items-baseline gap-2 border-b border-slate-100 pb-1.5">
                          <span className="font-semibold text-slate-500">{t('manufacturing.detail.miscCompLoc')}</span>
                          <span className="font-mono text-[#017E84] truncate">
                            {componentsLocationLabel}
                          </span>
                        </div>
                        <div className="grid grid-cols-[165px_minmax(0,1fr)] items-baseline gap-2 border-b border-slate-100 pb-1.5">
                          <span className="font-semibold text-slate-500">{t('manufacturing.detail.miscFgLoc')}</span>
                          <span className="font-mono text-[#017E84] truncate">
                            {finishedLocationLabel}
                          </span>
                        </div>
                        <div className="grid grid-cols-[165px_minmax(0,1fr)] items-baseline gap-2 border-b border-slate-100 pb-1.5">
                          <span className="font-semibold text-slate-500">{t('manufacturing.detail.miscSo')}</span>
                          {sourceSo ? (
                            <button
                              type="button"
                              onClick={() => setDetailSubView('sale')}
                              className="text-left font-mono font-semibold text-[#017E84] hover:underline truncate"
                            >
                              {sourceSo.orderNumber}
                            </button>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </div>
                        <div className="grid grid-cols-[165px_minmax(0,1fr)] items-baseline gap-2 border-b border-slate-100 pb-1.5">
                          <span className="font-semibold text-slate-500">{t('manufacturing.detail.miscCustomer')}</span>
                          <span className="font-medium text-[#017E84] truncate">
                            {client?.name || ownerCo?.legalName || '—'}
                          </span>
                        </div>
                        <div className="grid grid-cols-[165px_minmax(0,1fr)] items-baseline gap-2 border-b border-slate-100 pb-1.5">
                          <span className="font-semibold text-slate-500">{t('manufacturing.detail.miscCommitmentDate')}</span>
                          <span className="font-mono text-slate-800">
                            {sourceSo?.commitmentDate ? formatDate(sourceSo.commitmentDate) : '—'}
                          </span>
                        </div>
                        <div className="grid grid-cols-[165px_minmax(0,1fr)] items-baseline gap-2 border-b border-slate-100 pb-1.5">
                          <span className="font-semibold text-slate-500">{t('manufacturing.detail.miscCustRef')}</span>
                          <span className="font-mono text-slate-900 truncate">
                            {sourceSo?.customerOrderRef || sourceSo?.tradingPoRef || '—'}
                          </span>
                        </div>
                      </div>

                      {/* Right Column */}
                      <div className="space-y-2.5">
                        <div className="grid grid-cols-[140px_minmax(0,1fr)] items-baseline gap-2 border-b border-slate-100 pb-1.5">
                          <span className="font-semibold text-slate-500">{t('manufacturing.detail.miscSource')}</span>
                          <span className="font-mono text-slate-900 truncate">
                            {sourceSo?.orderNumber ||
                              (selectedMo.salesOrderId
                                ? `SO #${selectedMo.salesOrderId}`
                                : selectedMo.moNumber)}
                          </span>
                        </div>
                        <div className="grid grid-cols-[140px_minmax(0,1fr)] items-baseline gap-2 border-b border-slate-100 pb-1.5">
                          <span className="font-semibold text-slate-500">{t('manufacturing.detail.miscDeadline')}</span>
                          <span
                            className={`font-mono ${
                              isScheduleOverdue ? 'text-rose-600 font-semibold' : 'text-slate-900'
                            }`}
                          >
                            {estCompletionDate
                              ? formatDate(estCompletionDate)
                              : selectedMo.scheduledDate
                                ? formatDate(selectedMo.scheduledDate)
                                : '—'}
                          </span>
                        </div>
                        <div className="grid grid-cols-[140px_minmax(0,1fr)] items-baseline gap-2 border-b border-slate-100 pb-1.5">
                          <span className="font-semibold text-slate-500">{t('manufacturing.detail.miscCompEta')}</span>
                          <span className="font-mono text-slate-800">
                            {componentEtaDate ? formatDate(componentEtaDate) : '—'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Traceability Snapshot & Catatan Uji QC CPOBAB */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50/70 border border-slate-200 rounded-lg p-4">
                      <div className="space-y-2">
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 flex items-center gap-1.5">
                          <Settings2 className="w-3.5 h-3.5" />
                          {t('manufacturing.detail.miscTraceTitle')}
                        </div>
                        <div className="flex justify-between gap-2 border-b border-slate-200/70 pb-1.5">
                          <span className="text-slate-500">{t('manufacturing.detail.miscBomSnapshot')}</span>
                          <span className="font-mono text-slate-800">
                            {t('manufacturing.detail.miscBasis', {
                              ver: selectedMo.bomVersionSnapshot || bom?.version || 'v1.0',
                              size: formatQty(selectedMo.bomBatchSizeSnapshot || bom?.batchSize || 0),
                            })}
                          </span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="text-slate-500">{t('manufacturing.detail.miscPpicNotes')}</span>
                          <span className="text-slate-800 text-right">
                            {selectedMo.planningNotes || '—'}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                          {t('manufacturing.detail.miscQcLabel')}
                        </label>
                        <textarea
                          rows={3}
                          disabled={isTradingCompany}
                          value={qcInput}
                          onChange={(e) => setQcInput(e.target.value)}
                          placeholder={t('manufacturing.detail.miscQcPlaceholder')}
                          className="w-full px-3 py-2 text-xs border border-slate-300 rounded bg-white text-slate-900 focus:outline-none focus:border-slate-500 disabled:bg-slate-100"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* RIGHT: Riwayat Aktivitas & Catatan (Chatter) */}
          <aside className="bg-white border border-slate-200 rounded-lg shadow-xs overflow-hidden flex flex-col w-full min-w-0 xl:sticky xl:top-4">
            {/* Chatter Header */}
            <div className="px-4 py-3 border-b border-slate-200 flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-slate-500" />
              <h3 className="text-xs font-bold text-slate-900 tracking-wide">
                {t('manufacturing.detail.chatHeader')}
              </h3>
            </div>

            {/* Action Toggle Buttons */}
            <div className="px-4 py-2.5 border-b border-slate-100 flex items-center gap-2 bg-slate-50/40">
              <button
                type="button"
                onClick={() => setChatterMode('message')}
                style={
                  chatterMode === 'message'
                    ? {
                        backgroundColor: `${accentColor}1A`,
                        borderColor: `${accentColor}66`,
                        color: accentColor,
                      }
                    : undefined
                }
                className={`px-3 py-1.5 rounded-md text-xs font-semibold border inline-flex items-center gap-1.5 transition-colors ${
                  chatterMode === 'message'
                    ? 'font-semibold'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>{t('manufacturing.detail.chatSendMsg')}</span>
              </button>
              <button
                type="button"
                onClick={() => setChatterMode('note')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold border inline-flex items-center gap-1.5 transition-colors ${
                  chatterMode === 'note'
                    ? 'bg-amber-50 border-amber-300 text-amber-800'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <NotebookPen className="w-3.5 h-3.5" />
                <span>{t('manufacturing.detail.chatLogNote')}</span>
              </button>
            </div>

            {/* Grouped Timeline */}
            <div className="p-4 space-y-5 max-h-[540px] overflow-y-auto">
              {groupedTimeline.map((group) => (
                <div key={group.label} className="space-y-3">
                  <div className="text-[11px] font-bold text-slate-500">{group.label}</div>
                  <div className="space-y-3.5">
                    {group.list.map((entry) => {
                      const initial = entry.authorName.trim().charAt(0).toUpperCase() || 'S';
                      return (
                        <div key={entry.id} className="flex items-start gap-2.5 text-xs">
                          <div
                            className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-[11px] shrink-0 ${getAvatarTone(
                              entry.authorName
                            )}`}
                          >
                            {initial}
                          </div>
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                              <span className="font-semibold text-slate-900 truncate">
                                {entry.authorName}
                              </span>
                              <span className="text-[11px] text-slate-400">
                                · {formatRelativeTimeId(entry.createdAt, language)}
                              </span>
                              {entry.badge && (
                                <span
                                  className={`px-1.5 py-0.2 rounded text-[10px] font-semibold ${
                                    entry.isInternalNote
                                      ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                      : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  }`}
                                >
                                  {entry.badge}
                                </span>
                              )}
                            </div>
                            <p className="text-slate-700 leading-relaxed break-words">
                              {entry.summary}
                            </p>
                            {entry.details && entry.details.length > 0 && (
                              <ul className="space-y-0.5 pl-3 border-l-2 border-slate-200 text-[11px] text-slate-600">
                                {entry.details.slice(0, 4).map((det, idx) => (
                                  <li key={idx} className="break-words">
                                    • {det}
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            {/* Bottom Composer */}
            <div className="p-3 border-t border-slate-200 bg-slate-50/60">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendChatter();
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={chatterDraft}
                  onChange={(e) => setChatterDraft(e.target.value)}
                  placeholder={
                    chatterMode === 'note'
                      ? t('manufacturing.detail.chatPlaceholderNote')
                      : t('manufacturing.detail.chatPlaceholderMsg')
                  }
                  className="flex-1 min-w-0 px-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-500"
                />
                <button
                  type="submit"
                  disabled={!chatterDraft.trim()}
                  title={t('manufacturing.detail.chatSendTitle')}
                  style={chatterDraft.trim() ? { backgroundColor: accentColor, borderColor: accentColor } : undefined}
                  className={`p-2 rounded-md border transition-colors disabled:opacity-40 shrink-0 ${
                    chatterDraft.trim()
                      ? 'text-white hover:opacity-95'
                      : 'bg-slate-100 text-slate-600 border-slate-300'
                  }`}
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          </aside>
        </div>
      </div>

      {/* In-Context Product Detail Drawer (keeps user on the same MO form without losing state) */}
      {inspectedProductDetail && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]"
          onClick={() => setInspectProductId(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t('manufacturing.detail.prdAria', { name: inspectedProductDetail.product.name })}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg h-full bg-white border-l border-slate-200 shadow-2xl flex flex-col"
          >
            {/* Drawer Header */}
            <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3 bg-slate-50/70">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono font-semibold text-slate-700">
                    {inspectedProductDetail.product.sku || `PRD-${inspectedProductDetail.product.id}`}
                  </span>
                  <span
                    style={{
                      backgroundColor: `${accentColor}1A`,
                      borderColor: `${accentColor}55`,
                      color: accentColor,
                    }}
                    className="px-2 py-0.5 rounded border font-semibold"
                  >
                    {inspectedProductDetail.product.category === 'finished_good'
                      ? t('manufacturing.detail.prdCatFg')
                      : inspectedProductDetail.product.category === 'raw_material'
                        ? t('manufacturing.detail.prdCatRaw')
                        : inspectedProductDetail.product.category === 'packaging'
                          ? t('manufacturing.detail.prdCatPkg')
                          : inspectedProductDetail.product.category}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600 font-medium">
                    {t('manufacturing.detail.prdMoContext', { num: selectedMo.moNumber })}
                  </span>
                </div>
                <h3 className="text-base font-bold text-slate-900 leading-snug break-words">
                  {inspectedProductDetail.product.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setInspectProductId(null)}
                title={t('manufacturing.detail.prdCloseTitle')}
                aria-label={t('manufacturing.detail.prdCloseTitle')}
                className="p-1.5 rounded-md border border-slate-200 bg-white text-slate-500 hover:text-slate-900 hover:bg-slate-50 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Drawer Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
              {/* General Info Grid */}
              <div className="border border-slate-200 rounded-lg p-4 space-y-2.5 bg-white">
                <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500 flex items-center gap-1.5">
                  <Package className="w-3.5 h-3.5" />
                  <span>{t('manufacturing.detail.prdGeneralTitle')}</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2">
                  <div className="border-b border-slate-100 pb-1.5">
                    <div className="text-[11px] text-slate-500">{t('manufacturing.detail.prdSkuLabel')}</div>
                    <div className="font-mono font-semibold text-slate-900">
                      {inspectedProductDetail.product.sku || '—'}
                    </div>
                  </div>
                  <div className="border-b border-slate-100 pb-1.5">
                    <div className="text-[11px] text-slate-500">{t('manufacturing.detail.prdUomLabel')}</div>
                    <div className="font-semibold text-slate-900">
                      {inspectedProductDetail.product.uom || '—'}
                    </div>
                  </div>
                  <div className="border-b border-slate-100 pb-1.5">
                    <div className="text-[11px] text-slate-500">{t('manufacturing.detail.prdTypeLabel')}</div>
                    <div className="font-medium text-slate-900">
                      {inspectedProductDetail.product.productType === 'service'
                        ? t('manufacturing.detail.prdTypeService')
                        : inspectedProductDetail.product.productType === 'combo'
                          ? t('manufacturing.detail.prdTypeCombo')
                          : t('manufacturing.detail.prdTypeGoods')}
                    </div>
                  </div>
                  <div className="border-b border-slate-100 pb-1.5">
                    <div className="text-[11px] text-slate-500">{t('manufacturing.detail.prdOwnershipLabel')}</div>
                    <div className="font-medium text-slate-900">
                      {inspectedProductDetail.product.ownership === 'client_consigned'
                        ? t('manufacturing.detail.prdOwnClient')
                        : inspectedProductDetail.product.ownership === 'trading_owned'
                          ? t('manufacturing.detail.prdOwnTrading')
                          : t('manufacturing.detail.prdOwnFactory')}
                    </div>
                  </div>
                  {inspectedProductDetail.product.barcode && (
                    <div className="border-b border-slate-100 pb-1.5">
                      <div className="text-[11px] text-slate-500">{t('manufacturing.detail.prdBarcode')}</div>
                      <div className="font-mono text-slate-900">
                        {inspectedProductDetail.product.barcode}
                      </div>
                    </div>
                  )}
                  <div className="border-b border-slate-100 pb-1.5">
                    <div className="text-[11px] text-slate-500">{t('manufacturing.detail.prdLotTracking')}</div>
                    <div className="font-medium text-slate-900">
                      {inspectedProductDetail.product.requiresLot
                        ? t('manufacturing.detail.prdLotRequired')
                        : t('manufacturing.detail.prdLotStandard')}
                    </div>
                  </div>
                </div>
              </div>

              {/* Active MO Context Summary (if component or FG) */}
              {inspectedProductDetail.moMove && (
                <div className="border border-slate-200 rounded-lg p-4 bg-slate-50/70 space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
                    {t('manufacturing.detail.prdUsageIn', { num: selectedMo.moNumber })}
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="bg-white border border-slate-200 rounded p-2.5">
                      <div className="text-[10px] text-slate-500">{t('manufacturing.detail.prdUsedNeeded')}</div>
                      <div className="font-mono font-bold text-slate-900 mt-0.5">
                        {formatQty(inspectedProductDetail.moMove.qtyRequired)}{' '}
                        {inspectedProductDetail.product.uom}
                      </div>
                    </div>
                    <div className="bg-white border border-slate-200 rounded p-2.5">
                      <div className="text-[10px] text-slate-500">{t('manufacturing.detail.prdUsedReserved')}</div>
                      <div className="font-mono font-bold text-slate-900 mt-0.5">
                        {formatQty(
                          inspectedProductDetail.moMove.qtyReserved ??
                            inspectedProductDetail.moMove.qtyAvailable
                        )}{' '}
                        {inspectedProductDetail.product.uom}
                      </div>
                    </div>
                    <div className="bg-white border border-slate-200 rounded p-2.5">
                      <div className="text-[10px] text-slate-500">{t('manufacturing.detail.prdUsedConsumed')}</div>
                      <div className="font-mono font-bold text-emerald-700 mt-0.5">
                        {formatQty(
                          consumedByMoveId[inspectedProductDetail.moMove.id] ??
                            inspectedProductDetail.moMove.qtyConsumed ??
                            0
                        )}{' '}
                        {inspectedProductDetail.product.uom}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Stock Availability Summary */}
              <div className="border border-slate-200 rounded-lg p-4 space-y-3 bg-white">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500 flex items-center gap-1.5">
                    <Box className="w-3.5 h-3.5" />
                    <span>{t('manufacturing.detail.prdStockAvailTitle')}</span>
                  </div>
                  <span className="text-[11px] text-slate-500 font-mono">
                    {t('manufacturing.detail.prdMinStock', {
                      qty: formatQty(inspectedProductDetail.product.minStock || 0),
                      uom: inspectedProductDetail.product.uom,
                    })}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="p-2.5 rounded border border-slate-200 bg-slate-50/70">
                    <div className="text-[10px] text-slate-500">{t('manufacturing.detail.prdOnHand')}</div>
                    <div className="font-mono font-bold text-slate-900 mt-0.5">
                      {formatQty(inspectedProductDetail.totalOnHand)}{' '}
                      {inspectedProductDetail.product.uom}
                    </div>
                  </div>
                  <div className="p-2.5 rounded border border-slate-200 bg-slate-50/70">
                    <div className="text-[10px] text-slate-500">{t('manufacturing.detail.prdReserved')}</div>
                    <div className="font-mono font-bold text-amber-700 mt-0.5">
                      {formatQty(inspectedProductDetail.totalReserved)}{' '}
                      {inspectedProductDetail.product.uom}
                    </div>
                  </div>
                  <div className="p-2.5 rounded border border-emerald-200 bg-emerald-50/60">
                    <div className="text-[10px] text-emerald-700">{t('manufacturing.detail.prdAvailable')}</div>
                    <div className="font-mono font-bold text-emerald-800 mt-0.5">
                      {formatQty(inspectedProductDetail.totalAvailable)}{' '}
                      {inspectedProductDetail.product.uom}
                    </div>
                  </div>
                </div>

                {inspectedProductDetail.lots.length > 0 ? (
                  <div className="border border-slate-200 rounded overflow-hidden">
                    <table className="w-full text-left border-collapse text-[11px]">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                          <th className="py-1.5 px-2.5">{t('manufacturing.detail.prdColLot')}</th>
                          <th className="py-1.5 px-2.5">{t('manufacturing.detail.prdColLoc')}</th>
                          <th className="py-1.5 px-2.5 text-right">{t('manufacturing.detail.prdColOnHand')}</th>
                          <th className="py-1.5 px-2.5 text-right">{t('manufacturing.detail.prdColReserved')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {inspectedProductDetail.lots.slice(0, 6).map((lot) => (
                          <tr key={lot.id}>
                            <td className="py-1.5 px-2.5 font-mono font-medium text-slate-900">
                              {lot.lotNumber}
                            </td>
                            <td className="py-1.5 px-2.5 font-mono text-slate-600">
                              {lot.warehouseLocation}
                            </td>
                            <td className="py-1.5 px-2.5 text-right font-mono tabular-nums text-slate-900">
                              {formatQty(lot.qtyOnHand)}
                            </td>
                            <td className="py-1.5 px-2.5 text-right font-mono tabular-nums text-slate-600">
                              {formatQty(lot.qtyReserved)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="text-[11px] text-slate-500 italic">
                    {t('manufacturing.detail.prdNoActiveLots')}
                  </div>
                )}
              </div>

              {/* BoM Summary (if available) */}
              {(inspectedProductDetail.ownBoms.length > 0 ||
                inspectedProductDetail.usedInBoms.length > 0) && (
                <div className="border border-slate-200 rounded-lg p-4 space-y-2.5 bg-white">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500 flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5" />
                    <span>
                      {inspectedProductDetail.ownBoms.length > 0
                        ? t('manufacturing.detail.prdOwnBomsTitle', { n: inspectedProductDetail.ownBoms.length })
                        : t('manufacturing.detail.prdUsedInBomsTitle', { n: inspectedProductDetail.usedInBoms.length })}
                    </span>
                  </div>

                  {inspectedProductDetail.ownBoms.length > 0 && (
                    <div className="space-y-2">
                      {inspectedProductDetail.ownBoms.map((b) => {
                        const lineCount = (data.bomLines || []).filter(
                          (bl) => bl.bomId === b.id
                        ).length;
                        const isActiveMoBom = b.id === selectedMo.bomId;
                        return (
                          <div
                            key={b.id}
                            className={`p-2.5 rounded border flex items-center justify-between gap-2 ${
                              isActiveMoBom
                                ? 'border-emerald-300 bg-emerald-50/50'
                                : 'border-slate-200 bg-slate-50/50'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="font-mono font-semibold text-slate-900">
                                {b.code} · {b.version || 'v1.0'}
                                {isActiveMoBom && (
                                  <span className="ml-2 px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-sans">
                                    {t('manufacturing.detail.prdUsedByMo')}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-600 mt-0.5">
                                {t('manufacturing.detail.prdBomMeta', {
                                  size: formatQty(b.batchSize),
                                  uom: inspectedProductDetail.product.uom,
                                  dosage: b.dosageForm,
                                  lines: lineCount,
                                })}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {inspectedProductDetail.usedInBoms.length > 0 && (
                    <div className="space-y-1.5">
                      {inspectedProductDetail.usedInBoms.slice(0, 6).map(({ bom: parentBom, qtyPerBatch }) => {
                        const parentProd = productMap.get(parentBom.productId);
                        return (
                          <div
                            key={parentBom.id}
                            className="p-2 rounded border border-slate-200 bg-slate-50/60 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0 truncate">
                              <span className="font-mono font-semibold text-slate-800">
                                [{parentBom.code}]
                              </span>{' '}
                              <span className="text-slate-700">
                                {parentProd?.name || t('manufacturing.detail.bomFallback', { id: parentBom.id })}
                              </span>
                            </div>
                            <span className="font-mono text-[11px] font-semibold text-slate-900 shrink-0">
                              {t('manufacturing.detail.prdPerBatch', {
                                qty: formatQty(qtyPerBatch),
                                uom: inspectedProductDetail.product.uom,
                              })}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Drawer Footer */}
            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-500">
                {t('manufacturing.detail.prdFooterHint', { num: selectedMo.moNumber })}
              </span>
              <button
                type="button"
                onClick={() => setInspectProductId(null)}
                style={{ backgroundColor: accentColor }}
                className="px-4 py-1.5 rounded-md text-xs font-semibold text-white hover:opacity-95 transition-opacity shrink-0"
              >
                {t('common.close')}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Explicit Shortage Confirmation Modal when Leader/PPIC Validates MO Done */}
      {shortageConfirmOpen && pendingValidatePayload && onValidateMoCompletion && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t('manufacturing.detail.shAria')}
            className="w-full max-w-xl bg-white border border-slate-200 rounded-lg shadow-2xl overflow-hidden text-xs"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 bg-amber-50 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-amber-900">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>{t('manufacturing.detail.shTitle')}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShortageConfirmOpen(false);
                  setPendingValidatePayload(null);
                }}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <p className="text-slate-700 leading-relaxed">
                {t('manufacturing.detail.shBodyPrefix')}
                <strong>{t('manufacturing.detail.shBodyCount', { n: shortageOrUnpickedMoves.length })}</strong>
                {t('manufacturing.detail.shBodyMid')}
                <span className="font-mono font-semibold">{selectedMo.moNumber}</span>
                {t('manufacturing.detail.shBodySuffix')}
              </p>
              <div className="max-h-48 overflow-y-auto border border-slate-200 rounded overflow-hidden">
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <th className="py-1.5 px-2.5">{t('manufacturing.detail.shColComp')}</th>
                      <th className="py-1.5 px-2.5 text-right">{t('manufacturing.detail.shColTarget')}</th>
                      <th className="py-1.5 px-2.5 text-right">{t('manufacturing.detail.shColPicked')}</th>
                      <th className="py-1.5 px-2.5 text-right">{t('manufacturing.detail.shColDiff')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {shortageOrUnpickedMoves.map((item) => (
                      <tr key={item.moveId}>
                        <td className="py-1.5 px-2.5 font-medium text-slate-900">
                          {item.componentName}
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-mono tabular-nums">
                          {formatQty(item.qtyRequired)} {item.uom}
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-mono tabular-nums">
                          {formatQty(item.qtyPicked)} {item.uom}
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-mono tabular-nums font-bold text-rose-700">
                          {formatQty(item.shortageQty)} {item.uom}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="p-3 rounded border border-teal-200 bg-teal-50 text-teal-900 text-[11px] leading-relaxed">
                {t('manufacturing.detail.shInfoIntro')}
                <ul className="list-disc pl-4 mt-1 space-y-0.5">
                  <li>{t('manufacturing.detail.shInfoBullet1')}</li>
                  <li>
                    {t('manufacturing.detail.shInfoBullet2Pre')}
                    <span className="font-mono font-semibold">WH-SHI/FG-Production</span>
                    {t('manufacturing.detail.shInfoBullet2Owner')}
                    <strong>{ownerCo?.shortName || 'Trading'}</strong>
                    {t('manufacturing.detail.shInfoBullet2Mid')}
                    <span className="font-mono">WH-SHI/FG</span>.
                  </li>
                </ul>
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShortageConfirmOpen(false);
                  setPendingValidatePayload(null);
                }}
                className="px-3.5 py-1.5 rounded border border-slate-300 bg-white text-slate-700 font-medium"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                disabled={busyId === `validate-mo-${selectedMo.id}`}
                onClick={async () => {
                  const payloadToSend = pendingValidatePayload;
                  setShortageConfirmOpen(false);
                  setPendingValidatePayload(null);
                  await submitValidationWithShortageCheck({
                    ...payloadToSend,
                    confirmShortage: true,
                  });
                }}
                style={{ backgroundColor: accentColor }}
                className="px-4 py-1.5 rounded text-white font-semibold hover:opacity-95 disabled:opacity-60 inline-flex items-center gap-1.5"
              >
                {busyId === `validate-mo-${selectedMo.id}` && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                )}
                <span>{t('manufacturing.detail.shConfirmBtn')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Partial Production Backorder Confirmation Dialog (Odoo-style) */}
      {backorderDialogOpen && pendingBackorderPayload && onValidateMoCompletion && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t('manufacturing.detail.boDlgAria')}
            className="w-full max-w-lg bg-white border border-slate-200 rounded-lg shadow-2xl overflow-hidden text-xs"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-slate-900">
                <Box className="w-4 h-4 text-[#017E84] shrink-0" />
                <span>{t('manufacturing.detail.boDlgTitle')}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setBackorderDialogOpen(false);
                  setPendingBackorderPayload(null);
                }}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3">
              <p className="text-slate-700 leading-relaxed">
                {t('manufacturing.detail.boDlgDescPre')}
                <span className="font-mono font-semibold text-slate-900">
                  {selectedMo.moNumber}
                </span>
                {t('manufacturing.detail.boDlgDescPost')}
              </p>

              <div className="grid grid-cols-3 gap-2 p-3 rounded-md border border-slate-200 bg-slate-50">
                <div>
                  <div className="text-[11px] text-slate-500">{t('manufacturing.detail.boDlgTarget')}</div>
                  <div className="font-mono font-bold text-slate-900 tabular-nums mt-0.5">
                    {formatQty(pendingBackorderPayload.targetQty)} {prod?.uom || ''}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">{t('manufacturing.detail.boDlgActual')}</div>
                  <div className="font-mono font-bold text-emerald-700 tabular-nums mt-0.5">
                    {formatQty(pendingBackorderPayload.actualQty)} {prod?.uom || ''}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">{t('manufacturing.detail.boDlgRemaining')}</div>
                  <div className="font-mono font-bold text-amber-700 tabular-nums mt-0.5">
                    {formatQty(pendingBackorderPayload.remainingQty)} {prod?.uom || ''}
                  </div>
                </div>
              </div>

              <div className="space-y-2 text-[11px] text-slate-600 leading-relaxed">
                <div className="p-2.5 rounded border border-slate-200 bg-white">
                  <span className="font-semibold text-slate-900">{t('manufacturing.detail.boDlgOptATitle')}</span>{' '}
                  {t('manufacturing.detail.boDlgOptABodyPre')}
                  <strong>{t('manufacturing.detail.pipeDone')}</strong>{' '}
                  <strong>
                    {formatQty(pendingBackorderPayload.actualQty)} {prod?.uom || ''}
                  </strong>
                  {t('manufacturing.detail.boDlgOptABodyMid')}
                  <strong>
                    {formatQty(pendingBackorderPayload.remainingQty)} {prod?.uom || ''}
                  </strong>
                  {t('manufacturing.detail.boDlgOptABodyPost', { num: selectedMo.moNumber })}
                </div>
                <div className="p-2.5 rounded border border-slate-200 bg-white">
                  <span className="font-semibold text-slate-900">
                    {t('manufacturing.detail.boDlgOptBTitle')}
                  </span>{' '}
                  {t('manufacturing.detail.boDlgOptBBodyPre')}
                  <strong>
                    {formatQty(pendingBackorderPayload.actualQty)} {prod?.uom || ''}
                  </strong>
                  {t('manufacturing.detail.boDlgOptBBodyPost')}
                </div>
              </div>

              {pendingBackorderPayload.actualQty <= 0 && (
                <div className="p-2.5 rounded border border-rose-200 bg-rose-50 text-rose-700 text-[11px]">
                  {t('manufacturing.detail.boDlgZeroWarn')}
                </div>
              )}

              <div className="p-3 rounded border border-slate-200 bg-slate-50 space-y-1.5">
                <label className="block text-[11px] font-semibold text-slate-700">
                  {t('manufacturing.detail.boDlgLotLabel')}
                </label>
                <input
                  type="text"
                  value={backorderLotInput}
                  onChange={(e) => setBackorderLotInput(e.target.value)}
                  placeholder={t('manufacturing.detail.boDlgLotPlaceholder')}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-300 bg-white font-mono text-xs text-slate-900 uppercase"
                />
                <div className="text-[10px] text-slate-500">
                  {t('manufacturing.detail.boDlgSeqHint', { seq: Number(selectedMo.splitSequence || 1) + 1 })}
                </div>
              </div>
            </div>

            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setBackorderDialogOpen(false);
                  setPendingBackorderPayload(null);
                }}
                className="px-3 py-1.5 rounded border border-slate-300 bg-white text-slate-700 font-medium hover:bg-slate-50"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                disabled={busyId === `validate-mo-${selectedMo.id}`}
                onClick={async () => {
                  const { actualQty: _a, targetQty: _t, remainingQty: _r, ...basePayload } =
                    pendingBackorderPayload;
                  setBackorderDialogOpen(false);
                  setPendingBackorderPayload(null);
                  await submitValidationWithShortageCheck({
                    ...basePayload,
                    createBackorder: false,
                  });
                }}
                className="px-3.5 py-1.5 rounded border border-slate-300 bg-white text-slate-800 font-semibold hover:bg-slate-100 disabled:opacity-60"
              >
                {t('manufacturing.detail.boDlgCloseOnly')}
              </button>
              <button
                type="button"
                disabled={
                  busyId === `validate-mo-${selectedMo.id}` ||
                  pendingBackorderPayload.actualQty <= 0
                }
                onClick={async () => {
                  const { actualQty: _a, targetQty: _t, remainingQty: _r, ...basePayload } =
                    pendingBackorderPayload;
                  const lotTrimmed = backorderLotInput.trim();
                  setBackorderDialogOpen(false);
                  setPendingBackorderPayload(null);
                  await submitValidationWithShortageCheck({
                    ...basePayload,
                    createBackorder: true,
                    ...(lotTrimmed ? { backorderLotNumber: lotTrimmed } : {}),
                  });
                }}
                style={{ backgroundColor: accentColor }}
                className="px-4 py-1.5 rounded text-white font-semibold hover:opacity-95 disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                {busyId === `validate-mo-${selectedMo.id}` && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                )}
                <span>{t('manufacturing.detail.boDlgCreateBtn')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Ubah Qty Produksi Dialog (sebelum progress) */}
      {changeQtyModalOpen && onUpdateMoQtyToProduce && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t('manufacturing.detail.cqAria')}
            className="w-full max-w-md bg-white border border-slate-200 rounded-lg shadow-2xl overflow-hidden text-xs"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <div className="font-bold text-slate-900">
                {t('manufacturing.detail.cqTitle', { num: selectedMo.moNumber })}
              </div>
              <button
                type="button"
                onClick={() => setChangeQtyModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <p className="text-slate-600 leading-relaxed">
                {t('manufacturing.detail.cqDescPre')}
                <strong>mo_material_moves</strong>
                {t('manufacturing.detail.cqDescPost')}
              </p>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {t('manufacturing.detail.cqLabel', { uom: prod?.uom || 'Unit' })}
                </label>
                <input
                  type="number"
                  min={0.01}
                  step="any"
                  value={newQtyToProduceInput}
                  onKeyDown={handleNumericKeyDown}
                  onWheel={(e) => e.currentTarget.blur()}
                  onChange={(e) => setNewQtyToProduceInput(e.target.value)}
                  className="no-spinner w-full px-3 py-2 border border-slate-300 rounded font-mono text-sm text-slate-900"
                />
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setChangeQtyModalOpen(false)}
                className="px-3 py-1.5 rounded border border-slate-300 bg-white text-slate-700 font-medium"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                disabled={
                  busyId === `qty-mo-${selectedMo.id}` ||
                  !Number.isFinite(Number(newQtyToProduceInput)) ||
                  Number(newQtyToProduceInput) <= 0
                }
                onClick={async () => {
                  const val = Number(newQtyToProduceInput);
                  if (!Number.isFinite(val) || val <= 0) return;
                  setChangeQtyModalOpen(false);
                  await onUpdateMoQtyToProduce(selectedMo.id, val);
                }}
                style={{ backgroundColor: accentColor }}
                className="px-4 py-1.5 rounded text-white font-semibold hover:opacity-95 disabled:opacity-50"
              >
                {t('manufacturing.detail.cqSaveBtn')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pecah Produksi (Split MO) Dialog */}
      {splitModalOpen && onSplitMo && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t('manufacturing.detail.spAria')}
            className="w-full max-w-5xl bg-white border border-slate-200 rounded-lg shadow-2xl overflow-hidden text-xs flex flex-col max-h-[90vh]"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-slate-900">
                <Layers className="w-4 h-4" style={{ color: accentColor }} />
                <span>{t('manufacturing.detail.spTitle', { num: selectedMo.moNumber })}</span>
              </div>
              <button
                type="button"
                onClick={() => setSplitModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto flex-1">
              <div className="grid grid-cols-1 md:grid-cols-5 gap-3 bg-slate-50 border border-slate-200 rounded-md p-3">
                <div className="md:col-span-2">
                  <div className="text-[11px] font-semibold text-slate-500">{t('manufacturing.detail.spFgLabel')}</div>
                  <div className="font-semibold text-slate-900 truncate">
                    {prod ? `[${prod.sku}] ${prod.name}` : t('manufacturing.detail.prodFallback', { id: selectedMo.productId })}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-semibold text-slate-500">{t('manufacturing.detail.spQtyLabel')}</div>
                  <div className="font-mono font-bold text-slate-900">
                    {formatQty(splitTotalTarget)} {prod?.uom || 'Unit'}
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                    {t('manufacturing.detail.spMaxBatch')}
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={0.01}
                      step="any"
                      value={splitMaxBatchInput}
                      onKeyDown={handleNumericKeyDown}
                      onWheel={(e) => e.currentTarget.blur()}
                      onChange={(e) => {
                        setSplitMaxBatchInput(e.target.value);
                        setSplitError(null);
                      }}
                      className="no-spinner w-full px-2 py-1 border border-slate-300 rounded font-mono bg-white text-slate-900 text-right"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const val = Number(splitMaxBatchInput);
                        if (Number.isFinite(val) && val > 0) {
                          buildSplitRowsFromBatchSize(val);
                          setSplitError(null);
                        }
                      }}
                      className="px-2 py-1 rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 font-semibold whitespace-nowrap"
                    >
                      {t('manufacturing.detail.spDivideBtn')}
                    </button>
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-semibold text-slate-500">{t('manufacturing.detail.spCountLabel')}</div>
                  <div className="font-mono font-bold text-slate-900">
                    {t('manufacturing.detail.spCountParts', { n: splitCountComputed })}
                  </div>
                </div>
              </div>

              {splitLotRequired && (
                <div className="px-3 py-2 rounded border border-sky-200 bg-sky-50 text-sky-900 text-[11px]">
                  {t('manufacturing.detail.spConfirmedPre')}
                  <strong>{t('manufacturing.detail.metaLotNo')}</strong>
                  {t('manufacturing.detail.spConfirmedPost')}
                </div>
              )}

              <div className="border border-slate-200 rounded-md overflow-x-auto">
                <datalist id="mo-split-responsible-list">
                  {responsibleOptions.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
                <table className="w-full text-left border-collapse min-w-[780px]">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                      <th className="px-2.5 py-2 w-10">#</th>
                      <th className="px-2.5 py-2 w-28">
                        {t('manufacturing.detail.spColQty')} <span className="text-rose-600">*</span>
                      </th>
                      <th className="px-2.5 py-2 w-44">{t('manufacturing.detail.spColResp')}</th>
                      <th className="px-2.5 py-2 w-36">
                        {t('manufacturing.detail.spColSched')} <span className="text-rose-600">*</span>
                      </th>
                      <th className="px-2.5 py-2 w-44">
                        {t('manufacturing.detail.spColLot')} {splitLotRequired && <span className="text-rose-600">*</span>}
                      </th>
                      <th className="px-2.5 py-2 w-36">{t('manufacturing.detail.spColExp')}</th>
                      <th className="px-2.5 py-2 w-12 text-center">{t('manufacturing.detail.spColAction')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {splitRows.map((row, idx) => {
                      const rowExpSoon = isExpiryWithinSixMonths(row.expiryDate);
                      return (
                        <tr key={row.id} className="align-top bg-white hover:bg-slate-50/70">
                          <td className="px-2.5 py-2 font-mono text-slate-500">
                            {idx === 0 ? t('manufacturing.detail.spOriginTag', { idx: idx + 1 }) : idx + 1}
                          </td>
                          <td className="px-2.5 py-1.5">
                            <input
                              type="number"
                              min={0.01}
                              step="any"
                              value={row.qty}
                              onKeyDown={handleNumericKeyDown}
                              onWheel={(e) => e.currentTarget.blur()}
                              onChange={(e) => {
                                const val = e.target.value;
                                setSplitRows((prev) =>
                                  prev.map((r) => (r.id === row.id ? { ...r, qty: val } : r))
                                );
                                setSplitError(null);
                              }}
                              className="no-spinner w-full px-2 py-1 border border-slate-300 rounded font-mono text-right bg-white text-slate-900"
                            />
                          </td>
                          <td className="px-2.5 py-1.5">
                            <input
                              type="text"
                              list="mo-split-responsible-list"
                              value={row.responsibleName}
                              placeholder={t('manufacturing.detail.spRespPlaceholder')}
                              onChange={(e) => {
                                const val = e.target.value;
                                setSplitRows((prev) =>
                                  prev.map((r) =>
                                    r.id === row.id ? { ...r, responsibleName: val } : r
                                  )
                                );
                              }}
                              className="w-full px-2 py-1 border border-slate-300 rounded bg-white text-slate-900"
                            />
                          </td>
                          <td className="px-2.5 py-1.5">
                            <input
                              type="date"
                              value={row.scheduledDate}
                              onChange={(e) => {
                                const val = e.target.value;
                                setSplitRows((prev) =>
                                  prev.map((r) =>
                                    r.id === row.id ? { ...r, scheduledDate: val } : r
                                  )
                                );
                                setSplitError(null);
                              }}
                              className="w-full px-2 py-1 border border-slate-300 rounded font-mono bg-white text-slate-900"
                            />
                          </td>
                          <td className="px-2.5 py-1.5">
                            <input
                              type="text"
                              value={row.batchLotNumber}
                              placeholder={
                                splitLotRequired
                                  ? t('manufacturing.detail.spLotReqPlaceholder')
                                  : t('manufacturing.detail.spLotOptPlaceholder')
                              }
                              onChange={(e) => {
                                const val = e.target.value;
                                setSplitRows((prev) =>
                                  prev.map((r) =>
                                    r.id === row.id ? { ...r, batchLotNumber: val } : r
                                  )
                                );
                                setSplitError(null);
                              }}
                              onBlur={() =>
                                setSplitRows((prev) =>
                                  prev.map((r) =>
                                    r.id === row.id
                                      ? { ...r, batchLotNumber: normalizeClientLot(r.batchLotNumber) }
                                      : r
                                  )
                                )
                              }
                              className="w-full px-2 py-1 border border-slate-300 rounded font-mono uppercase bg-white text-slate-900"
                            />
                          </td>
                          <td className="px-2.5 py-1.5">
                            <input
                              type="date"
                              value={row.expiryDate}
                              onChange={(e) => {
                                const val = e.target.value;
                                setSplitRows((prev) =>
                                  prev.map((r) =>
                                    r.id === row.id ? { ...r, expiryDate: val } : r
                                  )
                                );
                                setSplitError(null);
                              }}
                              className="w-full px-2 py-1 border border-slate-300 rounded font-mono bg-white text-slate-900"
                            />
                            {rowExpSoon && (
                              <div className="mt-1 text-[10px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-1.5 py-0.5">
                                {t('manufacturing.detail.warnExpUnder6mShort')}
                              </div>
                            )}
                          </td>
                          <td className="px-2.5 py-1.5 text-center">
                            <button
                              type="button"
                              disabled={splitRows.length <= 1}
                              onClick={() => {
                                setSplitRows((prev) => prev.filter((r) => r.id !== row.id));
                                setSplitError(null);
                              }}
                              className="p-1 rounded text-rose-600 hover:bg-rose-50 disabled:opacity-30"
                              title={t('manufacturing.detail.spDeleteRowTitle')}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    const remaining = Math.max(0, Number(splitDiff.toFixed(2)));
                    setSplitRows((prev) => [
                      ...prev,
                      {
                        id: `sp-${Date.now()}-${prev.length}`,
                        qty: String(remaining > 0 ? remaining : 0),
                        responsibleName:
                          selectedMo.responsibleName ||
                          data.user?.displayName ||
                          data.user?.email ||
                          '',
                        scheduledDate: selectedMo.scheduledDate || todayIso || '',
                        batchLotNumber: '',
                        expiryDate: '',
                      },
                    ]);
                    setSplitError(null);
                  }}
                  className="px-3 py-1.5 rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 font-semibold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t('manufacturing.detail.spAddRow')}</span>
                </button>

                <div className="flex flex-wrap items-center gap-3 font-mono text-[11px]">
                  <span className="text-slate-600">
                    {t('manufacturing.detail.spTotalRow')} <strong className="text-slate-900">{splitRowsSum.toFixed(2)}</strong>
                  </span>
                  <span className="text-slate-600">
                    {t('manufacturing.detail.spTargetMo')} <strong className="text-slate-900">{splitTotalTarget.toFixed(2)}</strong>
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded border font-semibold ${
                      Math.abs(splitDiff) <= 0.001
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : 'bg-rose-50 border-rose-200 text-rose-700'
                    }`}
                  >
                    {t('manufacturing.detail.spDiffLabel', { diff: splitDiff.toFixed(2) })}
                  </span>
                </div>
              </div>

              {splitError && (
                <div className="px-3 py-2 rounded border border-rose-200 bg-rose-50 text-rose-700 text-[11px]">
                  {splitError}
                </div>
              )}
            </div>

            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSplitModalOpen(false)}
                className="px-3 py-1.5 rounded border border-slate-300 bg-white text-slate-700 font-medium"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                disabled={!splitCanSubmit}
                onClick={async () => {
                  setSplitError(null);
                  const cleanedLines = splitRows.map((r) => ({
                    qty: Number(r.qty),
                    responsibleName: r.responsibleName.trim() || null,
                    scheduledDate: r.scheduledDate.trim(),
                    batchLotNumber: normalizeClientLot(r.batchLotNumber),
                    expiryDate: r.expiryDate.trim() || null,
                  }));
                  for (let i = 0; i < cleanedLines.length; i += 1) {
                    const line = cleanedLines[i];
                    if (!Number.isFinite(line.qty) || line.qty <= 0) {
                      setSplitError(t('manufacturing.detail.spErrQtyPos', { row: i + 1 }));
                      return;
                    }
                    if (!/^\d{4}-\d{2}-\d{2}$/.test(line.scheduledDate)) {
                      setSplitError(t('manufacturing.detail.spErrSchedFmt', { row: i + 1 }));
                      return;
                    }
                    if (splitLotRequired && !line.batchLotNumber) {
                      setSplitError(t('manufacturing.detail.spErrLotReq', { row: i + 1 }));
                      return;
                    }
                    if (line.expiryDate && line.expiryDate <= line.scheduledDate) {
                      setSplitError(
                        t('manufacturing.detail.spErrExpAfterSched', {
                          row: i + 1,
                          exp: line.expiryDate,
                          sched: line.scheduledDate,
                        })
                      );
                      return;
                    }
                  }
                  if (Math.abs(splitDiff) > 0.001) {
                    setSplitError(
                      t('manufacturing.detail.spErrTotalMismatch', {
                        sum: splitRowsSum.toFixed(2),
                        target: splitTotalTarget.toFixed(2),
                        diff: splitDiff.toFixed(2),
                      })
                    );
                    return;
                  }
                  try {
                    await onSplitMo(selectedMo.id, {
                      maxBatchSize:
                        Number.isFinite(splitMaxBatchNum) && splitMaxBatchNum > 0
                          ? splitMaxBatchNum
                          : undefined,
                      lines: cleanedLines,
                    });
                    setSplitModalOpen(false);
                  } catch (err) {
                    setSplitError(
                      translateApiError(err, t, t('manufacturing.detail.spErrFailed'))
                    );
                  }
                }}
                style={{ backgroundColor: accentColor }}
                className="px-4 py-1.5 rounded text-white font-semibold hover:opacity-95 disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                {busyId === `split-mo-${selectedMo.id}` && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                )}
                <span>{t('manufacturing.detail.spSubmitBtn')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BoM Consumption Variance Dialog (warning / strict) */}
      {consumptionWarnOpen && pendingConsumptionPayload && onValidateMoCompletion && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t('manufacturing.detail.cvAria')}
            className="w-full max-w-2xl bg-white border border-slate-200 rounded-lg shadow-2xl overflow-hidden text-xs"
          >
            <div
              className={`px-5 py-3.5 border-b flex items-center justify-between ${
                consumptionWarnBlocked
                  ? 'bg-rose-50 border-rose-200 text-rose-900'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              <div className="flex items-center gap-2 font-bold">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  {consumptionWarnBlocked
                    ? t('manufacturing.detail.cvTitleStrict')
                    : t('manufacturing.detail.cvTitleWarn', { mode: bomConsumptionMode })}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setConsumptionWarnOpen(false);
                  setPendingConsumptionPayload(null);
                }}
                className="p-1 opacity-70 hover:opacity-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <p className="text-slate-700 leading-relaxed">
                {consumptionWarnBlocked
                  ? t('manufacturing.detail.cvDescStrict')
                  : t('manufacturing.detail.cvDescWarn')}
              </p>
              <div className="border border-slate-200 rounded overflow-hidden">
                <table className="w-full text-left text-[11px] border-collapse">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2 px-3">{t('manufacturing.detail.cvColComp')}</th>
                      <th className="py-2 px-3 text-right">{t('manufacturing.detail.cvColTarget')}</th>
                      <th className="py-2 px-3 text-right">{t('manufacturing.detail.cvColAllow')}</th>
                      <th className="py-2 px-3 text-right">{t('manufacturing.detail.cvColMax')}</th>
                      <th className="py-2 px-3 text-right">{t('manufacturing.detail.cvColActual')}</th>
                      <th className="py-2 px-3 text-right">{t('manufacturing.detail.cvColDiff')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {consumptionVarianceList.map((row) => (
                      <tr key={row.moveId}>
                        <td className="py-2 px-3 font-medium text-slate-900">{row.componentName}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">
                          {formatQty(row.qtyRequired)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-amber-700">
                          {row.allowancePct.toFixed(2)}%
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">
                          {formatQty(row.maxAllowed)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-slate-900">
                          {formatQty(row.qtyConsumed)}
                        </td>
                        <td
                          className={`py-2 px-3 text-right font-mono tabular-nums font-bold ${
                            row.varianceQty > 0 ? 'text-rose-700' : 'text-amber-700'
                          }`}
                        >
                          {row.varianceQty > 0 ? '+' : ''}
                          {formatQty(row.varianceQty)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setConsumptionWarnOpen(false);
                  setPendingConsumptionPayload(null);
                }}
                className="px-3.5 py-1.5 rounded border border-slate-300 bg-white text-slate-700 font-medium"
              >
                {consumptionWarnBlocked ? t('common.close') : t('common.cancel')}
              </button>
              {!consumptionWarnBlocked && (
                <button
                  type="button"
                  disabled={busyId === `validate-mo-${selectedMo.id}`}
                  onClick={async () => {
                    const payloadToSend = pendingConsumptionPayload;
                    setConsumptionWarnOpen(false);
                    setPendingConsumptionPayload(null);
                    await onValidateMoCompletion(selectedMo.id, {
                      ...payloadToSend,
                      confirmConsumptionVariance: true,
                    });
                    setManualConsumedIds({});
                    setConsumptionDirty(false);
                  }}
                  style={{ backgroundColor: accentColor }}
                  className="px-4 py-1.5 rounded text-white font-semibold hover:opacity-95 disabled:opacity-60"
                >
                  {t('manufacturing.detail.cvConfirmBtn')}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
