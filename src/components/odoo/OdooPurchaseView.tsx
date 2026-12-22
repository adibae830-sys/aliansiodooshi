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
  PurchaseOrder,
  PurchaseOrderLine,
  SalesOrder,
} from '../../types/erp';
import {
  CMR_STATE_LABEL,
  formatDate,
  formatIDR,
  formatQty,
  PO_STATE_LABEL,
  PR_STATUS_LABEL,
  VENDOR_RETURN_STATUS_LABEL,
} from '../../lib/format';
import { SkeletonCards, SkeletonTable } from '../ui/Skeleton';
import { useI18n } from '../../lib/i18n';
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
import { OdooListToolbar } from './OdooListToolbar';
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
    variant: 'purchase_order' | 'rfq'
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
  { key: 'rfq', label: 'PPw' },
  { key: 'sent', label: 'PPw Dikirim' },
  { key: 'ordered', label: 'Order Pembelian' },
  { key: 'received', label: 'Diterima' },
];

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

const PO_COL_STORAGE_KEY = 'shi_purchase_orders_cols_v1';
const PO_PAGE_SIZE = 80;

const DEFAULT_PO_COLS: Record<PoColKey, boolean> = {
  priority: true,
  reference: true,
  vendor: true,
  company: true,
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

const PO_COL_OPTIONS: Array<{ key: PoColKey; label: string; optional?: boolean }> = [
  { key: 'priority', label: 'Priority' },
  { key: 'reference', label: 'Referensi' },
  { key: 'vendor', label: 'Vendor' },
  { key: 'company', label: 'Perusahaan' },
  { key: 'buyer', label: 'Pembeli' },
  { key: 'rfqDate', label: 'Tanggal RFQ' },
  { key: 'deadline', label: 'Deadline Order' },
  { key: 'activity', label: 'Aktivitas' },
  { key: 'sourceDoc', label: 'Dokumen Sumber' },
  { key: 'total', label: 'Total' },
  { key: 'status', label: 'Status' },
  { key: 'vendorRef', label: 'Vendor Reference', optional: true },
  { key: 'untaxed', label: 'Untaxed', optional: true },
  { key: 'hasBackorder', label: 'Have Backorder', optional: true },
  { key: 'billingStatus', label: 'Billing Status', optional: true },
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
  useI18n();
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
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [kpiFilter, setKpiFilter] = useState<
    'all' | 'rfq' | 'sent' | 'late_rfq' | 'unacked' | 'late_receipt'
  >('all');
  const [kpiScope, setKpiScope] = useState<'all' | 'mine'>('all');
  const [kpiRange, setKpiRange] = useState<'7d' | '30d' | 'month' | 'all'>('7d');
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
  const [bulkResultModal, setBulkResultModal] = useState<{
    title: string;
    summary: string;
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
  const buyerName = data.user.displayName || data.user.email || 'Pembeli';
  const buyerInitial = buyerName.charAt(0).toUpperCase();
  const todayIso = new Date().toISOString().slice(0, 10);

  const todayDateObj = new Date();
  const sevenDaysAgoMs = todayDateObj.getTime() - 7 * 86400000;
  const sevenDaysAgo = new Date(sevenDaysAgoMs).toISOString().slice(0, 10);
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

  const thirtyDaysAgoMs = todayDateObj.getTime() - 30 * 86400000;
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
      ? '7 hari terakhir'
      : kpiRange === '30d'
        ? '30 hari terakhir'
        : kpiRange === 'month'
          ? 'Bulan ini'
          : 'Semua waktu';
  const kpiPeriodSuffix =
    kpiRange === '7d'
      ? '7 Hari Terakhir'
      : kpiRange === '30d'
        ? '30 Hari Terakhir'
        : kpiRange === 'month'
          ? 'Bulan Ini'
          : 'Semua Waktu';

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
        label: 'Dibatalkan',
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
          label: 'Fully Billed',
          toneClass:
            'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-500/20 dark:border-emerald-500/35 dark:text-emerald-300',
        };
      }
      return {
        label: 'Draft Bill',
        toneClass:
          'bg-sky-50 border-sky-200 text-sky-800 dark:bg-sky-500/20 dark:border-sky-500/35 dark:text-sky-300',
      };
    }
    if (po.state === 'received' || po.state === 'ordered' || po.state === 'locked') {
      return {
        label: 'To Bill',
        toneClass:
          'bg-amber-50 border-amber-200 text-amber-800 dark:bg-amber-500/20 dark:border-amber-500/35 dark:text-amber-300',
      };
    }
    return {
      label: 'Nothing to Bill',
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
      { id: 'priority', label: 'Priority', defaultSelected: true, getter: (po) => resolvePoExportValue(po, 'priority') },
      { id: 'reference', label: 'Referensi', defaultSelected: true, getter: (po) => resolvePoExportValue(po, 'reference') },
      { id: 'vendor', label: 'Vendor', defaultSelected: true, getter: (po) => resolvePoExportValue(po, 'vendor') },
      { id: 'company', label: 'Perusahaan', defaultSelected: true, getter: (po) => resolvePoExportValue(po, 'company') },
      { id: 'buyer', label: 'Pembeli', defaultSelected: true, getter: (po) => resolvePoExportValue(po, 'buyer') },
      { id: 'rfqDate', label: 'Tanggal RFQ', defaultSelected: true, getter: (po) => resolvePoExportValue(po, 'rfqDate') },
      { id: 'deadline', label: 'Deadline', defaultSelected: true, getter: (po) => resolvePoExportValue(po, 'deadline') },
      { id: 'sourceDoc', label: 'Dokumen Sumber', defaultSelected: true, getter: (po) => resolvePoExportValue(po, 'sourceDoc') },
      { id: 'total', label: 'Total', defaultSelected: true, getter: (po) => resolvePoExportValue(po, 'total') },
      { id: 'status', label: 'Status', defaultSelected: true, getter: (po) => resolvePoExportValue(po, 'status') },
      { id: 'vendorRef', label: 'Vendor Reference', getter: (po) => resolvePoExportValue(po, 'vendorRef') },
      { id: 'vendorPhone', label: 'No. Telepon Vendor', getter: (po) => resolvePoExportValue(po, 'vendorPhone') },
      { id: 'untaxed', label: 'Untaxed', getter: (po) => resolvePoExportValue(po, 'untaxed') },
      { id: 'hasBackorder', label: 'Have Backorder', getter: (po) => resolvePoExportValue(po, 'hasBackorder') },
      { id: 'billingStatus', label: 'Billing Status', getter: (po) => resolvePoExportValue(po, 'billingStatus') },
      { id: 'activity', label: 'Aktivitas / Ringkasan Item', getter: (po) => resolvePoExportValue(po, 'activity') },
      { id: 'qty', label: 'Total Qty', getter: (po) => resolvePoExportValue(po, 'qty') },
      { id: 'shippingAddress', label: 'Alamat Pengiriman', getter: (po) => resolvePoExportValue(po, 'shippingAddress') },
      { id: 'notes', label: 'Catatan', getter: (po) => resolvePoExportValue(po, 'notes') },
    ],
    [partnerMap, companyMap, productMap, poLinesByPoId, buyerName, data.invoices, data.stockMoves]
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
      'Tim Pengadaan';
    return Array.from(map.values()).map((grp) => {
      if (!grp.waDigits) return grp;
      const poListText = grp.poNumbers.join(', ');
      const msg = [
        `Halo ${grp.vendorName},`,
        ``,
        `Kami dari ${activeCoName} ingin menindaklanjuti dokumen pembelian berikut:`,
        `Nomor PO/RFQ: ${poListText}`,
        `Total Estimasi: ${formatIDR(grp.totalAmount)}`,
        ``,
        `Mohon konfirmasi ketersediaan dan jadwal pengirimannya. Terima kasih.`,
      ].join('\n');
      return {
        ...grp,
        href: `https://wa.me/${grp.waDigits}?text=${encodeURIComponent(msg)}`,
      };
    });
  }, [selectedPos, partnerMap, data.activeCompany]);

  const resolvePoExportValue = (po: PurchaseOrder, fieldId: string): string | number => {
    const supplier = partnerMap.get(po.supplierId);
    const buyerCo = companyMap.get(po.buyerCompanyId ?? po.companyId ?? 0);
    const prod = po.productId ? productMap.get(po.productId) : undefined;
    const poLines = poLinesByPoId.get(po.id) || [];
    const firstLineDesc = prod?.name || poLines[0]?.description || 'Item PO';
    const firstLineUom = prod?.uom || poLines[0]?.uom || 'Unit';
    const stLabel = PO_STATE_LABEL[po.state]?.label || po.state;

    switch (fieldId) {
      case 'priority':
        return po.priority ? 'Ya' : 'Tidak';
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
        return getPoHasBackorder(po) ? 'Ya' : 'Tidak';
      case 'billingStatus':
        return getPoBillingStatus(po).label;
      case 'activity':
        return poLines.length > 1
          ? `${poLines[0].description} (+${poLines.length - 1} item)`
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
    setBulkBusy(variant === 'rfq' ? 'pdf_rfq' : 'pdf_po');
    setBulkNotice(null);
    try {
      await onBulkPrintPosPdf(
        selectedPos.map((p) => p.id),
        variant
      );
      setBulkNotice({
        tone: 'success',
        text: `PDF gabungan ${variant === 'rfq' ? 'Request for Quotation' : 'Purchase Order'} (${selectedPos.length} dokumen) berhasil diunduh.`,
      });
    } catch (err) {
      setBulkNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Gagal membuat PDF gabungan PO.',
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
        title: 'Ringkasan Buat Tagihan (Vendor Bills)',
        summary: `${res.createdCount} berhasil, ${res.failedCount} gagal / dilewati dari ${res.results.length} PO.`,
        results: res.results,
      });
    } catch (err) {
      setBulkNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Gagal membuat tagihan massal.',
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
        title: 'Ringkasan Hapus Purchase Order',
        summary: `${res.deletedCount} dihapus, ${res.failedCount} gagal / dilewati dari ${res.results.length} PO.`,
        results: res.results,
      });
    } catch (err) {
      setShowDeleteConfirmModal(false);
      setBulkNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Gagal menghapus Purchase Order.',
      });
    } finally {
      setBulkBusy(null);
    }
  };

  const exportQuickSpreadsheetCsv = () => {
    if (selectedPos.length === 0) return;
    const headers = [
      'Referensi',
      'Vendor',
      'Perusahaan',
      'Tanggal RFQ',
      'Deadline Order',
      'Dokumen Sumber',
      'Total',
      'Status',
    ];
    const rows = selectedPos.map((po) => [
      po.poNumber,
      partnerMap.get(po.supplierId)?.name || '-',
      companyMap.get(po.buyerCompanyId ?? po.companyId ?? 0)?.shortName || '-',
      po.createdAt ? formatDate(po.createdAt) : '-',
      po.expectedDate ? formatDate(po.expectedDate) : '-',
      getPoSourceDocs(po),
      Number(po.totalCost || 0),
      PO_STATE_LABEL[po.state]?.label || po.state,
    ]);
    const blob = buildCsvBlob(headers, rows);
    triggerBlobDownload(blob, `spreadsheet_purchase_${new Date().toISOString().slice(0, 10)}.csv`);
    setBulkNotice({
      tone: 'success',
      text: `${selectedPos.length} baris PO dimasukkan ke spreadsheet CSV.`,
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
          vendorRef: po.vendorRef ? `${po.vendorRef} (Salinan)` : null,
          notes: po.notes ? `${po.notes}\n[Digandakan dari ${po.poNumber}]` : `Digandakan dari ${po.poNumber}`,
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
        results.push({ poId: po.id, poNumber: po.poNumber, ok: true, message: 'Berhasil digandakan sebagai RFQ.' });
      } catch (err) {
        results.push({
          poId: po.id,
          poNumber: po.poNumber,
          ok: false,
          message: err instanceof Error ? err.message : 'Gagal menggandakan PO.',
        });
      }
    }
    setBulkBusy(null);
    if (okCount > 0) poSelection.clear();
    setBulkResultModal({
      title: 'Ringkasan Gandakan Purchase Order',
      summary: `${okCount} berhasil digandakan, ${results.length - okCount} gagal dari ${results.length} PO.`,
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
          message: err instanceof Error ? err.message : 'Gagal memperbarui status PO.',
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
        summary: `${okCount} berhasil, ${results.length - okCount} gagal dari ${results.length} PO.`,
        results,
      });
    }
  };

  const handleOpenPoEmailModal = () => {
    const nums = selectedPos.map((p) => p.poNumber).join(', ');
    setEmailSubject(`Permintaan Penawaran / Order Pembelian (${nums})`);
    setEmailBody(
      `Yth. Bapak/Ibu Vendor,\n\nBersama ini kami kirimkan dokumen pembelian berikut: ${nums}.\nMohon konfirmasi ketersediaan, harga, serta estimasi pengiriman.\n\nHormat kami,\n${buyerName}`
    );
    setShowEmailModal(true);
  };

  const handleConfirmSendPoEmail = async () => {
    const rfqsToMarkSent = markSentEligiblePos;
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
            ? `Email disiapkan & ${rfqsToMarkSent.length} RFQ ditandai sebagai Terkirim.`
            : `Email untuk ${selectedPos.length} dokumen PO berhasil dikirim.`,
      });
      poSelection.clear();
    } catch (err) {
      setBulkNotice({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Gagal memperbarui status RFQ setelah mengirim email.',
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
    if (!groupBy) return [{ label: '', rows: pagedPos }];
    const map = new Map<string, PurchaseOrder[]>();
    pagedPos.forEach((po) => {
      const poLines = poLinesByPoId.get(po.id) || [];
      let label = 'Lainnya';
      if (groupBy === 'vendor') {
        label = partnerMap.get(po.supplierId)?.name || 'Vendor';
      } else if (groupBy === 'buyer') {
        const co = companyMap.get(po.buyerCompanyId ?? po.companyId ?? 0);
        label = co ? co.shortName : buyerName;
      } else if (groupBy === 'rfq_month') {
        label = getPoRfqDateIso(po)?.slice(0, 7) || 'Tanpa Tanggal RFQ';
      } else if (groupBy === 'date_year') {
        label = po.expectedDate.slice(0, 4);
      } else if (groupBy === 'date_month') {
        label = po.expectedDate.slice(0, 7);
      } else if (groupBy === 'date_day') {
        label = po.expectedDate;
      } else if (groupBy === 'status') {
        label = PO_STATE_LABEL[po.state]?.label || po.state;
      } else if (groupBy === 'product') {
        label =
          (po.productId ? productMap.get(po.productId)?.name : undefined) ||
          poLines[0]?.description ||
          'Produk';
      } else if (groupBy === 'sourceMo') {
        label = po.sourceMoId
          ? moMap.get(po.sourceMoId)?.moNumber || 'MO Terkait'
          : 'Pengadaan Manual';
      }
      const list = map.get(label) || [];
      list.push(po);
      map.set(label, list);
    });
    return Array.from(map.entries()).map(([label, rows]) => ({ label, rows }));
  }, [
    pagedPos,
    groupBy,
    buyerName,
    data.partners,
    data.products,
    data.manufacturingOrders,
    poLinesByPoId,
    companyMap,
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
    rfq: 'Permintaan Penawaran',
    po: 'Order Pembelian',
    vendors: 'Vendor',
    cmr: 'Titipan Bahan Klien',
    pr_shortage: 'Purchase Request (Shortage MO)',
    vendor_returns: 'Retur Vendor (Reject Incoming)',
    products: 'Produk Pembelian',
    reporting: 'Analisis Pembelian',
    config_settings: 'Pengaturan Purchase',
    config_pricelists: 'Daftar Harga Vendor',
    config_categories: 'Kategori Produk',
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

  return (
    <div className="min-h-[calc(100vh-48px)] bg-transparent flex flex-col relative z-10">
      {/* Control Panel (unified OdooListToolbar matching Sales > Orders) */}
      <OdooListToolbar
        leftContent={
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
                <span>Baru</span>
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
                  <span>Unggah</span>
                </button>
                {viewMode === 'list' && (
                  <button
                    type="button"
                    onClick={() => setShowExportModal(true)}
                    title="Ekspor semua hasil filter"
                    className="px-2.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 rounded hover:bg-slate-50 dark:hover:bg-slate-700 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Ekspor</span>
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
                  {isCreatingNew ? 'Baru' : selectedPo?.poNumber}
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
        }
        selection={
          isOrderMenu && viewMode === 'list' && selectedCount > 0
            ? {
                count: selectedCount,
                onClear: clearPoSelection,
                disabled: bulkBusy !== null,
                menuLabel: 'Tindakan',
                primaryActions: [
                  {
                    id: 'bulk-bills',
                    label: bulkBusy === 'bills' ? 'Membuat Tagihan...' : 'Buat Tagihan',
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
                    label: 'Purchase Order',
                    disabled: !onBulkPrintPosPdf,
                    icon: <FileText className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />,
                    onClick: () => handleBulkPrint('purchase_order'),
                  },
                  {
                    id: 'print-rfq',
                    label: 'Request for Quotation',
                    disabled: !onBulkPrintPosPdf,
                    icon: <FileText className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />,
                    onClick: () => handleBulkPrint('rfq'),
                  },
                ],
                menuActions: [
                  {
                    id: 'export',
                    label: 'Ekspor',
                    icon: <Download className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />,
                    onClick: () => setShowExportModal(true),
                  },
                  {
                    id: 'spreadsheet-csv',
                    label: 'Masukkan di spreadsheet',
                    icon: <Table2 className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />,
                    onClick: exportQuickSpreadsheetCsv,
                  },
                  {
                    id: 'duplicate',
                    label: bulkBusy === 'duplicate' ? 'Menggandakan...' : 'Gandakan',
                    disabled: duplicableSelectedPos.length === 0,
                    title:
                      duplicableSelectedPos.length === 0
                        ? 'PO Jasa Maklon dari Trading bersifat baca-saja di PT SHI'
                        : undefined,
                    icon: <Copy className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />,
                    onClick: handleBulkDuplicatePos,
                  },
                  {
                    id: 'delete',
                    label: 'Hapus',
                    danger: true,
                    disabled: !onBulkDeletePos || deletableSelectedPos.length === 0,
                    title:
                      deletableSelectedPos.length === 0
                        ? 'Hanya PO berstatus RFQ atau Dibatalkan yang dapat dihapus'
                        : undefined,
                    icon: <Trash2 className="w-3.5 h-3.5 shrink-0" />,
                    onClick: () => setShowDeleteConfirmModal(true),
                  },
                  {
                    id: 'cancel',
                    label: bulkBusy === 'cancel' ? 'Membatalkan...' : 'Batal',
                    disabled: cancellableSelectedPos.length === 0,
                    title:
                      cancellableSelectedPos.length === 0
                        ? 'Hanya PO yang belum selesai atau terkunci yang dapat dibatalkan'
                        : undefined,
                    icon: <Ban className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />,
                    onClick: () =>
                      handleBulkStateTransition(
                        'cancel',
                        'cancelled',
                        cancellableSelectedPos,
                        'Ringkasan Pembatalan Purchase Order',
                        'Berhasil dibatalkan.'
                      ),
                  },
                  {
                    id: 'email',
                    label: 'Kirim email',
                    disabled: emailEligiblePos.length === 0,
                    icon: <Mail className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />,
                    onClick: handleOpenPoEmailModal,
                  },
                  {
                    id: 'mark-sent',
                    label: bulkBusy === 'send' ? 'Memproses...' : 'Tandai sebagai Terkirim',
                    disabled: markSentEligiblePos.length === 0,
                    title:
                      markSentEligiblePos.length === 0
                        ? 'Pilih minimal satu PO berstatus RFQ'
                        : undefined,
                    icon: <Send className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />,
                    onClick: () =>
                      handleBulkStateTransition(
                        'send',
                        'sent',
                        markSentEligiblePos,
                        'Ringkasan Tandai Terkirim (PPw)',
                        'Berhasil ditandai sebagai Terkirim.'
                      ),
                  },
                  {
                    id: 'confirm',
                    label: bulkBusy === 'confirm' ? 'Mengonfirmasi...' : 'Konfirmasi Pesanan',
                    disabled: confirmEligiblePos.length === 0,
                    title:
                      confirmEligiblePos.length === 0
                        ? 'Pilih minimal satu PO berstatus RFQ atau PPw Dikirim'
                        : undefined,
                    icon: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />,
                    onClick: () =>
                      handleBulkStateTransition(
                        'confirm',
                        'ordered',
                        confirmEligiblePos,
                        'Ringkasan Konfirmasi Pesanan (SPB)',
                        'Berhasil dikonfirmasi menjadi Order Pembelian.'
                      ),
                  },
                  {
                    id: 'whatsapp',
                    label: 'Pesan WhatsApp',
                    icon: <MessageCircle className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />,
                    onClick: () => setShowWhatsAppModal(true),
                  },
                ],
              }
            : undefined
        }
        searchBar={
          viewMode !== 'form' && subMenu !== 'reporting' && !subMenu.startsWith('config_') ? (
            <OdooSearchBar
              storageKey={`herbamaklon_purchase_${subMenu}`}
              accentColor={accentColor}
              search={search}
              onSearchChange={setSearch}
              filterSections={
                isOrderMenu
                  ? [
                      [{ key: 'my_purchases', label: 'Order Pembelian Saya' }],
                      [
                        { key: 'rfq', label: 'PPw' },
                        { key: 'sent', label: 'PPw Dikirim' },
                        { key: 'ordered', label: 'Order Pembelian' },
                        { key: 'received', label: 'Diterima' },
                      ],
                      [
                        { key: 'to_approve', label: 'Untuk Disetujui' },
                        { key: 'late_rfq', label: 'PPw Terlambat' },
                        { key: 'late_receipt', label: 'Penerimaan Terlambat' },
                        { key: 'unacked', label: 'Tidak Diakui' },
                      ],
                      [
                        {
                          key: 'rfq_date',
                          label: 'Tanggal RFQ',
                          children: [
                            { key: 'rfq_today', label: 'Hari Ini' },
                            { key: 'rfq_7d', label: '7 Hari Terakhir' },
                            { key: 'rfq_month', label: 'Bulan Ini' },
                          ],
                        },
                        {
                          key: 'order_date',
                          label: 'Tanggal Order',
                          children: [
                            { key: 'date_today', label: 'Hari Ini' },
                            { key: 'date_7d', label: '7 Hari Terakhir' },
                            { key: 'date_month', label: 'Bulan Ini' },
                            { key: 'date_year', label: 'Tahun Ini' },
                          ],
                        },
                      ],
                    ]
                  : subMenu === 'vendors'
                    ? [
                        [
                          { key: 'both', label: 'Vendor & Klien Maklon' },
                          { key: 'has_email', label: 'Memiliki Email' },
                        ],
                      ]
                    : subMenu === 'cmr'
                      ? [
                          [
                            { key: 'waiting_client', label: 'Menunggu Klien' },
                            { key: 'qc_checking', label: 'Proses QC' },
                            { key: 'received', label: 'Diterima' },
                          ],
                        ]
                      : subMenu === 'pr_shortage'
                        ? [
                            [
                              { key: 'pending_approval', label: 'Menunggu Persetujuan' },
                              { key: 'approved', label: 'Disetujui (Siap PO)' },
                              { key: 'rejected', label: 'Ditolak' },
                            ],
                          ]
                        : subMenu === 'vendor_returns'
                          ? [
                              [
                                { key: 'waiting_purchasing', label: 'Menunggu Purchasing' },
                                { key: 'contacted', label: 'Vendor Dihubungi' },
                                { key: 'waiting_pickup', label: 'Menunggu Pickup' },
                                { key: 'partially_returned', label: 'Retur Parsial' },
                                { key: 'completed', label: 'Selesai' },
                              ],
                            ]
                          : [
                              [
                                { key: 'raw_material', label: 'Bahan Baku Herbal' },
                                { key: 'packaging', label: 'Kemasan & Botol' },
                              ],
                              [
                                { key: 'factory', label: 'Milik Pabrik' },
                                { key: 'client_consigned', label: 'Titipan Klien' },
                              ],
                            ]
              }
              activeFilters={
                kpiFilter !== 'all' && !activeFilters.includes(kpiFilter)
                  ? [...activeFilters, kpiFilter]
                  : activeFilters
              }
              onToggleFilter={togglePoFilter}
              customFilterFields={
                isOrderMenu
                  ? [
                      { key: 'vendor', label: 'Vendor' },
                      { key: 'poNumber', label: 'Referensi PO' },
                      { key: 'product', label: 'Produk Bahan' },
                      { key: 'sourceMo', label: 'Ref. MO' },
                    ]
                  : subMenu === 'vendors'
                    ? [
                        { key: 'name', label: 'Nama Vendor' },
                        { key: 'city', label: 'Kota' },
                        { key: 'email', label: 'Email' },
                      ]
                    : subMenu === 'cmr'
                      ? [
                          { key: 'receiptNumber', label: 'No. Tanda Terima' },
                          { key: 'client', label: 'Klien Pemilik' },
                          { key: 'product', label: 'Produk Bahan' },
                        ]
                      : [
                          { key: 'name', label: 'Nama Bahan / Produk' },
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
                isOrderMenu
                  ? [
                      { key: 'vendor', label: 'Vendor' },
                      { key: 'buyer', label: 'Pembeli' },
                      { key: 'status', label: 'Status' },
                      { key: 'rfq_month', label: 'Bulan RFQ' },
                      {
                        key: 'order_date_grp',
                        label: 'Tanggal Order',
                        children: [
                          { key: 'date_year', label: 'Tahun' },
                          { key: 'date_month', label: 'Bulan' },
                          { key: 'date_day', label: 'Hari' },
                        ],
                      },
                      { key: 'product', label: 'Produk Bahan', section: 'custom' },
                      { key: 'sourceMo', label: 'Sumber Pengadaan MO', section: 'custom' },
                    ]
                  : subMenu === 'vendors'
                    ? [
                        { key: 'city', label: 'Kota' },
                        { key: 'partnerType', label: 'Peran Mitra' },
                      ]
                    : subMenu === 'cmr'
                      ? [
                          { key: 'client', label: 'Klien Pemilik' },
                          { key: 'status', label: 'Status' },
                        ]
                      : [
                          { key: 'category', label: 'Kategori Bahan' },
                          { key: 'ownership', label: 'Kepemilikan Stok' },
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
          ) : undefined
        }
        rightContent={
          isOrderMenu && viewMode !== 'form' ? (
            <div className="flex items-center gap-2 shrink-0">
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
                      title="Halaman Sebelumnya"
                      className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={safePage >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      title="Halaman Berikutnya"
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
                  title="Daftar"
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
                  title="Kanban"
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
                  title="Daftar Harga Vendor"
                  className="p-1.5 border-l border-slate-300 dark:border-slate-600 text-slate-500 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/70"
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onChangeSubMenu('reporting')}
                  title="Analisis Pembelian"
                  className="p-1.5 border-l border-slate-300 dark:border-slate-600 text-slate-500 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/70"
                >
                  <BarChart3 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  title="Jadwal Order"
                  className="p-1.5 border-l border-slate-300 dark:border-slate-600 text-slate-500 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/70"
                >
                  <Calendar className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onChangeSubMenu('cmr')}
                  title="Titipan Bahan Klien"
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
          ) : undefined
        }
      />

      {/* BODY */}
      <div className="flex-1">
        {/* 1. PERMINTAAN PENAWARAN & ORDER PEMBELIAN */}
        {isOrderMenu && (
          <>
            {viewMode === 'list' && (
              <div className="bg-transparent min-h-[calc(100vh-96px)] flex flex-col">
                {/* Purchase KPI Strip aligned visually with Sales > Orders */}
                <div className="px-4 py-2.5 bg-white dark:bg-slate-900/75 border-b border-slate-200/70 dark:border-slate-700/80 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                  {/* Left Matrix: Untuk Dikirim / Menunggu / Terlambat × Semua RFQ / RFQ Saya */}
                  <div className="overflow-x-auto">
                    <div className="grid grid-cols-[88px_repeat(3,minmax(108px,1fr))] gap-1.5 min-w-[420px] items-center">
                      <div />
                      <div className="text-[11px] font-medium text-center text-slate-600 dark:text-slate-300 px-1">
                        Untuk Dikirim
                      </div>
                      <div className="text-[11px] font-medium text-center text-slate-600 dark:text-slate-300 px-1">
                        Menunggu
                      </div>
                      <div className="text-[11px] font-medium text-center text-slate-600 dark:text-slate-300 px-1">
                        Terlambat
                      </div>

                      <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 pr-2 whitespace-nowrap">
                        Semua RFQ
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
                        <div className={UI_CONTRAST.kpiCard.amber.value}>
                          {countAllToSend}
                        </div>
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
                        <div className={UI_CONTRAST.kpiCard.indigo.value}>
                          {countAllWaiting}
                        </div>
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
                        RFQ Saya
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
                              { id: '7d', label: '7 hari terakhir' },
                              { id: '30d', label: '30 hari terakhir' },
                              { id: 'month', label: 'Bulan ini' },
                              { id: 'all', label: 'Semua waktu' },
                            ] as const
                          ).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => {
                                setKpiRange(opt.id);
                                setShowKpiRangeMenu(false);
                              }}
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
                        Rata-rata Nilai Order
                      </div>
                      <div className={UI_CONTRAST.kpiCard.neutral.value}>
                        {avgOrderBase.length > 0 ? formatIDR(avgOrderValue) : '-'}
                      </div>
                    </div>
                    <div>
                      <div className={UI_CONTRAST.kpiCard.neutral.label}>
                        Pembelian {kpiPeriodSuffix}
                      </div>
                      <div className={UI_CONTRAST.kpiCard.neutral.value}>
                        {formatIDR(purchasedLast7Days)}
                      </div>
                    </div>
                    <div>
                      <div className={UI_CONTRAST.kpiCard.neutral.label}>
                        Lead Time Pembelian
                      </div>
                      <div className={UI_CONTRAST.kpiCard.neutral.value}>
                        {avgLeadTimeDays !== null
                          ? `${avgLeadTimeDays.toFixed(1)} hari`
                          : '-'}
                      </div>
                    </div>
                    <div>
                      <div className={UI_CONTRAST.kpiCard.neutral.label}>
                        RFQ Terkirim {kpiPeriodSuffix}
                      </div>
                      <div className={UI_CONTRAST.kpiCard.neutral.value}>
                        {rfqsSentLast7Days}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Purchase Table matching Odoo 19 Requests for Quotation columns */}
                <div className="erp-table-scroll flex-1 max-h-[calc(100vh-225px)]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="erp-sticky-thead">
                      <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 text-[12px] font-semibold text-slate-800 dark:text-slate-100">
                        <th className="w-10 py-2.5 px-3 sticky left-0 z-20 bg-slate-100 dark:bg-slate-900">
                          <input
                            ref={headerCheckboxRef}
                            type="checkbox"
                            checked={allOnPageSelected}
                            onChange={toggleSelectAllOnPage}
                            aria-label="Pilih semua PO di halaman ini"
                            className="rounded border-slate-300 dark:border-slate-600 cursor-pointer accent-emerald-600"
                          />
                        </th>
                        {colVisibility.priority && (
                          <th className="w-10 py-2.5 px-2 text-center" title="Priority">
                            <Star className="w-3.5 h-3.5 inline text-slate-400 dark:text-slate-500" />
                          </th>
                        )}
                        {colVisibility.reference && (
                          <th className="py-2.5 px-3 whitespace-nowrap">Referensi</th>
                        )}
                        {colVisibility.vendor && (
                          <th className="py-2.5 px-3 whitespace-nowrap">Vendor</th>
                        )}
                        {colVisibility.company && (
                          <th className="py-2.5 px-3 whitespace-nowrap">Perusahaan</th>
                        )}
                        {colVisibility.buyer && (
                          <th className="py-2.5 px-3 whitespace-nowrap">Pembeli</th>
                        )}
                        {colVisibility.rfqDate && (
                          <th className="py-2.5 px-3 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={toggleRfqDateSort}
                              title={
                                rfqDateSort === 'none'
                                  ? 'Urutkan berdasarkan Tanggal RFQ (Terbaru dulu)'
                                  : rfqDateSort === 'desc'
                                    ? 'Urutkan berdasarkan Tanggal RFQ (Terlama dulu)'
                                    : 'Reset urutan Tanggal RFQ'
                              }
                              className="inline-flex items-center gap-1 hover:text-emerald-700 dark:hover:text-emerald-300 transition-colors"
                            >
                              <span>Tanggal RFQ</span>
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
                          <th className="py-2.5 px-3 whitespace-nowrap">Deadline Order</th>
                        )}
                        {colVisibility.activity && (
                          <th className="py-2.5 px-3 whitespace-nowrap">Aktivitas</th>
                        )}
                        {colVisibility.sourceDoc && (
                          <th className="py-2.5 px-3 whitespace-nowrap">Dokumen Sumber</th>
                        )}
                        {colVisibility.vendorRef && (
                          <th className="py-2.5 px-3 whitespace-nowrap">Vendor Reference</th>
                        )}
                        {colVisibility.untaxed && (
                          <th className="py-2.5 px-3 text-right whitespace-nowrap">Untaxed</th>
                        )}
                        {colVisibility.total && (
                          <th className="py-2.5 px-3 text-right whitespace-nowrap">Total</th>
                        )}
                        {colVisibility.hasBackorder && (
                          <th className="py-2.5 px-3 whitespace-nowrap">Have Backorder</th>
                        )}
                        {colVisibility.billingStatus && (
                          <th className="py-2.5 px-3 whitespace-nowrap">Billing Status</th>
                        )}
                        {colVisibility.status && (
                          <th className="py-2.5 px-3 whitespace-nowrap">Status</th>
                        )}
                        <th className="w-10 py-2.5 px-3 text-right relative">
                          <button
                            type="button"
                            onClick={() => setShowColMenu((p) => !p)}
                            className="p-1 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 rounded hover:bg-slate-200/70 dark:hover:bg-slate-800"
                            title="Atur Kolom"
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5" />
                          </button>

                          {showColMenu && (
                            <div className="absolute right-3 top-full mt-1 w-56 max-h-96 overflow-y-auto bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded shadow-lg p-2 z-30 text-left font-normal text-slate-700 dark:text-slate-200">
                              <div className="flex items-center justify-between px-2 pb-1.5 mb-1 border-b border-slate-100 dark:border-slate-700">
                                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                  Kolom Tabel
                                </span>
                                <button
                                  type="button"
                                  onClick={resetPoCols}
                                  className="text-[11px] text-emerald-700 dark:text-emerald-400 hover:underline"
                                >
                                  Reset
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
                                  <span className="flex-1">{opt.label}</span>
                                  {opt.optional && (
                                    <span className="text-[10px] text-slate-400 dark:text-slate-500">
                                      opsional
                                    </span>
                                  )}
                                </label>
                              ))}
                            </div>
                          )}
                        </th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-100">
                      {isLoading ? (
                        <SkeletonTable bodyOnly rows={6} cols={visiblePoColCount} />
                      ) : groupedPos.map((grp) => {
                        const isCollapsed = Boolean(collapsedGroups[grp.label]);
                        const grpSum = grp.rows.reduce((s, p) => s + p.totalCost, 0);
                        return (
                          <Fragment key={grp.label || 'all'}>
                            {groupBy && (
                              <tr className="bg-slate-50/90 border-b border-slate-200 font-semibold text-slate-800">
                                <td colSpan={visiblePoColCount} className="py-2 px-3">
                                  <div className="flex items-center justify-between">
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
                                    <span className="font-mono tabular-nums text-slate-700">
                                      {formatIDR(grpSum)}
                                    </span>
                                  </div>
                                </td>
                              </tr>
                            )}
                            {!isCollapsed &&
                              grp.rows.map((po) => {
                                const supplier = partnerMap.get(po.supplierId);
                                const prod = po.productId ? productMap.get(po.productId) : undefined;
                                const poLines = poLinesByPoId.get(po.id) || [];
                                const firstLineDesc =
                                  prod?.name || poLines[0]?.description || 'Item PO';
                                const firstLineUom = prod?.uom || poLines[0]?.uom || 'Unit';
                                const mo = po.sourceMoId ? moMap.get(po.sourceMoId) : null;
                                const isIcMaklon = po.poScope === 'intercompany_maklon';
                                const buyerCo = companyMap.get(
                                  po.buyerCompanyId ?? po.companyId ?? 0
                                );
                                const linkedShiSo = shiSoByIntercompanyPoId.get(po.id);
                                const st = PO_STATE_LABEL[po.state] || {
                                  label: po.state,
                                  tone: '',
                                };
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
                                        : 'hover:bg-[#E6F2F3]/40 dark:hover:bg-slate-800/70'
                                    }`}
                                  >
                                    <td
                                      className={`py-2.5 px-3 sticky left-0 z-10 ${
                                        isSelected
                                          ? SELECTED_STICKY_CELL_CLASS
                                          : 'bg-white dark:bg-slate-900/95'
                                      }`}
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      <input
                                        type="checkbox"
                                        checked={isSelected}
                                        onChange={() => toggleSelectPo(po.id)}
                                        aria-label={`Pilih ${po.poNumber}`}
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
                                              ? 'PO Jasa Maklon hanya baca di PT SHI'
                                              : po.priority
                                                ? 'Hapus prioritas'
                                                : 'Tandai prioritas'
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
                                      <td className="py-2.5 px-3 font-mono font-semibold text-emerald-700 dark:text-emerald-400 hover:dark:text-emerald-300 whitespace-nowrap">
                                        <div className="flex flex-wrap items-center gap-1.5">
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
                                      <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-slate-100">
                                        {supplier?.name || '-'}
                                      </td>
                                    )}
                                    {colVisibility.company && (
                                      <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                        {buyerCo?.shortName || buyerCo?.code || '-'}
                                      </td>
                                    )}
                                    {colVisibility.buyer && (
                                      <td className="py-2.5 px-3">
                                        <div className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                                          <span className="w-5 h-5 rounded bg-[#6B4423] text-white text-[10px] font-semibold flex items-center justify-center shrink-0">
                                            {buyerCo ? buyerCo.shortName.charAt(0) : buyerInitial}
                                          </span>
                                          <span className="truncate max-w-[140px]">
                                            {buyerCo ? buyerCo.shortName : buyerName}
                                          </span>
                                        </div>
                                      </td>
                                    )}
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
                                    {colVisibility.activity && (
                                      <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                                        {poLines.length > 1 ? (
                                          <span>
                                            {poLines[0].description}{' '}
                                            <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                                              +{poLines.length - 1} item ({formatQty(po.qty)})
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
                                      </td>
                                    )}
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
                                            Ya
                                          </span>
                                        ) : (
                                          <span className="text-slate-500 dark:text-slate-400">
                                            Tidak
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
                                      className="py-2.5 px-3 text-right whitespace-nowrap"
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      {isShiCompany && isIcMaklon ? (
                                        linkedShiSo ? (
                                          onOpenSalesOrder && (
                                            <button
                                              onClick={() => onOpenSalesOrder(linkedShiSo.id)}
                                              className="px-2.5 py-1 text-[11px] font-semibold rounded border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                                            >
                                              Buka {linkedShiSo.orderNumber}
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
                                            <span>Buat SO SHI</span>
                                          </button>
                                        ) : (
                                          <span className="text-[11px] text-slate-400 inline-flex items-center gap-1">
                                            <Lock className="w-3 h-3" /> Baca Saja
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
                                              ? 'Mengonfirmasi...'
                                              : 'Konfirmasi'}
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
                                              ? 'Menerima...'
                                              : 'Terima'}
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
                                            <span>Buat Bill</span>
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
                    {!isLoading &&
                      filteredPos.length > 0 &&
                      (colVisibility.total || colVisibility.untaxed) && (
                        <tfoot className="erp-sticky-tfoot">
                          <tr className={UI_CONTRAST.tableFooter.row}>
                            <td className="py-2.5 px-3" />
                            {colVisibility.priority && <td className="py-2.5 px-2" />}
                            {colVisibility.reference && (
                              <td className="py-2.5 px-3 font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                Total ({filteredPos.length})
                              </td>
                            )}
                            {colVisibility.vendor && <td className="py-2.5 px-3" />}
                            {colVisibility.company && <td className="py-2.5 px-3" />}
                            {colVisibility.buyer && <td className="py-2.5 px-3" />}
                            {colVisibility.rfqDate && <td className="py-2.5 px-3" />}
                            {colVisibility.deadline && <td className="py-2.5 px-3" />}
                            {colVisibility.activity && <td className="py-2.5 px-3" />}
                            {colVisibility.sourceDoc && <td className="py-2.5 px-3" />}
                            {colVisibility.vendorRef && <td className="py-2.5 px-3" />}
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
                            <td className="py-2.5 px-3" />
                          </tr>
                        </tfoot>
                      )}
                  </table>

                  {!isLoading && filteredPos.length === 0 && (
                    <div className="py-16 px-6 text-center max-w-md mx-auto">
                      <FileText className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                      <h3 className="text-sm font-bold text-slate-900">
                        Tidak ada permintaan penawaran yang ditemukan. Ayo kita buat!
                      </h3>
                      <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                        Permintaan Penawaran (RFQ) adalah dokumen yang dikirim ke supplier untuk
                        meminta harga bahan baku herbal atau kemasan. Setelah disetujui, dokumen
                        menjadi Order Pembelian (SPB).
                      </p>
                      <button
                        onClick={() => openNewRfq()}
                        className="mt-4 px-4 py-1.5 text-xs font-semibold text-white rounded"
                        style={{ backgroundColor: accentColor }}
                      >
                        Buat Permintaan Penawaran
                      </button>
                    </div>
                  )}
                </div>
              </div>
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
                        <span className="text-xs font-semibold text-slate-800">{col.label}</span>
                        <span className="text-xs font-mono text-slate-500">{items.length}</span>
                      </div>
                      {items.map((po) => {
                        const sup = partnerMap.get(po.supplierId);
                        const prod = po.productId ? productMap.get(po.productId) : undefined;
                        const poLines = poLinesByPoId.get(po.id) || [];
                        const itemLabel = prod?.name || poLines[0]?.description || 'Item PO';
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
                                ? `${itemLabel} +${poLines.length - 1} item · ${formatQty(po.qty)}`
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
                      ? v.city || 'Tanpa Kota'
                      : groupBy === 'partnerType'
                        ? v.partnerType === 'both'
                          ? 'Vendor & Klien Maklon'
                          : 'Vendor Supplier'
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
                        ? 'Bahan Baku Herbal'
                        : 'Kemasan & Botol'
                      : groupBy === 'ownership'
                        ? p.ownership === 'client_consigned'
                          ? 'Titipan Klien'
                          : 'Bahan Pabrik'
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
                        {p.ownership === 'client_consigned' ? 'Bahan Titipan Klien' : 'Bahan Pabrik'}
                      </div>
                      <div className="mt-3 pt-2 border-t border-slate-100 flex justify-between text-xs">
                        <span className="text-slate-500">Harga Beli</span>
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
                      <th className="py-2.5 px-4">No. Tanda Terima</th>
                      <th className="py-2.5 px-4">Klien Pemilik Bahan</th>
                      <th className="py-2.5 px-4">Bahan Titipan</th>
                      <th className="py-2.5 px-4">Ref. MO</th>
                      <th className="py-2.5 px-4 text-right">Qty Diminta</th>
                      <th className="py-2.5 px-4">Lot &amp; Expiry</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4 text-right">Aksi</th>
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
                              ? partnerMap.get(cmr.clientId)?.name || 'Klien'
                              : groupBy === 'status'
                                ? CMR_STATE_LABEL[cmr.state]?.label || cmr.state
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
                          const st = CMR_STATE_LABEL[cmr.state] || { label: cmr.state, tone: '' };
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
                                        ? 'Memproses...'
                                        : 'Validasi Terima'}
                                    </span>
                                  </button>
                                ) : (
                                  <span className="text-[11px] text-emerald-700 font-medium">
                                    Masuk Lot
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
              `Konsolidasi PR Shortage: ${selectedPrObjects.map((p) => p.prNumber).join(', ')}`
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
                    Filter Aktif MO:{' '}
                    <span className="font-mono">
                      {activeFilterMo?.moNumber || `MO #${filterMoId}`}
                    </span>
                  </span>
                  <span className="text-[11px] text-teal-800">
                    Menampilkan hanya Purchase Request Shortage milik MO ini.
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {activeFilterMo && onOpenManufacturingOrder && (
                    <button
                      type="button"
                      onClick={() => onOpenManufacturingOrder(activeFilterMo.id)}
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

            <div className="bg-amber-50 border border-amber-200 rounded px-4 py-3 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-semibold">Purchase Request Otomatis dari Kekurangan Bahan MO</span>
                <p className="text-[11px] text-amber-800 mt-0.5">
                  PR diterbitkan sebesar nilai shortage dengan Pembeli Resmi = <strong>Trading</strong> &amp; tujuan pengiriman fisik ke <strong>Gudang PT SHI (WH-SHI/RM)</strong>. Setujui PR terlebih dahulu sebelum dikonversi ke PO Trading.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {selectedPrIds.length > 0 && onConvertPrsToPo && (
                  <button
                    type="button"
                    onClick={openConvertModal}
                    className="px-3 py-1.5 rounded bg-[#017E84] hover:bg-[#01666b] text-white font-semibold text-[11px] inline-flex items-center gap-1.5"
                  >
                    <span>Gabung &amp; Konversi {selectedPrIds.length} PR → PO Trading</span>
                  </button>
                )}
                {isTradingCompany && (
                  <span className="px-2.5 py-1 rounded bg-white border border-amber-300 text-amber-900 font-semibold text-[11px] inline-flex items-center gap-1">
                    <Lock className="w-3 h-3" /> Persetujuan PR oleh PT SHI (Konversi ke PO dapat dilakukan)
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
                        <td colSpan={11} className="py-10 text-center text-slate-500">
                          {filterMoId
                            ? `Tidak ada Purchase Request shortage untuk MO ${activeFilterMo?.moNumber || `#${filterMoId}`}.`
                            : 'Belum ada Purchase Request shortage bahan baku.'}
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
                        const st = PR_STATUS_LABEL[pr.approvalStatus] || {
                          label: pr.approvalStatus,
                          tone: 'text-slate-600',
                        };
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
                                {comp?.name || `Komponen #${pr.componentId}`}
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
                              Gudang {physicalCo?.shortName || physicalCo?.code || 'PT SHI'}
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
                                        notes: `Pengadaan shortage dari ${pr.prNumber}${mo ? ` (${mo.moNumber})` : ''} — Buyer Trading, Ship-To Gudang SHI`,
                                      })
                                    }
                                    className="px-2.5 py-1 rounded bg-[#017E84] hover:bg-[#01666b] text-white text-[11px] font-semibold"
                                  >
                                    Buat RFQ / PO Trading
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
                      PO diterbitkan secara legal atas nama <strong>Trading Company</strong> dan dikirim
                      langsung ke <strong>Gudang Fisik PT SHI (WH-SHI/RM)</strong>.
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
                    Koordinasi Retur Barang Reject Incoming ke Vendor
                  </span>
                  <p className="text-[11px] text-amber-800 mt-0.5">
                    Purchasing menghubungi vendor &amp; menjadwalkan pickup. Penyelesaian akhir
                    dilakukan oleh <strong>Gudang PT SHI</strong> saat barang diambil fisik dari{' '}
                    <span className="font-mono">WH-SHI/Reject</span> (dapat parsial).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onJumpToApp('inventory')}
                  className="px-3 py-1.5 rounded bg-white border border-amber-300 text-amber-900 font-semibold text-[11px] hover:bg-amber-100"
                >
                  Pantau Gudang Reject &rarr;
                </button>
              </div>

              <div className="bg-white border border-slate-200 rounded overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                        <th className="py-2.5 px-4">No. Retur</th>
                        <th className="py-2.5 px-4">PO &amp; Supplier</th>
                        <th className="py-2.5 px-4">Owner</th>
                        <th className="py-2.5 px-4">Item Reject &amp; Progres Pickup</th>
                        <th className="py-2.5 px-4">Jadwal Pickup</th>
                        <th className="py-2.5 px-4">Status</th>
                        <th className="py-2.5 px-4 text-right">Aksi Purchasing</th>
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
                        const st = VENDOR_RETURN_STATUS_LABEL[vr.status] || {
                          label: vr.status,
                          tone: 'text-slate-600',
                        };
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
                                        {prod?.name || `Produk #${line.productId}`}
                                      </span>
                                      <span className="ml-2 font-mono text-slate-600">
                                        Diambil {formatQty(line.qtyPickedUp)} /{' '}
                                        {formatQty(line.qtyPlannedReturn)} {prod?.uom} (Sisa:{' '}
                                        <strong className="text-rose-700">{formatQty(rem)}</strong>)
                                      </span>
                                    </div>
                                  );
                                })}
                                {vr.vendorContactNotes && (
                                  <div className="text-[11px] text-slate-500">
                                    Catatan: {vr.vendorContactNotes}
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
                                      Tandai Dihubungi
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
                                      Jadwalkan Pickup
                                    </button>
                                  )}
                                {(vr.status === 'waiting_pickup' ||
                                  vr.status === 'partially_returned') && (
                                  <span className="text-[11px] text-sky-700 font-medium">
                                    Menunggu Pickup Gudang SHI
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
                                      Batalkan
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
                            Belum ada dokumen Retur Vendor dari Gudang Reject.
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
                        Jadwalkan Pickup Retur Vendor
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
                          Tanggal Rencana Pickup Vendor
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
                          Catatan Koordinasi Vendor / PIC Ekspedisi
                        </label>
                        <textarea
                          rows={3}
                          value={vrContactNotes}
                          onChange={(e) => setVrContactNotes(e.target.value)}
                          placeholder="Nama kurir/ekspedisi vendor, nomor RMA, atau catatan penggantian barang..."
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
                        Batal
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
                        Simpan &amp; Kirim ke Antrean Pickup Gudang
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
                <div className="text-xs text-slate-500 dark:text-slate-300">Total Nilai Pembelian Bahan</div>
                <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {formatIDR(totalSpend)}
                </div>
              </div>
              <div className="bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded p-5">
                <div className="text-xs text-slate-500 dark:text-slate-300">Total Order Pembelian</div>
                <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-teal-700 dark:text-teal-400">
                  {data.purchaseOrders.length} Dokumen
                </div>
              </div>
              <div className="bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded p-5">
                <div className="text-xs text-slate-500 dark:text-slate-300">On-Time Delivery (OTD)</div>
                <div className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                  {otdPercent} %
                </div>
              </div>
            </div>

            <div className="erp-table-scroll max-h-[calc(100vh-260px)] bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 rounded">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="erp-sticky-thead">
                  <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                    <th className="py-2.5 px-4">Referensi</th>
                    <th className="py-2.5 px-4">Vendor</th>
                    <th className="py-2.5 px-4">Produk</th>
                    <th className="py-2.5 px-4 text-right">Qty</th>
                    <th className="py-2.5 px-4 text-right">Total</th>
                    <th className="py-2.5 px-4">Status</th>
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
                          {PO_STATE_LABEL[po.state]?.label || po.state}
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
              <h2 className="text-base font-semibold text-slate-900">Pengaturan Purchase</h2>
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <div className="font-semibold text-slate-800">
                    Kunci Order yang Dikonfirmasi
                  </div>
                  <div className="text-slate-500 mt-0.5">
                    Cegah perubahan harga/kuantitas setelah Order Pembelian (SPB) disetujui.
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
                    3-Way Matching (PO, Penerimaan Gudang, Tagihan Vendor)
                  </div>
                  <div className="text-slate-500 mt-0.5">
                    Otomatis terbitkan tagihan vendor di Akuntansi saat barang diterima di gudang.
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
                    <th className="py-2.5 px-4">Produk / Bahan</th>
                    <th className="py-2.5 px-4">Kepemilikan</th>
                    <th className="py-2.5 px-4 text-right">Harga Beli Default</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {purchaseProducts.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 px-4 font-mono text-[#017E84]">{p.sku}</td>
                      <td className="py-2.5 px-4 font-medium text-slate-900">{p.name}</td>
                      <td className="py-2.5 px-4 text-slate-600">
                        {p.ownership === 'client_consigned' ? 'Titipan Klien' : 'Beli ke Vendor'}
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
                <span>Kategori Produk Pembelian</span>
                <span>Jumlah Item</span>
              </div>
              <div className="px-4 py-3 flex justify-between">
                <span>Bahan Baku Herbal (Simplisia &amp; Ekstrak)</span>
                <span className="font-mono font-semibold">
                  {data.products.filter((p) => p.category === 'raw_material').length}
                </span>
              </div>
              <div className="px-4 py-3 flex justify-between">
                <span>Kemasan, Botol &amp; Segel</span>
                <span className="font-mono font-semibold">
                  {data.products.filter((p) => p.category === 'packaging').length}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* UNGGAH QUOTATION MODAL */}
      {showUploadModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-md shadow-xl overflow-hidden text-xs">
            <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Unggah Penawaran Vendor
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
                  Pilih file penawaran supplier (.pdf / .csv) atau buat RFQ manual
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
                Tutup
              </button>
              <button
                onClick={() => {
                  setShowUploadModal(false);
                  openNewRfq();
                }}
                className="px-3.5 py-1.5 text-white font-semibold rounded"
                style={{ backgroundColor: accentColor }}
              >
                Buat RFQ Manual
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
            aria-label="Tutup notifikasi"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ODOO UNIFIED EXPORT MODAL */}
      <OdooExportDialog<PurchaseOrder>
        isOpen={showExportModal}
        moduleKey="purchase"
        moduleLabel="Purchase Order"
        filePrefix="purchase_orders"
        sheetName="Purchase Orders"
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
                <span>Kirim Email Purchase Order / RFQ</span>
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
                  Penerima Vendor:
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
                        {vendor?.email ? `<${vendor.email}>` : '(email belum diisi)'}
                      </span>
                    );
                  })}
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Subjek Email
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
                  Pesan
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
                Batal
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
                <span>Kirim &amp; Tandai Terkirim</span>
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
                <h3 className="text-sm font-semibold">Konfirmasi Hapus Purchase Order</h3>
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
                Hanya PO berstatus <strong>RFQ</strong> atau <strong>Cancelled</strong> yang dapat
                dihapus sesuai aturan perusahaan (RLS). PO yang sudah <strong>Ordered</strong> /{' '}
                <strong>Received</strong> / <strong>Locked</strong> akan dilewati secara otomatis.
              </p>

              <div className="rounded border border-emerald-200 dark:border-emerald-500/35 bg-emerald-50/60 dark:bg-emerald-950/30 p-3 space-y-1">
                <div className="font-semibold text-emerald-800 dark:text-emerald-300">
                  Akan dihapus ({deletableSelectedPos.length})
                </div>
                {deletableSelectedPos.length === 0 ? (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Belum ada PO terpilih yang berstatus RFQ atau Cancelled.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {deletableSelectedPos.map((po) => (
                      <span
                        key={po.id}
                        className="px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-emerald-200 dark:border-emerald-500/35 font-mono text-[11px] text-slate-800 dark:text-slate-100"
                      >
                        {po.poNumber} ({PO_STATE_LABEL[po.state]?.label || po.state})
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {nonDeletableSelectedPos.length > 0 && (
                <div className="rounded border border-amber-200 dark:border-amber-500/35 bg-amber-50/60 dark:bg-amber-950/30 p-3 space-y-1">
                  <div className="font-semibold text-amber-800 dark:text-amber-300">
                    Akan dilewati ({nonDeletableSelectedPos.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {nonDeletableSelectedPos.map((po) => (
                      <span
                        key={po.id}
                        className="px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-amber-200 dark:border-amber-500/35 font-mono text-[11px] text-slate-700 dark:text-slate-200"
                      >
                        {po.poNumber} ({PO_STATE_LABEL[po.state]?.label || po.state})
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
                Batal
              </button>
              <button
                type="button"
                disabled={bulkBusy === 'delete' || deletableSelectedPos.length === 0}
                onClick={handleConfirmBulkDelete}
                className="px-4 py-1.5 rounded bg-rose-600 hover:bg-rose-700 text-white font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {bulkBusy === 'delete' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Hapus ({deletableSelectedPos.length})</span>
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
                <h3 className="text-sm font-semibold">Kirim Pesan WhatsApp ke Vendor</h3>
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
                PO dikelompokkan per vendor (satu vendor = satu pesan gabungan nomor PO).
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
                      Total: {formatIDR(grp.totalAmount)} · Telp:{' '}
                      {grp.rawPhone || 'Belum tersedia'}
                    </div>
                  </div>
                  {grp.href ? (
                    <a
                      href={grp.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-semibold inline-flex items-center gap-1 shrink-0"
                    >
                      <span>Buka WA</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  ) : (
                    <span className="px-2.5 py-1 rounded border border-amber-200 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-[11px] shrink-0">
                      Nomor belum valid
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
                Tutup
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
              {bulkResultModal.title.includes('Tagihan') && onOpenVendorBills && (
                <button
                  type="button"
                  onClick={() => {
                    setBulkResultModal(null);
                    onOpenVendorBills();
                  }}
                  className="px-3.5 py-1.5 rounded text-white font-semibold"
                  style={{ backgroundColor: accentColor }}
                >
                  Lihat Tagihan Vendor
                </button>
              )}
              <button
                type="button"
                onClick={() => setBulkResultModal(null)}
                className="px-3.5 py-1.5 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
