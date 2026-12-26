import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Ban,
  BarChart3,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Columns3,
  Copy,
  Download,
  ExternalLink,
  Factory,
  FileText,
  LayoutGrid,
  List,
  Loader2,
  Lock,
  Mail,
  MessageCircle,
  MoreVertical,
  Plus,
  Printer,
  Receipt,
  Send,
  SlidersHorizontal,
  Star,
  Table2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  ErpWorkspace,
  PoMessage,
  PreferenceLanguage,
  PurchaseOrder,
  PurchaseOrderLine,
  SalesOrder,
} from '../../types/erp';
import {
  CMR_STATE_LABEL,
  formatDate,
  formatGroupDayLabel,
  formatGroupMonthLabel,
  formatIDR,
  formatQty,
  getStateLabel,
  PO_STATE_LABEL,
  PR_STATUS_LABEL,
  VENDOR_RETURN_STATUS_LABEL,
} from '../../lib/format';
import {
  getDefaultDocumentLanguage,
  savePartnerDocumentLanguage,
} from '../../lib/documentLanguage';
import { SkeletonCards, SkeletonTable } from '../ui/Skeleton';
import { useI18n } from '../../lib/i18n';
import { translateApiError } from '../../lib/apiErrors';
import { UI_CONTRAST } from '../../lib/uiContrastTokens';
import { buildCsvBlob, triggerBlobDownload } from '../../lib/spreadsheetExport';
import { OdooAppKey } from './OdooAppSwitcher';
import {
  OdooPurchaseFormSheet,
  PurchaseOrderLinePayload,
  PurchaseOrderPayload,
} from './OdooPurchaseFormSheet';
import type { CreatePoMessagePayload } from './OdooPurchaseChatter';
import { OdooExportDialog, ExportDialogField } from './OdooExportDialog';
import { SELECTED_ROW_CLASS, SELECTED_STICKY_CELL_CLASS } from './OdooSelectionBar';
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
import { useRowSelection } from '../../lib/useRowSelection';
import { OdooProductFormSheet, ProductFormPayload } from './OdooProductFormSheet';
import { CustomFilterRule, OdooSearchBar } from './OdooSearchBar';

export type PurchaseSubMenu =
  | 'rfq'
  | 'po'
  | 'vendors'
  | 'cmr'
  | 'pr_shortage'
  | 'vendor_returns'
  | 'products'
  | 'reporting'
  | 'config_settings'
  | 'config_pricelists'
  | 'config_categories';

interface OdooPurchaseViewProps {
  data: ErpWorkspace;
  subMenu: PurchaseSubMenu;
  busyId: string | null;
  isLoading?: boolean;
  jumpPoId?: number | null;
  onConsumeJumpPoId?: () => void;
  onChangeSubMenu: (sub: PurchaseSubMenu) => void;
  onCreatePo: (payload: PurchaseOrderPayload) => Promise<number | void>;
  onUpdatePo: (poId: number, payload: PurchaseOrderPayload) => Promise<void>;
  onUpdatePoState: (poId: number, state: string) => Promise<void>;
  onTogglePoPriority?: (poId: number, priority: boolean) => Promise<void>;
  onReceivePo: (poId: number) => Promise<void>;
  onCreateShiSoFromPo?: (poId: number) => Promise<number | void>;
  onConvertPrsToPo?: (payload: {
    prIds: number[];
    supplierId: number;
    buyerCompanyId?: number | null;
    expectedDate?: string;
    deliveryLocationCode?: string;
    shippingAddress?: string;
    notes?: string | null;
    state?: 'rfq' | 'sent' | 'ordered';
  }) => Promise<number | void>;
  onCreateVendorBillFromPo?: (poId: number, state?: 'draft' | 'posted') => Promise<number | void>;
  onOpenVendorBills?: () => void;
  onOpenSalesOrder?: (soId: number) => void;
  onOpenReceipts?: (poNumber: string, backorderOnly?: boolean) => boolean | void;
  onLoadPoMessages?: (poId: number) => Promise<PoMessage[]>;
  onCreatePoMessage?: (poId: number, payload: CreatePoMessagePayload) => Promise<PoMessage | null>;
  onTogglePoActivity?: (
    poId: number,
    messageId: number,
    done: boolean
  ) => Promise<PoMessage | null>;
  onBulkCreateVendorBills?: (
    poIds: number[],
    state?: 'draft' | 'posted'
  ) => Promise<{
    createdCount: number;
    failedCount: number;
    results: Array<{
      poId: number;
      poNumber: string;
      ok: boolean;
      invoiceId?: number;
      invoiceNumber?: string;
      message: string;
    }>;
  }>;
  onBulkDeletePos?: (poIds: number[]) => Promise<{
    deletedIds: number[];
    deletedCount: number;
    failedCount: number;
    results: Array<{
      poId: number;
      poNumber: string;
      ok: boolean;
      message: string;
    }>;
  }>;
  onBulkPrintPosPdf?: (
    poIds: number[],
    variant: 'purchase_order' | 'rfq',
    docLang?: PreferenceLanguage
  ) => Promise<void>;
  onOpenReceiveCmr: (receiptId: number) => void;
  onApprovePr?: (prId: number, notes?: string) => Promise<void>;
  onRejectPr?: (prId: number, notes?: string) => Promise<void>;
  onOpenManufacturingOrder?: (moId: number) => void;
  filterMoId?: number | null;
  onClearFilterMoId?: () => void;
  onCreateProduct: (payload: ProductFormPayload) => Promise<number | void>;
  onUpdateProduct: (productId: number, payload: ProductFormPayload) => Promise<void>;
  onUpdateVendorReturnStage?: (
    returnId: number,
    payload: {
      status: 'contacted' | 'waiting_pickup' | 'cancelled';
      vendorContactNotes?: string;
      pickupScheduledDate?: string | null;
    }
  ) => Promise<void>;
  onOpenNewPartner: () => void;
  onJumpToApp: (app: OdooAppKey) => void;
}

const PO_COLUMNS = [
  { key: 'rfq' },
  { key: 'sent' },
  { key: 'ordered' },
  { key: 'received' },
] as const;

type PoColKey =
  | 'priority'
  | 'reference'
  | 'vendor'
  | 'company'
  | 'buyer'
  | 'rfqDate'
  | 'deadline'
  | 'activity'
  | 'sourceDoc'
  | 'total'
  | 'status'
  | 'vendorRef'
  | 'untaxed'
  | 'hasBackorder'
  | 'billingStatus';

const PO_COL_STORAGE_KEY = 'shi_purchase_orders_cols_v2';
const PO_PAGE_SIZE = 80;

const DEFAULT_PO_COLS: Record<PoColKey, boolean> = {
  priority: true,
  reference: true,
  vendor: true,
  company: false,
  buyer: true,
  rfqDate: true,
  deadline: true,
  activity: true,
  sourceDoc: true,
  total: true,
  status: true,
  vendorRef: false,
  untaxed: false,
  hasBackorder: false,
  billingStatus: false,
};

const PO_COL_OPTIONS: Array<{ key: PoColKey; labelKey: string; optional?: boolean }> = [
  { key: 'priority', labelKey: 'purchase.view.colPriority' },
  { key: 'reference', labelKey: 'purchase.view.colReference' },
  { key: 'vendor', labelKey: 'purchase.view.colVendor' },
  { key: 'company', labelKey: 'purchase.view.colCompany' },
  { key: 'buyer', labelKey: 'purchase.view.colBuyer' },
  { key: 'rfqDate', labelKey: 'purchase.view.colRfqDate' },
  { key: 'deadline', labelKey: 'purchase.view.colDeadline' },
  { key: 'activity', labelKey: 'purchase.view.colActivity' },
  { key: 'sourceDoc', labelKey: 'purchase.view.colSourceDoc' },
  { key: 'total', labelKey: 'common.total' },
  { key: 'status', labelKey: 'common.status' },
  { key: 'vendorRef', labelKey: 'purchase.view.colVendorRef', optional: true },
  { key: 'untaxed', labelKey: 'purchase.view.colUntaxed', optional: true },
  { key: 'hasBackorder', labelKey: 'purchase.view.colHasBackorder', optional: true },
  { key: 'billingStatus', labelKey: 'purchase.view.colBillingStatus', optional: true },
];

function loadSavedPoCols(): Record<PoColKey, boolean> {
  try {
    const raw = window.localStorage.getItem(PO_COL_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PO_COLS };
    const parsed = JSON.parse(raw) as Partial<Record<PoColKey, unknown>>;
    const next: Record<PoColKey, boolean> = { ...DEFAULT_PO_COLS };
    for (const opt of PO_COL_OPTIONS) {
      if (typeof parsed[opt.key] === 'boolean') {
        next[opt.key] = parsed[opt.key] as boolean;
      }
    }
    return next;
  } catch {
    return { ...DEFAULT_PO_COLS };
  }
}

export function OdooPurchaseView({
  data,
  subMenu,
  busyId,
  isLoading = false,
  jumpPoId,
  onConsumeJumpPoId,
  onChangeSubMenu,
  onCreatePo,
  onUpdatePo,
  onUpdatePoState,
  onTogglePoPriority,
  onReceivePo,
  onCreateShiSoFromPo,
  onConvertPrsToPo,
  onCreateVendorBillFromPo,
  onOpenVendorBills,
  onOpenSalesOrder,
  onOpenReceipts,
  onLoadPoMessages,
  onCreatePoMessage,
  onTogglePoActivity,
  onBulkCreateVendorBills,
  onBulkDeletePos,
  onBulkPrintPosPdf,
  onOpenReceiveCmr,
  onApprovePr,
  onRejectPr,
  onOpenManufacturingOrder,
  filterMoId,
  onClearFilterMoId,
  onCreateProduct,
  onUpdateProduct,
  onUpdateVendorReturnStage,
  onOpenNewPartner,
  onJumpToApp,
}: OdooPurchaseViewProps) {
  const { t, language } = useI18n();
  const [viewMode, setViewMode] = useState<'list' | 'kanban' | 'form'>('list');
  const [selectedPoId, setSelectedPoId] = useState<number | null>(null);
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [prDraftForPo, setPrDraftForPo] = useState<{
    productId?: number | null;
    qty?: number;
    sourceMoId?: number | null;
    sourcePrIds?: number[];
    buyerCompanyId?: number | null;
    poScope?: 'trading_procurement' | 'intercompany_maklon' | 'shi_operational';
    notes?: string;
    lines?: PurchaseOrderLinePayload[];
  } | null>(null);
  const [selectedPrIds, setSelectedPrIds] = useState<number[]>([]);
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
  const [productFormMode, setProductFormMode] = useState<'list' | 'new' | 'edit'>('list');
  const [selectedProductId, setSelectedProductId] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [activeFilters, setActiveFilters] = useState<string[]>([]);
  const [customFilters, setCustomFilters] = useState<CustomFilterRule[]>([]);
  const [groupBy, setGroupBy] = useState('');
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [kpiFilter, setKpiFilter] = useState<
    'all' | 'rfq' | 'sent' | 'late_rfq' | 'unacked' | 'late_receipt'
  >('all');
  const [kpiScope, setKpiScope] = useState<'all' | 'mine'>('all');
  const [kpiRange, setKpiRange] = useState<'7d' | '30d' | 'month' | 'all'>('all');
  const [kpiRangeAppliedToList, setKpiRangeAppliedToList] = useState(false);
  const [showKpiRangeMenu, setShowKpiRangeMenu] = useState(false);
  const kpiMenuRef = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(1);

  // Column configurator (persisted in localStorage)
  const [showColMenu, setShowColMenu] = useState(false);
  const [colVisibility, setColVisibility] = useState<Record<PoColKey, boolean>>(() =>
    loadSavedPoCols()
  );
  const [rfqDateSort, setRfqDateSort] = useState<'none' | 'desc' | 'asc'>('none');

  const headerCheckboxRef = useRef<HTMLInputElement | null>(null);
  const [bulkBusy, setBulkBusy] = useState<
    'bills' | 'delete' | 'pdf_po' | 'pdf_rfq' | 'duplicate' | 'cancel' | 'send' | 'confirm' | 'email' | null
  >(null);
  const [bulkNotice, setBulkNotice] = useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);
  const [showExportModal, setShowExportModal] = useState(false);
  const [showDeleteConfirmModal, setShowDeleteConfirmModal] = useState(false);
  const [showWhatsAppModal, setShowWhatsAppModal] = useState(false);
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');
  const [bulkDocLang, setBulkDocLang] = useState<PreferenceLanguage>('id');
  const [bulkResultModal, setBulkResultModal] = useState<{
    title: string;
    summary: string;
    showVendorBillsLink?: boolean;
    results: Array<{
      poId: number;
      poNumber: string;
      ok: boolean;
      message: string;
    }>;
  } | null>(null);

  useEffect(() => {
    if (!showKpiRangeMenu) return;
    const handleOutside = (e: MouseEvent) => {
      if (kpiMenuRef.current && !kpiMenuRef.current.contains(e.target as Node)) {
        setShowKpiRangeMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [showKpiRangeMenu]);

  const togglePoCol = (key: PoColKey) => {
    setColVisibility((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        window.localStorage.setItem(PO_COL_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const resetPoCols = () => {
    const next = { ...DEFAULT_PO_COLS };
    setColVisibility(next);
    try {
      window.localStorage.setItem(PO_COL_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  };

  // Upload RFQ modal
  const [showUploadModal, setShowUploadModal] = useState(false);

  // Config local settings
  const [autoLockOrder, setAutoLockOrder] = useState(false);
  const [threeWayMatch, setThreeWayMatch] = useState(true);

  // Step 5 Vendor Return schedule modal
  const [schedulingVrId, setSchedulingVrId] = useState<number | null>(null);
  const [vrPickupDate, setVrPickupDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 2);
    return d.toISOString().slice(0, 10);
  });
  const [vrContactNotes, setVrContactNotes] = useState('');

  useEffect(() => {
    if (jumpPoId) {
      setIsCreatingNew(false);
      setSelectedPoId(jumpPoId);
      setViewMode('form');
      onConsumeJumpPoId?.();
    }
  }, [jumpPoId]);

  useEffect(() => {
    if (jumpPoId) return;
    if (prDraftForPo && subMenu === 'rfq') return;
    setViewMode('list');
    setSelectedPoId(null);
    setIsCreatingNew(false);
    setProductFormMode('list');
    setSelectedProductId(null);
    setKpiFilter('all');
    setKpiScope('all');
    setActiveFilters(subMenu === 'po' ? ['ordered_or_done'] : []);
    setCustomFilters([]);
    setGroupBy('');
    setSearch('');
    setRfqDateSort('none');
    setPage(1);
  }, [subMenu]);

  useEffect(() => {
    setPage(1);
  }, [search, activeFilters, customFilters, groupBy, kpiFilter, kpiScope, rfqDateSort]);

  useEffect(() => {
    setExpandedGroups({});
  }, [groupBy]);

  useEffect(() => {
    setSelectedPrIds([]);
  }, [filterMoId, subMenu]);

  const isShiCompany = data.activeCompany?.companyRole === 'manufacturer_maklon';
  const isTradingCompany = data.activeCompany?.companyRole === 'trading';
  const partnerMap = new Map(data.partners.map((p) => [p.id, p]));
  const productMap = new Map(data.products.map((p) => [p.id, p]));
  const moMap = new Map(data.manufacturingOrders.map((m) => [m.id, m]));
  const poMap = new Map(data.purchaseOrders.map((p) => [p.id, p]));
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
  const poLinesByPoId = useMemo(() => {
    const map = new Map<number, PurchaseOrderLine[]>();
    for (const line of data.purchaseOrderLines || []) {
      const list = map.get(line.purchaseOrderId) || [];
      list.push(line);
      map.set(line.purchaseOrderId, list);
    }
    return map;
  }, [data.purchaseOrderLines]);
  const shiSoByIntercompanyPoId = useMemo(() => {
    const map = new Map<number, SalesOrder>();
    for (const so of data.salesOrders) {
      if (so.sourceIntercompanyPoId && so.state !== 'cancelled') {
        map.set(so.sourceIntercompanyPoId, so);
      }
    }
    return map;
  }, [data.salesOrders]);
  const accentColor = data.appSettings?.accentColor || '#2E7D32';
  const buyerName = data.user.displayName || data.user.email || t('purchase.form.defaultBuyer');
  const buyerInitial = buyerName.charAt(0).toUpperCase();
  const todayIso = new Date().toISOString().slice(0, 10);

  const todayDateObj = new Date();
  const sevenDaysAgoMs = todayDateObj.getTime() - 7 * 86400000;
  const sevenDaysAgo = new Date(sevenDaysAgoMs).toISOString().slice(0, 10);
  const thirtyDaysAgoMs = todayDateObj.getTime() - 30 * 86400000;
  const thirtyDaysAgo = new Date(thirtyDaysAgoMs).toISOString().slice(0, 10);
  const monthPrefix = todayIso.slice(0, 7);
  const yearPrefix = todayIso.slice(0, 4);

  const isMyPo = (po: PurchaseOrder) =>
    po.createdByUserId
      ? po.createdByUserId === data.user.id
      : (po.buyerCompanyId ?? po.companyId) === data.activeCompany?.id;

  const isLateRfqPo = (po: PurchaseOrder) =>
    (po.state === 'rfq' || po.state === 'sent') && po.expectedDate < todayIso;

  // Real lookups for source docs, backorders, billing status & audit metrics
  const soMap = useMemo(
    () => new Map(data.salesOrders.map((s) => [s.id, s])),
    [data.salesOrders]
  );
  const prMap = useMemo(
    () => new Map((data.purchaseRequests || []).map((pr) => [pr.id, pr])),
    [data.purchaseRequests]
  );
  const goodsReceiptsByPoId = useMemo(() => {
    const map = new Map<number, typeof data.goodsReceipts>();
    for (const gr of data.goodsReceipts || []) {
      const list = map.get(gr.poId) || [];
      list.push(gr);
      map.set(gr.poId, list);
    }
    return map;
  }, [data.goodsReceipts]);
  const grLinesByGrId = useMemo(() => {
    const map = new Map<number, typeof data.goodsReceiptLines>();
    for (const line of data.goodsReceiptLines || []) {
      const list = map.get(line.goodsReceiptId) || [];
      list.push(line);
      map.set(line.goodsReceiptId, list);
    }
    return map;
  }, [data.goodsReceiptLines]);
  const billsByPoId = useMemo(() => {
    const map = new Map<number, typeof data.invoices>();
    for (const inv of data.invoices) {
      if (inv.purchaseOrderId && inv.moveType === 'in_bill' && inv.state !== 'cancelled') {
        const list = map.get(inv.purchaseOrderId) || [];
        list.push(inv);
        map.set(inv.purchaseOrderId, list);
      }
    }
    return map;
  }, [data.invoices]);

  const kpiRangeStartMs =
    kpiRange === '7d'
      ? sevenDaysAgoMs
      : kpiRange === '30d'
        ? thirtyDaysAgoMs
        : kpiRange === 'month'
          ? new Date(todayDateObj.getFullYear(), todayDateObj.getMonth(), 1).getTime()
          : 0;
  const kpiRangeLabel =
    kpiRange === '7d'
      ? t('purchase.view.kpiRange7d')
      : kpiRange === '30d'
        ? t('purchase.view.kpiRange30d')
        : kpiRange === 'month'
          ? t('purchase.view.kpiRangeMonth')
          : t('purchase.view.kpiRangeAll');
  const kpiPeriodSuffix =
    kpiRange === '7d'
      ? t('purchase.view.kpiSuffix7d')
      : kpiRange === '30d'
        ? t('purchase.view.kpiSuffix30d')
        : kpiRange === 'month'
          ? t('purchase.view.kpiSuffixMonth')
          : t('purchase.view.kpiSuffixAll');

  const poAuditMetrics = useMemo(() => {
    const confirmTsByPoId = new Map<number, number>();
    const sentInRangePoIds = new Set<number>();
    for (const log of data.auditLogs || []) {
      if (log.entityType !== 'purchase_order' || !log.entityId || !log.createdAt) continue;
      const ts = new Date(log.createdAt).getTime();
      if (Number.isNaN(ts)) continue;
      if (log.action === 'confirm_po') {
        const prev = confirmTsByPoId.get(log.entityId);
        if (prev === undefined || ts < prev) confirmTsByPoId.set(log.entityId, ts);
      }
      if (log.action === 'send_po' && ts >= kpiRangeStartMs) {
        sentInRangePoIds.add(log.entityId);
      }
    }
    return { confirmTsByPoId, sentInRangePoIds };
  }, [data.auditLogs, kpiRangeStartMs]);

  // Odoo 19 KPI matrix (Semua RFQ vs RFQ Saya)
  const myPos = data.purchaseOrders.filter(isMyPo);
  const countAllToSend = data.purchaseOrders.filter((p) => p.state === 'rfq').length;
  const countAllWaiting = data.purchaseOrders.filter((p) => p.state === 'sent').length;
  const countAllLate = data.purchaseOrders.filter(isLateRfqPo).length;
  const countMyToSend = myPos.filter((p) => p.state === 'rfq').length;
  const countMyWaiting = myPos.filter((p) => p.state === 'sent').length;
  const countMyLate = myPos.filter(isLateRfqPo).length;

  // Odoo 19 Right 4 KPI metrics (real data, respects kpiRange)
  const totalConfirmedOrDone = data.purchaseOrders.filter(
    (p) => p.state === 'ordered' || p.state === 'received' || p.state === 'locked'
  );
  const onTimeCount = totalConfirmedOrDone.filter(
    (p) => p.state === 'received' || p.expectedDate >= todayIso
  ).length;
  const otdPercent =
    totalConfirmedOrDone.length > 0
      ? Math.round((onTimeCount / totalConfirmedOrDone.length) * 100)
      : 100;
  const nonCancelledPos = data.purchaseOrders.filter((p) => p.state !== 'cancelled');
  const confirmedInRange = totalConfirmedOrDone.filter((po) => {
    if (kpiRange === 'all') return true;
    const confirmTs = poAuditMetrics.confirmTsByPoId.get(po.id);
    const refTs =
      confirmTs ?? (po.createdAt ? new Date(po.createdAt).getTime() : Number.NaN);
    return !Number.isNaN(refTs) && refTs >= kpiRangeStartMs;
  });
  const avgOrderBase =
    confirmedInRange.length > 0
      ? confirmedInRange
      : totalConfirmedOrDone.length > 0
        ? totalConfirmedOrDone
        : nonCancelledPos;
  const avgOrderValue =
    avgOrderBase.length > 0
      ? Math.round(avgOrderBase.reduce((s, p) => s + p.totalCost, 0) / avgOrderBase.length)
      : 0;

  const purchasedLast7Days = confirmedInRange.reduce((sum, po) => sum + po.totalCost, 0);

  const leadTimeDaysList: number[] = [];
  for (const po of confirmedInRange) {
    const confirmTs = poAuditMetrics.confirmTsByPoId.get(po.id);
    const createdTs = po.createdAt ? new Date(po.createdAt).getTime() : Number.NaN;
    if (confirmTs !== undefined && !Number.isNaN(createdTs) && confirmTs >= createdTs) {
      leadTimeDaysList.push((confirmTs - createdTs) / 86400000);
    }
  }
  const avgLeadTimeDays =
    leadTimeDaysList.length > 0
      ? leadTimeDaysList.reduce((s, d) => s + d, 0) / leadTimeDaysList.length
      : null;

  const rfqsSentLast7Days =
    poAuditMetrics.sentInRangePoIds.size > 0
      ? poAuditMetrics.sentInRangePoIds.size
      : data.purchaseOrders.filter((po) => {
          if (po.state !== 'sent') return false;
          if (kpiRange === 'all') return true;
          if (!po.createdAt) return false;
          const ts = new Date(po.createdAt).getTime();
          return !Number.isNaN(ts) && ts >= kpiRangeStartMs;
        }).length;

  const getPoSourceDocs = (po: PurchaseOrder): string => {
    const docs: string[] = [];
    if (po.sourceMoId) {
      const mo = moMap.get(po.sourceMoId);
      if (mo?.moNumber) docs.push(mo.moNumber);
    }
    if (po.sourceSalesOrderId) {
      const so = soMap.get(po.sourceSalesOrderId);
      if (so?.orderNumber) docs.push(so.orderNumber);
    }
    if (po.sourcePrIdsJson) {
      try {
        const parsed = JSON.parse(po.sourcePrIdsJson) as unknown;
        if (Array.isArray(parsed)) {
          for (const rawId of parsed) {
            const pr = prMap.get(Number(rawId));
            if (pr?.prNumber) docs.push(pr.prNumber);
          }
        }
      } catch {
        // Ignore malformed JSON
      }
    }
    return docs.length > 0 ? docs.join(', ') : '-';
  };

  const getPoUntaxed = (po: PurchaseOrder): number => {
    const lines = poLinesByPoId.get(po.id) || [];
    if (lines.length === 0) return po.totalCost;
    const sum = lines.reduce((s, l) => s + Number(l.subtotal || 0), 0);
    return sum > 0 ? sum : po.totalCost;
  };

  const getPoHasBackorder = (po: PurchaseOrder): boolean => {
    const grs = goodsReceiptsByPoId.get(po.id) || [];
    if (grs.length === 0) return false;
    if (grs.length > 1) return true;
    if (grs.some((gr) => gr.status === 'rejected' || gr.status === 'quarantined')) return true;
    let totalOrdered = 0;
    let totalReceived = 0;
    for (const gr of grs) {
      const lines = grLinesByGrId.get(gr.id) || [];
      for (const l of lines) {
        totalOrdered += Number(l.qtyOrderedRef || 0);
        totalReceived += Number(l.qtyReceived || 0);
      }
    }
    return totalOrdered > 0 && totalReceived < totalOrdered;
  };

  const getPoBillingStatus = (
    po: PurchaseOrder
  ): { label: string; toneClass: string } => {
    if (po.state === 'cancelled') {
      return {
        label: t('purchase.view.billCancelled'),
        toneClass:
          'bg-slate-100 border-slate-200 text-slate-600 dark:bg-slate-700/60 dark:border-slate-600 dark:text-slate-300',
      };
    }
    const bills = billsByPoId.get(po.id) || [];
    if (bills.length > 0) {
      const postedTotal = bills
        .filter((b) => b.state === 'posted' || b.state === 'paid')
        .reduce((s, b) => s + b.amount, 0);
      if (postedTotal >= po.totalCost && po.totalCost > 0) {
        return {
          label: t('purchase.view.billFullyBilled'),
          toneClass:
            'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-500/20 dark:border-emerald-500/35 dark:text-emerald-300',
        };
      }
      return {
        label: t('purchase.view.billDraft'),
        toneClass:
          'bg-sky-50 border-sky-200 text-sky-800 dark:bg-sky-500/20 dark:border-sky-500/35 dark:text-sky-300',
      };
    }
    if (po.state === 'received' || po.state === 'ordered' || po.state === 'locked') {
      return {
        label: t('purchase.view.billToBill'),
        toneClass:
          'bg-amber-50 border-amber-200 text-amber-800 dark:bg-amber-500/20 dark:border-amber-500/35 dark:text-amber-300',
      };
    }
    return {
      label: t('purchase.view.billNothing'),
      toneClass:
        'bg-slate-100 border-slate-200 text-slate-600 dark:bg-slate-700/60 dark:border-slate-600 dark:text-slate-300',
    };
  };

  const toggleKpiCell = (
    scope: 'all' | 'mine',
    filter: 'rfq' | 'sent' | 'late_rfq'
  ) => {
    if (kpiScope === scope && kpiFilter === filter) {
      setKpiScope('all');
      setKpiFilter('all');
    } else {
      setKpiScope(scope);
      setKpiFilter(filter);
    }
  };

  const getPoRfqDateIso = (po: PurchaseOrder): string | null => {
    if (!po.createdAt) return null;
    const raw = String(po.createdAt).trim();
    if (!raw) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return null;
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const getPoRfqTimestamp = (po: PurchaseOrder): number | null => {
    if (!po.createdAt) return null;
    const raw = String(po.createdAt).trim();
    if (!raw) return null;
    const d = new Date(raw);
    return Number.isNaN(d.getTime()) ? null : d.getTime();
  };

  const togglePoFilter = (fk: string) => {
    setKpiFilter('all');
    setActiveFilters((prev) =>
      prev.includes(fk) ? prev.filter((x) => x !== fk) : [...prev, fk]
    );
  };

  const handleSelectKpiRange = (next: '7d' | '30d' | 'month' | 'all') => {
    setKpiRange(next);
    setKpiRangeAppliedToList(next !== 'all');
    setPage(1);
    setShowKpiRangeMenu(false);
  };

  const toggleRfqDateSort = () => {
    setRfqDateSort((prev) => (prev === 'none' ? 'desc' : prev === 'desc' ? 'asc' : 'none'));
  };

  const filteredPosBase = data.purchaseOrders.filter((po) => {
    if (subMenu === 'po' && activeFilters.includes('ordered_or_done')) {
      if (po.state !== 'ordered' && po.state !== 'received' && po.state !== 'locked') return false;
    }

    for (const fk of activeFilters) {
      if (fk === 'my_purchases' && !isMyPo(po)) return false;
      if (fk === 'rfq' && po.state !== 'rfq') return false;
      if (fk === 'sent' && po.state !== 'sent') return false;
      if (fk === 'ordered' && po.state !== 'ordered') return false;
      if (fk === 'received' && po.state !== 'received') return false;
      if (fk === 'to_approve' && po.state !== 'rfq' && po.state !== 'sent') return false;
      if (
        fk === 'late_rfq' &&
        !((po.state === 'rfq' || po.state === 'sent') && po.expectedDate < todayIso)
      ) {
        return false;
      }
      if (fk === 'unacked' && po.state !== 'ordered') return false;
      if (
        fk === 'late_receipt' &&
        !(po.state === 'ordered' && po.expectedDate < todayIso)
      ) {
        return false;
      }
      if (fk === 'date_today' && po.expectedDate !== todayIso) return false;
      if (fk === 'date_7d' && po.expectedDate < sevenDaysAgo) return false;
      if (fk === 'date_month' && !po.expectedDate.startsWith(monthPrefix)) return false;
      if (fk === 'date_year' && !po.expectedDate.startsWith(yearPrefix)) return false;
      if (fk === 'rfq_today' || fk === 'rfq_7d' || fk === 'rfq_month') {
        const rfqIso = getPoRfqDateIso(po);
        if (!rfqIso) return false;
        if (fk === 'rfq_today' && rfqIso !== todayIso) return false;
        if (fk === 'rfq_7d' && rfqIso < sevenDaysAgo) return false;
        if (fk === 'rfq_month' && !rfqIso.startsWith(monthPrefix)) return false;
      }
    }

    if (kpiRangeAppliedToList && kpiRange !== 'all') {
      const rfqIso = getPoRfqDateIso(po);
      if (!rfqIso) return false;
      if (kpiRange === '7d' && rfqIso < sevenDaysAgo) return false;
      if (kpiRange === '30d' && rfqIso < thirtyDaysAgo) return false;
      if (kpiRange === 'month' && !rfqIso.startsWith(monthPrefix)) return false;
    }

    if (kpiScope === 'mine' && !isMyPo(po)) return false;
    if (kpiFilter === 'rfq' && po.state !== 'rfq') return false;
    if (kpiFilter === 'sent' && po.state !== 'sent') return false;
    if (kpiFilter === 'late_rfq' && !isLateRfqPo(po)) {
      return false;
    }
    if (kpiFilter === 'unacked' && po.state !== 'ordered') return false;
    if (
      kpiFilter === 'late_receipt' &&
      !(po.state === 'ordered' && po.expectedDate < todayIso)
    ) {
      return false;
    }

    const vendorName = partnerMap.get(po.supplierId)?.name || '';
    const poLines = poLinesByPoId.get(po.id) || [];
    const prodName =
      (po.productId ? productMap.get(po.productId)?.name : undefined) ||
      (poLines[0]?.productId ? productMap.get(poLines[0].productId)?.name : undefined) ||
      poLines[0]?.description ||
      '';
    const moNum = po.sourceMoId ? moMap.get(po.sourceMoId)?.moNumber || '' : '';

    for (const cf of customFilters) {
      const needle = cf.value.trim().toLowerCase();
      if (!needle) continue;
      const target =
        cf.field === 'vendor'
          ? vendorName
          : cf.field === 'poNumber'
            ? po.poNumber
            : cf.field === 'product'
              ? prodName
              : moNum;
      if (!target.toLowerCase().includes(needle)) return false;
    }

    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      po.poNumber.toLowerCase().includes(q) ||
      vendorName.toLowerCase().includes(q) ||
      prodName.toLowerCase().includes(q) ||
      moNum.toLowerCase().includes(q) ||
      (po.vendorRef || '').toLowerCase().includes(q)
    );
  });

  const filteredPos = useMemo(() => {
    if (rfqDateSort === 'none') return filteredPosBase;
    return [...filteredPosBase].sort((a, b) => {
      const ta = getPoRfqTimestamp(a);
      const tb = getPoRfqTimestamp(b);
      if (ta === null && tb === null) return b.id - a.id;
      if (ta === null) return 1;
      if (tb === null) return -1;
      return rfqDateSort === 'asc' ? ta - tb : tb - ta;
    });
  }, [filteredPosBase, rfqDateSort]);

  const totalPoCount = filteredPos.length;
  const totalPages = Math.max(1, Math.ceil(totalPoCount / PO_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageStartIdx = totalPoCount === 0 ? 0 : (safePage - 1) * PO_PAGE_SIZE;
  const pageEndIdx = Math.min(pageStartIdx + PO_PAGE_SIZE, totalPoCount);
  const pagedPos = useMemo(
    () => filteredPos.slice(pageStartIdx, pageEndIdx),
    [filteredPos, pageStartIdx, pageEndIdx]
  );

  const pagePoIds = useMemo(() => pagedPos.map((po) => po.id), [pagedPos]);
  const poSelection = useRowSelection<number>(pagePoIds, [
    search,
    activeFilters,
    customFilters,
    kpiScope,
    kpiFilter,
    kpiRange,
    kpiRangeAppliedToList,
    rfqDateSort,
    groupBy,
    safePage,
    subMenu,
  ]);
  const selectedPoIds = poSelection.selectedIds;
  const allOnPageSelected = poSelection.isAllOnPage;
  const someOnPageSelected = poSelection.isSomeOnPage;

  useEffect(() => {
    if (headerCheckboxRef.current) {
      headerCheckboxRef.current.indeterminate = someOnPageSelected;
    }
  }, [someOnPageSelected]);

  const selectedPos = useMemo(
    () => data.purchaseOrders.filter((po) => selectedPoIds.has(po.id)),
    [data.purchaseOrders, selectedPoIds]
  );
  const selectedCount = poSelection.count;
  const toggleSelectAllOnPage = poSelection.togglePage;
  const toggleSelectPo = poSelection.toggle;
  const clearPoSelection = poSelection.clear;

  const isReadOnlyIcOnShi = (po: PurchaseOrder) =>
    isShiCompany && po.poScope === 'intercompany_maklon';

  const deletableSelectedPos = useMemo(
    () =>
      selectedPos.filter(
        (po) => (po.state === 'rfq' || po.state === 'cancelled') && !isReadOnlyIcOnShi(po)
      ),
    [selectedPos, isShiCompany]
  );
  const nonDeletableSelectedPos = useMemo(
    () =>
      selectedPos.filter(
        (po) => !((po.state === 'rfq' || po.state === 'cancelled') && !isReadOnlyIcOnShi(po))
      ),
    [selectedPos, isShiCompany]
  );
  const duplicableSelectedPos = useMemo(
    () => selectedPos.filter((po) => !isReadOnlyIcOnShi(po)),
    [selectedPos, isShiCompany]
  );
  const cancellableSelectedPos = useMemo(
    () =>
      selectedPos.filter(
        (po) =>
          po.state !== 'cancelled' &&
          po.state !== 'received' &&
          po.state !== 'locked' &&
          !isReadOnlyIcOnShi(po)
      ),
    [selectedPos, isShiCompany]
  );
  const markSentEligiblePos = useMemo(
    () => selectedPos.filter((po) => po.state === 'rfq' && !isReadOnlyIcOnShi(po)),
    [selectedPos, isShiCompany]
  );
  const confirmEligiblePos = useMemo(
    () =>
      selectedPos.filter(
        (po) => (po.state === 'rfq' || po.state === 'sent') && !isReadOnlyIcOnShi(po)
      ),
    [selectedPos, isShiCompany]
  );
  const emailEligiblePos = useMemo(
    () => selectedPos.filter((po) => !isReadOnlyIcOnShi(po)),
    [selectedPos, isShiCompany]
  );

  const poExportFields = useMemo<Array<ExportDialogField<PurchaseOrder>>>(
    () => [
      { id: 'priority', label: t('purchase.view.colPriority'), defaultSelected: true, getter: (po) => resolvePoExportValue(po, 'priority') },
      { id: 'reference', label: t('purchase.view.colReference'), defaultSelected: true, getter: (po) => resolvePoExportValue(po, 'reference') },
      { id: 'vendor', label: t('purchase.view.colVendor'), defaultSelected: true, getter: (po) => resolvePoExportValue(po, 'vendor') },
      { id: 'company', label: t('purchase.view.colCompany'), defaultSelected: true, getter: (po) => resolvePoExportValue(po, 'company') },
      { id: 'buyer', label: t('purchase.view.colBuyer'), defaultSelected: true, getter: (po) => resolvePoExportValue(po, 'buyer') },
      { id: 'rfqDate', label: t('purchase.view.colRfqDate'), defaultSelected: true, getter: (po) => resolvePoExportValue(po, 'rfqDate') },
      { id: 'deadline', label: t('purchase.view.colDeadlineShort'), defaultSelected: true, getter: (po) => resolvePoExportValue(po, 'deadline') },
      { id: 'sourceDoc', label: t('purchase.view.colSourceDoc'), defaultSelected: true, getter: (po) => resolvePoExportValue(po, 'sourceDoc') },
      { id: 'total', label: t('common.total'), defaultSelected: true, getter: (po) => resolvePoExportValue(po, 'total') },
      { id: 'status', label: t('common.status'), defaultSelected: true, getter: (po) => resolvePoExportValue(po, 'status') },
      { id: 'vendorRef', label: t('purchase.view.colVendorRef'), getter: (po) => resolvePoExportValue(po, 'vendorRef') },
      { id: 'vendorPhone', label: t('purchase.view.colVendorPhone'), getter: (po) => resolvePoExportValue(po, 'vendorPhone') },
      { id: 'untaxed', label: t('purchase.view.colUntaxed'), getter: (po) => resolvePoExportValue(po, 'untaxed') },
      { id: 'hasBackorder', label: t('purchase.view.colHasBackorder'), getter: (po) => resolvePoExportValue(po, 'hasBackorder') },
      { id: 'billingStatus', label: t('purchase.view.colBillingStatus'), getter: (po) => resolvePoExportValue(po, 'billingStatus') },
      { id: 'activity', label: t('purchase.view.colActivitySummary'), getter: (po) => resolvePoExportValue(po, 'activity') },
      { id: 'qty', label: t('purchase.view.colQty'), getter: (po) => resolvePoExportValue(po, 'qty') },
      { id: 'shippingAddress', label: t('purchase.view.colShippingAddr'), getter: (po) => resolvePoExportValue(po, 'shippingAddress') },
      { id: 'notes', label: t('common.notes'), getter: (po) => resolvePoExportValue(po, 'notes') },
    ],
    [partnerMap, companyMap, productMap, poLinesByPoId, buyerName, data.invoices, data.stockMoves, t, language]
  );

  const whatsAppVendorGroups = useMemo(() => {
    const map = new Map<
      number,
      {
        vendorId: number;
        vendorName: string;
        rawPhone: string | null;
        waDigits: string | null;
        poNumbers: string[];
        totalAmount: number;
        href: string | null;
      }
    >();
    const normalizeWaPhone = (raw: string | null | undefined): string | null => {
      if (!raw) return null;
      const digits = String(raw).replace(/\D/g, '');
      if (digits.length < 8) return null;
      if (digits.startsWith('0')) return `62${digits.slice(1)}`;
      if (digits.startsWith('62')) return digits;
      if (digits.startsWith('8')) return `62${digits}`;
      return digits;
    };

    for (const po of selectedPos) {
      const vendor = partnerMap.get(po.supplierId);
      const existing = map.get(po.supplierId);
      if (existing) {
        existing.poNumbers.push(po.poNumber);
        existing.totalAmount += po.totalCost;
      } else {
        const waDigits = normalizeWaPhone(vendor?.phone);
        map.set(po.supplierId, {
          vendorId: po.supplierId,
          vendorName: vendor?.name || `Vendor #${po.supplierId}`,
          rawPhone: vendor?.phone || null,
          waDigits,
          poNumbers: [po.poNumber],
          totalAmount: po.totalCost,
          href: null,
        });
      }
    }

    const activeCoName =
      data.activeCompany?.legalName ||
      data.activeCompany?.shortName ||
      t('purchase.view.waTeamFallback');
    return Array.from(map.values()).map((grp) => {
      if (!grp.waDigits) return grp;
      const poListText = grp.poNumbers.join(', ');
      const msg = [
        t('purchase.view.waMsgGreeting', { vendor: grp.vendorName }),
        '',
        t('purchase.view.waMsgIntro', { company: activeCoName }),
        t('purchase.view.waMsgPoNumbers', { docs: poListText }),
        t('purchase.view.waMsgTotal', { amount: formatIDR(grp.totalAmount) }),
        '',
        t('purchase.view.waMsgClosing'),
      ].join('\n');
      return {
        ...grp,
        href: `https://wa.me/${grp.waDigits}?text=${encodeURIComponent(msg)}`,
      };
    });
  }, [selectedPos, partnerMap, data.activeCompany, t]);

  const resolvePoExportValue = (po: PurchaseOrder, fieldId: string): string | number => {
    const supplier = partnerMap.get(po.supplierId);
    const buyerCo = companyMap.get(po.buyerCompanyId ?? po.companyId ?? 0);
    const prod = po.productId ? productMap.get(po.productId) : undefined;
    const poLines = poLinesByPoId.get(po.id) || [];
    const firstLineDesc = prod?.name || poLines[0]?.description || t('purchase.form.defaultItemPo');
    const firstLineUom = prod?.uom || poLines[0]?.uom || 'Unit';
    const stLabel = getStateLabel(PO_STATE_LABEL, po.state, language).label;

    switch (fieldId) {
      case 'priority':
        return po.priority ? t('common.yes') : t('common.no');
      case 'reference':
        return po.poNumber;
      case 'vendor':
        return supplier?.name || '-';
      case 'vendorPhone':
        return supplier?.phone || '-';
      case 'company':
        return buyerCo?.shortName || buyerCo?.code || '-';
      case 'buyer':
        return buyerCo ? buyerCo.shortName : buyerName;
      case 'rfqDate':
        return po.createdAt ? formatDate(po.createdAt) : '-';
      case 'deadline':
        return po.expectedDate ? formatDate(po.expectedDate) : '-';
      case 'sourceDoc':
        return getPoSourceDocs(po);
      case 'total':
        return Number(po.totalCost || 0);
      case 'status':
        return stLabel;
      case 'vendorRef':
        return po.vendorRef || '-';
      case 'untaxed':
        return Number(getPoUntaxed(po) || 0);
      case 'hasBackorder':
        return getPoHasBackorder(po) ? t('common.yes') : t('common.no');
      case 'billingStatus':
        return getPoBillingStatus(po).label;
      case 'activity':
        return poLines.length > 1
          ? `${poLines[0].description} (${t('purchase.view.moreItems', { n: poLines.length - 1 })})`
          : `${firstLineDesc} (${formatQty(po.qty)} ${firstLineUom})`;
      case 'qty':
        return Number(po.qty || 0);
      case 'shippingAddress':
        return po.shippingAddress || '-';
      case 'notes':
        return po.notes || '-';
      default:
        return '';
    }
  };

  const handleBulkPrint = async (variant: 'purchase_order' | 'rfq') => {
    if (!onBulkPrintPosPdf || selectedPos.length === 0) return;
    const uniqueSuppliers = Array.from(new Set(selectedPos.map((p) => p.supplierId).filter((id) => id > 0)));
    const targetDocLang: PreferenceLanguage =
      uniqueSuppliers.length === 1
        ? getDefaultDocumentLanguage('purchase_order', { partnerId: uniqueSuppliers[0], uiLanguage: language })
        : bulkDocLang;
    setBulkBusy(variant === 'rfq' ? 'pdf_rfq' : 'pdf_po');
    setBulkNotice(null);
    try {
      await onBulkPrintPosPdf(
        selectedPos.map((p) => p.id),
        variant,
        targetDocLang
      );
      setBulkNotice({
        tone: 'success',
        text: t('purchase.view.pdfMergedSuccess', {
          variant: variant === 'rfq' ? t('purchase.view.printRfq') : t('purchase.view.printPo'),
          n: selectedPos.length,
        }),
      });
    } catch (err) {
      setBulkNotice({
        tone: 'error',
        text: translateApiError(err, t, t('purchase.view.pdfMergedError')),
      });
    } finally {
      setBulkBusy(null);
    }
  };

  const handleBulkCreateBills = async () => {
    if (!onBulkCreateVendorBills || selectedPos.length === 0) return;
    setBulkBusy('bills');
    setBulkNotice(null);
    try {
      const res = await onBulkCreateVendorBills(
        selectedPos.map((p) => p.id),
        'draft'
      );
      setBulkResultModal({
        title: t('purchase.view.bulkBillsTitle'),
        summary: t('purchase.view.bulkBillsSummary', {
          ok: res.createdCount,
          fail: res.failedCount,
          total: res.results.length,
        }),
        showVendorBillsLink: true,
        results: res.results,
      });
    } catch (err) {
      setBulkNotice({
        tone: 'error',
        text: translateApiError(err, t, t('purchase.view.bulkBillsError')),
      });
    } finally {
      setBulkBusy(null);
    }
  };

  const handleConfirmBulkDelete = async () => {
    if (!onBulkDeletePos || selectedPos.length === 0) return;
    setBulkBusy('delete');
    setBulkNotice(null);
    try {
      const res = await onBulkDeletePos(selectedPos.map((p) => p.id));
      setShowDeleteConfirmModal(false);
      if (res.deletedCount > 0) {
        poSelection.clear();
      }
      setBulkResultModal({
        title: t('purchase.view.bulkDeleteTitle'),
        summary: t('purchase.view.bulkDeleteSummary', {
          ok: res.deletedCount,
          fail: res.failedCount,
          total: res.results.length,
        }),
        results: res.results,
      });
    } catch (err) {
      setShowDeleteConfirmModal(false);
      setBulkNotice({
        tone: 'error',
        text: translateApiError(err, t, t('purchase.view.bulkDeleteError')),
      });
    } finally {
      setBulkBusy(null);
    }
  };

  const exportQuickSpreadsheetCsv = () => {
    if (selectedPos.length === 0) return;
    const headers = [
      t('purchase.view.colReference'),
      t('purchase.view.colVendor'),
      t('purchase.view.colCompany'),
      t('purchase.view.colRfqDate'),
      t('purchase.view.colDeadline'),
      t('purchase.view.colSourceDoc'),
      t('common.total'),
      t('common.status'),
    ];
    const rows = selectedPos.map((po) => [
      po.poNumber,
      partnerMap.get(po.supplierId)?.name || '-',
      companyMap.get(po.buyerCompanyId ?? po.companyId ?? 0)?.shortName || '-',
      po.createdAt ? formatDate(po.createdAt) : '-',
      po.expectedDate ? formatDate(po.expectedDate) : '-',
      getPoSourceDocs(po),
      Number(po.totalCost || 0),
      getStateLabel(PO_STATE_LABEL, po.state, language).label,
    ]);
    const blob = buildCsvBlob(headers, rows);
    triggerBlobDownload(blob, `${t('purchase.view.expSpreadsheetFilePrefix')}_${new Date().toISOString().slice(0, 10)}.csv`);
    setBulkNotice({
      tone: 'success',
      text: t('purchase.view.csvExportedNotice', { n: selectedPos.length }),
    });
  };

  const handleBulkDuplicatePos = async () => {
    if (duplicableSelectedPos.length === 0) return;
    setBulkBusy('duplicate');
    setBulkNotice(null);
    const results: Array<{ poId: number; poNumber: string; ok: boolean; message: string }> = [];
    let okCount = 0;
    for (const po of duplicableSelectedPos) {
      try {
        const lines = poLinesByPoId.get(po.id) || [];
        await onCreatePo({
          supplierId: po.supplierId,
          productId: po.productId ?? undefined,
          qty: Number(po.qty),
          unitCost: Number(po.unitCost),
          expectedDate: po.expectedDate || todayIso,
          sourceMoId: po.sourceMoId ?? null,
          sourceSalesOrderId: po.sourceSalesOrderId ?? null,
          poScope:
            (po.poScope as 'trading_procurement' | 'intercompany_maklon' | 'shi_operational') ||
            undefined,
          buyerCompanyId: po.buyerCompanyId ?? null,
          deliveryWarehouseId: po.deliveryWarehouseId ?? null,
          deliveryLocationCode: po.deliveryLocationCode ?? null,
          shippingAddress: po.shippingAddress ?? null,
          vendorRef: po.vendorRef ? `${po.vendorRef} ${t('purchase.view.copySuffix')}` : null,
          notes: po.notes
            ? `${po.notes}\n[${t('purchase.view.duplicatedFromNote', { doc: po.poNumber })}]`
            : t('purchase.view.duplicatedFromNote', { doc: po.poNumber }),
          state: 'rfq',
          lines:
            lines.length > 0
              ? lines.map((l) => ({
                  productId: l.productId,
                  sourceSoLineId: l.sourceSoLineId ?? null,
                  description: l.description,
                  uom: l.uom,
                  qtyOrdered: Number(l.qtyOrdered),
                  unitCost: Number(l.unitCost),
                  taxRate: Number(l.taxRate ?? 0),
                }))
              : undefined,
        });
        okCount += 1;
        results.push({
          poId: po.id,
          poNumber: po.poNumber,
          ok: true,
          message: t('purchase.view.dupSuccessMsg'),
        });
      } catch (err) {
        results.push({
          poId: po.id,
          poNumber: po.poNumber,
          ok: false,
          message: translateApiError(err, t, t('purchase.view.dupErrorMsg')),
        });
      }
    }
    setBulkBusy(null);
    if (okCount > 0) poSelection.clear();
    setBulkResultModal({
      title: t('purchase.view.dupSummaryTitle'),
      summary: t('purchase.view.dupSummary', {
        ok: okCount,
        fail: results.length - okCount,
        total: results.length,
      }),
      results,
    });
  };

  const handleBulkStateTransition = async (
    kind: 'cancel' | 'send' | 'confirm',
    targetState: 'cancelled' | 'sent' | 'ordered',
    eligible: PurchaseOrder[],
    title: string,
    okMsg: string
  ) => {
    if (eligible.length === 0) return;
    setBulkBusy(kind);
    setBulkNotice(null);
    const results: Array<{ poId: number; poNumber: string; ok: boolean; message: string }> = [];
    let okCount = 0;
    for (const po of eligible) {
      try {
        await onUpdatePoState(po.id, targetState);
        okCount += 1;
        results.push({ poId: po.id, poNumber: po.poNumber, ok: true, message: okMsg });
      } catch (err) {
        results.push({
          poId: po.id,
          poNumber: po.poNumber,
          ok: false,
          message: translateApiError(err, t, t('purchase.view.updateStateErr')),
        });
      }
    }
    setBulkBusy(null);
    if (okCount > 0) poSelection.clear();
    if (selectedPos.length === 1 && okCount === 1 && results.length === 1) {
      setBulkNotice({ tone: 'success', text: `${results[0].poNumber}: ${okMsg}` });
    } else {
      setBulkResultModal({
        title,
        summary: t('purchase.view.bulkStateSummary', {
          ok: okCount,
          fail: results.length - okCount,
          total: results.length,
        }),
        results,
      });
    }
  };

  const handleOpenPoEmailModal = () => {
    const nums = selectedPos.map((p) => p.poNumber).join(', ');
    const uniqueSuppliers = Array.from(new Set(selectedPos.map((p) => p.supplierId).filter((id) => id > 0)));
    setBulkDocLang(
      uniqueSuppliers.length === 1
        ? getDefaultDocumentLanguage('purchase_order', { partnerId: uniqueSuppliers[0], uiLanguage: language })
        : 'id'
    );
    setEmailSubject(t('purchase.view.emailSubjectDefault', { docs: nums }));
    setEmailBody(t('purchase.view.emailBodyDefault', { docs: nums, buyer: buyerName }));
    setShowEmailModal(true);
  };

  const handleConfirmSendPoEmail = async () => {
    const rfqsToMarkSent = markSentEligiblePos;
    const uniqueSuppliers = Array.from(new Set(selectedPos.map((p) => p.supplierId).filter((id) => id > 0)));
    uniqueSuppliers.forEach((sid) => savePartnerDocumentLanguage(sid, bulkDocLang));
    setBulkBusy('email');
    try {
      for (const po of rfqsToMarkSent) {
        await onUpdatePoState(po.id, 'sent');
      }
      setShowEmailModal(false);
      setBulkNotice({
        tone: 'success',
        text:
          rfqsToMarkSent.length > 0
            ? t('purchase.view.emailSentWithMark', { n: rfqsToMarkSent.length })
            : t('purchase.view.emailSentDone', { n: selectedPos.length }),
      });
      poSelection.clear();
    } catch (err) {
      setBulkNotice({
        tone: 'error',
        text: translateApiError(err, t, t('purchase.view.emailUpdateErr')),
      });
    } finally {
      setBulkBusy(null);
    }
  };

  const filteredTotalSum = useMemo(
    () => filteredPos.reduce((sum, po) => sum + Number(po.totalCost || 0), 0),
    [filteredPos]
  );
  const filteredUntaxedSum = useMemo(
    () => filteredPos.reduce((sum, po) => sum + Number(getPoUntaxed(po) || 0), 0),
    [filteredPos, poLinesByPoId]
  );

  const visiblePoColCount =
    2 + PO_COL_OPTIONS.reduce((count, opt) => count + (colVisibility[opt.key] ? 1 : 0), 0);

  const groupedPos = useMemo(() => {
    if (!groupBy) return [{ key: 'all', label: '', rows: pagedPos }];
    const isDateGroup =
      groupBy === 'rfq_year' ||
      groupBy === 'rfq_month' ||
      groupBy === 'rfq_day' ||
      groupBy === 'date_year' ||
      groupBy === 'date_month' ||
      groupBy === 'date_day';
    const map = new Map<
      string,
      { key: string; label: string; sortKey: string; hasValue: boolean; rows: PurchaseOrder[] }
    >();
    const noDateKey = '__no_date__';
    pagedPos.forEach((po) => {
      const poLines = poLinesByPoId.get(po.id) || [];
      let key = '__other__';
      let label = t('purchase.view.grpOther');
      let sortKey = '';
      let hasValue = true;

      if (groupBy === 'vendor') {
        const name = partnerMap.get(po.supplierId)?.name || '';
        hasValue = Boolean(name);
        key = hasValue ? name : '__empty__';
        label = hasValue ? name : t('purchase.view.colVendor');
        sortKey = label;
      } else if (groupBy === 'buyer') {
        const co = companyMap.get(po.buyerCompanyId ?? po.companyId ?? 0);
        const name = co ? co.shortName : buyerName;
        hasValue = Boolean(name);
        key = hasValue ? name : '__empty__';
        label = hasValue ? name : t('purchase.view.colBuyer');
        sortKey = label;
      } else if (groupBy === 'rfq_year' || groupBy === 'rfq_month' || groupBy === 'rfq_day') {
        const rfqIso = getPoRfqDateIso(po);
        if (!rfqIso) {
          hasValue = false;
          key = noDateKey;
          label = t('purchase.view.grpNoDate');
          sortKey = '';
        } else if (groupBy === 'rfq_year') {
          key = rfqIso.slice(0, 4);
          label = key;
          sortKey = key;
        } else if (groupBy === 'rfq_month') {
          key = rfqIso.slice(0, 7);
          label = formatGroupMonthLabel(rfqIso, language) || key;
          sortKey = key;
        } else {
          key = rfqIso.slice(0, 10);
          label = formatGroupDayLabel(rfqIso, language) || key;
          sortKey = key;
        }
      } else if (groupBy === 'date_year' || groupBy === 'date_month' || groupBy === 'date_day') {
        const dlIso = po.expectedDate ? String(po.expectedDate).trim().slice(0, 10) : '';
        if (!dlIso || !/^\d{4}-\d{2}-\d{2}$/.test(dlIso)) {
          hasValue = false;
          key = noDateKey;
          label = t('purchase.view.grpNoDate');
          sortKey = '';
        } else if (groupBy === 'date_year') {
          key = dlIso.slice(0, 4);
          label = key;
          sortKey = key;
        } else if (groupBy === 'date_month') {
          key = dlIso.slice(0, 7);
          label = formatGroupMonthLabel(dlIso, language) || key;
          sortKey = key;
        } else {
          key = dlIso;
          label = formatGroupDayLabel(dlIso, language) || key;
          sortKey = key;
        }
      } else if (groupBy === 'status') {
        label = getStateLabel(PO_STATE_LABEL, po.state, language).label;
        key = po.state || '__empty__';
        hasValue = Boolean(po.state);
        sortKey = label;
      } else if (groupBy === 'product') {
        const name =
          (po.productId ? productMap.get(po.productId)?.name : undefined) ||
          poLines[0]?.description ||
          '';
        hasValue = Boolean(name);
        key = hasValue ? name : '__empty__';
        label = hasValue ? name : t('purchase.view.grpProduct');
        sortKey = label;
      } else if (groupBy === 'sourceMo') {
        label = po.sourceMoId
          ? moMap.get(po.sourceMoId)?.moNumber || t('purchase.view.grpRelatedMo')
          : t('purchase.view.grpManualProc');
        key = label;
        sortKey = label;
        hasValue = Boolean(po.sourceMoId);
      }

      const existing = map.get(key);
      if (existing) {
        existing.rows.push(po);
      } else {
        map.set(key, { key, label, sortKey, hasValue, rows: [po] });
      }
    });

    const groups = Array.from(map.values());
    const locale = language === 'en' ? 'en' : 'id';
    groups.sort((a, b) => {
      if (a.hasValue !== b.hasValue) return a.hasValue ? -1 : 1;
      if (isDateGroup) return b.sortKey.localeCompare(a.sortKey);
      return a.label.localeCompare(b.label, locale);
    });
    return groups.map(({ key, label, rows }) => ({ key, label, rows }));
  }, [
    pagedPos,
    groupBy,
    buyerName,
    data.partners,
    data.products,
    data.manufacturingOrders,
    poLinesByPoId,
    companyMap,
    t,
    language,
  ]);

  const vendors = data.partners.filter((p) => {
    if (p.partnerType !== 'supplier' && p.partnerType !== 'both') return false;
    for (const fk of activeFilters) {
      if (fk === 'both' && p.partnerType !== 'both') return false;
      if (fk === 'has_email' && !p.email) return false;
    }
    for (const cf of customFilters) {
      const needle = cf.value.trim().toLowerCase();
      if (!needle) continue;
      const target =
        cf.field === 'city' ? p.city || '' : cf.field === 'email' ? p.email || '' : p.name;
      if (!target.toLowerCase().includes(needle)) return false;
    }
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      p.name.toLowerCase().includes(q) ||
      (p.city || '').toLowerCase().includes(q) ||
      (p.email || '').toLowerCase().includes(q)
    );
  });

  const purchaseProducts = data.products.filter((p) => {
    if (p.canPurchase === false) return false;
    if (p.category === 'finished_good' && !(p.routes || []).includes('buy')) return false;
    for (const fk of activeFilters) {
      if (fk === 'factory' && p.ownership !== 'factory') return false;
      if (fk === 'client_consigned' && p.ownership !== 'client_consigned') return false;
      if (fk === 'raw_material' && p.category !== 'raw_material') return false;
      if (fk === 'packaging' && p.category !== 'packaging') return false;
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
    return p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q);
  });

  const filteredCmrs = data.clientMaterialReceipts.filter((cmr) => {
    for (const fk of activeFilters) {
      if (fk === 'waiting_client' && cmr.state !== 'waiting_client') return false;
      if (fk === 'qc_checking' && cmr.state !== 'qc_checking') return false;
      if (fk === 'received' && cmr.state !== 'received') return false;
    }
    const clientName = partnerMap.get(cmr.clientId)?.name || '';
    const prodName = productMap.get(cmr.productId)?.name || '';
    for (const cf of customFilters) {
      const needle = cf.value.trim().toLowerCase();
      if (!needle) continue;
      const target =
        cf.field === 'client'
          ? clientName
          : cf.field === 'product'
            ? prodName
            : cmr.receiptNumber;
      if (!target.toLowerCase().includes(needle)) return false;
    }
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      cmr.receiptNumber.toLowerCase().includes(q) ||
      clientName.toLowerCase().includes(q) ||
      prodName.toLowerCase().includes(q)
    );
  });

  const selectedPo: PurchaseOrder | null =
    selectedPoId !== null
      ? data.purchaseOrders.find((p) => p.id === selectedPoId) || null
      : null;

  const currentIdx = selectedPo
    ? data.purchaseOrders.findIndex((p) => p.id === selectedPo.id)
    : -1;

  const subTitleMap: Record<PurchaseSubMenu, string> = {
    rfq: t('purchase.view.subTitleRfq'),
    po: t('purchase.view.subTitlePo'),
    vendors: t('purchase.view.subTitleVendors'),
    cmr: t('purchase.view.subTitleCmr'),
    pr_shortage: t('purchase.view.subTitlePrShortage'),
    vendor_returns: t('purchase.view.subTitleVendorReturns'),
    products: t('purchase.view.subTitleProducts'),
    reporting: t('purchase.view.subTitleReporting'),
    config_settings: t('purchase.view.subTitleConfigSettings'),
    config_pricelists: t('purchase.view.subTitleConfigPricelists'),
    config_categories: t('purchase.view.subTitleConfigCategories'),
  };

  const isOrderMenu = subMenu === 'rfq' || subMenu === 'po';

  const openFormForPo = (po: PurchaseOrder) => {
    setPrDraftForPo(null);
    setIsCreatingNew(false);
    setSelectedPoId(po.id);
    setViewMode('form');
  };

  const openNewRfq = (draft?: {
    productId?: number | null;
    qty?: number;
    sourceMoId?: number | null;
    sourcePrIds?: number[];
    buyerCompanyId?: number | null;
    poScope?: 'trading_procurement' | 'intercompany_maklon' | 'shi_operational';
    notes?: string;
    lines?: PurchaseOrderLinePayload[];
  }) => {
    setPrDraftForPo(draft || null);
    setSelectedPoId(null);
    setIsCreatingNew(true);
    if (!isOrderMenu) {
      onChangeSubMenu('rfq');
    }
    setViewMode('form');
  };

  const filteredPrs = (data.purchaseRequests || []).filter((pr) => {
    if (filterMoId && pr.sourceMoId !== filterMoId) return false;
    for (const fk of activeFilters) {
      if (fk === 'pending_approval' && pr.approvalStatus !== 'pending_approval') return false;
      if (fk === 'approved' && pr.approvalStatus !== 'approved') return false;
      if (fk === 'rejected' && pr.approvalStatus !== 'rejected') return false;
    }
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    const compName = productMap.get(pr.componentId)?.name || '';
    const moNum = pr.sourceMoId ? moMap.get(pr.sourceMoId)?.moNumber || '' : '';
    return (
      pr.prNumber.toLowerCase().includes(q) ||
      compName.toLowerCase().includes(q) ||
      moNum.toLowerCase().includes(q) ||
      (pr.notes || '').toLowerCase().includes(q)
    );
  });

  const totalSpend = data.purchaseOrders
    .filter((p) => p.state !== 'cancelled')
    .reduce((s, p) => s + p.totalCost, 0);

  if (subMenu === 'products' && productFormMode !== 'list') {
    const selectedProduct =
      selectedProductId !== null ? productMap.get(selectedProductId) || null : null;
    return (
      <OdooProductFormSheet
        data={data}
        selectedProduct={productFormMode === 'edit' ? selectedProduct : null}
        isNew={productFormMode === 'new'}
        busyId={busyId}
        defaultCategory="raw_material"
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

  const rowPad = getOdooListRowPad(data.appSettings?.uiDensity);
  const purchaseKpiStrip = (
    <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
      {/* Left Matrix: Untuk Dikirim / Menunggu / Terlambat × Semua RFQ / RFQ Saya */}
      <div className="overflow-x-auto">
        <div className="grid grid-cols-[88px_repeat(3,minmax(108px,1fr))] gap-1.5 min-w-[420px] items-center">
          <div />
          <div className="text-[11px] font-medium text-center text-slate-600 dark:text-slate-300 px-1">
            {t('purchase.view.kpiToSend')}
          </div>
          <div className="text-[11px] font-medium text-center text-slate-600 dark:text-slate-300 px-1">
            {t('purchase.view.kpiWaiting')}
          </div>
          <div className="text-[11px] font-medium text-center text-slate-600 dark:text-slate-300 px-1">
            {t('purchase.view.kpiLate')}
          </div>

          <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 pr-2 whitespace-nowrap">
            {t('purchase.view.kpiAllRfqs')}
          </div>
          <button
            type="button"
            onClick={() => toggleKpiCell('all', 'rfq')}
            className={`px-4 py-1.5 rounded border text-center transition-colors ${
              kpiScope === 'all' && kpiFilter === 'rfq'
                ? UI_CONTRAST.kpiCard.amber.active
                : UI_CONTRAST.kpiCard.amber.idle
            }`}
          >
            <div className={UI_CONTRAST.kpiCard.amber.value}>{countAllToSend}</div>
          </button>
          <button
            type="button"
            onClick={() => toggleKpiCell('all', 'sent')}
            className={`px-4 py-1.5 rounded border text-center transition-colors ${
              kpiScope === 'all' && kpiFilter === 'sent'
                ? UI_CONTRAST.kpiCard.indigo.active
                : UI_CONTRAST.kpiCard.indigo.idle
            }`}
          >
            <div className={UI_CONTRAST.kpiCard.indigo.value}>{countAllWaiting}</div>
          </button>
          <button
            type="button"
            onClick={() => toggleKpiCell('all', 'late_rfq')}
            className={`px-4 py-1.5 rounded border text-center transition-colors ${
              kpiScope === 'all' && kpiFilter === 'late_rfq'
                ? 'bg-rose-100 border-rose-400 dark:bg-rose-500/20 dark:border-rose-400/70'
                : 'bg-[#FDECEF] border-rose-200/80 hover:border-rose-300 dark:bg-slate-800/90 dark:border-slate-700 dark:hover:border-rose-400/50'
            }`}
          >
            <div
              className={`text-sm font-bold font-mono tabular-nums ${
                countAllLate > 0
                  ? 'text-red-600 dark:text-rose-400'
                  : 'text-slate-900 dark:text-slate-100'
              }`}
            >
              {countAllLate}
            </div>
          </button>

          <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 pr-2 whitespace-nowrap">
            {t('purchase.view.kpiMyRfqs')}
          </div>
          <button
            type="button"
            onClick={() => toggleKpiCell('mine', 'rfq')}
            className={`px-4 py-1.5 rounded border text-center transition-colors ${
              kpiScope === 'mine' && kpiFilter === 'rfq'
                ? UI_CONTRAST.kpiCard.amber.active
                : 'bg-slate-50 border-slate-200 hover:border-orange-300 dark:bg-slate-800/75 dark:border-slate-700 dark:hover:border-amber-500/50'
            }`}
          >
            <div className="text-sm font-bold font-mono tabular-nums text-amber-900 dark:text-amber-300">
              {countMyToSend}
            </div>
          </button>
          <button
            type="button"
            onClick={() => toggleKpiCell('mine', 'sent')}
            className={`px-4 py-1.5 rounded border text-center transition-colors ${
              kpiScope === 'mine' && kpiFilter === 'sent'
                ? UI_CONTRAST.kpiCard.indigo.active
                : 'bg-slate-50 border-slate-200 hover:border-violet-300 dark:bg-slate-800/75 dark:border-slate-700 dark:hover:border-indigo-400/50'
            }`}
          >
            <div className="text-sm font-bold font-mono tabular-nums text-violet-900 dark:text-indigo-300">
              {countMyWaiting}
            </div>
          </button>
          <button
            type="button"
            onClick={() => toggleKpiCell('mine', 'late_rfq')}
            className={`px-4 py-1.5 rounded border text-center transition-colors ${
              kpiScope === 'mine' && kpiFilter === 'late_rfq'
                ? 'bg-rose-100 border-rose-400 dark:bg-rose-500/20 dark:border-rose-400/70'
                : 'bg-slate-50 border-slate-200 hover:border-rose-300 dark:bg-slate-800/75 dark:border-slate-700 dark:hover:border-rose-400/50'
            }`}
          >
            <div
              className={`text-sm font-bold font-mono tabular-nums ${
                countMyLate > 0
                  ? 'text-red-600 dark:text-rose-400'
                  : 'text-slate-900 dark:text-slate-100'
              }`}
            >
              {countMyLate}
            </div>
          </button>
        </div>
      </div>

      {/* Right KPI Box matching Sales > Orders with Period Filter */}
      <div className={`${UI_CONTRAST.kpiCard.neutral.surface} rounded px-4 py-2 flex flex-wrap items-center gap-4 text-xs`}>
        <div
          ref={kpiMenuRef}
          className="relative border-r border-slate-200 dark:border-slate-700 pr-4"
        >
          <button
            type="button"
            onClick={() => setShowKpiRangeMenu((o) => !o)}
            className="flex items-center gap-1.5 text-slate-700 dark:text-slate-200 font-medium hover:text-[#2E7D32] dark:hover:text-emerald-300 whitespace-nowrap"
          >
            <Calendar className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
            <span>{kpiRangeLabel}</span>
            <ChevronDown className="w-3 h-3 text-slate-400" />
          </button>
          {showKpiRangeMenu && (
            <div className="absolute left-0 top-full mt-2 w-40 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded shadow-lg py-1 z-40">
              {(
                [
                  { id: '7d', label: t('purchase.view.kpiRange7d') },
                  { id: '30d', label: t('purchase.view.kpiRange30d') },
                  { id: 'month', label: t('purchase.view.kpiRangeMonth') },
                  { id: 'all', label: t('purchase.view.kpiRangeAll') },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleSelectKpiRange(opt.id)}
                  className={`w-full text-left px-3 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-700/70 flex items-center justify-between ${
                    kpiRange === opt.id
                      ? 'text-[#2E7D32] dark:text-emerald-300 font-semibold'
                      : 'text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <span>{opt.label}</span>
                  {kpiRange === opt.id && <Check className="w-3 h-3" />}
                </button>
              ))}
            </div>
          )}
        </div>

        <div>
          <div className={UI_CONTRAST.kpiCard.neutral.label}>
            {t('purchase.view.kpiAvgOrderValue')}
          </div>
          <div className={UI_CONTRAST.kpiCard.neutral.value}>
            {avgOrderBase.length > 0 ? formatIDR(avgOrderValue) : '-'}
          </div>
        </div>
        <div>
          <div className={UI_CONTRAST.kpiCard.neutral.label}>
            {t('purchase.view.kpiPurchasedPeriod', { period: kpiPeriodSuffix })}
          </div>
          <div className={UI_CONTRAST.kpiCard.neutral.value}>
            {formatIDR(purchasedLast7Days)}
          </div>
        </div>
        <div>
          <div className={UI_CONTRAST.kpiCard.neutral.label}>
            {t('purchase.view.kpiLeadTime')}
          </div>
          <div className={UI_CONTRAST.kpiCard.neutral.value}>
            {avgLeadTimeDays !== null
              ? t('purchase.view.kpiDays', { n: avgLeadTimeDays.toFixed(1) })
              : '-'}
          </div>
        </div>
        <div>
          <div className={UI_CONTRAST.kpiCard.neutral.label}>
            {t('purchase.view.kpiRfqsSentPeriod', { period: kpiPeriodSuffix })}
          </div>
          <div className={UI_CONTRAST.kpiCard.neutral.value}>{rfqsSentLast7Days}</div>
        </div>
      </div>
    </div>
  );

  return (
    <OdooListPage
      rawBody={!(isOrderMenu && viewMode === 'list')}
      bodyClassName="flex-1 w-full min-w-0"
      tableScrollClassName="max-h-[calc(100vh-175px)]"
      kpiStrip={isOrderMenu && viewMode === 'list' ? purchaseKpiStrip : undefined}
      toolbar={{
        leftContent: (
          <div className="flex flex-wrap items-center gap-2">
            {(isOrderMenu || subMenu === 'products' || subMenu === 'vendors') && (
              <button
                type="button"
                onClick={() => {
                  if (subMenu === 'products') {
                    setSelectedProductId(null);
                    setProductFormMode('new');
                  } else if (subMenu === 'vendors') onOpenNewPartner();
                  else openNewRfq();
                }}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                  viewMode === 'form'
                    ? 'bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
                    : 'text-white'
                }`}
                style={viewMode === 'form' ? undefined : { backgroundColor: accentColor }}
              >
                {viewMode !== 'form' && <Plus className="w-3.5 h-3.5" />}
                <span>{t('purchase.view.btnNew')}</span>
              </button>
            )}

            {isOrderMenu && viewMode !== 'form' && (
              <>
                <button
                  type="button"
                  onClick={() => setShowUploadModal(true)}
                  className="px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-800 dark:text-slate-100 rounded hover:bg-slate-50 dark:hover:bg-slate-700 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{t('purchase.view.btnUpload')}</span>
                </button>
                {viewMode === 'list' && (
                  <button
                    type="button"
                    onClick={() => setShowExportModal(true)}
                    title={t('purchase.view.exportFilteredTitle')}
                    className="px-2.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 rounded hover:bg-slate-50 dark:hover:bg-slate-700 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{t('purchase.view.btnExport')}</span>
                  </button>
                )}
              </>
            )}

            {viewMode === 'form' && isOrderMenu ? (
              <div className="leading-tight ml-1">
                <button
                  type="button"
                  onClick={() => {
                    setViewMode('list');
                    setSelectedPoId(null);
                    setIsCreatingNew(false);
                  }}
                  className="text-[11px] font-medium text-[#017E84] dark:text-teal-400 hover:underline block"
                >
                  {subTitleMap[subMenu]}
                </button>
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 font-mono">
                  {isCreatingNew ? t('purchase.form.newDoc') : selectedPo?.poNumber}
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-1 ml-1">
                <h1 className="text-sm font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                  {subTitleMap[subMenu]}
                </h1>
                <MoreVertical className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
              </div>
            )}
          </div>
        ),
        selection:
          isOrderMenu && viewMode === 'list' && selectedCount > 0
            ? {
                count: selectedCount,
                onClear: clearPoSelection,
                disabled: bulkBusy !== null,
                menuLabel: t('selection.actions'),
                primaryActions: [
                  {
                    id: 'bulk-bills',
                    label:
                      bulkBusy === 'bills'
                        ? t('purchase.view.creatingBills')
                        : t('purchase.view.createBills'),
                    disabled: !onBulkCreateVendorBills,
                    icon:
                      bulkBusy === 'bills' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      ) : (
                        <Receipt className="w-3.5 h-3.5 shrink-0" />
                      ),
                    onClick: handleBulkCreateBills,
                  },
                ],
                printActions: [
                  {
                    id: 'print-po',
                    label: t('purchase.view.printPo'),
                    disabled: !onBulkPrintPosPdf,
                    icon: <FileText className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />,
                    onClick: () => handleBulkPrint('purchase_order'),
                  },
                  {
                    id: 'print-rfq',
                    label: t('purchase.view.printRfq'),
                    disabled: !onBulkPrintPosPdf,
                    icon: <FileText className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />,
                    onClick: () => handleBulkPrint('rfq'),
                  },
                ],
                menuActions: [
                  {
                    id: 'export',
                    label: t('purchase.view.btnExport'),
                    icon: <Download className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />,
                    onClick: () => setShowExportModal(true),
                  },
                  {
                    id: 'spreadsheet-csv',
                    label: t('purchase.view.actionSpreadsheet'),
                    icon: <Table2 className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />,
                    onClick: exportQuickSpreadsheetCsv,
                  },
                  {
                    id: 'duplicate',
                    label:
                      bulkBusy === 'duplicate'
                        ? t('purchase.view.duplicating')
                        : t('purchase.view.actionDuplicate'),
                    disabled: duplicableSelectedPos.length === 0,
                    title:
                      duplicableSelectedPos.length === 0
                        ? t('purchase.view.dupReadOnlyTitle')
                        : undefined,
                    icon: <Copy className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />,
                    onClick: handleBulkDuplicatePos,
                  },
                  {
                    id: 'delete',
                    label: t('common.delete'),
                    danger: true,
                    disabled: !onBulkDeletePos || deletableSelectedPos.length === 0,
                    title:
                      deletableSelectedPos.length === 0
                        ? t('purchase.view.delOnlyRfqTitle')
                        : undefined,
                    icon: <Trash2 className="w-3.5 h-3.5 shrink-0" />,
                    onClick: () => setShowDeleteConfirmModal(true),
                  },
                  {
                    id: 'cancel',
                    label:
                      bulkBusy === 'cancel'
                        ? t('purchase.view.cancelling')
                        : t('common.cancel'),
                    disabled: cancellableSelectedPos.length === 0,
                    title:
                      cancellableSelectedPos.length === 0
                        ? t('purchase.view.cancelDisabledTitle')
                        : undefined,
                    icon: <Ban className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />,
                    onClick: () =>
                      handleBulkStateTransition(
                        'cancel',
                        'cancelled',
                        cancellableSelectedPos,
                        t('purchase.view.cancelSummaryTitle'),
                        t('purchase.view.cancelOkMsg')
                      ),
                  },
                  {
                    id: 'email',
                    label: t('purchase.view.actionEmail'),
                    disabled: emailEligiblePos.length === 0,
                    icon: <Mail className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />,
                    onClick: handleOpenPoEmailModal,
                  },
                  {
                    id: 'mark-sent',
                    label:
                      bulkBusy === 'send'
                        ? t('purchase.form.processing')
                        : t('purchase.view.actionMarkSent'),
                    disabled: markSentEligiblePos.length === 0,
                    title:
                      markSentEligiblePos.length === 0
                        ? t('purchase.view.markSentDisabledTitle')
                        : undefined,
                    icon: <Send className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />,
                    onClick: () =>
                      handleBulkStateTransition(
                        'send',
                        'sent',
                        markSentEligiblePos,
                        t('purchase.view.sendSummaryTitle'),
                        t('purchase.view.sendOkMsg')
                      ),
                  },
                  {
                    id: 'confirm',
                    label:
                      bulkBusy === 'confirm'
                        ? t('purchase.view.confirming')
                        : t('purchase.view.actionConfirm'),
                    disabled: confirmEligiblePos.length === 0,
                    title:
                      confirmEligiblePos.length === 0
                        ? t('purchase.view.confirmDisabledTitle')
                        : undefined,
                    icon: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />,
                    onClick: () =>
                      handleBulkStateTransition(
                        'confirm',
                        'ordered',
                        confirmEligiblePos,
                        t('purchase.view.confirmSummaryTitle'),
                        t('purchase.view.confirmOkMsg')
                      ),
                  },
                  {
                    id: 'whatsapp',
                    label: t('purchase.view.actionWhatsApp'),
                    icon: <MessageCircle className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />,
                    onClick: () => setShowWhatsAppModal(true),
                  },
                ],
              }
            : undefined,
        searchBar:
          viewMode !== 'form' && subMenu !== 'reporting' && !subMenu.startsWith('config_') ? (
            <OdooSearchBar
              storageKey={`herbamaklon_purchase_${subMenu}`}
              accentColor={accentColor}
              search={search}
              onSearchChange={setSearch}
              filterSections={
                isOrderMenu
                  ? [
                      [{ key: 'my_purchases', label: t('purchase.view.fltMyPurchases') }],
                      [
                        { key: 'rfq', label: getStateLabel(PO_STATE_LABEL, 'rfq', language).label },
                        { key: 'sent', label: getStateLabel(PO_STATE_LABEL, 'sent', language).label },
                        { key: 'ordered', label: getStateLabel(PO_STATE_LABEL, 'ordered', language).label },
                        { key: 'received', label: getStateLabel(PO_STATE_LABEL, 'received', language).label },
                      ],
                      [
                        { key: 'to_approve', label: t('purchase.view.fltToApprove') },
                        { key: 'late_rfq', label: t('purchase.view.fltLateRfq') },
                        { key: 'late_receipt', label: t('purchase.view.fltLateReceipt') },
                        { key: 'unacked', label: t('purchase.view.fltUnacked') },
                      ],
                      [
                        {
                          key: 'rfq_date',
                          label: t('purchase.view.fltRfqDate'),
                          children: [
                            { key: 'rfq_today', label: t('purchase.view.fltToday') },
                            { key: 'rfq_7d', label: t('purchase.view.flt7d') },
                            { key: 'rfq_month', label: t('purchase.view.fltMonth') },
                          ],
                        },
                        {
                          key: 'order_date',
                          label: t('purchase.view.fltOrderDate'),
                          children: [
                            { key: 'date_today', label: t('purchase.view.fltToday') },
                            { key: 'date_7d', label: t('purchase.view.flt7d') },
                            { key: 'date_month', label: t('purchase.view.fltMonth') },
                            { key: 'date_year', label: t('purchase.view.fltYear') },
                          ],
                        },
                      ],
                    ]
                  : subMenu === 'vendors'
                    ? [
                        [
                          { key: 'both', label: t('purchase.view.fltVendorBoth') },
                          { key: 'has_email', label: t('purchase.view.fltHasEmail') },
                        ],
                      ]
                    : subMenu === 'cmr'
                      ? [
                          [
                            { key: 'waiting_client', label: t('purchase.view.fltWaitingClient') },
                            { key: 'qc_checking', label: t('purchase.view.fltQcChecking') },
                            { key: 'received', label: t('purchase.view.fltReceived') },
                          ],
                        ]
                      : subMenu === 'pr_shortage'
                        ? [
                            [
                              { key: 'pending_approval', label: t('purchase.view.fltPendingApproval') },
                              { key: 'approved', label: t('purchase.view.fltApprovedReady') },
                              { key: 'rejected', label: t('purchase.view.fltRejected') },
                            ],
                          ]
                        : subMenu === 'vendor_returns'
                          ? [
                              [
                                { key: 'waiting_purchasing', label: t('purchase.view.fltWaitingPurchasing') },
                                { key: 'contacted', label: t('purchase.view.fltVendorContacted') },
                                { key: 'waiting_pickup', label: t('purchase.view.fltWaitingPickup') },
                                { key: 'partially_returned', label: t('purchase.view.fltPartialReturn') },
                                { key: 'completed', label: t('purchase.view.fltCompleted') },
                              ],
                            ]
                          : [
                              [
                                { key: 'raw_material', label: t('purchase.view.fltRawMaterial') },
                                { key: 'packaging', label: t('purchase.view.fltPackaging') },
                              ],
                              [
                                { key: 'factory', label: t('purchase.view.fltFactory') },
                                { key: 'client_consigned', label: t('purchase.view.fltClientConsigned') },
                              ],
                            ]
              }
              activeFilters={
                kpiFilter !== 'all' && !activeFilters.includes(kpiFilter)
                  ? [...activeFilters, kpiFilter]
                  : activeFilters
              }
              onToggleFilter={togglePoFilter}
              extraChips={
                isOrderMenu && kpiRangeAppliedToList && kpiRange !== 'all'
                  ? [
                      {
                        key: 'kpi-range',
                        label: kpiRangeLabel,
                        removeAriaLabel: t('purchase.view.kpiRangeRemoveAria', {
                          label: kpiRangeLabel,
                        }),
                        onRemove: () => handleSelectKpiRange('all'),
                      },
                    ]
                  : undefined
              }
              customFilterFields={
                isOrderMenu
                  ? [
                      { key: 'vendor', label: t('purchase.view.colVendor') },
                      { key: 'poNumber', label: t('purchase.view.cfPoRef') },
                      { key: 'product', label: t('purchase.view.cfProduct') },
                      { key: 'sourceMo', label: t('purchase.view.cfRefMo') },
                    ]
                  : subMenu === 'vendors'
                    ? [
                        { key: 'name', label: t('purchase.view.cfVendorName') },
                        { key: 'city', label: t('purchase.view.cfCity') },
                        { key: 'email', label: t('purchase.view.cfEmail') },
                      ]
                    : subMenu === 'cmr'
                      ? [
                          { key: 'receiptNumber', label: t('purchase.view.cfReceiptNo') },
                          { key: 'client', label: t('purchase.view.cfClientOwner') },
                          { key: 'product', label: t('purchase.view.cfProduct') },
                        ]
                      : [
                          { key: 'name', label: t('purchase.view.cfProdName') },
                          { key: 'sku', label: t('purchase.view.cfSku') },
                          { key: 'uom', label: t('purchase.view.cfUom') },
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
                isOrderMenu
                  ? [
                      { key: 'vendor', label: t('purchase.view.colVendor') },
                      { key: 'buyer', label: t('purchase.view.colBuyer') },
                      { key: 'status', label: t('common.status') },
                      {
                        key: 'rfq_date_grp',
                        label: t('purchase.view.fltRfqDate'),
                        children: [
                          { key: 'rfq_year', label: t('purchase.view.grpYear') },
                          { key: 'rfq_month', label: t('purchase.view.grpMonth') },
                          { key: 'rfq_day', label: t('purchase.view.grpDay') },
                        ],
                      },
                      {
                        key: 'deadline_date_grp',
                        label: t('purchase.view.colDeadline'),
                        children: [
                          { key: 'date_year', label: t('purchase.view.grpYear') },
                          { key: 'date_month', label: t('purchase.view.grpMonth') },
                          { key: 'date_day', label: t('purchase.view.grpDay') },
                        ],
                      },
                      { key: 'product', label: t('purchase.view.cfProduct'), section: 'custom' },
                      { key: 'sourceMo', label: t('purchase.view.grpSourceMo'), section: 'custom' },
                    ]
                  : subMenu === 'vendors'
                    ? [
                        { key: 'city', label: t('purchase.view.cfCity') },
                        { key: 'partnerType', label: t('purchase.view.grpPartnerRole') },
                      ]
                    : subMenu === 'cmr'
                      ? [
                          { key: 'client', label: t('purchase.view.cfClientOwner') },
                          { key: 'status', label: t('common.status') },
                        ]
                      : [
                          { key: 'category', label: t('purchase.view.grpCategory') },
                          { key: 'ownership', label: t('purchase.view.grpOwnership') },
                        ]
              }
              groupBy={groupBy}
              onChangeGroupBy={setGroupBy}
              onApplyAll={({ filters, groupBy: g, query }) => {
                setKpiFilter('all');
                setActiveFilters(filters);
                setGroupBy(g);
                setSearch(query);
              }}
            />
          ) : undefined,
        rightContent:
          isOrderMenu && viewMode !== 'form' ? (
            <div className="flex items-center gap-2 shrink-0">
              {viewMode === 'list' && groupBy && groupedPos.length > 0 && (
                <div className="flex items-center border border-slate-300 dark:border-slate-600 rounded overflow-hidden bg-white dark:bg-slate-800 text-[11px] font-medium">
                  <button
                    type="button"
                    onClick={() => {
                      const next: Record<string, boolean> = {};
                      groupedPos.forEach((g) => {
                        next[g.key] = true;
                      });
                      setExpandedGroups(next);
                    }}
                    className="px-2 py-1 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap"
                  >
                    {t('purchase.view.expandAllGroups')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setExpandedGroups({})}
                    className="px-2 py-1 border-l border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap"
                  >
                    {t('purchase.view.collapseAllGroups')}
                  </button>
                </div>
              )}
              {viewMode === 'list' && (
                <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                  <span className="font-mono tabular-nums whitespace-nowrap">
                    {totalPoCount === 0
                      ? '0 / 0'
                      : `${pageStartIdx + 1}-${pageEndIdx} / ${totalPoCount}`}
                  </span>
                  <div className="flex items-center border border-slate-300 dark:border-slate-600 rounded overflow-hidden bg-white dark:bg-slate-800">
                    <button
                      type="button"
                      disabled={safePage <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      title={t('purchase.view.prevPage')}
                      className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={safePage >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      title={t('purchase.view.nextPage')}
                      className="p-1.5 border-l border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
              <div className="flex items-center border border-slate-300 dark:border-slate-600 rounded overflow-hidden bg-white dark:bg-slate-800 shrink-0">
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  title={t('purchase.view.viewList')}
                  className={`p-1.5 ${
                    viewMode === 'list'
                      ? 'bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-slate-100'
                      : 'text-slate-500 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/70'
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('kanban')}
                  title={t('purchase.view.viewKanban')}
                  className={`p-1.5 border-l border-slate-300 dark:border-slate-600 ${
                    viewMode === 'kanban'
                      ? 'bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-slate-100'
                      : 'text-slate-500 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/70'
                  }`}
                >
                  <Columns3 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onChangeSubMenu('config_pricelists')}
                  title={t('purchase.view.subTitleConfigPricelists')}
                  className="p-1.5 border-l border-slate-300 dark:border-slate-600 text-slate-500 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/70"
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onChangeSubMenu('reporting')}
                  title={t('purchase.view.subTitleReporting')}
                  className="p-1.5 border-l border-slate-300 dark:border-slate-600 text-slate-500 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/70"
                >
                  <BarChart3 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  title={t('purchase.view.viewSchedule')}
                  className="p-1.5 border-l border-slate-300 dark:border-slate-600 text-slate-500 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/70"
                >
                  <Calendar className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onChangeSubMenu('cmr')}
                  title={t('purchase.view.subTitleCmr')}
                  className="p-1.5 border-l border-slate-300 dark:border-slate-600 text-slate-500 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/70"
                >
                  <Clock className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ) : isOrderMenu && viewMode === 'form' && !isCreatingNew && selectedPo ? (
            <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 shrink-0">
              <span className="font-mono tabular-nums">
                {currentIdx + 1} / {data.purchaseOrders.length}
              </span>
              <div className="flex items-center border border-slate-300 dark:border-slate-600 rounded overflow-hidden bg-white dark:bg-slate-800">
                <button
                  type="button"
                  disabled={currentIdx <= 0}
                  onClick={() => {
                    if (currentIdx > 0) setSelectedPoId(data.purchaseOrders[currentIdx - 1].id);
                  }}
                  className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={currentIdx < 0 || currentIdx >= data.purchaseOrders.length - 1}
                  onClick={() => {
                    if (currentIdx < data.purchaseOrders.length - 1) {
                      setSelectedPoId(data.purchaseOrders[currentIdx + 1].id);
                    }
                  }}
                  className="p-1.5 border-l border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ) : undefined,
      }}
    >

      {/* BODY */}
      <>
        {/* 1. PERMINTAAN PENAWARAN & ORDER PEMBELIAN */}
        {isOrderMenu && (
          <>
            {viewMode === 'list' && (
              <>
                <table className="w-full text-left border-collapse">
                    <thead className="erp-sticky-thead">
                      <tr className={ODOO_LIST_THEAD_ROW_CLASS}>
                        <th className={`w-10 py-2.5 px-3 sticky left-0 z-20 ${ODOO_LIST_STICKY_HEADER_CELL_CLASS}`}>
                          <input
                            ref={headerCheckboxRef}
                            type="checkbox"
                            checked={allOnPageSelected}
                            onChange={toggleSelectAllOnPage}
                            aria-label={t('purchase.view.selectAllPage')}
                            className="rounded border-slate-300 dark:border-slate-600 cursor-pointer accent-emerald-600"
                          />
                        </th>
                        {colVisibility.priority && (
                          <th className="w-10 py-2.5 px-2 text-center" title={t('purchase.view.colPriority')}>
                            <Star className="w-3.5 h-3.5 inline text-slate-400 dark:text-slate-500" />
                          </th>
                        )}
                        {colVisibility.reference && (
                          <th className="py-2.5 px-3.5 whitespace-nowrap">{t('purchase.view.colReference')}</th>
                        )}
                        {colVisibility.vendor && (
                          <th className="py-2.5 px-3.5 min-w-[170px] max-w-[230px] whitespace-nowrap">{t('purchase.view.colVendor')}</th>
                        )}
                        {colVisibility.company && (
                          <th className="py-2.5 px-3 whitespace-nowrap">{t('purchase.view.colCompany')}</th>
                        )}
                        {colVisibility.buyer && (
                          <th className="py-2.5 px-3 whitespace-nowrap">{t('purchase.view.colBuyer')}</th>
                        )}
                        {colVisibility.rfqDate && (
                          <th className="py-2.5 px-3 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={toggleRfqDateSort}
                              title={
                                rfqDateSort === 'none'
                                  ? t('purchase.view.sortRfqDesc')
                                  : rfqDateSort === 'desc'
                                    ? t('purchase.view.sortRfqAsc')
                                    : t('purchase.view.sortRfqReset')
                              }
                              className="inline-flex items-center gap-1 hover:text-emerald-700 dark:hover:text-emerald-300 transition-colors"
                            >
                              <span>{t('purchase.view.colRfqDate')}</span>
                              {rfqDateSort === 'desc' ? (
                                <ArrowDown className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                              ) : rfqDateSort === 'asc' ? (
                                <ArrowUp className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                              ) : (
                                <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                              )}
                            </button>
                          </th>
                        )}
                        {colVisibility.deadline && (
                          <th className="py-2.5 px-3 whitespace-nowrap">{t('purchase.view.colDeadline')}</th>
                        )}
                        {colVisibility.activity && (
                          <th className="py-2.5 px-3.5 min-w-[210px] max-w-[300px] whitespace-nowrap">{t('purchase.view.colActivity')}</th>
                        )}
                        {colVisibility.sourceDoc && (
                          <th className="py-2.5 px-3 whitespace-nowrap">{t('purchase.view.colSourceDoc')}</th>
                        )}
                        {colVisibility.vendorRef && (
                          <th className="py-2.5 px-3 whitespace-nowrap">{t('purchase.view.colVendorRef')}</th>
                        )}
                        {colVisibility.untaxed && (
                          <th className="py-2.5 px-3 text-right whitespace-nowrap">{t('purchase.view.colUntaxed')}</th>
                        )}
                        {colVisibility.total && (
                          <th className="py-2.5 px-3 text-right whitespace-nowrap">{t('common.total')}</th>
                        )}
                        {colVisibility.hasBackorder && (
                          <th className="py-2.5 px-3 whitespace-nowrap">{t('purchase.view.colHasBackorder')}</th>
                        )}
                        {colVisibility.billingStatus && (
                          <th className="py-2.5 px-3 whitespace-nowrap">{t('purchase.view.colBillingStatus')}</th>
                        )}
                        {colVisibility.status && (
                          <th className="py-2.5 px-3 whitespace-nowrap">{t('common.status')}</th>
                        )}
                        <th
                          className={`min-w-[128px] py-2.5 px-3 text-right whitespace-nowrap sticky right-0 z-20 border-l border-slate-200 dark:border-slate-700 ${ODOO_LIST_STICKY_HEADER_CELL_CLASS}`}
                        >
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <span>{t('purchase.view.colAction')}</span>
                            <button
                              type="button"
                              onClick={() => setShowColMenu((p) => !p)}
                              className="p-1 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 rounded hover:bg-slate-200/70 dark:hover:bg-slate-800"
                              title={t('purchase.view.configureColumns')}
                            >
                              <SlidersHorizontal className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {showColMenu && (
                            <div className="absolute right-2 top-full mt-1 w-56 max-h-96 overflow-y-auto bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded shadow-lg p-2 z-40 text-left font-normal text-slate-700 dark:text-slate-200">
                              <div className="flex items-center justify-between px-2 pb-1.5 mb-1 border-b border-slate-100 dark:border-slate-700">
                                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                  {t('purchase.view.colConfigTitle')}
                                </span>
                                <button
                                  type="button"
                                  onClick={resetPoCols}
                                  className="text-[11px] text-emerald-700 dark:text-emerald-400 hover:underline"
                                >
                                  {t('common.reset')}
                                </button>
                              </div>
                              {PO_COL_OPTIONS.map((opt) => (
                                <label
                                  key={opt.key}
                                  className="flex items-center gap-2 px-2 py-1 hover:bg-slate-50 dark:hover:bg-slate-700/70 rounded cursor-pointer text-xs"
                                >
                                  <input
                                    type="checkbox"
                                    checked={colVisibility[opt.key]}
                                    onChange={() => togglePoCol(opt.key)}
                                  />
                                  <span className="flex-1">{t(opt.labelKey)}</span>
                                  {opt.optional && (
                                    <span className="text-[10px] text-slate-400 dark:text-slate-500">
                                      {t('purchase.view.optionalTag')}
                                    </span>
                                  )}
                                </label>
                              ))}
                            </div>
                          )}
                        </th>
                      </tr>
                    </thead>

                    <tbody className={ODOO_LIST_TBODY_CLASS}>
                      {isLoading ? (
                        <SkeletonTable bodyOnly rows={6} cols={visiblePoColCount} />
                      ) : groupedPos.map((grp) => {
                        const isExpanded = !groupBy || Boolean(expandedGroups[grp.key]);
                        const grpSum = grp.rows.reduce((s, p) => s + p.totalCost, 0);
                        const grpIds = grp.rows.map((p) => p.id);
                        const allGrpSelected =
                          grpIds.length > 0 && grpIds.every((id) => selectedPoIds.has(id));
                        const someGrpSelected =
                          grpIds.some((id) => selectedPoIds.has(id)) && !allGrpSelected;
                        return (
                          <Fragment key={grp.key}>
                            {groupBy && (
                              <tr className={ODOO_LIST_GROUP_ROW_CLASS}>
                                <td colSpan={visiblePoColCount} className="py-2 px-3">
                                  <div className="flex items-center justify-between gap-3">
                                    <div className="flex items-center gap-2 min-w-0">
                                      <input
                                        type="checkbox"
                                        checked={allGrpSelected}
                                        ref={(el) => {
                                          if (el) el.indeterminate = someGrpSelected;
                                        }}
                                        onChange={() => poSelection.toggleMany(grpIds)}
                                        onClick={(e) => e.stopPropagation()}
                                        aria-label={t('purchase.view.selectGroupAria', {
                                          label: grp.label,
                                        })}
                                        className="rounded border-slate-300 dark:border-slate-600 cursor-pointer accent-emerald-600 shrink-0"
                                      />
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setExpandedGroups((prev) => ({
                                            ...prev,
                                            [grp.key]: !prev[grp.key],
                                          }))
                                        }
                                        className="flex items-center gap-2 hover:text-[#2E7D32] dark:hover:text-emerald-300 min-w-0 text-left"
                                      >
                                        <ChevronDown
                                          className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                                            isExpanded ? '' : '-rotate-90'
                                          }`}
                                        />
                                        <span className="truncate">
                                          {grp.label} ({grp.rows.length})
                                        </span>
                                      </button>
                                    </div>
                                    <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0">
                                      {formatIDR(grpSum)}
                                    </span>
                                  </div>
                                </td>
                              </tr>
                            )}
                            {isExpanded &&
                              grp.rows.map((po) => {
                                const supplier = partnerMap.get(po.supplierId);
                                const prod = po.productId ? productMap.get(po.productId) : undefined;
                                const poLines = poLinesByPoId.get(po.id) || [];
                                const firstLineDesc =
                                  prod?.name || poLines[0]?.description || t('purchase.form.defaultItemPo');
                                const firstLineUom = prod?.uom || poLines[0]?.uom || 'Unit';
                                const mo = po.sourceMoId ? moMap.get(po.sourceMoId) : null;
                                const isIcMaklon = po.poScope === 'intercompany_maklon';
                                const buyerCo = companyMap.get(
                                  po.buyerCompanyId ?? po.companyId ?? 0
                                );
                                const linkedShiSo = shiSoByIntercompanyPoId.get(po.id);
                                const st = getStateLabel(PO_STATE_LABEL, po.state, language);
                                const isLate =
                                  po.state !== 'received' && po.expectedDate < todayIso;

                                const isSelected = selectedPoIds.has(po.id);
                                return (
                                  <tr
                                    key={po.id}
                                    onClick={() => openFormForPo(po)}
                                    className={`group cursor-pointer transition-colors ${
                                      isSelected
                                        ? SELECTED_ROW_CLASS
                                        : ODOO_LIST_ROW_HOVER_CLASS
                                    }`}
                                  >
                                    <td
                                      className={`${rowPad} sticky left-0 z-10 ${
                                        isSelected
                                          ? SELECTED_STICKY_CELL_CLASS
                                          : ODOO_LIST_STICKY_BODY_CELL_CLASS
                                      }`}
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      <input
                                        type="checkbox"
                                        checked={isSelected}
                                        onChange={() => toggleSelectPo(po.id)}
                                        aria-label={t('purchase.view.selectRow', { doc: po.poNumber })}
                                        className="rounded border-slate-300 dark:border-slate-600 cursor-pointer accent-emerald-600"
                                      />
                                    </td>
                                    {colVisibility.priority && (
                                      <td
                                        className="py-2.5 px-2 text-center"
                                        onClick={(e) => e.stopPropagation()}
                                      >
                                        <button
                                          type="button"
                                          disabled={
                                            !onTogglePoPriority ||
                                            busyId === `priority-po-${po.id}` ||
                                            (isShiCompany && isIcMaklon)
                                          }
                                          onClick={() =>
                                            onTogglePoPriority?.(po.id, !po.priority)
                                          }
                                          title={
                                            isShiCompany && isIcMaklon
                                              ? t('purchase.view.priorityReadOnly')
                                              : po.priority
                                                ? t('purchase.view.priorityRemove')
                                                : t('purchase.view.priorityAdd')
                                          }
                                          className="p-1 rounded hover:bg-amber-50 dark:hover:bg-amber-500/15 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                                        >
                                          <Star
                                            className={`w-4 h-4 ${
                                              po.priority
                                                ? 'fill-amber-400 text-amber-500 dark:fill-amber-400 dark:text-amber-300'
                                                : 'text-slate-300 dark:text-slate-600 hover:text-amber-400'
                                            }`}
                                          />
                                        </button>
                                      </td>
                                    )}
                                    {colVisibility.reference && (
                                      <td className={`${rowPad} font-mono font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap`}>
                                        <div className="inline-flex items-center gap-1.5">
                                          <span>{po.poNumber}</span>
                                          {isIcMaklon && (
                                            <span className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 dark:bg-amber-500/20 dark:border-amber-500/35 text-[10px] font-sans font-semibold text-amber-800 dark:text-amber-300 inline-flex items-center gap-1">
                                              <Building2 className="w-2.5 h-2.5" />
                                              {buyerCo?.shortName || buyerCo?.code || 'Maklon'}
                                            </span>
                                          )}
                                        </div>
                                      </td>
                                    )}
                                    {colVisibility.vendor && (
                                      <td
                                        className={`${rowPad} font-medium text-slate-900 dark:text-slate-100 min-w-[170px] max-w-[230px]`}
                                        title={supplier?.name || '-'}
                                      >
                                        <div className="truncate">{supplier?.name || '-'}</div>
                                      </td>
                                    )}
                                    {colVisibility.company && (
                                      <td className={`${rowPad} text-slate-700 dark:text-slate-300 whitespace-nowrap`}>
                                        {buyerCo?.shortName || buyerCo?.code || '-'}
                                      </td>
                                    )}
                                    {colVisibility.buyer && (() => {
                                      const buyerLabel = buyerCo ? buyerCo.shortName : buyerName;
                                      const buyerTitle = buyerCo?.code
                                        ? `${buyerCo.code} · ${buyerCo.shortName}`
                                        : buyerLabel;
                                      return (
                                        <td
                                          className={`${rowPad} max-w-[190px]`}
                                          title={buyerTitle}
                                        >
                                          <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300 min-w-0">
                                            <span className="w-5 h-5 rounded-xs bg-[#6B4423] text-white text-[10px] font-semibold flex items-center justify-center shrink-0">
                                              {buyerCo ? (buyerCo.shortName || buyerCo.code || 'B').charAt(0).toUpperCase() : buyerInitial}
                                            </span>
                                            {buyerCo?.code && (
                                              <span className="font-mono text-[10px] font-semibold text-slate-500 dark:text-slate-400 shrink-0">
                                                {buyerCo.code}
                                              </span>
                                            )}
                                            <span className="truncate">{buyerLabel}</span>
                                          </div>
                                        </td>
                                      );
                                    })()}
                                    {colVisibility.rfqDate && (
                                      <td className="py-2.5 px-3 font-mono whitespace-nowrap text-slate-600 dark:text-slate-300">
                                        {po.createdAt ? formatDate(po.createdAt) : '-'}
                                      </td>
                                    )}
                                    {colVisibility.deadline && (
                                      <td
                                        className={`py-2.5 px-3 font-mono whitespace-nowrap ${
                                          isLate
                                            ? 'text-red-600 dark:text-rose-400 font-medium'
                                            : 'text-slate-600 dark:text-slate-300'
                                        }`}
                                      >
                                        {formatDate(po.expectedDate)}
                                      </td>
                                    )}
                                    {colVisibility.activity && (() => {
                                      const activitySummary =
                                        poLines.length > 1
                                          ? `${poLines[0].description} ${t('purchase.view.moreItems', { n: poLines.length - 1 })} (${formatQty(po.qty)})`
                                          : `${firstLineDesc} (${formatQty(po.qty)} ${firstLineUom})`;
                                      const fullActivityTitle = mo
                                        ? `${activitySummary} · ${mo.moNumber}`
                                        : activitySummary;
                                      return (
                                        <td
                                          className={`${rowPad} text-slate-700 dark:text-slate-300 min-w-[210px] max-w-[300px]`}
                                          title={fullActivityTitle}
                                        >
                                          <div className="truncate">
                                            {poLines.length > 1 ? (
                                              <span>
                                                {poLines[0].description}{' '}
                                                <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                                                  {t('purchase.view.moreItems', { n: poLines.length - 1 })} ({formatQty(po.qty)})
                                                </span>
                                              </span>
                                            ) : (
                                              <span>
                                                {firstLineDesc} ({formatQty(po.qty)} {firstLineUom})
                                              </span>
                                            )}
                                            {mo ? (
                                              <span className="ml-1.5 font-mono text-[11px] text-teal-700 dark:text-teal-400">
                                                · {mo.moNumber}
                                              </span>
                                            ) : null}
                                          </div>
                                        </td>
                                      );
                                    })()}
                                    {colVisibility.sourceDoc && (
                                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                        {getPoSourceDocs(po)}
                                      </td>
                                    )}
                                    {colVisibility.vendorRef && (
                                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                        {po.vendorRef || '-'}
                                      </td>
                                    )}
                                    {colVisibility.untaxed && (
                                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                        {formatIDR(getPoUntaxed(po))}
                                      </td>
                                    )}
                                    {colVisibility.total && (
                                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                                        {formatIDR(po.totalCost)}
                                      </td>
                                    )}
                                    {colVisibility.hasBackorder && (
                                      <td className="py-2.5 px-3 whitespace-nowrap">
                                        {getPoHasBackorder(po) ? (
                                          <span className="inline-block px-2 py-0.5 rounded border text-[11px] font-medium bg-amber-50 border-amber-200 text-amber-800 dark:bg-amber-500/20 dark:border-amber-500/35 dark:text-amber-300">
                                            {t('common.yes')}
                                          </span>
                                        ) : (
                                          <span className="text-slate-500 dark:text-slate-400">
                                            {t('common.no')}
                                          </span>
                                        )}
                                      </td>
                                    )}
                                    {colVisibility.billingStatus && (() => {
                                      const billSt = getPoBillingStatus(po);
                                      return (
                                        <td className="py-2.5 px-3 whitespace-nowrap">
                                          <span
                                            className={`inline-block px-2 py-0.5 rounded border text-[11px] font-medium ${billSt.toneClass}`}
                                          >
                                            {billSt.label}
                                          </span>
                                        </td>
                                      );
                                    })()}
                                    {colVisibility.status && (
                                      <td className="py-2.5 px-3 whitespace-nowrap">
                                        <span
                                          className={`inline-block px-2 py-0.5 rounded border text-[11px] font-medium ${
                                            po.state === 'rfq'
                                              ? 'bg-teal-50 border-teal-200 text-teal-800 dark:bg-teal-500/20 dark:border-teal-500/35 dark:text-teal-300'
                                              : po.state === 'sent'
                                                ? 'bg-sky-50 border-sky-200 text-sky-800 dark:bg-sky-500/20 dark:border-sky-500/35 dark:text-sky-300'
                                                : po.state === 'ordered'
                                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-500/20 dark:border-emerald-500/35 dark:text-emerald-300'
                                                  : po.state === 'received'
                                                    ? 'bg-green-50 border-green-200 text-green-800 dark:bg-emerald-500/20 dark:border-emerald-400/35 dark:text-emerald-200'
                                                    : po.state === 'locked'
                                                      ? 'bg-purple-50 border-purple-200 text-purple-800 dark:bg-purple-500/20 dark:border-purple-400/35 dark:text-purple-200'
                                                      : po.state === 'cancelled'
                                                        ? 'bg-slate-100 border-slate-200 text-slate-600 dark:bg-slate-700/60 dark:border-slate-600 dark:text-slate-300'
                                                        : `bg-slate-100 border-slate-200 dark:bg-slate-700/60 dark:border-slate-600 ${st.tone}`
                                          }`}
                                        >
                                          {st.label}
                                        </span>
                                      </td>
                                    )}
                                    <td
                                      className={`${rowPad} text-right whitespace-nowrap sticky right-0 z-10 border-l border-slate-100 dark:border-slate-800 ${
                                        isSelected
                                          ? SELECTED_STICKY_CELL_CLASS
                                          : ODOO_LIST_STICKY_BODY_CELL_CLASS
                                      }`}
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      {isShiCompany && isIcMaklon ? (
                                        linkedShiSo ? (
                                          onOpenSalesOrder && (
                                            <button
                                              onClick={() => onOpenSalesOrder(linkedShiSo.id)}
                                              className="px-2.5 py-1 text-[11px] font-semibold rounded border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                                            >
                                              {t('purchase.view.openDoc', { doc: linkedShiSo.orderNumber })}
                                            </button>
                                          )
                                        ) : (po.state === 'sent' || po.state === 'ordered') &&
                                          onCreateShiSoFromPo ? (
                                          <button
                                            disabled={busyId === `shi-so-from-po-${po.id}`}
                                            onClick={() => onCreateShiSoFromPo(po.id)}
                                            className="px-2.5 py-1 text-[11px] font-semibold text-white rounded inline-flex items-center gap-1 disabled:opacity-60"
                                            style={{ backgroundColor: accentColor }}
                                          >
                                            {busyId === `shi-so-from-po-${po.id}` ? (
                                              <Loader2 className="w-3 h-3 animate-spin" />
                                            ) : (
                                              <Factory className="w-3 h-3" />
                                            )}
                                            <span>{t('purchase.view.createShiSo')}</span>
                                          </button>
                                        ) : (
                                          <span className="text-[11px] text-slate-400 inline-flex items-center gap-1">
                                            <Lock className="w-3 h-3" /> {t('purchase.view.readOnly')}
                                          </span>
                                        )
                                      ) : po.state === 'rfq' || po.state === 'sent' ? (
                                        <button
                                          disabled={busyId === `order-po-${po.id}`}
                                          onClick={() => onUpdatePoState(po.id, 'ordered')}
                                          className="px-2.5 py-1 text-[11px] font-medium border border-slate-300 rounded bg-white hover:bg-slate-50 text-slate-700 inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-wait active:scale-95 transition-transform"
                                        >
                                          {busyId === `order-po-${po.id}` && (
                                            <Loader2 className="w-3 h-3 animate-spin" />
                                          )}
                                          <span>
                                            {busyId === `order-po-${po.id}`
                                              ? t('purchase.view.confirming')
                                              : t('purchase.view.actionConfirmShort')}
                                          </span>
                                        </button>
                                      ) : po.state === 'ordered' && !isIcMaklon && !isTradingCompany ? (
                                        <button
                                          disabled={busyId === `receive-po-${po.id}`}
                                          onClick={() => onReceivePo(po.id)}
                                          className="px-2.5 py-1 text-[11px] font-semibold text-white rounded inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-wait active:scale-95 transition-transform"
                                          style={{ backgroundColor: accentColor }}
                                        >
                                          {busyId === `receive-po-${po.id}` && (
                                            <Loader2 className="w-3 h-3 animate-spin" />
                                          )}
                                          <span>
                                            {busyId === `receive-po-${po.id}`
                                              ? t('purchase.form.receiving')
                                              : t('purchase.view.actionReceiveShort')}
                                          </span>
                                        </button>
                                      ) : po.state === 'ordered' && isTradingCompany && !isIcMaklon ? (
                                        onCreateVendorBillFromPo &&
                                        !data.invoices.some(
                                          (inv) =>
                                            inv.purchaseOrderId === po.id &&
                                            inv.moveType === 'in_bill' &&
                                            inv.state !== 'cancelled'
                                        ) ? (
                                          <button
                                            disabled={busyId === `create-bill-po-${po.id}`}
                                            onClick={() => onCreateVendorBillFromPo(po.id, 'draft')}
                                            className="px-2.5 py-1 text-[11px] font-semibold text-white rounded inline-flex items-center gap-1 disabled:opacity-60"
                                            style={{ backgroundColor: '#714B67' }}
                                          >
                                            <span>{t('purchase.view.createBillShort')}</span>
                                          </button>
                                        ) : (
                                          <span className="text-[11px] text-slate-500">
                                            Ship-To SHI
                                          </span>
                                        )
                                      ) : null}
                                    </td>
                                  </tr>
                                );
                              })}
                          </Fragment>
                        );
                      })}
                    </tbody>

                    {/* Sticky Total Sum Footer Row matching Sales > Orders */}
                    {!isLoading && filteredPos.length > 0 && (
                      <tfoot className="erp-sticky-tfoot">
                        <tr className={UI_CONTRAST.tableFooter.row}>
                          <td
                            colSpan={
                              1 +
                              (colVisibility.priority ? 1 : 0) +
                              (colVisibility.reference ? 1 : 0) +
                              (colVisibility.vendor ? 1 : 0) +
                              (colVisibility.company ? 1 : 0) +
                              (colVisibility.buyer ? 1 : 0) +
                              (colVisibility.rfqDate ? 1 : 0) +
                              (colVisibility.deadline ? 1 : 0) +
                              (colVisibility.activity ? 1 : 0) +
                              (colVisibility.sourceDoc ? 1 : 0) +
                              (colVisibility.vendorRef ? 1 : 0)
                            }
                            className="py-2.5 px-3.5 font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap"
                          >
                            {t('purchase.view.totalCount', { n: filteredPos.length })}
                          </td>
                          {colVisibility.untaxed && (
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                              {formatIDR(filteredUntaxedSum)}
                            </td>
                          )}
                          {colVisibility.total && (
                            <td className={UI_CONTRAST.tableFooter.totalCell}>
                              {formatIDR(filteredTotalSum)}
                            </td>
                          )}
                          {colVisibility.hasBackorder && <td className="py-2.5 px-3" />}
                          {colVisibility.billingStatus && <td className="py-2.5 px-3" />}
                          {colVisibility.status && <td className="py-2.5 px-3" />}
                          <td className="py-2.5 px-3 sticky right-0 z-[14] border-l border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900" />
                        </tr>
                      </tfoot>
                    )}
                  </table>

                  {!isLoading && filteredPos.length === 0 && (
                    <div className="py-16 px-6 text-center max-w-md mx-auto">
                      <FileText className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                      <h3 className="text-sm font-bold text-slate-900">
                        {t('purchase.view.emptyRfqTitle')}
                      </h3>
                      <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                        {t('purchase.view.emptyRfqDesc')}
                      </p>
                      <button
                        onClick={() => openNewRfq()}
                        className="mt-4 px-4 py-1.5 text-xs font-semibold text-white rounded"
                        style={{ backgroundColor: accentColor }}
                      >
                        {t('purchase.view.btnCreateRfq')}
                      </button>
                    </div>
                  )}
              </>
            )}

            {viewMode === 'kanban' && (
              isLoading ? (
                <div className="p-4 sm:p-5">
                  <SkeletonCards count={8} columnsClassName="grid-cols-1 md:grid-cols-4" />
                </div>
              ) : (
              <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-4 gap-4">
                {PO_COLUMNS.map((col) => {
                  const items = filteredPos.filter((p) => p.state === col.key);
                  return (
                    <div key={col.key} className="bg-slate-200/60 rounded p-3 space-y-2.5">
                      <div className="flex items-center justify-between px-1">
                        <span className="text-xs font-semibold text-slate-800">
                          {getStateLabel(PO_STATE_LABEL, col.key, language).label}
                        </span>
                        <span className="text-xs font-mono text-slate-500">{items.length}</span>
                      </div>
                      {items.map((po) => {
                        const sup = partnerMap.get(po.supplierId);
                        const prod = po.productId ? productMap.get(po.productId) : undefined;
                        const poLines = poLinesByPoId.get(po.id) || [];
                        const itemLabel = prod?.name || poLines[0]?.description || t('purchase.form.defaultItemPo');
                        const itemUom = prod?.uom || poLines[0]?.uom || 'Unit';
                        const buyerCo = companyMap.get(po.buyerCompanyId ?? po.companyId ?? 0);
                        return (
                          <button
                            key={po.id}
                            onClick={() => openFormForPo(po)}
                            className="w-full text-left bg-white border border-slate-200 hover:border-[#2E7D32] rounded p-3 transition-colors"
                          >
                            <div className="flex items-center justify-between text-xs gap-1">
                              <span className="font-mono font-semibold text-[#017E84]">
                                {po.poNumber}
                              </span>
                              <span className="font-mono font-semibold text-slate-900">
                                {formatIDR(po.totalCost)}
                              </span>
                            </div>
                            <p className="mt-1 text-xs font-medium text-slate-900 truncate">
                              {sup?.name}
                              {po.poScope === 'intercompany_maklon' && buyerCo
                                ? ` (${buyerCo.shortName})`
                                : ''}
                            </p>
                            <p className="mt-0.5 text-[11px] text-slate-500 truncate">
                              {poLines.length > 1
                                ? `${itemLabel} ${t('purchase.view.moreItems', { n: poLines.length - 1 })} · ${formatQty(po.qty)}`
                                : `${itemLabel} · ${formatQty(po.qty)} ${itemUom}`}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
              )
            )}

            {viewMode === 'form' && (isCreatingNew || selectedPo) && (
              <div className="p-4 sm:p-5">
                <OdooPurchaseFormSheet
                  data={data}
                  selectedPo={isCreatingNew ? null : selectedPo}
                  isNew={isCreatingNew}
                  busyId={busyId}
                  initialDraft={prDraftForPo}
                  onSaveNewPo={async (payload) => {
                    const newId = await onCreatePo(payload);
                    if (newId) {
                      setPrDraftForPo(null);
                      setIsCreatingNew(false);
                      setSelectedPoId(newId);
                    }
                    return newId;
                  }}
                  onUpdatePo={onUpdatePo}
                  onUpdatePoState={onUpdatePoState}
                  onReceivePo={onReceivePo}
                  onCreateShiSoFromPo={onCreateShiSoFromPo}
                  onCreateVendorBillFromPo={onCreateVendorBillFromPo}
                  onOpenVendorBills={onOpenVendorBills}
                  onOpenSalesOrder={onOpenSalesOrder}
                  onOpenReceipts={onOpenReceipts}
                  onLoadPoMessages={onLoadPoMessages}
                  onCreatePoMessage={onCreatePoMessage}
                  onTogglePoActivity={onTogglePoActivity}
                  onJumpToApp={onJumpToApp}
                />
              </div>
            )}
          </>
        )}

        {/* 2. VENDOR LIST */}
        {subMenu === 'vendors' && (
          <div className="p-4 sm:p-5 space-y-4">
            {Array.from(
              vendors
                .reduce((map, v) => {
                  const key =
                    groupBy === 'city'
                      ? v.city || t('purchase.view.grpNoCity')
                      : groupBy === 'partnerType'
                        ? v.partnerType === 'both'
                          ? t('purchase.view.fltVendorBoth')
                          : t('purchase.view.grpVendorSupplier')
                        : '';
                  const list = map.get(key) || [];
                  list.push(v);
                  map.set(key, list);
                  return map;
                }, new Map<string, typeof vendors>())
                .entries()
            ).map(([grpLabel, rows]) => (
              <div key={grpLabel || 'all'} className="space-y-2.5">
                {groupBy && (
                  <div className="px-3 py-1.5 bg-slate-100 border border-slate-200 rounded text-xs font-semibold text-slate-800">
                    {grpLabel} ({rows.length})
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {rows.map((v) => (
                    <div key={v.id} className="bg-white border border-slate-200 rounded p-4">
                      <h3 className="text-sm font-semibold text-slate-900">{v.name}</h3>
                      <p className="text-xs text-slate-500 mt-1">{v.city || '-'}</p>
                      <p className="text-xs text-slate-600 mt-2">
                        {v.phone || '-'} · {v.email || '-'}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* 3. PRODUK PEMBELIAN */}
        {subMenu === 'products' && (
          <div className="p-4 sm:p-5 space-y-4">
            {Array.from(
              purchaseProducts
                .reduce((map, p) => {
                  const key =
                    groupBy === 'category'
                      ? p.category === 'raw_material'
                        ? t('purchase.view.fltRawMaterial')
                        : t('purchase.view.fltPackaging')
                      : groupBy === 'ownership'
                        ? p.ownership === 'client_consigned'
                          ? t('purchase.view.fltClientConsigned')
                          : t('purchase.view.factoryMat')
                        : '';
                  const list = map.get(key) || [];
                  list.push(p);
                  map.set(key, list);
                  return map;
                }, new Map<string, typeof purchaseProducts>())
                .entries()
            ).map(([grpLabel, rows]) => (
              <div key={grpLabel || 'all'} className="space-y-2.5">
                {groupBy && (
                  <div className="px-3 py-1.5 bg-slate-100 border border-slate-200 rounded text-xs font-semibold text-slate-800">
                    {grpLabel} ({rows.length})
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {rows.map((p) => (
                    <button
                      type="button"
                      key={p.id}
                      onClick={() => {
                        setSelectedProductId(p.id);
                        setProductFormMode('edit');
                      }}
                      className="text-left bg-white border border-slate-200 hover:border-[#2E7D32] rounded p-4 transition-colors"
                    >
                      <div className="text-[11px] font-mono text-slate-400">{p.sku}</div>
                      <h3 className="text-sm font-semibold text-slate-900 mt-1">{p.name}</h3>
                      <div className="mt-1 text-[11px] text-slate-500">
                        {p.ownership === 'client_consigned'
                          ? t('purchase.view.consignedMat')
                          : t('purchase.view.factoryMat')}
                      </div>
                      <div className="mt-3 pt-2 border-t border-slate-100 flex justify-between text-xs">
                        <span className="text-slate-500">{t('purchase.view.buyPrice')}</span>
                        <span className="font-mono font-semibold text-slate-900">
                          {formatIDR(p.unitCost)} / {p.uom}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* 4. TITIPAN BAHAN KLIEN (CMR) */}
        {subMenu === 'cmr' && (
          <div className="p-4 sm:p-5">
            <div className="bg-white border border-slate-200 rounded overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                      <th className="py-2.5 px-4">{t('purchase.view.colReceiptNo')}</th>
                      <th className="py-2.5 px-4">{t('purchase.view.colClientOwner')}</th>
                      <th className="py-2.5 px-4">{t('purchase.view.colConsignedMat')}</th>
                      <th className="py-2.5 px-4">{t('purchase.view.colRefMo')}</th>
                      <th className="py-2.5 px-4 text-right">{t('purchase.view.colQtyRequested')}</th>
                      <th className="py-2.5 px-4">{t('purchase.view.colLotExpiry')}</th>
                      <th className="py-2.5 px-4">{t('common.status')}</th>
                      <th className="py-2.5 px-4 text-right">{t('purchase.view.colAction')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {isLoading ? (
                      <SkeletonTable bodyOnly rows={5} cols={7} />
                    ) : Array.from(
                      filteredCmrs
                        .reduce((map, cmr) => {
                          const key =
                            groupBy === 'client'
                              ? partnerMap.get(cmr.clientId)?.name || t('purchase.view.grpClient')
                              : groupBy === 'status'
                                ? getStateLabel(CMR_STATE_LABEL, cmr.state, language).label
                                : '';
                          const list = map.get(key) || [];
                          list.push(cmr);
                          map.set(key, list);
                          return map;
                        }, new Map<string, typeof filteredCmrs>())
                        .entries()
                    ).map(([grpLabel, rows]) => (
                      <Fragment key={grpLabel || 'all'}>
                        {groupBy && (
                          <tr className="bg-slate-50/90 font-semibold text-slate-800">
                            <td colSpan={8} className="py-2 px-4">
                              {grpLabel} ({rows.length})
                            </td>
                          </tr>
                        )}
                        {rows.map((cmr) => {
                          const client = partnerMap.get(cmr.clientId);
                          const prod = productMap.get(cmr.productId);
                          const mo = cmr.sourceMoId ? moMap.get(cmr.sourceMoId) : null;
                          const st = getStateLabel(CMR_STATE_LABEL, cmr.state, language);
                          return (
                            <tr key={cmr.id} className="hover:bg-slate-50">
                              <td className="py-2.5 px-4 font-mono font-semibold text-[#017E84]">
                                {cmr.receiptNumber}
                              </td>
                              <td className="py-2.5 px-4 font-medium text-slate-900">
                                {client?.name}
                              </td>
                              <td className="py-2.5 px-4 text-slate-800">{prod?.name}</td>
                              <td className="py-2.5 px-4 font-mono text-slate-600">
                                {mo ? mo.moNumber : '-'}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                                {formatQty(cmr.qtyExpected)} {prod?.uom}
                              </td>
                              <td className="py-2.5 px-4 font-mono text-slate-600">
                                {cmr.lotNumber
                                  ? `${cmr.lotNumber} (${cmr.expiryDate ? formatDate(cmr.expiryDate) : '-'})`
                                  : '-'}
                              </td>
                              <td className={`py-2.5 px-4 font-medium ${st.tone}`}>{st.label}</td>
                              <td className="py-2.5 px-4 text-right">
                                {cmr.state !== 'received' ? (
                                  <button
                                    disabled={busyId === `receive-cmr-${cmr.id}`}
                                    onClick={() => onOpenReceiveCmr(cmr.id)}
                                    className="px-3 py-1 text-xs font-semibold bg-[#017E84] text-white rounded hover:bg-[#01666b] inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-wait active:scale-95 transition-transform"
                                  >
                                    {busyId === `receive-cmr-${cmr.id}` && (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    )}
                                    <span>
                                      {busyId === `receive-cmr-${cmr.id}`
                                        ? t('purchase.form.processing')
                                        : t('purchase.view.validateReceipt')}
                                    </span>
                                  </button>
                                ) : (
                                  <span className="text-[11px] text-emerald-700 font-medium">
                                    {t('purchase.view.enteredLot')}
                                  </span>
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
          </div>
        )}

        {/* 4b. PURCHASE REQUEST (SHORTAGE MO) */}
        {subMenu === 'pr_shortage' && (() => {
          const approvedSelectablePrs = filteredPrs.filter(
            (pr) => pr.approvalStatus === 'approved' && !pr.convertedPoId
          );
          const allApprovedSelected =
            approvedSelectablePrs.length > 0 &&
            approvedSelectablePrs.every((pr) => selectedPrIds.includes(pr.id));
          const selectedPrObjects = (data.purchaseRequests || []).filter((pr) =>
            selectedPrIds.includes(pr.id)
          );
          const supplierList = data.partners.filter(
            (p) => p.partnerType === 'supplier' || p.partnerType === 'both'
          );
          const supplierChoices = supplierList.length > 0 ? supplierList : data.partners;

          const openConvertModal = () => {
            const firstBuyer =
              selectedPrObjects[0]?.buyerCompanyId ??
              selectedPrObjects[0]?.tradingOwnerId ??
              tradingCompanies[0]?.id ??
              0;
            setConvertSupplierId((prev) => prev || supplierChoices[0]?.id || 0);
            setConvertBuyerCompanyId(firstBuyer || tradingCompanies[0]?.id || 0);
            setConvertNotes(
              t('purchase.view.prConvertNotesDefault', {
                prs: selectedPrObjects.map((p) => p.prNumber).join(', '),
              })
            );
            setConvertPrModalOpen(true);
          };

          const activeFilterMo = filterMoId ? moMap.get(filterMoId) || null : null;

          return (
          <div className="p-4 sm:p-5 space-y-4">
            {filterMoId && (
              <div className="bg-teal-50 border border-teal-200 rounded px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2 text-teal-900">
                  <span className="font-semibold">
                    {t('purchase.view.prFilterActiveMo')}{' '}
                    <span className="font-mono">
                      {activeFilterMo?.moNumber || `MO #${filterMoId}`}
                    </span>
                  </span>
                  <span className="text-[11px] text-teal-800">
                    {t('purchase.view.prFilterActiveDesc')}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {activeFilterMo && onOpenManufacturingOrder && (
                    <button
                      type="button"
                      onClick={() => onOpenManufacturingOrder(activeFilterMo.id)}
                      className="px-2.5 py-1 rounded bg-white border border-teal-300 text-teal-900 font-semibold text-[11px] hover:bg-teal-100/60"
                    >
                      {t('purchase.view.prBackToMo')}
                    </button>
                  )}
                  {onClearFilterMoId && (
                    <button
                      type="button"
                      onClick={onClearFilterMoId}
                      className="px-2.5 py-1 rounded text-white font-semibold text-[11px] hover:opacity-95"
                      style={{ backgroundColor: accentColor }}
                    >
                      {t('purchase.view.prShowAllMo')}
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="bg-amber-50 border border-amber-200 rounded px-4 py-3 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-semibold">{t('purchase.view.prBannerTitle')}</span>
                <p className="text-[11px] text-amber-800 mt-0.5">
                  {t('purchase.view.prBannerDescPre')} <strong>Trading</strong>{' '}
                  {t('purchase.view.prBannerDescMid')}{' '}
                  <strong>{t('purchase.view.warehousePrefix', { name: 'PT SHI' })} (WH-SHI/RM)</strong>.{' '}
                  {t('purchase.view.prBannerDescPost')}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {selectedPrIds.length > 0 && onConvertPrsToPo && (
                  <button
                    type="button"
                    onClick={openConvertModal}
                    className="px-3 py-1.5 rounded bg-[#017E84] hover:bg-[#01666b] text-white font-semibold text-[11px] inline-flex items-center gap-1.5"
                  >
                    <span>{t('purchase.view.prConvertBtn', { n: selectedPrIds.length })}</span>
                  </button>
                )}
                {isTradingCompany && (
                  <span className="px-2.5 py-1 rounded bg-white border border-amber-300 text-amber-900 font-semibold text-[11px] inline-flex items-center gap-1">
                    <Lock className="w-3 h-3" /> {t('purchase.view.prTradingLock')}
                  </span>
                )}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                      <th className="py-2.5 px-3 w-8">
                        <input
                          type="checkbox"
                          checked={allApprovedSelected}
                          disabled={approvedSelectablePrs.length === 0}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedPrIds(approvedSelectablePrs.map((p) => p.id));
                            } else {
                              setSelectedPrIds([]);
                            }
                          }}
                          className="rounded border-slate-300"
                          title={t('purchase.view.prSelectAllTitle')}
                        />
                      </th>
                      <th className="py-2.5 px-3">{t('purchase.view.colPrNo')}</th>
                      <th className="py-2.5 px-3">{t('purchase.view.colRefMo')}</th>
                      <th className="py-2.5 px-3">{t('purchase.view.colComponent')}</th>
                      <th className="py-2.5 px-3">{t('purchase.view.colLegalBuyer')}</th>
                      <th className="py-2.5 px-3">{t('purchase.view.colPhysicalShipTo')}</th>
                      <th className="py-2.5 px-3 text-right">{t('purchase.view.colRequirement')}</th>
                      <th className="py-2.5 px-3 text-right">{t('purchase.view.colStock')}</th>
                      <th className="py-2.5 px-3 text-right">{t('purchase.view.colShortagePr')}</th>
                      <th className="py-2.5 px-3">{t('common.status')}</th>
                      <th className="py-2.5 px-4 text-right">{t('purchase.view.colAction')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {isLoading ? (
                      <SkeletonTable bodyOnly rows={5} cols={11} />
                    ) : filteredPrs.length === 0 ? (
                      <tr>
                        <td colSpan={11} className="py-10 text-center text-slate-500">
                          {filterMoId
                            ? t('purchase.view.prEmptyForMo', {
                                mo: activeFilterMo?.moNumber || `#${filterMoId}`,
                              })
                            : t('purchase.view.prEmptyAll')}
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
                        const isChecked = selectedPrIds.includes(pr.id);
                        const st = getStateLabel(PR_STATUS_LABEL, pr.approvalStatus, language);
                        return (
                          <tr key={pr.id} className="hover:bg-slate-50">
                            <td className="py-2.5 px-3">
                              <input
                                type="checkbox"
                                disabled={!canSelect}
                                checked={isChecked}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedPrIds((prev) =>
                                      prev.includes(pr.id) ? prev : [...prev, pr.id]
                                    );
                                  } else {
                                    setSelectedPrIds((prev) => prev.filter((id) => id !== pr.id));
                                  }
                                }}
                                className="rounded border-slate-300 disabled:opacity-40"
                              />
                            </td>
                            <td className="py-2.5 px-3 font-mono font-semibold text-[#017E84]">
                              {pr.prNumber}
                            </td>
                            <td className="py-2.5 px-3 font-mono">
                              {mo ? (
                                <button
                                  type="button"
                                  onClick={() => onOpenManufacturingOrder?.(mo.id)}
                                  className="text-[#017E84] hover:underline font-medium"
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
                                  t('purchase.view.componentFallback', { id: pr.componentId })}
                              </div>
                              <div className="text-[11px] text-slate-500 font-mono">
                                {comp?.sku || '-'}
                              </div>
                            </td>
                            <td className="py-2.5 px-3">
                              {buyerCo ? (
                                <span className="px-2 py-0.5 rounded bg-teal-50 border border-teal-200 text-teal-800 text-[11px] font-semibold">
                                  {buyerCo.shortName || buyerCo.code}
                                </span>
                              ) : (
                                <span className="text-slate-500">Trading</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-[11px] text-slate-700 font-medium">
                              {t('purchase.view.warehousePrefix', {
                                name: physicalCo?.shortName || physicalCo?.code || 'PT SHI',
                              })}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                              {formatQty(pr.requiredQty)} {comp?.uom || ''}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                              {formatQty(pr.availableQty)} {comp?.uom || ''}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-rose-700">
                              {formatQty(pr.shortageQty)} {comp?.uom || ''}
                            </td>
                            <td className={`py-2.5 px-3 font-semibold ${st.tone}`}>
                              <div>{st.label}</div>
                              {convertedPo && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onChangeSubMenu('rfq');
                                    openFormForPo(convertedPo);
                                  }}
                                  className="text-[11px] font-mono text-[#017E84] hover:underline"
                                >
                                  {convertedPo.poNumber}
                                </button>
                              )}
                            </td>
                            <td className="py-2.5 px-4 text-right">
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
                                        ? t('purchase.form.processing')
                                        : t('purchase.view.btnApprovePr')}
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
                                      {t('purchase.view.btnReject')}
                                    </button>
                                  )}
                                {pr.approvalStatus === 'approved' && !pr.convertedPoId && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openNewRfq({
                                        productId: pr.componentId,
                                        qty: Number(pr.shortageQty),
                                        sourceMoId: pr.sourceMoId,
                                        sourcePrIds: [pr.id],
                                        buyerCompanyId: pr.buyerCompanyId ?? pr.tradingOwnerId ?? null,
                                        poScope: 'trading_procurement',
                                        notes: t('purchase.view.prSingleNote', {
                                          pr: pr.prNumber,
                                          mo: mo ? ` (${mo.moNumber})` : '',
                                        }),
                                      })
                                    }
                                    className="px-2.5 py-1 rounded bg-[#017E84] hover:bg-[#01666b] text-white text-[11px] font-semibold"
                                  >
                                    {t('purchase.view.btnCreateRfqTrading')}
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

            {convertPrModalOpen && onConvertPrsToPo && (
              <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
                <div className="w-full max-w-lg bg-white border border-slate-200 rounded-md shadow-xl overflow-hidden text-xs">
                  <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900">
                      {t('purchase.view.convertModalTitle', { n: selectedPrObjects.length })}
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
                      {t('purchase.view.convertModalBannerPre')} <strong>Trading Company</strong>{' '}
                      {t('purchase.view.convertModalBannerMid')}{' '}
                      <strong>{t('purchase.view.warehousePrefix', { name: 'PT SHI' })} (WH-SHI/RM)</strong>.
                    </div>
                    <div className="space-y-1 max-h-32 overflow-y-auto border border-slate-200 rounded p-2.5 bg-slate-50">
                      {selectedPrObjects.map((pr) => (
                        <div key={pr.id} className="flex justify-between text-[11px]">
                          <span className="font-mono font-semibold text-[#017E84]">
                            {pr.prNumber} — {productMap.get(pr.componentId)?.name || pr.componentName}
                          </span>
                          <span className="font-mono font-semibold">
                            {formatQty(pr.shortageQty)} {pr.uom}
                          </span>
                        </div>
                      ))}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          {t('purchase.view.convertLblVendor')}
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
                          {t('purchase.view.convertLblBuyer')}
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
                          {t('purchase.view.convertLblDeadline')}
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
                          {t('purchase.view.convertLblState')}
                        </label>
                        <select
                          value={convertState}
                          onChange={(e) => setConvertState(e.target.value as 'rfq' | 'ordered')}
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                        >
                          <option value="rfq">{t('purchase.view.convertOptRfq')}</option>
                          <option value="ordered">{t('purchase.view.convertOptOrdered')}</option>
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        {t('purchase.view.convertLblNotes')}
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
                          prIds: selectedPrObjects.map((p) => p.id),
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
                          setSelectedPrIds([]);
                          setConvertPrModalOpen(false);
                          onChangeSubMenu('rfq');
                          setIsCreatingNew(false);
                          setSelectedPoId(newPoId);
                          setViewMode('form');
                        }
                      }}
                      className="px-3.5 py-1.5 text-white font-semibold rounded disabled:opacity-60"
                      style={{ backgroundColor: '#017E84' }}
                    >
                      {busyId === 'convert-pr-to-po'
                        ? t('purchase.view.convertCreating')
                        : t('purchase.view.convertSubmit')}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
          );
        })()}

        {/* 4c. RETUR VENDOR (STEP 5 REJECT INCOMING COORDINATION) */}
        {subMenu === 'vendor_returns' && (() => {
          const filteredVrs = (data.vendorReturns || []).filter((vr) => {
            for (const fk of activeFilters) {
              if (vr.status !== fk) return false;
            }
            if (!search.trim()) return true;
            const q = search.toLowerCase();
            const supName = partnerMap.get(vr.supplierId)?.name?.toLowerCase() || '';
            const poNum = poMap.get(vr.poId)?.poNumber?.toLowerCase() || '';
            return (
              vr.returnNumber.toLowerCase().includes(q) ||
              supName.includes(q) ||
              poNum.includes(q)
            );
          });
          const vrLines = data.vendorReturnLines || [];
          return (
            <div className="p-4 sm:p-5 space-y-4 text-xs">
              <div className="bg-amber-50 border border-amber-200 rounded px-4 py-3 text-amber-900 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-semibold">
                    {t('purchase.view.vrBannerTitle')}
                  </span>
                  <p className="text-[11px] text-amber-800 mt-0.5">
                    {t('purchase.view.vrBannerDescPre')}{' '}
                    <strong>{t('purchase.view.warehousePrefix', { name: 'PT SHI' })}</strong>{' '}
                    {t('purchase.view.vrBannerDescMid')}{' '}
                    <span className="font-mono">WH-SHI/Reject</span>{' '}
                    {t('purchase.view.vrBannerDescPost')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onJumpToApp('inventory')}
                  className="px-3 py-1.5 rounded bg-white border border-amber-300 text-amber-900 font-semibold text-[11px] hover:bg-amber-100"
                >
                  {t('purchase.view.vrMonitorReject')}
                </button>
              </div>

              <div className="bg-white border border-slate-200 rounded overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                        <th className="py-2.5 px-4">{t('purchase.view.colReturnNo')}</th>
                        <th className="py-2.5 px-4">{t('purchase.view.colPoSupplier')}</th>
                        <th className="py-2.5 px-4">{t('purchase.view.colOwner')}</th>
                        <th className="py-2.5 px-4">{t('purchase.view.colRejectProgress')}</th>
                        <th className="py-2.5 px-4">{t('purchase.view.colPickupSchedule')}</th>
                        <th className="py-2.5 px-4">{t('common.status')}</th>
                        <th className="py-2.5 px-4 text-right">{t('purchase.view.colPurchasingAction')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredVrs.map((vr) => {
                        const po = poMap.get(vr.poId);
                        const sup = partnerMap.get(vr.supplierId);
                        const ownerCo = companyMap.get(
                          vr.ownerCompanyId ?? vr.buyerCompanyId ?? 0
                        );
                        const lines = vrLines.filter((l) => l.vendorReturnId === vr.id);
                        const totalPicked = lines.reduce(
                          (s, l) => s + Number(l.qtyPickedUp || 0),
                          0
                        );
                        const st = getStateLabel(VENDOR_RETURN_STATUS_LABEL, vr.status, language);
                        return (
                          <tr key={vr.id} className="hover:bg-slate-50 align-top">
                            <td className="py-2.5 px-4 font-mono font-semibold text-[#017E84]">
                              {vr.returnNumber}
                            </td>
                            <td className="py-2.5 px-4">
                              <div className="font-mono font-semibold text-slate-900">
                                {po?.poNumber || `PO #${vr.poId}`}
                              </div>
                              <div className="text-[11px] text-slate-500">{sup?.name || '-'}</div>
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
                                  const rem = Math.max(
                                    0,
                                    Number(
                                      (
                                        Number(line.qtyPlannedReturn) - Number(line.qtyPickedUp)
                                      ).toFixed(3)
                                    )
                                  );
                                  return (
                                    <div key={line.id} className="text-[11px]">
                                      <span className="font-medium text-slate-800">
                                        {prod?.name ||
                                          t('purchase.view.productFallback', { id: line.productId })}
                                      </span>
                                      <span className="ml-2 font-mono text-slate-600">
                                        {t('purchase.view.pickedProgress', {
                                          picked: formatQty(line.qtyPickedUp),
                                          planned: formatQty(line.qtyPlannedReturn),
                                          uom: prod?.uom || '',
                                        })}{' '}
                                        <strong className="text-rose-700">{formatQty(rem)}</strong>)
                                      </span>
                                    </div>
                                  );
                                })}
                                {vr.vendorContactNotes && (
                                  <div className="text-[11px] text-slate-500">
                                    {t('purchase.view.notePrefix')} {vr.vendorContactNotes}
                                  </div>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-4 font-mono text-slate-700">
                              {vr.pickupScheduledDate || '-'}
                            </td>
                            <td className="py-2.5 px-4">
                              <span className={`font-semibold text-[11px] ${st.tone}`}>
                                {st.label}
                              </span>
                            </td>
                            <td className="py-2.5 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5 justify-end">
                                {vr.status === 'waiting_purchasing' &&
                                  onUpdateVendorReturnStage && (
                                    <button
                                      type="button"
                                      disabled={busyId === `vr-stage-${vr.id}`}
                                      onClick={() =>
                                        onUpdateVendorReturnStage(vr.id, {
                                          status: 'contacted',
                                          vendorContactNotes: 'Vendor sudah dihubungi Purchasing',
                                        })
                                      }
                                      className="px-2.5 py-1 rounded border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 text-[11px] font-semibold disabled:opacity-50"
                                    >
                                      {t('purchase.view.btnMarkContacted')}
                                    </button>
                                  )}
                                {(vr.status === 'waiting_purchasing' ||
                                  vr.status === 'contacted') &&
                                  onUpdateVendorReturnStage && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSchedulingVrId(vr.id);
                                        setVrContactNotes(vr.vendorContactNotes || '');
                                      }}
                                      className="px-2.5 py-1 rounded text-white text-[11px] font-semibold"
                                      style={{ backgroundColor: accentColor }}
                                    >
                                      {t('purchase.view.btnSchedulePickup')}
                                    </button>
                                  )}
                                {(vr.status === 'waiting_pickup' ||
                                  vr.status === 'partially_returned') && (
                                  <span className="text-[11px] text-sky-700 font-medium">
                                    {t('purchase.view.vrWaitingShiPickup')}
                                  </span>
                                )}
                                {vr.status !== 'completed' &&
                                  vr.status !== 'cancelled' &&
                                  totalPicked <= 0 &&
                                  onUpdateVendorReturnStage && (
                                    <button
                                      type="button"
                                      disabled={busyId === `vr-stage-${vr.id}`}
                                      onClick={() =>
                                        onUpdateVendorReturnStage(vr.id, {
                                          status: 'cancelled',
                                        })
                                      }
                                      className="px-2 py-1 rounded border border-slate-300 text-slate-600 hover:bg-slate-50 text-[11px]"
                                    >
                                      {t('purchase.view.btnCancelReturn')}
                                    </button>
                                  )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                      {filteredVrs.length === 0 && (
                        <tr>
                          <td colSpan={7} className="py-10 text-center text-slate-400">
                            {t('purchase.view.vrEmpty')}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {schedulingVrId !== null && onUpdateVendorReturnStage && (
                <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
                  <div className="w-full max-w-md bg-white border border-slate-200 rounded-md shadow-xl overflow-hidden text-xs">
                    <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-slate-900">
                        {t('purchase.view.vrModalTitle')}
                      </h3>
                      <button
                        type="button"
                        onClick={() => setSchedulingVrId(null)}
                        className="p-1 text-slate-400 hover:text-slate-700"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="p-5 space-y-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          {t('purchase.view.vrLblPickupDate')}
                        </label>
                        <input
                          type="date"
                          value={vrPickupDate}
                          onChange={(e) => setVrPickupDate(e.target.value)}
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          {t('purchase.view.vrLblNotes')}
                        </label>
                        <textarea
                          rows={3}
                          value={vrContactNotes}
                          onChange={(e) => setVrContactNotes(e.target.value)}
                          placeholder={t('purchase.view.vrPhNotes')}
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
                        />
                      </div>
                    </div>
                    <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setSchedulingVrId(null)}
                        className="px-3.5 py-1.5 border border-slate-300 rounded bg-white text-slate-700"
                      >
                        {t('common.cancel')}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === `vr-stage-${schedulingVrId}`}
                        onClick={async () => {
                          await onUpdateVendorReturnStage(schedulingVrId, {
                            status: 'waiting_pickup',
                            pickupScheduledDate: vrPickupDate || null,
                            vendorContactNotes: vrContactNotes || undefined,
                          });
                          setSchedulingVrId(null);
                        }}
                        className="px-4 py-1.5 rounded text-white font-semibold disabled:opacity-50"
                        style={{ backgroundColor: accentColor }}
                      >
                        {t('purchase.view.vrSubmitBtn')}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {/* 5. LAPORAN PURCHASE */}
        {subMenu === 'reporting' && (
          <div className="p-4 sm:p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded p-5">
                <div className="text-xs text-slate-500 dark:text-slate-300">
                  {t('purchase.view.rptTotalSpend')}
                </div>
                <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {formatIDR(totalSpend)}
                </div>
              </div>
              <div className="bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded p-5">
                <div className="text-xs text-slate-500 dark:text-slate-300">
                  {t('purchase.view.rptTotalOrders')}
                </div>
                <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-teal-700 dark:text-teal-400">
                  {t('purchase.view.rptDocsUnit', { n: data.purchaseOrders.length })}
                </div>
              </div>
              <div className="bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded p-5">
                <div className="text-xs text-slate-500 dark:text-slate-300">
                  {t('purchase.view.rptOtd')}
                </div>
                <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                  {otdPercent} %
                </div>
              </div>
            </div>

            <div className="erp-table-scroll max-h-[calc(100vh-260px)] bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 rounded">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="erp-sticky-thead">
                  <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                    <th className="py-2.5 px-4">{t('purchase.view.colReference')}</th>
                    <th className="py-2.5 px-4">{t('purchase.view.colVendor')}</th>
                    <th className="py-2.5 px-4">{t('purchase.view.grpProduct')}</th>
                    <th className="py-2.5 px-4 text-right">Qty</th>
                    <th className="py-2.5 px-4 text-right">{t('common.total')}</th>
                    <th className="py-2.5 px-4">{t('common.status')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.purchaseOrders.map((po) => {
                    const prod = po.productId ? productMap.get(po.productId) : undefined;
                    const poLines = poLinesByPoId.get(po.id) || [];
                    return (
                      <tr key={po.id}>
                        <td className="py-2.5 px-4 font-mono text-emerald-700 dark:text-emerald-400">{po.poNumber}</td>
                        <td className="py-2.5 px-4 font-medium">
                          {partnerMap.get(po.supplierId)?.name}
                        </td>
                        <td className="py-2.5 px-4">
                          {prod?.name || poLines[0]?.description || '-'}
                          {poLines.length > 1 ? ` (+${poLines.length - 1})` : ''}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                          {formatQty(po.qty)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">
                          {formatIDR(po.totalCost)}
                        </td>
                        <td className="py-2.5 px-4">
                          {getStateLabel(PO_STATE_LABEL, po.state, language).label}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 6. KONFIGURASI PURCHASE */}
        {subMenu === 'config_settings' && (
          <div className="p-4 sm:p-5">
            <div className="max-w-3xl bg-white border border-slate-200 rounded p-6 space-y-4 text-xs">
              <h2 className="text-base font-semibold text-slate-900">
                {t('purchase.view.cfgSettingsTitle')}
              </h2>
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <div className="font-semibold text-slate-800">
                    {t('purchase.view.cfgAutoLockTitle')}
                  </div>
                  <div className="text-slate-500 mt-0.5">
                    {t('purchase.view.cfgAutoLockDesc')}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={autoLockOrder}
                  onChange={(e) => setAutoLockOrder(e.target.checked)}
                  className="w-4 h-4 accent-[#714B67]"
                />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-semibold text-slate-800">
                    {t('purchase.view.cfgThreeWayTitle')}
                  </div>
                  <div className="text-slate-500 mt-0.5">
                    {t('purchase.view.cfgThreeWayDesc')}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={threeWayMatch}
                  onChange={(e) => setThreeWayMatch(e.target.checked)}
                  className="w-4 h-4 accent-[#714B67]"
                />
              </div>
            </div>
          </div>
        )}

        {subMenu === 'config_pricelists' && (
          <div className="p-4 sm:p-5">
            <div className="bg-white border border-slate-200 rounded overflow-hidden">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                    <th className="py-2.5 px-4">SKU</th>
                    <th className="py-2.5 px-4">{t('purchase.view.cfgColProd')}</th>
                    <th className="py-2.5 px-4">{t('purchase.view.cfgColOwnership')}</th>
                    <th className="py-2.5 px-4 text-right">{t('purchase.view.cfgColDefaultPrice')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {purchaseProducts.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 px-4 font-mono text-[#017E84]">{p.sku}</td>
                      <td className="py-2.5 px-4 font-medium text-slate-900">{p.name}</td>
                      <td className="py-2.5 px-4 text-slate-600">
                        {p.ownership === 'client_consigned'
                          ? t('purchase.view.fltClientConsigned')
                          : t('purchase.view.cfgBuyVendor')}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">
                        {formatIDR(p.unitCost)} / {p.uom}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {subMenu === 'config_categories' && (
          <div className="p-4 sm:p-5">
            <div className="max-w-2xl bg-white border border-slate-200 rounded divide-y divide-slate-100 text-xs">
              <div className="px-4 py-3 flex justify-between font-semibold text-slate-700 bg-slate-50">
                <span>{t('purchase.view.cfgCatTitle')}</span>
                <span>{t('purchase.view.cfgCatCount')}</span>
              </div>
              <div className="px-4 py-3 flex justify-between">
                <span>{t('purchase.view.cfgCatRaw')}</span>
                <span className="font-mono font-semibold">
                  {data.products.filter((p) => p.category === 'raw_material').length}
                </span>
              </div>
              <div className="px-4 py-3 flex justify-between">
                <span>{t('purchase.view.cfgCatPack')}</span>
                <span className="font-mono font-semibold">
                  {data.products.filter((p) => p.category === 'packaging').length}
                </span>
              </div>
            </div>
          </div>
        )}
      </>

      {/* UNGGAH QUOTATION MODAL */}
      {showUploadModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-md shadow-xl overflow-hidden text-xs">
            <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                {t('purchase.view.uploadTitle')}
              </h3>
              <button
                onClick={() => setShowUploadModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-slate-600">
              <div className="border-2 border-dashed border-slate-300 rounded p-6 text-center space-y-2">
                <Upload className="w-7 h-7 text-[#714B67] mx-auto" />
                <div className="font-medium text-slate-800">
                  {t('purchase.view.uploadHint')}
                </div>
                <input
                  type="file"
                  accept=".pdf,.csv,.txt,.png,.jpg"
                  onChange={() => {
                    setShowUploadModal(false);
                    openNewRfq();
                  }}
                  className="block mx-auto text-[11px] text-slate-500"
                />
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                onClick={() => setShowUploadModal(false)}
                className="px-3.5 py-1.5 border border-slate-300 rounded bg-white text-slate-700"
              >
                {t('common.close')}
              </button>
              <button
                onClick={() => {
                  setShowUploadModal(false);
                  openNewRfq();
                }}
                className="px-3.5 py-1.5 text-white font-semibold rounded"
                style={{ backgroundColor: accentColor }}
              >
                {t('purchase.view.uploadManualBtn')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* INLINE BULK NOTICE TOAST */}
      {bulkNotice && (
        <div
          className={`fixed bottom-4 right-4 z-50 max-w-md px-4 py-2.5 rounded-md shadow-lg border text-xs flex items-start gap-2 ${
            bulkNotice.tone === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/90 border-emerald-200 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/90 border-rose-200 dark:border-rose-500/40 text-rose-800 dark:text-rose-200'
          }`}
        >
          {bulkNotice.tone === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span className="flex-1">{bulkNotice.text}</span>
          <button
            type="button"
            onClick={() => setBulkNotice(null)}
            className="opacity-70 hover:opacity-100 shrink-0"
            aria-label={t('purchase.view.closeNotice')}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ODOO UNIFIED EXPORT MODAL */}
      <OdooExportDialog<PurchaseOrder>
        isOpen={showExportModal}
        moduleKey="purchase"
        moduleLabel={t('purchase.view.exportModuleLabel')}
        filePrefix={t('purchase.view.exportFilePrefix')}
        sheetName={t('purchase.view.exportSheetName')}
        fields={poExportFields}
        legacyTemplateKeys={['shi_po_export_templates_v1']}
        rows={filteredPos}
        selectedRows={selectedPos}
        accentColor={accentColor}
        onClose={() => setShowExportModal(false)}
        onExported={(msg) => setBulkNotice({ tone: 'success', text: msg })}
      />

      {/* SEND EMAIL MODAL (matching Sales > Orders) */}
      {showEmailModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowEmailModal(false)}
        >
          <div
            className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-2xl overflow-hidden text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Mail className="w-4 h-4 text-[#017E84] dark:text-teal-400" />
                <span>{t('purchase.view.emailModalTitle')}</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowEmailModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3.5">
              <div>
                <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  {t('purchase.view.emailRecipients')}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {selectedPos.map((po) => {
                    const vendor = partnerMap.get(po.supplierId);
                    return (
                      <span
                        key={po.id}
                        className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px]"
                      >
                        {vendor?.name || `Vendor #${po.supplierId}`}{' '}
                        {vendor?.email ? `<${vendor.email}>` : t('purchase.view.emailMissing')}
                      </span>
                    );
                  })}
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  {t('purchase.view.emailSubject')}
                </label>
                <input
                  type="text"
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                  className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded focus:outline-none focus:border-[#017E84]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  {t('print.docLangLabel')}
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={bulkDocLang}
                    onChange={(e) => setBulkDocLang(e.target.value === 'en' ? 'en' : 'id')}
                    className="px-3 py-1.5 border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded focus:outline-none focus:border-[#017E84]"
                  >
                    <option value="id">{t('print.docLangId')}</option>
                    <option value="en">{t('print.docLangEn')}</option>
                  </select>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {t('print.docLangHint')}
                  </span>
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  {t('purchase.view.emailBody')}
                </label>
                <textarea
                  rows={5}
                  value={emailBody}
                  onChange={(e) => setEmailBody(e.target.value)}
                  className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded focus:outline-none focus:border-[#017E84]"
                />
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowEmailModal(false)}
                className="px-3.5 py-1.5 border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                disabled={bulkBusy === 'email'}
                onClick={handleConfirmSendPoEmail}
                className="px-4 py-1.5 rounded text-white font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
                style={{ backgroundColor: accentColor }}
              >
                {bulkBusy === 'email' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>{t('purchase.view.emailSendBtn')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {showDeleteConfirmModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowDeleteConfirmModal(false)}
        >
          <div
            className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-2xl overflow-hidden text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <div className="flex items-center gap-2 text-rose-700 dark:text-rose-400">
                <Trash2 className="w-4 h-4" />
                <h3 className="text-sm font-semibold">{t('purchase.view.delModalTitle')}</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowDeleteConfirmModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 max-h-[60vh] overflow-y-auto">
              <p className="text-slate-600 dark:text-slate-300">
                {t('purchase.view.delModalDescPre')} <strong>RFQ</strong>{' '}
                {t('purchase.view.delModalDescOr')} <strong>Cancelled</strong>{' '}
                {t('purchase.view.delModalDescMid1')} <strong>Ordered</strong> /{' '}
                <strong>Received</strong> / <strong>Locked</strong>{' '}
                {t('purchase.view.delModalDescPost')}
              </p>

              <div className="rounded border border-emerald-200 dark:border-emerald-500/35 bg-emerald-50/60 dark:bg-emerald-950/30 p-3 space-y-1">
                <div className="font-semibold text-emerald-800 dark:text-emerald-300">
                  {t('purchase.view.delWillDelete', { n: deletableSelectedPos.length })}
                </div>
                {deletableSelectedPos.length === 0 ? (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {t('purchase.view.delNoneEligible')}
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {deletableSelectedPos.map((po) => (
                      <span
                        key={po.id}
                        className="px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-emerald-200 dark:border-emerald-500/35 font-mono text-[11px] text-slate-800 dark:text-slate-100"
                      >
                        {po.poNumber} ({getStateLabel(PO_STATE_LABEL, po.state, language).label})
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {nonDeletableSelectedPos.length > 0 && (
                <div className="rounded border border-amber-200 dark:border-amber-500/35 bg-amber-50/60 dark:bg-amber-950/30 p-3 space-y-1">
                  <div className="font-semibold text-amber-800 dark:text-amber-300">
                    {t('purchase.view.delWillSkip', { n: nonDeletableSelectedPos.length })}
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {nonDeletableSelectedPos.map((po) => (
                      <span
                        key={po.id}
                        className="px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-amber-200 dark:border-amber-500/35 font-mono text-[11px] text-slate-700 dark:text-slate-200"
                      >
                        {po.poNumber} ({getStateLabel(PO_STATE_LABEL, po.state, language).label})
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowDeleteConfirmModal(false)}
                className="px-3.5 py-1.5 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                disabled={bulkBusy === 'delete' || deletableSelectedPos.length === 0}
                onClick={handleConfirmBulkDelete}
                className="px-4 py-1.5 rounded bg-rose-600 hover:bg-rose-700 text-white font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {bulkBusy === 'delete' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{t('purchase.view.delBtnCount', { n: deletableSelectedPos.length })}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* WHATSAPP GROUPED BY VENDOR MODAL */}
      {showWhatsAppModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowWhatsAppModal(false)}
        >
          <div
            className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-2xl overflow-hidden text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
                <MessageCircle className="w-4 h-4" />
                <h3 className="text-sm font-semibold">{t('purchase.view.waModalTitle')}</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowWhatsAppModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-2.5 max-h-[60vh] overflow-y-auto">
              <p className="text-slate-600 dark:text-slate-300">
                {t('purchase.view.waModalDesc')}
              </p>
              {whatsAppVendorGroups.map((grp) => (
                <div
                  key={grp.vendorId}
                  className="p-3 rounded border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {grp.vendorName}
                    </div>
                    <div className="text-[11px] font-mono text-slate-600 dark:text-slate-300">
                      PO: {grp.poNumbers.join(', ')}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {t('purchase.view.waPhoneLabel', { amount: formatIDR(grp.totalAmount) })}{' '}
                      {grp.rawPhone || t('purchase.view.waPhoneUnavailable')}
                    </div>
                  </div>
                  {grp.href ? (
                    <a
                      href={grp.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-semibold inline-flex items-center gap-1 shrink-0"
                    >
                      <span>{t('purchase.view.waOpenBtn')}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  ) : (
                    <span className="px-2.5 py-1 rounded border border-amber-200 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-[11px] shrink-0">
                      {t('purchase.view.waInvalidPhone')}
                    </span>
                  )}
                </div>
              ))}
            </div>
            <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 flex justify-end">
              <button
                type="button"
                onClick={() => setShowWhatsAppModal(false)}
                className="px-3.5 py-1.5 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium"
              >
                {t('common.close')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BULK ACTION RESULT SUMMARY MODAL (Bills / Delete) */}
      {bulkResultModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setBulkResultModal(null)}
        >
          <div
            className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-2xl overflow-hidden text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {bulkResultModal.title}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {bulkResultModal.summary}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBulkResultModal(null)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 max-h-[60vh] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {bulkResultModal.results.map((r) => (
                <div key={`${r.poId}-${r.poNumber}`} className="py-2 flex items-start gap-2.5">
                  {r.ok ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0 flex-1">
                    <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 mr-2">
                      {r.poNumber}
                    </span>
                    <span
                      className={
                        r.ok
                          ? 'text-emerald-700 dark:text-emerald-300'
                          : 'text-rose-700 dark:text-rose-300'
                      }
                    >
                      {r.message}
                    </span>
                  </div>
                </div>
              ))}
            </div>
            <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 flex justify-end gap-2">
              {bulkResultModal.showVendorBillsLink && onOpenVendorBills && (
                <button
                  type="button"
                  onClick={() => {
                    setBulkResultModal(null);
                    onOpenVendorBills();
                  }}
                  className="px-3.5 py-1.5 rounded text-white font-semibold"
                  style={{ backgroundColor: accentColor }}
                >
                  {t('purchase.view.viewVendorBills')}
                </button>
              )}
              <button
                type="button"
                onClick={() => setBulkResultModal(null)}
                className="px-3.5 py-1.5 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium"
              >
                {t('common.close')}
              </button>
            </div>
          </div>
        </div>
      )}
    </OdooListPage>
  );
}
