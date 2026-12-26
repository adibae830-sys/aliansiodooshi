import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Ban,
  BarChart2,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  CloudUpload,
  Columns3,
  Copy,
  Download,
  Factory,
  Filter,
  Layers,
  List,
  Loader2,
  Lock,
  Mail,
  MapPin,
  MoreVertical,
  Plus,
  Printer,
  Receipt,
  Search,
  Send,
  Settings,
  SlidersHorizontal,
  Star,
  Table2,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { ErpWorkspace, SalesOrder } from '../../types/erp';
import {
  formatDate,
  formatGroupDayLabel,
  formatGroupMonthLabel,
  formatIDR,
  formatQty,
  getStateLabel,
  SO_STATE_LABEL,
} from '../../lib/format';
import { useI18n } from '../../lib/i18n';
import { OdooAppKey } from './OdooAppSwitcher';
import { OdooSalesFormSheet, SalesOrderPayload } from './OdooSalesFormSheet';
import { OdooProductFormSheet, ProductFormPayload } from './OdooProductFormSheet';
import { OdooExportDialog, ExportDialogField, ExportDialogTemplate } from './OdooExportDialog';
import { SELECTED_ROW_CLASS, SELECTED_STICKY_CELL_CLASS } from './OdooSelectionBar';
import {
  getOdooListRowPad,
  ODOO_LIST_GROUP_ROW_CLASS,
  ODOO_LIST_ROW_HOVER_CLASS,
  ODOO_LIST_STICKY_HEADER_CELL_CLASS,
  ODOO_LIST_TBODY_CLASS,
  ODOO_LIST_THEAD_ROW_CLASS,
  OdooListPage,
} from './OdooListPage';
import { useRowSelection } from '../../lib/useRowSelection';
import { buildCsvBlob, triggerBlobDownload } from '../../lib/spreadsheetExport';
import { OdooSalesSubViews } from './OdooSalesSubViews';
import { SkeletonCards, SkeletonTable } from '../ui/Skeleton';
import { UI_CONTRAST } from '../../lib/uiContrastTokens';
import {
  CustomFilterRule as SharedCustomFilterRule,
  OdooSearchBar,
} from './OdooSearchBar';
import { getMaklonQueueSummary } from '../../lib/tradingMaklonPos';
import { MaklonDrawerTab, TradingMaklonPoQueue } from './TradingMaklonPoQueue';

export type SalesSubMenu =
  | 'quotations'
  | 'orders'
  | 'sales_teams'
  | 'customers'
  | 'to_invoice_orders'
  | 'to_upsell_orders'
  | 'products'
  | 'product_variants'
  | 'pricelists'
  | 'loyalty'
  | 'report_sales'
  | 'report_salesperson'
  | 'report_product'
  | 'report_customer'
  | 'config_settings'
  | 'config_team'
  | 'config_tags'
  | 'config_template'
  | 'config_categories'
  | 'config_attributes'
  | 'config_uom'
  | 'config_payment'
  | 'config_activity_types'
  | 'config_shipping';

interface OdooSalesViewProps {
  data: ErpWorkspace;
  subMenu: SalesSubMenu;
  busyId: string | null;
  isLoading?: boolean;
  onCreateSo: (payload: SalesOrderPayload, confirmAfter?: boolean) => Promise<number | void>;
  onUpdateDraftSo: (soId: number, payload: SalesOrderPayload) => Promise<void>;
  onCancelSo: (soId: number) => Promise<void>;
  onCreateProduct: (payload: ProductFormPayload) => Promise<number | void>;
  onUpdateProduct: (productId: number, payload: ProductFormPayload) => Promise<void>;
  onOpenNewPartner: () => void;
  onConfirmSo: (soId: number) => Promise<void>;
  onDeliverSo: (soId: number) => Promise<void>;
  onUnlockSo?: (soId: number) => Promise<void>;
  onLockSo?: (soId: number) => Promise<void>;
  onOpenDelivery?: () => void;
  onJumpToMo: (moId: number) => void;
  onJumpToApp: (app: OdooAppKey) => void;
  onDuplicateSo: (soIds: number[]) => Promise<void>;
  onDeleteSo: (soIds: number[]) => Promise<void>;
  onCreateInvoiceForSo: (soIds: number[]) => Promise<void>;
  onBulkConfirmSo: (soIds: number[]) => Promise<void>;
  onBulkCancelSo: (soIds: number[]) => Promise<void>;
  onBulkDeliverSo: (soIds: number[]) => Promise<void>;
  onSaveSalesConfig: (payload: {
    defaultDpPercent: number;
    defaultLeadDays: number;
    autoTriggerMto: boolean;
  }) => Promise<void>;
  onSelectSubMenu?: (sub: SalesSubMenu) => void;
  onNotify: (type: 'ok' | 'err', text: string) => void;
  jumpSoId?: number | null;
  onConsumeJumpSoId?: () => void;
  onCreateMaklonPoFromSo?: (
    soId: number,
    payload?: { expectedDate?: string; autoSend?: boolean; notes?: string }
  ) => Promise<number | void>;
  onCreateShiSoFromPo?: (poId: number) => Promise<number | void>;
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
}

type SalesViewMode =
  | 'list'
  | 'kanban'
  | 'map'
  | 'calendar'
  | 'pivot'
  | 'chart'
  | 'activity'
  | 'form';

type SalesColumnKey =
  | 'orderDate'
  | 'shippingDate'
  | 'commitmentDate'
  | 'salesperson'
  | 'salesTeam'
  | 'untaxedAmount'
  | 'taxAmount'
  | 'total'
  | 'tags'
  | 'status'
  | 'invoiceStatus'
  | 'activity'
  | 'clientRef'
  | 'expiryDate'
  | `custom:${string}`;

interface SalesColumnDef {
  key: SalesColumnKey;
  labelKey: string;
  customLabel?: string;
  defaultVisible: boolean;
  alignRight?: boolean;
  isCustom?: boolean;
}

const DEFAULT_SALES_COLUMNS: SalesColumnDef[] = [
  { key: 'orderDate', labelKey: 'sales.view.colOrderDate', defaultVisible: true },
  { key: 'shippingDate', labelKey: 'sales.view.colShippingDate', defaultVisible: false },
  { key: 'commitmentDate', labelKey: 'sales.view.colCommitmentDate', defaultVisible: true },
  { key: 'salesperson', labelKey: 'sales.view.colSalesperson', defaultVisible: false },
  { key: 'salesTeam', labelKey: 'sales.view.colSalesTeam', defaultVisible: false },
  {
    key: 'untaxedAmount',
    labelKey: 'sales.view.colUntaxed',
    defaultVisible: false,
    alignRight: true,
  },
  { key: 'taxAmount', labelKey: 'sales.view.colTax', defaultVisible: false, alignRight: true },
  { key: 'total', labelKey: 'sales.view.colTotal', defaultVisible: true, alignRight: true },
  { key: 'tags', labelKey: 'sales.view.colTags', defaultVisible: false },
  { key: 'status', labelKey: 'common.status', defaultVisible: true },
  { key: 'invoiceStatus', labelKey: 'sales.view.colInvoiceStatus', defaultVisible: true },
  { key: 'activity', labelKey: 'sales.view.colActivity', defaultVisible: true },
  { key: 'clientRef', labelKey: 'sales.view.colClientRef', defaultVisible: false },
  { key: 'expiryDate', labelKey: 'sales.view.colExpiryDate', defaultVisible: false },
];

type SalesFilterKey =
  | 'my_quotations'
  | 'quotations_only'
  | 'sales_orders'
  | 'not_cancelled'
  | 'to_confirm'
  | 'to_deliver'
  | 'to_invoice'
  | 'to_upsell'
  | 'created_today'
  | 'created_7d'
  | 'created_month'
  | 'created_year'
  | 'expired';

const FILTER_LABEL_KEYS: Record<SalesFilterKey, string> = {
  my_quotations: 'sales.view.fltMyQuotations',
  quotations_only: 'sales.view.fltQuotationsOnly',
  sales_orders: 'sales.view.fltSalesOrders',
  not_cancelled: 'sales.view.fltNotCancelled',
  to_confirm: 'sales.view.fltToConfirm',
  to_deliver: 'sales.view.fltToDeliver',
  to_invoice: 'sales.view.fltToInvoice',
  to_upsell: 'sales.view.fltToUpsell',
  created_today: 'sales.view.fltCreatedToday',
  created_7d: 'sales.view.fltCreated7d',
  created_month: 'sales.view.fltCreatedMonth',
  created_year: 'sales.view.fltCreatedYear',
  expired: 'sales.view.fltExpired',
};

type SalesGroupByKey =
  | ''
  | 'salesperson'
  | 'client'
  | 'orderDate_year'
  | 'orderDate_month'
  | 'orderDate_day'
  | 'commitmentDate_year'
  | 'commitmentDate_month'
  | 'commitmentDate_day'
  | 'paymentMethod'
  | 'status'
  | 'invoiceStatus'
  | 'product'
  | 'dpPercent'
  | `custom:${string}`;

interface CustomFilterRule {
  id: string;
  field: 'client' | 'orderNumber' | 'product' | 'status';
  value: string;
}

interface SavedFavoriteSearch {
  id: string;
  name: string;
  filters: SalesFilterKey[];
  groupBy: SalesGroupByKey;
  query: string;
}

const SO_STEPS = [
  { key: 'draft', labelKey: 'sales.form.statusQuotation' },
  { key: 'locked', labelKey: 'sales.view.stepLockedProd' },
  { key: 'delivered', labelKey: 'sales.view.stDoValidated' },
  { key: 'invoiced', labelKey: 'sales.view.invInvoiced' },
];

const AVATAR_TONES = [
  'bg-indigo-600',
  'bg-[#2E7D32]',
  'bg-teal-600',
  'bg-amber-600',
  'bg-sky-600',
  'bg-rose-600',
];

const STORAGE_COLS_KEY = 'herbamaklon_sales_cols_v3';
const STORAGE_CUSTOM_FIELDS_KEY = 'herbamaklon_sales_custom_fields_v2';
const STORAGE_FAVS_KEY = 'herbamaklon_sales_favs_v2';
const STORAGE_CUSTOM_VALS_KEY = 'herbamaklon_sales_custom_vals_v2';
const PAGE_SIZE = 20;

function formatShortDate(iso: string): string {
  if (!iso) return '-';
  return formatDate(iso);
}

function addDaysToIso(iso: string, days: number): string {
  if (!iso) return '';
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return '';
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function offsetIsoDate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function OdooSalesView({
  data,
  subMenu,
  busyId,
  isLoading = false,
  onCreateSo,
  onUpdateDraftSo,
  onCancelSo,
  onCreateProduct,
  onUpdateProduct,
  onOpenNewPartner,
  onConfirmSo,
  onDeliverSo,
  onUnlockSo,
  onLockSo,
  onOpenDelivery,
  onJumpToMo,
  onJumpToApp,
  onDuplicateSo,
  onDeleteSo,
  onCreateInvoiceForSo,
  onBulkConfirmSo,
  onBulkCancelSo,
  onBulkDeliverSo,
  onSaveSalesConfig,
  onSelectSubMenu,
  onNotify,
  jumpSoId,
  onConsumeJumpSoId,
  onCreateMaklonPoFromSo,
  onCreateShiSoFromPo,
  onCreateMoFromSo,
  onOpenPurchaseOrder,
  onCreateTradingSalesInvoiceDraft,
  onCreateShiServiceInvoiceDraft,
}: OdooSalesViewProps) {
  const { language, t } = useI18n();
  const accentColor = data.appSettings?.accentColor || '#2E7D32';
  const salespersonName =
    data.user.displayName || data.user.email.split('@')[0] || t('sales.view.lblDefaultSalesperson');

  const [viewMode, setViewMode] = useState<SalesViewMode>('list');
  const [selectedSoId, setSelectedSoId] = useState<number | null>(null);
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [saveSignal, setSaveSignal] = useState(0);
  const [productFormMode, setProductFormMode] = useState<'list' | 'new' | 'edit'>('list');
  const [selectedProductId, setSelectedProductId] = useState<number | null>(null);

  // Search, Filters, Grouping, Favorites
  const [search, setSearch] = useState('');
  const [activeFilters, setActiveFilters] = useState<SalesFilterKey[]>(['my_quotations']);
  const [customFilters, setCustomFilters] = useState<CustomFilterRule[]>([]);
  const [groupBy, setGroupBy] = useState<SalesGroupByKey>('');
  const [subFilters, setSubFilters] = useState<string[]>([]);
  const [subCustomFilters, setSubCustomFilters] = useState<SharedCustomFilterRule[]>([]);
  const [subGroupBy, setSubGroupBy] = useState('');
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [page, setPage] = useState(0);

  // KPI Date Period Selector (defaults to All time; list filters only after explicit selection)
  const [kpiRange, setKpiRange] = useState<'7d' | '30d' | 'month' | 'all'>('all');
  const [kpiRangeAppliedToList, setKpiRangeAppliedToList] = useState(false);
  const [showKpiRangeMenu, setShowKpiRangeMenu] = useState(false);

  // Popover toggles
  const [showSearchMenu, setShowSearchMenu] = useState(false);
  const [showCreatedDateSub, setShowCreatedDateSub] = useState(false);
  const [showOrderDateGroupSub, setShowOrderDateGroupSub] = useState(false);
  const [showCustomGroupSub, setShowCustomGroupSub] = useState(true);
  const [showCustomFilterForm, setShowCustomFilterForm] = useState(false);
  const [customFilterField, setCustomFilterField] =
    useState<CustomFilterRule['field']>('client');
  const [customFilterVal, setCustomFilterVal] = useState('');
  const [showSaveFavForm, setShowSaveFavForm] = useState(false);
  const [favNameInput, setFavNameInput] = useState('');
  const [showActionsMenu, setShowActionsMenu] = useState(false);

  // Bulk Action Modals & Row Action Flags
  const [showExportModal, setShowExportModal] = useState(false);
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');
  const [showFollowersModal, setShowFollowersModal] = useState(false);
  const [followerInput, setFollowerInput] = useState('');
  const [followersBySoId, setFollowersBySoId] = useState<Record<number, string[]>>({});
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [quotationSentIds, setQuotationSentIds] = useState<Record<number, boolean>>({});
  const [closedInvoicingIds, setClosedInvoicingIds] = useState<Record<number, boolean>>({});

  // Activity quick popover on row clock icon
  const [activitySoId, setActivitySoId] = useState<number | null>(null);
  const [activityNotes, setActivityNotes] = useState<Record<number, string>>({});
  const [activityInput, setActivityInput] = useState('');

  // Custom columns state persisted in localStorage
  const [customFields, setCustomFields] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_CUSTOM_FIELDS_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  const [visibleCols, setVisibleCols] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    DEFAULT_SALES_COLUMNS.forEach((c) => {
      initial[c.key] = c.defaultVisible;
    });
    try {
      const raw = localStorage.getItem(STORAGE_COLS_KEY);
      if (raw) return { ...initial, ...(JSON.parse(raw) as Record<string, boolean>) };
    } catch {
      // ignore storage errors
    }
    return initial;
  });

  const [favorites, setFavorites] = useState<SavedFavoriteSearch[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_FAVS_KEY);
      return raw ? (JSON.parse(raw) as SavedFavoriteSearch[]) : [];
    } catch {
      return [];
    }
  });

  const [customValues, setCustomValues] = useState<Record<number, Record<string, string>>>(
    () => {
      try {
        const raw = localStorage.getItem(STORAGE_CUSTOM_VALS_KEY);
        return raw ? (JSON.parse(raw) as Record<number, Record<string, string>>) : {};
      } catch {
        return {};
      }
    }
  );

  const [showColMenu, setShowColMenu] = useState(false);
  const [colMenuPos, setColMenuPos] = useState<{ top: number; right: number } | null>(null);
  const [addingCustomCol, setAddingCustomCol] = useState(false);
  const [newCustomColName, setNewCustomColName] = useState('');

  // Config preferences synced with appSettings
  const [defaultDp, setDefaultDp] = useState(data.appSettings?.defaultDpPercent ?? 50);
  const [defaultLeadDays, setDefaultLeadDays] = useState(
    data.appSettings?.defaultLeadDays ?? 14
  );
  const [autoTriggerMto, setAutoTriggerMto] = useState(
    data.appSettings?.autoTriggerMto ?? true
  );

  useEffect(() => {
    if (data.appSettings) {
      setDefaultDp(data.appSettings.defaultDpPercent);
      setDefaultLeadDays(data.appSettings.defaultLeadDays);
      setAutoTriggerMto(data.appSettings.autoTriggerMto);
    }
  }, [data.appSettings]);

  const searchContainerRef = useRef<HTMLDivElement | null>(null);
  const colMenuRef = useRef<HTMLTableHeaderCellElement | null>(null);
  const colMenuBtnRef = useRef<HTMLButtonElement | null>(null);
  const colMenuPopoverRef = useRef<HTMLDivElement | null>(null);
  const kpiMenuRef = useRef<HTMLDivElement | null>(null);
  const actionsMenuRef = useRef<HTMLDivElement | null>(null);
  const headerCheckboxRef = useRef<HTMLInputElement | null>(null);

  const updateColMenuPosition = () => {
    const rect = colMenuBtnRef.current?.getBoundingClientRect();
    if (!rect) return;
    setColMenuPos({
      top: rect.bottom + 6,
      right: Math.max(8, window.innerWidth - rect.right),
    });
  };

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target as Node)
      ) {
        setShowSearchMenu(false);
      }
      if (
        colMenuRef.current &&
        !colMenuRef.current.contains(e.target as Node) &&
        (!colMenuPopoverRef.current || !colMenuPopoverRef.current.contains(e.target as Node))
      ) {
        setShowColMenu(false);
      }
      if (kpiMenuRef.current && !kpiMenuRef.current.contains(e.target as Node)) {
        setShowKpiRangeMenu(false);
      }
      if (actionsMenuRef.current && !actionsMenuRef.current.contains(e.target as Node)) {
        setShowActionsMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (!showColMenu) return;
    updateColMenuPosition();
    const handleReposition = () => updateColMenuPosition();
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [showColMenu]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_COLS_KEY, JSON.stringify(visibleCols));
    } catch {
      // ignore
    }
  }, [visibleCols]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CUSTOM_FIELDS_KEY, JSON.stringify(customFields));
    } catch {
      // ignore
    }
  }, [customFields]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_FAVS_KEY, JSON.stringify(favorites));
    } catch {
      // ignore
    }
  }, [favorites]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CUSTOM_VALS_KEY, JSON.stringify(customValues));
    } catch {
      // ignore
    }
  }, [customValues]);

  useEffect(() => {
    setViewMode('list');
    setSelectedSoId(null);
    setIsCreatingNew(false);
    setProductFormMode('list');
    setSelectedProductId(null);
    setActiveFilters(
      subMenu === 'orders'
        ? ['sales_orders']
        : subMenu === 'to_invoice_orders'
          ? ['to_invoice']
          : subMenu === 'to_upsell_orders'
            ? ['to_upsell']
            : ['my_quotations']
    );
    setCustomFilters([]);
    setGroupBy('');
    setSubFilters([]);
    setSubCustomFilters([]);
    setSubGroupBy('');
    setPage(0);
  }, [subMenu]);

  useEffect(() => {
    if (!jumpSoId) return;
    const match = data.salesOrders.find((s) => s.id === jumpSoId);
    if (match) {
      setIsCreatingNew(false);
      setSelectedSoId(match.id);
      setViewMode('form');
      onConsumeJumpSoId?.();
    }
  }, [jumpSoId, data.salesOrders, onConsumeJumpSoId]);

  const partnerMap = useMemo(
    () => new Map(data.partners.map((p) => [p.id, p])),
    [data.partners]
  );
  const productMap = useMemo(
    () => new Map(data.products.map((p) => [p.id, p])),
    [data.products]
  );
  const companyMap = useMemo(() => {
    const entries = [...(data.allCompanies || []), ...(data.companies || [])];
    return new Map(entries.map((c) => [c.id, c]));
  }, [data.allCompanies, data.companies]);

  const isShiCompany = data.activeCompany?.companyRole === 'manufacturer_maklon';
  const [maklonDrawerOpen, setMaklonDrawerOpen] = useState(false);
  const [maklonDrawerTab, setMaklonDrawerTab] = useState<MaklonDrawerTab>('unprocessed');
  const [maklonBannerDismissed, setMaklonBannerDismissed] = useState(false);
  const [optimisticProcessedPoIds, setOptimisticProcessedPoIds] = useState<number[]>([]);
  const [reviewedMaklonPoIds, setReviewedMaklonPoIds] = useState<number[]>([]);

  const maklonQueue = useMemo(() => {
    if (!isShiCompany) {
      return {
        unprocessed: [],
        processed: [],
        unprocessedCount: 0,
        processedCount: 0,
      };
    }
    return getMaklonQueueSummary(
      data.purchaseOrders,
      data.salesOrders,
      optimisticProcessedPoIds
    );
  }, [isShiCompany, data.purchaseOrders, data.salesOrders, optimisticProcessedPoIds]);

  const unprocessedMaklonPos = maklonQueue.unprocessed;
  const processedMaklonPos = maklonQueue.processed;
  const unprocessedMaklonCount = maklonQueue.unprocessedCount;

  const hasNewMaklonItems = useMemo(() => {
    if (unprocessedMaklonPos.length === 0) return false;
    const reviewedSet = new Set(reviewedMaklonPoIds);
    return unprocessedMaklonPos.some((po) => !reviewedSet.has(po.id));
  }, [unprocessedMaklonPos, reviewedMaklonPoIds]);

  const handleMaklonDrawerOpenChange = (open: boolean) => {
    setMaklonDrawerOpen(open);
    if (open && unprocessedMaklonPos.length > 0) {
      setReviewedMaklonPoIds((prev) => {
        const next = new Set(prev);
        unprocessedMaklonPos.forEach((po) => next.add(po.id));
        return Array.from(next);
      });
    }
  };

  const handleMaklonPoProcessed = (poId: number) => {
    setOptimisticProcessedPoIds((prev) => (prev.includes(poId) ? prev : [...prev, poId]));
  };

  const selectedSo: SalesOrder | null =
    selectedSoId !== null
      ? data.salesOrders.find((s) => s.id === selectedSoId) || null
      : null;

  const todayIso = todayIsoDate();
  const sevenDaysAgoIso = offsetIsoDate(-7);
  const thirtyDaysAgoIso = offsetIsoDate(-30);
  const monthPrefix = todayIso.slice(0, 7);
  const yearPrefix = todayIso.slice(0, 4);

  const getSoDeliveredQty = (so: SalesOrder) => {
    const raw = Number(so.qtyDelivered || 0);
    if (raw > 0) return raw;
    const lineSum = (data.salesOrderLines || [])
      .filter((l) => l.salesOrderId === so.id && l.lineType === 'product')
      .reduce((s, l) => s + Number(l.qtyDelivered || 0), 0);
    if (lineSum > 0) return lineSum;
    const doIds = new Set(
      (data.internalWarehouseDos || [])
        .filter(
          (d) =>
            (d.salesOrderId === so.id || d.tradingSalesOrderId === so.id) &&
            d.status === 'done' &&
            d.stockDeducted
        )
        .map((d) => d.id)
    );
    if (doIds.size > 0) {
      const doQtySum = (data.internalWarehouseDoLines || [])
        .filter((dl) => doIds.has(dl.internalDoId))
        .reduce(
          (s, dl) =>
            s +
            (Number(dl.qtyIssuedActual || 0) > 0
              ? Number(dl.qtyIssuedActual)
              : Number(dl.qtyPlanned || 0)),
          0
        );
      if (doQtySum > 0) return doQtySum;
    }
    return ['delivered', 'delivered_unlocked', 'invoiced', 'invoiced_unlocked'].includes(
      so.state
    )
      ? Number(so.qtyOrdered)
      : 0;
  };

  const getInvoiceStatus = (so: SalesOrder) => {
    if (closedInvoicingIds[so.id]) {
      return {
        key: 'closed',
        label: t('sales.view.invClosed'),
        pillClass: 'bg-slate-200 text-slate-700',
      };
    }
    const invs = data.invoices.filter(
      (i) => i.salesOrderId === so.id && i.moveType === 'out_invoice' && i.state !== 'cancelled'
    );
    const postedInvs = invs.filter((i) => i.state === 'posted' || i.state === 'paid');
    const deliveredQty = getSoDeliveredQty(so);
    const invoicedQty = Math.max(
      Number(so.qtyInvoiced || 0),
      (data.salesOrderLines || [])
        .filter((l) => l.salesOrderId === so.id && l.lineType === 'product')
        .reduce((s, l) => s + Number(l.qtyInvoiced || 0), 0)
    );
    const orderedQty = Number(so.qtyOrdered || 0);
    const billableAmount = Math.min(so.totalAmount, Math.round(deliveredQty * so.unitPrice));
    const billed = postedInvs.reduce((s, i) => s + i.amount, 0);

    if (so.invoiceStatus === 'invoiced' || (orderedQty > 0 && invoicedQty >= orderedQty - 0.001)) {
      return {
        key: 'invoiced',
        label: t('sales.view.invInvoiced'),
        pillClass: 'bg-emerald-100 text-emerald-800',
      };
    }
    if (so.invoiceStatus === 'partial' || (invoicedQty > 0 && invoicedQty < orderedQty - 0.001)) {
      return {
        key: 'partial',
        label: deliveredQty > invoicedQty + 0.001 ? t('sales.view.invToInvoicePartial') : t('sales.view.invPartial'),
        pillClass: 'bg-teal-100 text-teal-800',
      };
    }
    if (deliveredQty <= 0 && invs.length === 0) {
      return {
        key: 'not_invoiced',
        label: t('sales.view.invNotDone'),
        pillClass: 'bg-slate-200/80 text-slate-700',
      };
    }
    if (
      so.invoiceStatus === 'to_invoice' ||
      (deliveredQty > 0 && (invoicedQty <= 0.001 || billed < billableAmount))
    ) {
      return {
        key: 'to_invoice',
        label: invs.some((i) => i.state === 'draft') ? t('sales.view.invDraftReady') : t('sales.view.invToInvoice'),
        pillClass: 'bg-cyan-100 text-cyan-800',
      };
    }
    if (postedInvs.length > 0 && billed >= billableAmount) {
      return {
        key: 'invoiced',
        label: t('sales.view.invInvoiced'),
        pillClass: 'bg-emerald-100 text-emerald-800',
      };
    }
    return {
      key: 'not_invoiced',
      label: t('sales.view.invNotDone'),
      pillClass: 'bg-slate-200/80 text-slate-700',
    };
  };

  const getStatusBadge = (so: SalesOrder) => {
    if (so.state === 'draft') {
      if (quotationSentIds[so.id]) {
        return { label: t('sales.form.statusQuotationSent'), pillClass: 'bg-indigo-100 border border-indigo-200/70 text-indigo-800 dark:bg-indigo-500/20 dark:border-indigo-500/35 dark:text-indigo-300' };
      }
      return { label: t('sales.form.statusQuotation'), pillClass: 'bg-sky-100 border border-sky-200/70 text-sky-800 dark:bg-sky-500/20 dark:border-sky-500/35 dark:text-sky-300' };
    }
    if (so.state === 'locked') {
      if (so.deliveryStatus === 'partial') {
        return { label: t('sales.view.stLockedPartial'), pillClass: 'bg-amber-100 border border-amber-200/70 text-amber-800 dark:bg-amber-500/20 dark:border-amber-500/35 dark:text-amber-300' };
      }
      return { label: t('sales.form.statusLocked'), pillClass: 'bg-[#E9F5EC] border border-emerald-200/70 text-[#2E7D32] dark:bg-emerald-500/20 dark:border-emerald-500/35 dark:text-emerald-300' };
    }
    if (so.state === 'confirmed' || so.state === 'in_production') {
      if (so.deliveryStatus === 'partial') {
        return { label: t('sales.view.stOrderPartial'), pillClass: 'bg-amber-100 border border-amber-200/70 text-amber-800 dark:bg-amber-500/20 dark:border-amber-500/35 dark:text-amber-300' };
      }
      return { label: t('sales.form.statusSalesOrder'), pillClass: 'bg-emerald-50 border border-emerald-200/70 text-emerald-700 dark:bg-emerald-500/20 dark:border-emerald-500/35 dark:text-emerald-300' };
    }
    if (so.state === 'ready') {
      return { label: t('sales.view.stReadyShip'), pillClass: 'bg-teal-100 border border-teal-200/70 text-teal-800 dark:bg-teal-500/20 dark:border-teal-500/35 dark:text-teal-300' };
    }
    if (so.state === 'delivered' || so.state === 'delivered_unlocked') {
      const lockedFlag = so.isLocked ?? so.state === 'delivered';
      return {
        label: lockedFlag ? t('sales.view.stLockedDo') : t('sales.view.stDoValidated'),
        pillClass: 'bg-emerald-100 border border-emerald-200/70 text-emerald-800 dark:bg-emerald-500/20 dark:border-emerald-400/35 dark:text-emerald-200',
      };
    }
    if (so.state === 'invoiced' || so.state === 'invoiced_unlocked') {
      const lockedFlag = so.isLocked ?? so.state === 'invoiced';
      return {
        label: lockedFlag ? t('sales.view.stLockedInvoiced') : t('sales.view.invInvoiced'),
        pillClass: 'bg-teal-100 border border-teal-200/70 text-teal-900 dark:bg-teal-500/20 dark:border-teal-400/35 dark:text-teal-200',
      };
    }
    if (so.state === 'cancelled') {
      return { label: t('sales.form.statusCancelled'), pillClass: 'bg-rose-100 border border-rose-200/70 text-rose-700 dark:bg-rose-500/20 dark:border-rose-500/35 dark:text-rose-300' };
    }
    const fallback = getStateLabel(SO_STATE_LABEL, so.state, language);
    return {
      label: fallback.label,
      pillClass: 'bg-slate-100 text-slate-700',
    };
  };

  // Counters matching the 3 Odoo Sales KPI cards
  const countToConfirm = data.salesOrders.filter((s) => s.state === 'draft').length;
  const countToDeliver = data.salesOrders.filter((s) =>
    ['confirmed', 'locked', 'in_production', 'ready'].includes(s.state)
  ).length;
  const countToInvoice = data.salesOrders.filter((so) => {
    if (so.state === 'cancelled' || so.state === 'draft') return false;
    const deliveredQty = getSoDeliveredQty(so);
    if (deliveredQty <= 0) return false;
    const billable = Math.min(so.totalAmount, Math.round(deliveredQty * so.unitPrice));
    const billed = data.invoices
      .filter((i) => i.salesOrderId === so.id && i.moveType === 'out_invoice')
      .reduce((acc, i) => acc + i.amount, 0);
    return billed < billable;
  }).length;

  // Right KPI Box values filtered by kpiRange
  const kpiConfirmedOrders = useMemo(() => {
    return data.salesOrders.filter((so) => {
      if (so.state === 'draft' || so.state === 'cancelled') return false;
      if (kpiRange === '7d') return so.orderDate >= sevenDaysAgoIso;
      if (kpiRange === '30d') return so.orderDate >= thirtyDaysAgoIso;
      if (kpiRange === 'month') return so.orderDate.startsWith(monthPrefix);
      return true;
    });
  }, [data.salesOrders, kpiRange, sevenDaysAgoIso, thirtyDaysAgoIso, monthPrefix]);

  const kpiSalesCount = kpiConfirmedOrders.length;
  const kpiSalesRevenue = kpiConfirmedOrders.reduce((s, o) => s + o.totalAmount, 0);

  const handleSelectKpiRange = (next: '7d' | '30d' | 'month' | 'all') => {
    setKpiRange(next);
    setKpiRangeAppliedToList(next !== 'all');
    setPage(0);
    setShowKpiRangeMenu(false);
  };

  const toggleFilter = (fk: SalesFilterKey) => {
    setPage(0);
    setActiveFilters((prev) =>
      prev.includes(fk) ? prev.filter((x) => x !== fk) : [...prev, fk]
    );
  };

  const toggleQuickKpiCard = (fk: 'to_confirm' | 'to_deliver' | 'to_invoice') => {
    setPage(0);
    setActiveFilters((prev) => {
      const exists = prev.includes(fk);
      const cleaned = prev.filter(
        (x) =>
          x !== 'to_confirm' &&
          x !== 'to_deliver' &&
          x !== 'to_invoice' &&
          x !== 'my_quotations' &&
          x !== 'sales_orders'
      );
      return exists ? cleaned : [...cleaned, fk];
    });
  };

  const filteredOrders = useMemo(() => {
    return data.salesOrders.filter((so) => {
      const clientName = partnerMap.get(so.clientId)?.name || '';
      const prodName = so.productId ? productMap.get(so.productId)?.name || '' : '';
      const stLabel = getStatusBadge(so).label;

      if (search.trim()) {
        const q = search.toLowerCase();
        const hay = `${so.orderNumber} ${clientName} ${prodName} ${so.tradingPoRef || ''} ${so.customerOrderRef || ''} ${stLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      for (const fk of activeFilters) {
        if (fk === 'my_quotations' && so.state === 'cancelled') return false;
        if (fk === 'quotations_only' && so.state !== 'draft') return false;
        if (
          fk === 'sales_orders' &&
          (so.state === 'draft' || so.state === 'cancelled')
        ) {
          return false;
        }
        if (fk === 'not_cancelled' && so.state === 'cancelled') return false;
        if (fk === 'to_confirm' && so.state !== 'draft') return false;
        if (
          fk === 'to_deliver' &&
          !['confirmed', 'locked', 'in_production', 'ready'].includes(so.state)
        ) {
          return false;
        }
        if (fk === 'to_invoice') {
          if (so.state === 'cancelled' || so.state === 'draft') return false;
          const deliveredQty = getSoDeliveredQty(so);
          if (deliveredQty <= 0) return false;
          const billable = Math.min(so.totalAmount, Math.round(deliveredQty * so.unitPrice));
          const billed = data.invoices
            .filter((i) => i.salesOrderId === so.id && i.moveType === 'out_invoice')
            .reduce((acc, i) => acc + i.amount, 0);
          if (billed >= billable) return false;
        }
        if (fk === 'to_upsell' && !(so.state === 'ready' && so.dpPercent < 100)) {
          return false;
        }
        if (fk === 'created_today' && so.orderDate !== todayIso) return false;
        if (fk === 'created_7d' && so.orderDate < sevenDaysAgoIso) return false;
        if (fk === 'created_month' && !so.orderDate.startsWith(monthPrefix)) return false;
        if (fk === 'created_year' && !so.orderDate.startsWith(yearPrefix)) return false;
        if (
          fk === 'expired' &&
          !(so.state === 'draft' && addDaysToIso(so.orderDate, 30) < todayIso)
        ) {
          return false;
        }
      }

      if (kpiRangeAppliedToList && kpiRange !== 'all') {
        if (kpiRange === '7d' && so.orderDate < sevenDaysAgoIso) return false;
        if (kpiRange === '30d' && so.orderDate < thirtyDaysAgoIso) return false;
        if (kpiRange === 'month' && !so.orderDate.startsWith(monthPrefix)) return false;
      }

      for (const cf of customFilters) {
        const needle = cf.value.trim().toLowerCase();
        if (!needle) continue;
        const target =
          cf.field === 'client'
            ? clientName
            : cf.field === 'orderNumber'
              ? so.orderNumber
              : cf.field === 'product'
                ? prodName
                : stLabel;
        if (!target.toLowerCase().includes(needle)) return false;
      }

      return true;
    });
  }, [
    data.salesOrders,
    data.invoices,
    partnerMap,
    productMap,
    search,
    activeFilters,
    customFilters,
    kpiRange,
    kpiRangeAppliedToList,
    todayIso,
    sevenDaysAgoIso,
    thirtyDaysAgoIso,
    monthPrefix,
    yearPrefix,
  ]);

  // Pagination calculations
  const totalFiltered = filteredOrders.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pagedOrders = useMemo(() => {
    const start = safePage * PAGE_SIZE;
    return filteredOrders.slice(start, start + PAGE_SIZE);
  }, [filteredOrders, safePage]);

  const pageOrderIds = useMemo(() => pagedOrders.map((r) => r.id), [pagedOrders]);
  const soSelection = useRowSelection<number>(pageOrderIds, [
    subMenu,
    search,
    activeFilters,
    customFilters,
    kpiRange,
    kpiRangeAppliedToList,
    groupBy,
    safePage,
  ]);

  useEffect(() => {
    if (headerCheckboxRef.current) {
      headerCheckboxRef.current.indeterminate = soSelection.isSomeOnPage;
    }
  }, [soSelection.isSomeOnPage]);

  const rangeStart = totalFiltered === 0 ? 0 : safePage * PAGE_SIZE + 1;
  const rangeEnd = Math.min(totalFiltered, (safePage + 1) * PAGE_SIZE);

  useEffect(() => {
    setExpandedGroups({});
  }, [groupBy]);

  // Grouped rows for table
  const groupedOrders = useMemo(() => {
    if (!groupBy) return [{ key: 'all', groupLabel: '', rows: pagedOrders }];
    const isDateGroup =
      groupBy === 'orderDate_year' ||
      groupBy === 'orderDate_month' ||
      groupBy === 'orderDate_day' ||
      groupBy === 'commitmentDate_year' ||
      groupBy === 'commitmentDate_month' ||
      groupBy === 'commitmentDate_day';
    const map = new Map<
      string,
      { key: string; groupLabel: string; sortKey: string; hasValue: boolean; rows: SalesOrder[] }
    >();
    const noDateKey = '__no_date__';

    pagedOrders.forEach((so) => {
      const clientName = partnerMap.get(so.clientId)?.name || '';
      const prodName = so.productId
        ? productMap.get(so.productId)?.name || t('sales.view.lblHerbalProduct')
        : t('sales.view.lblMultiItemProduct');
      let key = '__other__';
      let groupLabel = t('sales.view.lblOther');
      let sortKey = '';
      let hasValue = true;

      if (groupBy === 'salesperson') {
        groupLabel = salespersonName;
        key = groupLabel || '__empty__';
        hasValue = Boolean(groupLabel);
        sortKey = groupLabel;
      } else if (groupBy === 'client') {
        hasValue = Boolean(clientName);
        key = hasValue ? clientName : '__empty__';
        groupLabel = hasValue ? clientName : t('sales.view.lblNoCustomer');
        sortKey = groupLabel;
      } else if (
        groupBy === 'orderDate_year' ||
        groupBy === 'orderDate_month' ||
        groupBy === 'orderDate_day'
      ) {
        const odIso = so.orderDate ? String(so.orderDate).trim().slice(0, 10) : '';
        if (!odIso || !/^\d{4}-\d{2}-\d{2}$/.test(odIso)) {
          hasValue = false;
          key = noDateKey;
          groupLabel = t('sales.view.grpNoDate');
        } else if (groupBy === 'orderDate_year') {
          key = odIso.slice(0, 4);
          groupLabel = key;
          sortKey = key;
        } else if (groupBy === 'orderDate_month') {
          key = odIso.slice(0, 7);
          groupLabel = formatGroupMonthLabel(odIso, language) || key;
          sortKey = key;
        } else {
          key = odIso;
          groupLabel = formatGroupDayLabel(odIso, language) || key;
          sortKey = key;
        }
      } else if (
        groupBy === 'commitmentDate_year' ||
        groupBy === 'commitmentDate_month' ||
        groupBy === 'commitmentDate_day'
      ) {
        const cdIso = so.commitmentDate ? String(so.commitmentDate).trim().slice(0, 10) : '';
        if (!cdIso || !/^\d{4}-\d{2}-\d{2}$/.test(cdIso)) {
          hasValue = false;
          key = noDateKey;
          groupLabel = t('sales.view.grpNoDate');
        } else if (groupBy === 'commitmentDate_year') {
          key = cdIso.slice(0, 4);
          groupLabel = key;
          sortKey = key;
        } else if (groupBy === 'commitmentDate_month') {
          key = cdIso.slice(0, 7);
          groupLabel = formatGroupMonthLabel(cdIso, language) || key;
          sortKey = key;
        } else {
          key = cdIso;
          groupLabel = formatGroupDayLabel(cdIso, language) || key;
          sortKey = key;
        }
      } else if (groupBy === 'paymentMethod') {
        groupLabel =
          so.dpPercent > 0
            ? t('sales.view.dpPlusSettlement', { n: so.dpPercent })
            : t('sales.form.immediate');
        key = groupLabel;
        sortKey = groupLabel;
      } else if (groupBy === 'status') {
        groupLabel = getStatusBadge(so).label;
        key = so.state || groupLabel;
        sortKey = groupLabel;
      } else if (groupBy === 'invoiceStatus') {
        groupLabel = getInvoiceStatus(so).label;
        key = groupLabel;
        sortKey = groupLabel;
      } else if (groupBy === 'product') {
        groupLabel = prodName;
        key = groupLabel;
        sortKey = groupLabel;
      } else if (groupBy === 'dpPercent') {
        groupLabel = t('sales.form.dpPctLabel', { n: so.dpPercent });
        key = String(so.dpPercent);
        sortKey = groupLabel;
      } else if (groupBy.startsWith('custom:')) {
        const fname = groupBy.replace('custom:', '');
        const val = customValues[so.id]?.[fname] || '';
        hasValue = Boolean(val);
        key = hasValue ? val : '__empty__';
        groupLabel = hasValue ? val : t('sales.view.lblEmptyParens');
        sortKey = groupLabel;
      }

      const existing = map.get(key);
      if (existing) {
        existing.rows.push(so);
      } else {
        map.set(key, { key, groupLabel, sortKey, hasValue, rows: [so] });
      }
    });

    const groups = Array.from(map.values());
    const locale = language === 'en' ? 'en' : 'id';
    groups.sort((a, b) => {
      if (a.hasValue !== b.hasValue) return a.hasValue ? -1 : 1;
      if (isDateGroup) return b.sortKey.localeCompare(a.sortKey);
      return a.groupLabel.localeCompare(b.groupLabel, locale);
    });
    return groups.map(({ key, groupLabel, rows }) => ({ key, groupLabel, rows }));
  }, [pagedOrders, groupBy, partnerMap, productMap, salespersonName, customValues, t, language]);

  const filteredTotalSum = useMemo(
    () => filteredOrders.reduce((acc, s) => acc + s.totalAmount, 0),
    [filteredOrders]
  );

  const allColumnDefs: SalesColumnDef[] = useMemo(() => {
    const extras: SalesColumnDef[] = customFields.map((name) => ({
      key: `custom:${name}` as SalesColumnKey,
      labelKey: '',
      customLabel: name,
      defaultVisible: true,
      isCustom: true,
    }));
    return [...DEFAULT_SALES_COLUMNS, ...extras];
  }, [customFields]);

  const toggleColumn = (key: SalesColumnKey) => {
    setVisibleCols((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleAddCustomField = () => {
    const clean = newCustomColName.trim();
    if (!clean) return;
    if (!customFields.includes(clean)) {
      setCustomFields((prev) => [...prev, clean]);
    }
    setVisibleCols((prev) => ({ ...prev, [`custom:${clean}`]: true }));
    setNewCustomColName('');
    setAddingCustomCol(false);
  };

  const handleRemoveCustomField = (fieldName: string) => {
    setCustomFields((prev) => prev.filter((f) => f !== fieldName));
    setVisibleCols((prev) => {
      const next = { ...prev };
      delete next[`custom:${fieldName}`];
      return next;
    });
  };

  const addCustomFilter = () => {
    if (!customFilterVal.trim()) return;
    setCustomFilters((prev) => [
      ...prev,
      {
        id: `cf-${Date.now()}`,
        field: customFilterField,
        value: customFilterVal.trim(),
      },
    ]);
    setCustomFilterVal('');
    setShowCustomFilterForm(false);
  };

  const saveFavoriteSearch = () => {
    const name = favNameInput.trim();
    if (!name) return;
    setFavorites((prev) => [
      ...prev,
      {
        id: `fav-${Date.now()}`,
        name,
        filters: [...activeFilters],
        groupBy,
        query: search,
      },
    ]);
    setFavNameInput('');
    setShowSaveFavForm(false);
  };

  const applyFavorite = (fav: SavedFavoriteSearch) => {
    setActiveFilters(fav.filters);
    setGroupBy(fav.groupBy);
    setSearch(fav.query);
    setShowSearchMenu(false);
  };

  const allChecked = soSelection.isAllOnPage;
  const toggleAllRows = soSelection.togglePage;

  const finishedProducts = data.products.filter((p) => {
    if (p.canSell === false) return false;
    if (p.category !== 'finished_good' && !(p.salePrice > 0)) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      if (!p.name.toLowerCase().includes(q) && !p.sku.toLowerCase().includes(q)) {
        return false;
      }
    }
    for (const fk of subFilters) {
      if (fk === 'client_owned' && !p.ownerPartnerId) return false;
      if (fk === 'general' && p.ownerPartnerId) return false;
      if (fk === 'high_price' && p.salePrice < 50000) return false;
    }
    for (const cf of subCustomFilters) {
      const needle = cf.value.trim().toLowerCase();
      if (!needle) continue;
      const val =
        cf.field === 'sku'
          ? p.sku
          : cf.field === 'uom'
            ? p.uom
            : p.name;
      if (!val.toLowerCase().includes(needle)) return false;
    }
    return true;
  });

  const customers = data.partners.filter((p) => {
    if (p.partnerType !== 'client' && p.partnerType !== 'both') return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      const hay = `${p.name} ${p.city || ''} ${p.bpomRegPrefix || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    for (const fk of subFilters) {
      if (fk === 'companies' && !/pt|cv|ud|herbal|maklon|farma/i.test(p.name)) return false;
      if (fk === 'has_bpom' && !p.bpomRegPrefix) return false;
      if (fk === 'has_email' && !p.email) return false;
    }
    for (const cf of subCustomFilters) {
      const needle = cf.value.trim().toLowerCase();
      if (!needle) continue;
      const val =
        cf.field === 'city'
          ? p.city || ''
          : cf.field === 'bpom'
            ? p.bpomRegPrefix || ''
            : p.name;
      if (!val.toLowerCase().includes(needle)) return false;
    }
    return true;
  });

  const openForm = (so: SalesOrder) => {
    setIsCreatingNew(false);
    setSelectedSoId(so.id);
    setViewMode('form');
  };

  const openNewForm = () => {
    setSelectedSoId(null);
    setIsCreatingNew(true);
    setViewMode('form');
  };

  const selectedOrderList = useMemo(
    () => filteredOrders.filter((o) => soSelection.selectedIds.has(o.id)),
    [filteredOrders, soSelection.selectedIds]
  );

  const salesExportFields = useMemo<Array<ExportDialogField<SalesOrder>>>(() => {
    const bomMap = new Map(data.boms.map((b) => [b.id, b]));
    const salesperson = data.user.displayName || data.user.email.split('@')[0];
    const coLabel = data.activeCompany?.shortName || data.activeCompany?.code || 'ERP';
    const primaryWh = data.warehouses?.[0];
    const grpOrder = t('sales.view.expGrpOrder');
    const grpCustomer = t('sales.view.expGrpCustomer');
    const grpFinance = t('sales.view.expGrpFinance');
    const grpInvoice = t('sales.view.expGrpInvoice');
    const grpActivity = t('sales.view.expGrpActivity');
    const grpLine = t('sales.view.expGrpLine');
    const grpTeamWh = t('sales.view.expGrpTeamWh');
    const getSoInvs = (so: SalesOrder) =>
      data.invoices.filter((i) => i.salesOrderId === so.id && i.moveType === 'out_invoice');
    const getInvStatus = (so: SalesOrder) => {
      const invs = getSoInvs(so);
      if (invs.length === 0) return t('sales.view.invNotDone');
      const allPaid = invs.every((i) => i.state === 'paid');
      const billed = invs.reduce((s, i) => s + i.amount, 0);
      if (allPaid && billed >= so.totalAmount) return t('sales.view.invInvoiced');
      if (so.state === 'ready' || so.state === 'delivered' || so.state === 'delivered_unlocked') {
        return t('sales.view.invToInvoice');
      }
      return t('sales.view.invDpBilled');
    };
    return [
      { id: 'name', label: t('sales.view.expRefOrder'), group: grpOrder, defaultSelected: true, getter: (so) => so.orderNumber },
      { id: 'date_order', label: t('sales.view.colOrderDate'), group: grpOrder, defaultSelected: true, getter: (so) => so.orderDate },
      { id: 'commitment_date', label: t('sales.view.colCommitmentDate'), group: grpOrder, defaultSelected: true, getter: (so) => so.commitmentDate || '' },
      { id: 'partner_id', label: t('sales.view.colCustomer'), group: grpCustomer, defaultSelected: true, getter: (so) => partnerMap.get(so.clientId)?.name || '-' },
      { id: 'amount_total', label: t('common.total'), group: grpFinance, defaultSelected: true, getter: (so) => Number(so.totalAmount || 0) },
      { id: 'state', label: t('common.status'), group: grpOrder, defaultSelected: true, getter: (so) => getStateLabel(SO_STATE_LABEL, so.state, language).label },
      { id: 'invoice_status', label: t('sales.view.colInvoiceStatus'), group: grpInvoice, defaultSelected: true, getter: (so) => getInvStatus(so) },
      { id: 'activity_ids', label: t('sales.view.colActivity'), group: grpActivity, defaultSelected: true, getter: (so) => activityNotes[so.id] || '' },
      { id: 'id', label: t('sales.view.expColId'), group: grpOrder, getter: (so) => so.id },
      { id: 'external_id', label: t('sales.view.expExternalId'), group: grpOrder, getter: (so) => `shi.sale_order_${so.id}` },
      { id: 'note', label: t('sales.view.expNote'), group: grpOrder, getter: (so) => so.notes || '' },
      { id: 'origin', label: t('sales.form.labelSourceDoc'), group: grpOrder, getter: (so) => (so.bomId ? bomMap.get(so.bomId)?.code || '' : '') },
      { id: 'locked', label: t('sales.view.expLocked'), group: grpOrder, getter: (so) => (so.isLocked || ['locked', 'delivered', 'invoiced'].includes(so.state) ? t('common.yes') : t('common.no')) },
      { id: 'partner_id/name', label: t('sales.view.cfCustomerName'), group: grpCustomer, getter: (so) => partnerMap.get(so.clientId)?.name || '-' },
      { id: 'partner_id/email', label: t('sales.view.expCustEmail'), group: grpCustomer, getter: (so) => partnerMap.get(so.clientId)?.email || '' },
      { id: 'partner_id/phone', label: t('sales.view.expCustPhone'), group: grpCustomer, getter: (so) => partnerMap.get(so.clientId)?.phone || '' },
      { id: 'partner_id/city', label: t('sales.view.cfCity'), group: grpCustomer, getter: (so) => partnerMap.get(so.clientId)?.city || '' },
      { id: 'partner_id/bpom', label: t('sales.form.labelBpomPrefix'), group: grpCustomer, getter: (so) => partnerMap.get(so.clientId)?.bpomRegPrefix || '' },
      { id: 'order_line/product', label: t('sales.form.colProduct'), group: grpLine, getter: (so) => (so.productId ? productMap.get(so.productId)?.name || '' : '') },
      { id: 'order_line/sku', label: t('sales.view.cfSku'), group: grpLine, getter: (so) => (so.productId ? productMap.get(so.productId)?.sku || '' : '') },
      { id: 'order_line/qty', label: t('sales.view.expQtyOrder'), group: grpLine, getter: (so) => Number(so.qtyOrdered || 0) },
      { id: 'order_line/uom', label: t('sales.view.expUom'), group: grpLine, getter: (so) => (so.productId ? productMap.get(so.productId)?.uom || 'Unit' : 'Unit') },
      { id: 'order_line/price_unit', label: t('sales.form.colUnitPrice'), group: grpLine, getter: (so) => Number(so.unitPrice || 0) },
      { id: 'order_line/bom', label: t('sales.view.expBomFormula'), group: grpLine, getter: (so) => (so.bomId ? bomMap.get(so.bomId)?.code || '' : '') },
      { id: 'order_line/subtotal', label: t('sales.form.colSubtotal'), group: grpLine, getter: (so) => Number(so.totalAmount || 0) },
      { id: 'amount_untaxed', label: t('sales.view.colUntaxed'), group: grpFinance, getter: (so) => Number(so.totalAmount || 0) },
      { id: 'amount_tax', label: t('sales.view.colTax'), group: grpFinance, getter: () => 0 },
      { id: 'payment_term_id', label: t('sales.view.expPaymentTerm'), group: grpInvoice, getter: (so) => t('sales.form.dpPctLabel', { n: so.dpPercent }) },
      { id: 'payment_term_id/dp', label: t('sales.view.expDpPct'), group: grpInvoice, getter: (so) => `${so.dpPercent}%` },
      { id: 'payment_term_id/dp_paid', label: t('sales.view.expDpPaid'), group: grpInvoice, getter: (so) => (so.dpPaid ? t('sales.form.chatterPaid') : t('sales.view.expUnpaidStatus')) },
      { id: 'invoice_count', label: t('sales.view.expInvCount'), group: grpInvoice, getter: (so) => getSoInvs(so).length },
      { id: 'invoice_ids/number', label: t('sales.view.expInvNumber'), group: grpInvoice, getter: (so) => getSoInvs(so).map((i) => i.invoiceNumber).join(', ') },
      { id: 'invoice_ids/amount', label: t('sales.view.expTotalBilled'), group: grpInvoice, getter: (so) => getSoInvs(so).reduce((s, i) => s + i.amount, 0) },
      { id: 'invoice_ids/state', label: t('sales.view.expPayStatus'), group: grpInvoice, getter: (so) => getSoInvs(so).map((i) => i.state).join(', ') },
      { id: 'user_id/name', label: t('sales.view.expSalesName'), group: grpTeamWh, getter: () => salesperson },
      { id: 'user_id/email', label: t('sales.view.expSalesEmail'), group: grpTeamWh, getter: () => data.user.email },
      { id: 'team_id', label: t('sales.view.colSalesTeam'), group: grpTeamWh, getter: () => (data.activeCompany?.companyRole === 'trading' ? t('sales.view.expTeamTrading', { company: coLabel }) : t('sales.view.expTeamMaklon', { company: coLabel })) },
      { id: 'warehouse_id/name', label: t('sales.view.expWhName'), group: grpTeamWh, getter: () => (primaryWh ? `${primaryWh.name} (${primaryWh.code})` : t('sales.sub.whFallback', { company: coLabel })) },
      { id: 'warehouse_id/location', label: t('sales.view.expWhLoc'), group: grpTeamWh, getter: () => primaryWh?.address || data.activeCompany?.address || data.appSettings?.companyAddress || '-' },
      { id: 'pricelist_id/name', label: t('sales.view.expPricelistName'), group: grpFinance, getter: () => (data.activeCompany?.companyRole === 'trading' ? t('sales.view.expPricelistTrading', { company: coLabel }) : t('sales.view.expPricelistMaklon', { company: coLabel })) },
      { id: 'pricelist_id/currency', label: t('sales.sub.colCurrency'), group: grpFinance, getter: () => 'IDR' },
    ];
  }, [data.user, data.activeCompany, data.warehouses, data.appSettings, data.invoices, data.boms, partnerMap, productMap, activityNotes, t, language]);

  const salesBuiltinTemplates = useMemo<ExportDialogTemplate[]>(
    () => [
      {
        id: 'tpl-maklon-detail',
        name: t('sales.view.expTplMaklonDetail'),
        fieldIds: ['name', 'partner_id/name', 'partner_id/bpom', 'order_line/product', 'order_line/bom', 'order_line/qty', 'order_line/price_unit', 'amount_total', 'state'],
      },
      {
        id: 'tpl-invoice-audit',
        name: t('sales.view.expTplInvoiceAudit'),
        fieldIds: ['name', 'partner_id', 'date_order', 'payment_term_id/dp', 'payment_term_id/dp_paid', 'invoice_count', 'invoice_ids/number', 'invoice_status', 'amount_total'],
      },
    ],
    [t]
  );

  const exportQuickSpreadsheetCsv = () => {
    if (selectedOrderList.length === 0) return;
    const headers = [
      t('sales.view.colOrderNumber'),
      t('sales.view.colOrderDate'),
      t('sales.view.colCustomer'),
      t('sales.form.colProduct'),
      t('sales.view.rptColQty'),
      t('common.total'),
      t('common.status'),
    ];
    const rows = selectedOrderList.map((so) => [
      so.orderNumber,
      so.orderDate,
      partnerMap.get(so.clientId)?.name || '-',
      (so.productId ? productMap.get(so.productId)?.name : null) || t('sales.view.lblMultiProduct'),
      so.qtyOrdered,
      so.totalAmount,
      getStatusBadge(so).label,
    ]);
    const blob = buildCsvBlob(headers, rows);
    triggerBlobDownload(blob, `${t('sales.view.expSpreadsheetFilePrefix')}_${new Date().toISOString().slice(0, 10)}.csv`);
    onNotify('ok', t('sales.view.toastSpreadsheetCsv', { n: selectedOrderList.length }));
  };

  const subTitleMap: Record<SalesSubMenu, string> = {
    quotations: t('sales.view.fltQuotationsOnly'),
    orders: t('sales.view.subOrders'),
    sales_teams: t('sales.sub.teamSalesDefault'),
    customers: t('sales.view.colCustomer'),
    to_invoice_orders: t('sales.view.subToInvoice'),
    to_upsell_orders: t('sales.view.subToUpsell'),
    products: t('sales.view.subProducts'),
    product_variants: t('sales.view.subVariants'),
    pricelists: t('sales.sub.pricelistsTitle'),
    loyalty: t('sales.view.subLoyalty'),
    report_sales: t('sales.view.subReportSales'),
    report_salesperson: t('sales.view.subReportSalesperson'),
    report_product: t('sales.view.subReportProduct'),
    report_customer: t('sales.view.subReportCustomer'),
    config_settings: t('sales.sub.settingsTitle'),
    config_team: t('sales.sub.teamSalesDefault'),
    config_tags: t('sales.view.subConfigTags'),
    config_template: t('sales.view.subConfigTemplate'),
    config_categories: t('sales.sub.categoriesTitle'),
    config_attributes: t('sales.view.subConfigAttributes'),
    config_uom: t('sales.view.subConfigUom'),
    config_payment: t('sales.sub.paymentTermsTitle'),
    config_activity_types: t('sales.view.subConfigActivityTypes'),
    config_shipping: t('sales.sub.shippingTitle'),
  };

  const isOrderListMenu =
    subMenu === 'quotations' ||
    subMenu === 'orders' ||
    subMenu === 'to_invoice_orders' ||
    subMenu === 'to_upsell_orders';
  const isSubViewMenu =
    subMenu === 'sales_teams' ||
    subMenu === 'product_variants' ||
    subMenu === 'pricelists' ||
    subMenu === 'loyalty';
  const isReportMenu = subMenu.startsWith('report_');
  const isConfigMenu = subMenu.startsWith('config_');
  const showNewButton =
    isOrderListMenu || subMenu === 'products' || subMenu === 'customers';

  const handleNewAction = () => {
    if (subMenu === 'products' || subMenu === 'product_variants') {
      setSelectedProductId(null);
      setProductFormMode('new');
    } else if (subMenu === 'customers') onOpenNewPartner();
    else openNewForm();
  };

  const currentIdx = selectedSo
    ? data.salesOrders.findIndex((s) => s.id === selectedSo.id)
    : -1;

  if ((subMenu === 'products' || subMenu === 'product_variants') && productFormMode !== 'list') {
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

  const visibleColCount =
    3 + allColumnDefs.filter((c) => visibleCols[c.key]).length;

  const renderOrderRowCells = (so: SalesOrder) => {
    const client = partnerMap.get(so.clientId);
    const st = getStatusBadge(so);
    const inv = getInvoiceStatus(so);
    const avatarColor = AVATAR_TONES[so.clientId % AVATAR_TONES.length];
    const rowPad = getOdooListRowPad(data.appSettings?.uiDensity);

    return (
      <>
        <td
          className={`${rowPad} w-8 sticky left-0 z-10 ${
            soSelection.isSelected(so.id)
              ? SELECTED_STICKY_CELL_CLASS
              : 'bg-white dark:bg-slate-900/95'
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          <input
            type="checkbox"
            checked={soSelection.isSelected(so.id)}
            onChange={() => soSelection.toggle(so.id)}
            className="rounded border-slate-300 dark:border-slate-600 accent-[#017E84]"
          />
        </td>
        <td className={`${rowPad} ${UI_CONTRAST.docLink.primary} whitespace-nowrap`}>
          <div className="inline-flex items-center gap-1.5">
            <span>{so.orderNumber}</span>
            {so.tradingPoRef && (
              <span className={UI_CONTRAST.docLink.tealBadge}>
                {so.tradingPoRef}
              </span>
            )}
          </div>
        </td>
        {visibleCols.orderDate && (
          <td className={`${rowPad} font-mono text-slate-600 whitespace-nowrap`}>
            {formatShortDate(so.orderDate)}
          </td>
        )}
        {visibleCols.shippingDate && (
          <td className={`${rowPad} font-mono text-slate-600 whitespace-nowrap`}>
            {so.commitmentDate ? formatShortDate(so.commitmentDate) : ''}
          </td>
        )}
        {visibleCols.commitmentDate && (
          <td className={`${rowPad} font-mono text-slate-600 whitespace-nowrap`}>
            {so.commitmentDate ? formatShortDate(so.commitmentDate) : ''}
          </td>
        )}
        <td className={`${rowPad} font-medium text-slate-900 whitespace-nowrap`}>
          <span className="inline-flex items-center gap-2">
            <span
              className={`w-5 h-5 rounded-xs text-white text-[10px] font-semibold inline-flex items-center justify-center shrink-0 ${avatarColor}`}
            >
              {(client?.name || 'K').charAt(0).toUpperCase()}
            </span>
            <span>{client?.name || '-'}</span>
          </span>
        </td>
        {visibleCols.salesperson && (
          <td className={`${rowPad} text-slate-700 whitespace-nowrap`}>
            {salespersonName}
          </td>
        )}
        {visibleCols.salesTeam && (
          <td className={`${rowPad} text-slate-700 whitespace-nowrap`}>
            {t('sales.form.defaultSalesTeam')}
          </td>
        )}
        {visibleCols.untaxedAmount && (
          <td
            className={`${rowPad} text-right font-mono tabular-nums text-slate-700 whitespace-nowrap`}
          >
            {formatIDR(so.totalAmount)}
          </td>
        )}
        {visibleCols.taxAmount && (
          <td
            className={`${rowPad} text-right font-mono tabular-nums text-slate-600 whitespace-nowrap`}
          >
            {formatIDR(0)}
          </td>
        )}
        {visibleCols.total && (
          <td
            className={`${rowPad} text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap`}
          >
            {formatIDR(so.totalAmount)}
          </td>
        )}
        {visibleCols.tags && (
          <td className={`${rowPad} whitespace-nowrap`}>
            <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] bg-slate-100 text-slate-700">
              {t('sales.view.lblMaklonTag')}
            </span>
          </td>
        )}
        {visibleCols.status && (
          <td className={`${rowPad} whitespace-nowrap`}>
            <span
              className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${st.pillClass}`}
            >
              {st.label}
            </span>
          </td>
        )}
        {visibleCols.invoiceStatus && (
          <td className={`${rowPad} whitespace-nowrap`}>
            <span
              className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${inv.pillClass}`}
            >
              {inv.label}
            </span>
          </td>
        )}
        {visibleCols.activity && (
          <td
            className={`${rowPad} whitespace-nowrap relative`}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => {
                setActivitySoId(activitySoId === so.id ? null : so.id);
                setActivityInput(activityNotes[so.id] || '');
              }}
              title={activityNotes[so.id] || t('sales.view.titleScheduleActivity')}
              className={`p-1 rounded-full transition-colors ${
                activityNotes[so.id]
                  ? 'text-[#2E7D32] bg-[#E9F5EC]'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Clock className="w-4 h-4" />
            </button>
            {activitySoId === so.id && (
              <div className="absolute right-0 top-full mt-1 w-64 bg-white border border-slate-200 rounded shadow-xl p-3 z-40 text-xs">
                <div className="font-semibold text-slate-800 mb-1.5">
                  {t('sales.view.actPopoverTitle', { doc: so.orderNumber })}
                </div>
                <input
                  type="text"
                  value={activityInput}
                  onChange={(e) => setActivityInput(e.target.value)}
                  placeholder={t('sales.view.phActivityNote')}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs focus:outline-none focus:border-[#2E7D32]"
                />
                <div className="mt-2 flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setActivitySoId(null)}
                    className="px-2 py-1 text-[11px] border border-slate-300 rounded text-slate-600"
                  >
                    {t('common.close')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActivityNotes((prev) => ({
                        ...prev,
                        [so.id]: activityInput.trim(),
                      }));
                      setActivitySoId(null);
                    }}
                    className="px-2.5 py-1 text-[11px] font-semibold text-white rounded"
                    style={{ backgroundColor: accentColor }}
                  >
                    {t('sales.view.btnSchedule')}
                  </button>
                </div>
              </div>
            )}
          </td>
        )}
        {visibleCols.clientRef && (
          <td className={`${rowPad} font-mono text-slate-600 whitespace-nowrap`}>
            {client?.bpomRegPrefix || '-'}
          </td>
        )}
        {visibleCols.expiryDate && (
          <td className={`${rowPad} font-mono text-slate-600 whitespace-nowrap`}>
            {formatShortDate(addDaysToIso(so.orderDate, 30))}
          </td>
        )}
        {customFields.map((cf) =>
          visibleCols[`custom:${cf}`] ? (
            <td
              key={cf}
              className={`${rowPad} whitespace-nowrap`}
              onClick={(e) => e.stopPropagation()}
            >
              <input
                type="text"
                value={customValues[so.id]?.[cf] || ''}
                onChange={(e) =>
                  setCustomValues((prev) => ({
                    ...prev,
                    [so.id]: { ...(prev[so.id] || {}), [cf]: e.target.value },
                  }))
                }
                placeholder={t('sales.view.phCustomVal')}
                className="w-28 text-xs border-b border-transparent hover:border-slate-200 focus:border-[#017E84] bg-transparent focus:outline-none py-0.5"
              />
            </td>
          ) : null
        )}
        <td className="py-2 px-2 w-8" />
      </>
    );
  };

  const kpiRangeLabel =
    kpiRange === '7d'
      ? t('sales.view.kpi7d')
      : kpiRange === '30d'
        ? t('sales.view.kpi30d')
        : kpiRange === 'month'
          ? t('sales.view.kpiMonth')
          : t('sales.view.kpiAll');

  return (
    <OdooListPage
      rawBody={!(isOrderListMenu && viewMode === 'list')}
      bodyClassName={
        isOrderListMenu && viewMode === 'form'
          ? 'px-3 sm:px-4 py-3 flex-1 w-full'
          : 'p-4 sm:p-5 flex-1 w-full'
      }
      tableScrollClassName="max-h-[calc(100vh-175px)]"
      kpiStrip={
        isOrderListMenu && viewMode === 'list' && (data.appSettings?.showSalesSummary ?? true) ? (
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => toggleQuickKpiCard('to_confirm')}
                className={`${UI_CONTRAST.kpiCard.base} ${
                  activeFilters.includes('to_confirm')
                    ? UI_CONTRAST.kpiCard.amber.active
                    : UI_CONTRAST.kpiCard.amber.idle
                }`}
              >
                <div className={UI_CONTRAST.kpiCard.amber.value}>{countToConfirm}</div>
                <div className={UI_CONTRAST.kpiCard.amber.label}>
                  {t('sales.view.fltToConfirm')}
                </div>
              </button>

              <button
                type="button"
                onClick={() => toggleQuickKpiCard('to_deliver')}
                className={`${UI_CONTRAST.kpiCard.base} ${
                  activeFilters.includes('to_deliver')
                    ? UI_CONTRAST.kpiCard.indigo.active
                    : UI_CONTRAST.kpiCard.indigo.idle
                }`}
              >
                <div className={UI_CONTRAST.kpiCard.indigo.value}>{countToDeliver}</div>
                <div className={UI_CONTRAST.kpiCard.indigo.label}>
                  {t('sales.view.fltToDeliver')}
                </div>
              </button>

              <button
                type="button"
                onClick={() => toggleQuickKpiCard('to_invoice')}
                className={`${UI_CONTRAST.kpiCard.base} ${
                  activeFilters.includes('to_invoice')
                    ? UI_CONTRAST.kpiCard.emerald.active
                    : UI_CONTRAST.kpiCard.emerald.idle
                }`}
              >
                <div className={UI_CONTRAST.kpiCard.emerald.value}>{countToInvoice}</div>
                <div className={UI_CONTRAST.kpiCard.emerald.label}>
                  {t('sales.view.invToInvoice')}
                </div>
              </button>
            </div>

            <div className={`${UI_CONTRAST.kpiCard.neutral.surface} rounded px-4 py-2 flex items-center gap-5 text-xs`}>
              <div
                ref={kpiMenuRef}
                className="relative border-r border-slate-200 dark:border-slate-700 pr-4"
              >
                <button
                  type="button"
                  onClick={() => setShowKpiRangeMenu((o) => !o)}
                  className="flex items-center gap-1.5 text-slate-700 dark:text-slate-200 font-medium hover:text-[#2E7D32] dark:hover:text-emerald-300"
                >
                  <Calendar className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                  <span>{kpiRangeLabel}</span>
                  <ChevronDown className="w-3 h-3 text-slate-400" />
                </button>
                {showKpiRangeMenu && (
                  <div className="absolute left-0 top-full mt-2 w-40 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded shadow-lg py-1 z-40">
                    {(
                      [
                        { id: '7d', label: t('sales.view.kpi7d') },
                        { id: '30d', label: t('sales.view.kpi30d') },
                        { id: 'month', label: t('sales.view.kpiMonth') },
                        { id: 'all', label: t('sales.view.kpiAll') },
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
                  {t('sales.view.fltSalesOrders')}
                </div>
                <div className={UI_CONTRAST.kpiCard.neutral.value}>
                  {kpiSalesCount}{' '}
                  <span className="text-[10px] font-normal text-slate-400 dark:text-slate-400">
                    {kpiSalesCount === 0 ? 'N/A' : t('sales.view.kpiOrderUnit')}
                  </span>
                </div>
              </div>
              <div>
                <div className={UI_CONTRAST.kpiCard.neutral.label}>
                  {t('sales.view.kpiRevenue')}
                </div>
                <div className={UI_CONTRAST.kpiCard.neutral.value}>
                  {formatIDR(kpiSalesRevenue)}{' '}
                  <span className="text-[10px] font-normal text-slate-400 dark:text-slate-400">
                    {kpiSalesRevenue === 0 ? 'N/A' : ''}
                  </span>
                </div>
              </div>
              {isShiCompany && !isLoading && unprocessedMaklonCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setMaklonDrawerTab('unprocessed');
                    handleMaklonDrawerOpenChange(true);
                  }}
                  className={UI_CONTRAST.summaryChip.emerald.container}
                >
                  <div className={UI_CONTRAST.summaryChip.emerald.title}>
                    {t('sales.view.kpiIncomingMaklon')}
                  </div>
                  <div className={`${UI_CONTRAST.summaryChip.emerald.value} flex items-center gap-1.5`}>
                    <span>{t('sales.view.kpiUnprocessed', { n: unprocessedMaklonCount })}</span>
                  </div>
                </button>
              )}
            </div>
          </div>
        ) : undefined
      }
      banner={
        isOrderListMenu && viewMode === 'list' && isShiCompany && !isLoading ? (
          <TradingMaklonPoQueue
            unprocessedPos={unprocessedMaklonPos}
            processedPos={processedMaklonPos}
            purchaseOrderLines={data.purchaseOrderLines || []}
            salesOrders={data.salesOrders}
            companyMap={companyMap}
            productMap={productMap}
            accentColor={accentColor}
            busyId={busyId}
            drawerOpen={maklonDrawerOpen}
            onDrawerOpenChange={handleMaklonDrawerOpenChange}
            activeTab={maklonDrawerTab}
            onActiveTabChange={setMaklonDrawerTab}
            dismissed={maklonBannerDismissed}
            onDismiss={() => setMaklonBannerDismissed(true)}
            hasNewItems={hasNewMaklonItems}
            onOpenPurchaseOrder={onOpenPurchaseOrder}
            onCreateShiSoFromPo={onCreateShiSoFromPo}
            onOpenSalesOrder={(so) => openForm(so)}
            onPoProcessed={handleMaklonPoProcessed}
          />
        ) : undefined
      }
      toolbar={{
        leftContent: (
          <div className="flex items-center gap-2.5">
            {showNewButton && (
              <button
                type="button"
                onClick={handleNewAction}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                  viewMode === 'form'
                    ? 'bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
                    : 'text-white'
                }`}
                style={viewMode === 'form' ? undefined : { backgroundColor: accentColor }}
              >
                {viewMode !== 'form' && <Plus className="w-3.5 h-3.5" />}
                {t('sales.view.btnNew')}
              </button>
            )}

            {viewMode === 'form' ? (
              <div className="flex items-center gap-2">
                <div className="leading-tight">
                  <button
                    type="button"
                    onClick={() => {
                      setViewMode('list');
                      setSelectedSoId(null);
                      setIsCreatingNew(false);
                    }}
                    className="text-[11px] font-medium text-[#017E84] dark:text-teal-400 hover:underline block"
                  >
                    {subTitleMap[subMenu]}
                  </button>
                  <div className="flex items-center gap-1 text-xs font-semibold text-slate-900 dark:text-slate-100 font-mono">
                    <span>{isCreatingNew ? t('sales.view.btnNew') : selectedSo?.orderNumber}</span>
                    <div ref={actionsMenuRef} className="relative inline-block">
                      <button
                        type="button"
                        onClick={() => setShowActionsMenu((p) => !p)}
                        className="p-0.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded"
                        title={t('sales.view.titleDocActions')}
                      >
                        <MoreVertical className="w-3.5 h-3.5" />
                      </button>
                      {showActionsMenu && (
                        <div className="absolute left-0 top-full mt-1 w-48 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded shadow-lg py-1 z-40 text-xs font-sans font-normal">
                          <button
                            type="button"
                            onClick={() => {
                              setShowActionsMenu(false);
                              openNewForm();
                            }}
                            className="w-full text-left px-3 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center gap-2"
                          >
                            <Plus className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                            <span>{t('sales.view.actNewQuotation')}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setShowActionsMenu(false);
                              setViewMode('list');
                              setSelectedSoId(null);
                              setIsCreatingNew(false);
                            }}
                            className="w-full text-left px-3 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center gap-2"
                          >
                            <ChevronLeft className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                            <span>{t('sales.view.actBackToList')}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {(isCreatingNew || selectedSo?.state === 'draft') && (
                  <div className="flex items-center gap-1 ml-1">
                    <button
                      type="button"
                      onClick={() => setSaveSignal((s) => s + 1)}
                      title={t('sales.view.titleSaveQuotation')}
                      className="p-1.5 text-slate-600 dark:text-slate-300 hover:text-[#2E7D32] dark:hover:text-emerald-300 hover:bg-[#E9F5EC] dark:hover:bg-emerald-950/50 rounded transition-colors"
                    >
                      <CloudUpload className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setViewMode('list');
                        setSelectedSoId(null);
                        setIsCreatingNew(false);
                      }}
                      title={t('sales.view.titleDiscardBack')}
                      className="p-1.5 text-slate-600 dark:text-slate-300 hover:text-rose-700 dark:hover:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div ref={actionsMenuRef} className="flex items-center gap-1 relative">
                <h1 className="text-sm font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                  {subTitleMap[subMenu]}
                </h1>
                {isOrderListMenu && (
                  <button
                    type="button"
                    onClick={() => setShowActionsMenu((p) => !p)}
                    className="p-0.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded"
                    title={t('sales.view.titleQuotationActions')}
                  >
                    <MoreVertical className="w-3.5 h-3.5" />
                  </button>
                )}
                {showActionsMenu && (
                  <div className="absolute left-0 top-full mt-1 w-52 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded shadow-lg py-1 z-40 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setShowActionsMenu(false);
                        openNewForm();
                      }}
                      className="w-full text-left px-3 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center gap-2"
                    >
                      <Plus className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                      <span>{t('sales.view.actNewQuotation')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowActionsMenu(false);
                        setActiveFilters([]);
                        setCustomFilters([]);
                        setGroupBy('');
                        setSearch('');
                        if (kpiRangeAppliedToList) {
                          handleSelectKpiRange('all');
                        }
                      }}
                      className="w-full text-left px-3 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center gap-2"
                    >
                      <X className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                      <span>{t('sales.view.actResetFilters')}</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        ),
        selection:
          viewMode !== 'form' &&
          !isReportMenu &&
          !isConfigMenu &&
          isOrderListMenu &&
          soSelection.count > 0
            ? {
                count: soSelection.count,
                onClear: soSelection.clear,
                menuLabel: t('selection.actions'),
                primaryActions: [
                  {
                    id: 'bulk-invoice',
                    label: busyId === 'bulk-inv-so' ? t('sales.form.btnCreatingInv') : t('sales.form.btnCreateInv'),
                    disabled: busyId === 'bulk-inv-so',
                    icon:
                      busyId === 'bulk-inv-so' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      ) : (
                        <Receipt className="w-3.5 h-3.5 shrink-0" />
                      ),
                    onClick: async () => {
                      await onCreateInvoiceForSo(selectedOrderList.map((o) => o.id));
                      soSelection.clear();
                    },
                  },
                ],
                printActions: [
                  {
                    id: 'print-so',
                    label: t('selection.print'),
                    icon: <Printer className="w-3.5 h-3.5 shrink-0" />,
                    onClick: () => setShowPrintModal(true),
                  },
                ],
                menuActions: [
                  {
                    id: 'export',
                    label: t('sales.view.actExport'),
                    icon: <Download className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />,
                    onClick: () => setShowExportModal(true),
                  },
                  {
                    id: 'spreadsheet-csv',
                    label: t('sales.view.actSpreadsheet'),
                    icon: <Table2 className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />,
                    onClick: exportQuickSpreadsheetCsv,
                  },
                  {
                    id: 'duplicate',
                    label: t('sales.view.actDuplicate'),
                    icon: <Copy className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />,
                    onClick: async () => {
                      await onDuplicateSo(selectedOrderList.map((o) => o.id));
                      soSelection.clear();
                    },
                  },
                  {
                    id: 'delete',
                    label: t('common.delete'),
                    danger: true,
                    icon: <Trash2 className="w-3.5 h-3.5 shrink-0" />,
                    onClick: () => setShowDeleteModal(true),
                  },
                  {
                    id: 'cancel',
                    label: t('common.cancel'),
                    icon: <Ban className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />,
                    onClick: async () => {
                      await onBulkCancelSo(selectedOrderList.map((o) => o.id));
                      soSelection.clear();
                    },
                  },
                  {
                    id: 'create-invoice',
                    label: t('sales.view.actCreateInvoiceLower'),
                    icon: <Receipt className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />,
                    onClick: async () => {
                      await onCreateInvoiceForSo(selectedOrderList.map((o) => o.id));
                      soSelection.clear();
                    },
                  },
                  {
                    id: 'followers',
                    label: t('sales.view.actFollowers'),
                    icon: <UserPlus className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />,
                    onClick: () => {
                      setFollowerInput('');
                      setShowFollowersModal(true);
                    },
                  },
                  {
                    id: 'email',
                    label: t('sales.view.actSendEmail'),
                    icon: <Mail className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />,
                    onClick: () => {
                      const orderNums = selectedOrderList.map((o) => o.orderNumber).join(', ');
                      setEmailSubject(t('sales.view.emailDefaultSubject', { docs: orderNums }));
                      setEmailBody(
                        t('sales.view.emailDefaultBody', { docs: orderNums, sender: salespersonName })
                      );
                      setShowEmailModal(true);
                    },
                  },
                  {
                    id: 'mark-sent',
                    label: t('sales.view.actMarkSent'),
                    icon: <Send className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />,
                    onClick: async () => {
                      const readyIds = selectedOrderList
                        .filter((o) => o.state === 'ready' || o.state === 'in_production')
                        .map((o) => o.id);
                      const draftIds = selectedOrderList
                        .filter((o) => o.state === 'draft')
                        .map((o) => o.id);
                      if (draftIds.length > 0) {
                        setQuotationSentIds((prev) => {
                          const next = { ...prev };
                          draftIds.forEach((id) => {
                            next[id] = true;
                          });
                          return next;
                        });
                      }
                      if (readyIds.length > 0) {
                        await onBulkDeliverSo(readyIds);
                      } else if (draftIds.length > 0) {
                        onNotify(
                          'ok',
                          t('sales.view.toastMarkedSent', { n: draftIds.length })
                        );
                      }
                      soSelection.clear();
                    },
                  },
                  {
                    id: 'confirm',
                    label: t('sales.view.actConfirmOrder'),
                    icon: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />,
                    onClick: async () => {
                      const draftIds = selectedOrderList
                        .filter((o) => o.state === 'draft')
                        .map((o) => o.id);
                      if (draftIds.length === 0) {
                        onNotify('err', t('sales.view.toastPickDraftConfirm'));
                        return;
                      }
                      await onBulkConfirmSo(draftIds);
                      soSelection.clear();
                    },
                  },
                  {
                    id: 'close-invoicing',
                    label: t('sales.view.actCloseInvoicing'),
                    icon: <Lock className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />,
                    onClick: () => {
                      setClosedInvoicingIds((prev) => {
                        const next = { ...prev };
                        selectedOrderList.forEach((o) => {
                          next[o.id] = true;
                        });
                        return next;
                      });
                      onNotify(
                        'ok',
                        t('sales.view.toastClosedInvoicing', { n: selectedOrderList.length })
                      );
                      soSelection.clear();
                    },
                  },
                ],
              }
            : undefined,
        searchBar:
          viewMode !== 'form' && !isReportMenu && !isConfigMenu && !isSubViewMenu ? (
            isOrderListMenu ? (
              <OdooSearchBar
                storageKey={`herbamaklon_sales_${subMenu}`}
                accentColor={accentColor}
                search={search}
                onSearchChange={(val) => {
                  setSearch(val);
                  setPage(0);
                }}
                filterSections={[
                  [{ key: 'my_quotations', label: t(FILTER_LABEL_KEYS.my_quotations) }],
                  [
                    { key: 'quotations_only', label: t(FILTER_LABEL_KEYS.quotations_only) },
                    { key: 'sales_orders', label: t(FILTER_LABEL_KEYS.sales_orders) },
                    { key: 'not_cancelled', label: t(FILTER_LABEL_KEYS.not_cancelled) },
                  ],
                  [
                    { key: 'to_confirm', label: t(FILTER_LABEL_KEYS.to_confirm) },
                    { key: 'to_deliver', label: t(FILTER_LABEL_KEYS.to_deliver) },
                    { key: 'to_invoice', label: t(FILTER_LABEL_KEYS.to_invoice) },
                    { key: 'to_upsell', label: t(FILTER_LABEL_KEYS.to_upsell) },
                  ],
                  [
                    {
                      key: 'created_date',
                      label: t('sales.view.fltCreatedDate'),
                      children: [
                        { key: 'created_today', label: t('sales.view.fltToday') },
                        { key: 'created_7d', label: t('sales.view.flt7d') },
                        { key: 'created_month', label: t('sales.view.fltMonth') },
                        { key: 'created_year', label: t('sales.view.fltYear') },
                      ],
                    },
                    { key: 'expired', label: t(FILTER_LABEL_KEYS.expired) },
                  ],
                ]}
                activeFilters={activeFilters}
                onToggleFilter={(k) => toggleFilter(k as SalesFilterKey)}
                extraChips={
                  kpiRangeAppliedToList && kpiRange !== 'all'
                    ? [
                        {
                          key: 'kpi-range',
                          label: kpiRangeLabel,
                          removeAriaLabel: t('sales.view.kpiRangeRemoveAria', {
                            label: kpiRangeLabel,
                          }),
                          onRemove: () => handleSelectKpiRange('all'),
                        },
                      ]
                    : undefined
                }
                customFilterFields={[
                  { key: 'client', label: t('sales.view.colCustomer') },
                  { key: 'orderNumber', label: t('sales.view.colOrderNumber') },
                  { key: 'product', label: t('sales.form.colProduct') },
                  { key: 'status', label: t('common.status') },
                ]}
                customFilters={customFilters.map((cf) => ({
                  id: cf.id,
                  field: cf.field,
                  fieldLabel:
                    cf.field === 'client'
                      ? t('sales.view.colCustomer')
                      : cf.field === 'orderNumber'
                        ? t('sales.view.colOrderNumber')
                        : cf.field === 'product'
                          ? t('sales.form.colProduct')
                          : t('common.status'),
                  value: cf.value,
                }))}
                onAddCustomFilter={(rule) => {
                  const v = rule.value.trim();
                  if (!v) return;
                  setPage(0);
                  setCustomFilters((prev) => [
                    ...prev,
                    {
                      id: `cf-${Date.now()}`,
                      field: rule.field as CustomFilterRule['field'],
                      value: v,
                    },
                  ]);
                }}
                onRemoveCustomFilter={(id) =>
                  setCustomFilters((prev) => prev.filter((item) => item.id !== id))
                }
                groupOptions={[
                  { key: 'salesperson', label: t('sales.view.colSalesperson') },
                  { key: 'client', label: t('sales.view.colCustomer') },
                  {
                    key: 'order_date_grp',
                    label: t('sales.view.colOrderDate'),
                    children: [
                      { key: 'orderDate_year', label: t('sales.view.lblYear') },
                      { key: 'orderDate_month', label: t('sales.view.lblMonth') },
                      { key: 'orderDate_day', label: t('sales.view.lblDay') },
                    ],
                  },
                  {
                    key: 'commitment_date_grp',
                    label: t('sales.view.colCommitmentDate'),
                    children: [
                      { key: 'commitmentDate_year', label: t('sales.view.lblYear') },
                      { key: 'commitmentDate_month', label: t('sales.view.lblMonth') },
                      { key: 'commitmentDate_day', label: t('sales.view.lblDay') },
                    ],
                  },
                  { key: 'paymentMethod', label: t('sales.view.grpPaymentMethod') },
                  { key: 'status', label: t('common.status'), section: 'custom' },
                  { key: 'invoiceStatus', label: t('sales.view.colInvoiceStatus'), section: 'custom' },
                  { key: 'product', label: t('sales.view.grpProductMaklon'), section: 'custom' },
                  { key: 'dpPercent', label: t('sales.view.grpDpPercent'), section: 'custom' },
                  ...customFields.map((cf) => ({
                    key: `custom:${cf}`,
                    label: cf,
                    section: 'custom' as const,
                  })),
                ]}
                groupBy={groupBy}
                onChangeGroupBy={(g) => {
                  setPage(0);
                  setGroupBy(g as SalesGroupByKey);
                }}
                onApplyAll={({ filters, groupBy: g, query }) => {
                  setPage(0);
                  setActiveFilters(filters as SalesFilterKey[]);
                  setGroupBy(g as SalesGroupByKey);
                  setSearch(query);
                }}
              />
            ) : (
              <OdooSearchBar
                storageKey={`herbamaklon_sales_${subMenu}`}
                accentColor={accentColor}
                search={search}
                onSearchChange={setSearch}
                filterSections={
                  subMenu === 'products'
                    ? [
                        [
                          { key: 'client_owned', label: t('sales.view.fltClientOwned') },
                          { key: 'general', label: t('sales.view.fltGeneralProduct') },
                        ],
                        [{ key: 'high_price', label: t('sales.view.fltHighPrice') }],
                      ]
                    : [
                        [
                          { key: 'companies', label: t('sales.view.fltCompanies') },
                          { key: 'has_bpom', label: t('sales.view.fltHasBpom') },
                          { key: 'has_email', label: t('sales.view.fltHasEmail') },
                        ],
                      ]
                }
                activeFilters={subFilters}
                onToggleFilter={(k) =>
                  setSubFilters((prev) =>
                    prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k]
                  )
                }
                customFilterFields={
                  subMenu === 'products'
                    ? [
                        { key: 'name', label: t('sales.view.cfProductName') },
                        { key: 'sku', label: t('sales.view.cfSku') },
                        { key: 'uom', label: t('sales.view.cfUom') },
                      ]
                    : [
                        { key: 'name', label: t('sales.view.cfCustomerName') },
                        { key: 'city', label: t('sales.view.cfCity') },
                        { key: 'bpom', label: t('sales.view.cfBpom') },
                      ]
                }
                customFilters={subCustomFilters}
                onAddCustomFilter={(rule) =>
                  setSubCustomFilters((prev) => [...prev, { id: `cf-${Date.now()}`, ...rule }])
                }
                onRemoveCustomFilter={(id) =>
                  setSubCustomFilters((prev) => prev.filter((item) => item.id !== id))
                }
                groupOptions={
                  subMenu === 'products'
                    ? [
                        { key: 'owner', label: t('sales.view.grpOwner') },
                        { key: 'uom', label: t('sales.view.expUom') },
                      ]
                    : [
                        { key: 'city', label: t('sales.view.cfCity') },
                        { key: 'bpom', label: t('sales.view.grpBpomStatus') },
                      ]
                }
                groupBy={subGroupBy}
                onChangeGroupBy={setSubGroupBy}
                onApplyAll={({ filters, groupBy: g, query }) => {
                  setSubFilters(filters);
                  setSubGroupBy(g);
                  setSearch(query);
                }}
              />
            )
          ) : undefined,
        rightContent:
          isOrderListMenu && viewMode !== 'form' ? (
            <div className="flex items-center gap-3 shrink-0">
              {viewMode === 'list' && groupBy && groupedOrders.length > 0 && (
                <div className="flex items-center border border-slate-300 dark:border-slate-600 rounded overflow-hidden bg-white dark:bg-slate-800 text-[11px] font-medium">
                  <button
                    type="button"
                    onClick={() => {
                      const next: Record<string, boolean> = {};
                      groupedOrders.forEach((g) => {
                        next[g.key] = true;
                      });
                      setExpandedGroups(next);
                    }}
                    className="px-2 py-1 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap"
                  >
                    {t('sales.view.expandAllGroups')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setExpandedGroups({})}
                    className="px-2 py-1 border-l border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap"
                  >
                    {t('sales.view.collapseAllGroups')}
                  </button>
                </div>
              )}
              <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <span className="font-mono tabular-nums whitespace-nowrap">
                  {rangeStart}-{rangeEnd} / {totalFiltered}
                </span>
                <div className="flex items-center border border-slate-300 dark:border-slate-600 rounded overflow-hidden bg-white dark:bg-slate-800">
                  <button
                    type="button"
                    disabled={safePage <= 0}
                    onClick={() => setPage((p) => Math.max(0, p - 1))}
                    className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={safePage >= totalPages - 1}
                    onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                    className="p-1.5 border-l border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex items-center border border-slate-300 dark:border-slate-600 rounded overflow-hidden bg-white dark:bg-slate-800">
                {(
                  [
                    { id: 'list', title: t('sales.view.viewList'), icon: List },
                    { id: 'kanban', title: t('sales.view.viewKanban'), icon: Columns3 },
                    { id: 'map', title: t('sales.view.viewMap'), icon: MapPin },
                    { id: 'calendar', title: t('sales.view.viewCalendar'), icon: Calendar },
                    { id: 'pivot', title: t('sales.view.viewPivot'), icon: Table2 },
                    { id: 'chart', title: t('sales.view.viewChart'), icon: BarChart2 },
                    { id: 'activity', title: t('sales.view.viewActivity'), icon: Clock },
                  ] as const
                ).map((v, idx) => {
                  const Icon = v.icon;
                  const active = viewMode === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      title={v.title}
                      onClick={() => setViewMode(v.id)}
                      className={`p-1.5 transition-colors ${
                        idx > 0 ? 'border-l border-slate-300 dark:border-slate-600' : ''
                      } ${
                        active
                          ? 'bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-slate-100'
                          : 'bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/70'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </button>
                  );
                })}
              </div>
            </div>
          ) : isOrderListMenu && viewMode === 'form' && !isCreatingNew && selectedSo ? (
            <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 shrink-0">
              <span className="font-mono tabular-nums">
                {currentIdx + 1} / {data.salesOrders.length}
              </span>
              <div className="flex items-center border border-slate-300 dark:border-slate-600 rounded overflow-hidden bg-white dark:bg-slate-800">
                <button
                  type="button"
                  disabled={currentIdx <= 0}
                  onClick={() => {
                    if (currentIdx > 0) setSelectedSoId(data.salesOrders[currentIdx - 1].id);
                  }}
                  className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={currentIdx < 0 || currentIdx >= data.salesOrders.length - 1}
                  onClick={() => {
                    if (currentIdx < data.salesOrders.length - 1) {
                      setSelectedSoId(data.salesOrders[currentIdx + 1].id);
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

      {/* Body */}
      <>
        {isOrderListMenu && (
          <>
            {viewMode === 'list' && (
                    <table className="w-full text-left border-collapse">
                      <thead className="erp-sticky-thead">
                        <tr className={ODOO_LIST_THEAD_ROW_CLASS}>
                          <th className={`py-2.5 px-3.5 w-8 sticky left-0 z-20 ${ODOO_LIST_STICKY_HEADER_CELL_CLASS}`}>
                            <input
                              ref={headerCheckboxRef}
                              type="checkbox"
                              checked={allChecked}
                              onChange={toggleAllRows}
                              aria-label={t('sales.view.ariaSelectAllPage')}
                              className="rounded border-slate-300 dark:border-slate-600 accent-[#017E84]"
                            />
                          </th>
                          <th className="py-2.5 px-3.5 whitespace-nowrap">{t('sales.view.colOrderNumber')}</th>
                          {visibleCols.orderDate && (
                            <th className="py-2.5 px-3.5 whitespace-nowrap">{t('sales.view.colOrderDate')}</th>
                          )}
                          {visibleCols.shippingDate && (
                            <th className="py-2.5 px-3.5 whitespace-nowrap">
                              {t('sales.view.colShippingDate')}
                            </th>
                          )}
                          {visibleCols.commitmentDate && (
                            <th className="py-2.5 px-3.5 whitespace-nowrap">
                              {t('sales.view.colCommitmentDate')}
                            </th>
                          )}
                          <th className="py-2.5 px-3.5 whitespace-nowrap">{t('sales.view.colCustomer')}</th>
                          {allColumnDefs
                            .filter(
                              (col) =>
                                col.key !== 'orderDate' &&
                                col.key !== 'shippingDate' &&
                                col.key !== 'commitmentDate'
                            )
                            .map((col) =>
                              visibleCols[col.key] ? (
                                <th
                                  key={col.key}
                                  className={`py-2.5 px-3.5 whitespace-nowrap ${
                                    col.alignRight ? 'text-right' : ''
                                  }`}
                                >
                                  {col.isCustom ? col.customLabel : t(col.labelKey)}
                                </th>
                              ) : null
                            )}
                          <th
                            ref={colMenuRef}
                            className="py-2.5 px-2 w-8 text-right relative"
                          >
                            <button
                              ref={colMenuBtnRef}
                              type="button"
                              onClick={() => {
                                if (!showColMenu) updateColMenuPosition();
                                setShowColMenu((o) => !o);
                              }}
                              title={t('sales.view.titleColManager')}
                              className={`p-1 rounded transition-colors ${
                                showColMenu
                                  ? 'bg-[#E9F5EC] text-[#2E7D32]'
                                  : 'text-slate-600 hover:bg-slate-100'
                              }`}
                            >
                              <SlidersHorizontal className="w-3.5 h-3.5" />
                            </button>

                            {showColMenu &&
                              colMenuPos &&
                              createPortal(
                                <div
                                  ref={colMenuPopoverRef}
                                  style={{
                                    top: colMenuPos.top,
                                    right: colMenuPos.right,
                                    maxHeight: Math.max(240, window.innerHeight - colMenuPos.top - 16),
                                  }}
                                  className="fixed w-64 bg-white border border-slate-200 rounded-md shadow-xl py-2 z-[80] text-left font-normal flex flex-col"
                                >
                                  <div className="overflow-y-auto flex-1">
                                    {allColumnDefs.map((col) => {
                                      const checked = Boolean(visibleCols[col.key]);
                                      const colTitle = col.isCustom ? col.customLabel || '' : t(col.labelKey);
                                      return (
                                        <div
                                          key={col.key}
                                          className="px-3 py-1.5 flex items-center justify-between hover:bg-slate-50 text-xs text-slate-700"
                                        >
                                          <button
                                            type="button"
                                            onClick={() => toggleColumn(col.key)}
                                            className="flex items-center gap-2.5 flex-1 text-left"
                                          >
                                            <span
                                              className={`w-3.5 h-3.5 rounded-xs border flex items-center justify-center shrink-0 ${
                                                checked
                                                  ? 'bg-[#017E84] border-[#017E84] text-white'
                                                  : 'border-slate-300 bg-white'
                                              }`}
                                            >
                                              {checked && <Check className="w-2.5 h-2.5" />}
                                            </span>
                                            <span>{colTitle}</span>
                                          </button>
                                          {col.isCustom && (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                handleRemoveCustomField(col.customLabel || '')
                                              }
                                              className="text-slate-400 hover:text-rose-600 p-0.5"
                                              title={t('sales.view.titleDeleteCustomField')}
                                            >
                                              <Trash2 className="w-3 h-3" />
                                            </button>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>

                                  <div className="border-t border-slate-100 mt-1.5 pt-2 px-3 shrink-0">
                                    {addingCustomCol ? (
                                      <div className="space-y-1.5">
                                        <input
                                          type="text"
                                          value={newCustomColName}
                                          onChange={(e) => setNewCustomColName(e.target.value)}
                                          placeholder={t('sales.view.phCustomField')}
                                          className="w-full px-2 py-1 border border-slate-300 rounded text-xs"
                                        />
                                        <div className="flex gap-1.5">
                                          <button
                                            type="button"
                                            onClick={handleAddCustomField}
                                            className="flex-1 py-1 text-[11px] font-semibold text-white rounded"
                                            style={{ backgroundColor: accentColor }}
                                          >
                                            {t('common.add')}
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setAddingCustomCol(false)}
                                            className="px-2 py-1 text-[11px] border border-slate-300 rounded text-slate-600"
                                          >
                                            {t('common.cancel')}
                                          </button>
                                        </div>
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => setAddingCustomCol(true)}
                                        className="text-xs font-medium text-slate-700 hover:text-[#2E7D32] flex items-center gap-1.5"
                                      >
                                        <Plus className="w-3.5 h-3.5" />
                                        {t('sales.view.btnAddCustomField')}
                                      </button>
                                    )}
                                  </div>
                                </div>,
                                document.body
                              )}
                          </th>
                        </tr>
                      </thead>

                      <tbody className={ODOO_LIST_TBODY_CLASS}>
                        {isLoading ? (
                          <SkeletonTable bodyOnly rows={6} cols={visibleColCount + 1} />
                        ) : (
                        <>
                        {groupedOrders.map((grp) => {
                          const isExpanded = !groupBy || Boolean(expandedGroups[grp.key]);
                          const grpSum = grp.rows.reduce((acc, s) => acc + s.totalAmount, 0);
                          const grpIds = grp.rows.map((s) => s.id);
                          const allGrpSelected =
                            grpIds.length > 0 && grpIds.every((id) => soSelection.isSelected(id));
                          const someGrpSelected =
                            grpIds.some((id) => soSelection.isSelected(id)) && !allGrpSelected;
                          return (
                            <FragmentGroup key={grp.key}>
                              {groupBy && (
                                <tr className={ODOO_LIST_GROUP_ROW_CLASS}>
                                  <td
                                    colSpan={visibleColCount + 1}
                                    className="py-2 px-3.5"
                                  >
                                    <div className="flex items-center justify-between gap-3">
                                      <div className="flex items-center gap-2 min-w-0">
                                        <input
                                          type="checkbox"
                                          checked={allGrpSelected}
                                          ref={(el) => {
                                            if (el) el.indeterminate = someGrpSelected;
                                          }}
                                          onChange={() => soSelection.toggleMany(grpIds)}
                                          onClick={(e) => e.stopPropagation()}
                                          aria-label={t('sales.view.selectGroupAria', {
                                            label: grp.groupLabel,
                                          })}
                                          className="rounded border-slate-300 dark:border-slate-600 cursor-pointer accent-[#017E84] shrink-0"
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
                                            {grp.groupLabel} ({grp.rows.length})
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
                                grp.rows.map((so) => (
                                  <tr
                                    key={so.id}
                                    onClick={() => openForm(so)}
                                    className={`group cursor-pointer transition-colors ${
                                      soSelection.isSelected(so.id)
                                        ? SELECTED_ROW_CLASS
                                        : ODOO_LIST_ROW_HOVER_CLASS
                                    }`}
                                  >
                                    {renderOrderRowCells(so)}
                                  </tr>
                                ))}
                            </FragmentGroup>
                          );
                        })}

                        {!isLoading && filteredOrders.length === 0 && (
                          <tr>
                            <td
                              colSpan={visibleColCount + 1}
                              className="py-10 text-center text-xs text-slate-500"
                            >
                              {t('sales.view.emptyOrders')}{' '}
                              {(activeFilters.length > 0 ||
                                customFilters.length > 0 ||
                                search ||
                                (kpiRangeAppliedToList && kpiRange !== 'all')) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActiveFilters([]);
                                    setCustomFilters([]);
                                    setSearch('');
                                    if (kpiRangeAppliedToList) {
                                      handleSelectKpiRange('all');
                                    }
                                  }}
                                  className="text-[#017E84] font-medium hover:underline ml-1"
                                >
                                  {t('sales.view.btnShowAllOrders')}
                                </button>
                              )}
                            </td>
                          </tr>
                        )}
                        </>
                        )}
                      </tbody>

                      {/* Bottom Sticky Total Sum Footer Row */}
                      {filteredOrders.length > 0 && (
                        <tfoot className="erp-sticky-tfoot">
                          <tr className={UI_CONTRAST.tableFooter.row}>
                            {(() => {
                              const orderedExtraCols = allColumnDefs.filter(
                                (col) =>
                                  col.key !== 'orderDate' &&
                                  col.key !== 'shippingDate' &&
                                  col.key !== 'commitmentDate'
                              );
                              const totalColIdx = orderedExtraCols.findIndex((c) => c.key === 'total');
                              if (!visibleCols.total || totalColIdx < 0) {
                                return (
                                  <td
                                    colSpan={visibleColCount + 1}
                                    className="py-2.5 px-3.5 font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap"
                                  >
                                    {t('sales.view.totalCount', { n: filteredOrders.length })}
                                  </td>
                                );
                              }
                              const leadingCols =
                                3 +
                                (visibleCols.orderDate ? 1 : 0) +
                                (visibleCols.shippingDate ? 1 : 0) +
                                (visibleCols.commitmentDate ? 1 : 0) +
                                orderedExtraCols
                                  .slice(0, totalColIdx)
                                  .filter((c) => visibleCols[c.key]).length;
                              return (
                                <>
                                  <td
                                    colSpan={leadingCols}
                                    className="py-2.5 px-3.5 font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap"
                                  >
                                    {t('sales.view.totalCount', { n: filteredOrders.length })}
                                  </td>
                                  <td className={UI_CONTRAST.tableFooter.totalCell}>
                                    {formatIDR(filteredTotalSum)}
                                  </td>
                                  {orderedExtraCols.slice(totalColIdx + 1).map((col) =>
                                    visibleCols[col.key] ? (
                                      <td key={col.key} className="py-2.5 px-3.5" />
                                    ) : null
                                  )}
                                  <td className="py-2.5 px-2" />
                                </>
                              );
                            })()}
                          </tr>
                        </tfoot>
                      )}
                    </table>
            )}

            {viewMode === 'kanban' && (
              isLoading ? (
                <SkeletonCards count={8} columnsClassName="grid-cols-1 md:grid-cols-4" />
              ) : (
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                {SO_STEPS.map((col) => {
                  const items = filteredOrders.filter((s) =>
                    col.key === 'locked'
                      ? ['locked', 'confirmed', 'in_production', 'ready'].includes(s.state)
                      : col.key === 'delivered'
                        ? s.state === 'delivered' || s.state === 'delivered_unlocked'
                        : col.key === 'invoiced'
                          ? s.state === 'invoiced' || s.state === 'invoiced_unlocked'
                          : s.state === col.key
                  );
                  return (
                    <div key={col.key} className="bg-slate-200/60 rounded p-3 space-y-2.5">
                      <div className="flex items-center justify-between px-1">
                        <span className="text-xs font-semibold text-slate-800">
                          {t(col.labelKey)}
                        </span>
                        <span className="text-xs font-mono text-slate-500">
                          {items.length}
                        </span>
                      </div>
                      {items.map((so) => {
                        const client = partnerMap.get(so.clientId);
                        const prod = so.productId ? productMap.get(so.productId) : undefined;
                        return (
                          <button
                            type="button"
                            key={so.id}
                            onClick={() => openForm(so)}
                            className="w-full text-left bg-white border border-slate-200 hover:border-[#2E7D32] rounded p-3 transition-colors"
                          >
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-mono font-semibold text-[#017E84]">
                                {so.orderNumber}
                              </span>
                              <span className="font-mono font-semibold text-slate-900">
                                {formatIDR(so.totalAmount)}
                              </span>
                            </div>
                            <p className="mt-1 text-xs font-medium text-slate-900 truncate">
                              {client?.name}
                            </p>
                            <p className="mt-0.5 text-[11px] text-slate-500 truncate">
                              {prod?.name || t('sales.view.lblMultiItemProduct')} · {formatQty(so.qtyOrdered)}{' '}
                              {prod?.uom || 'Unit'}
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

            {viewMode === 'map' && (
              <div className="bg-white border border-slate-200 rounded p-4 space-y-3">
                <div className="text-xs font-semibold text-slate-800">
                  {t('sales.view.mapTitle')}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {filteredOrders.map((so) => {
                    const client = partnerMap.get(so.clientId);
                    return (
                      <button
                        type="button"
                        key={so.id}
                        onClick={() => openForm(so)}
                        className="text-left p-3 border border-slate-200 rounded hover:border-[#2E7D32] transition-colors flex items-start justify-between gap-2"
                      >
                        <div>
                          <div className="text-xs font-semibold text-slate-900">
                            {client?.name}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {client?.city || 'Indonesia'} · {so.orderNumber}
                          </div>
                        </div>
                        <span className="font-mono text-xs font-semibold text-[#2E7D32]">
                          {formatIDR(so.totalAmount)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {viewMode === 'calendar' && (
              <div className="bg-white border border-slate-200 rounded overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 text-xs font-semibold text-slate-800">
                  {t('sales.view.calTitle')}
                </div>
                <div className="divide-y divide-slate-100 text-xs">
                  {filteredOrders.map((so) => (
                    <button
                      type="button"
                      key={so.id}
                      onClick={() => openForm(so)}
                      className="w-full px-4 py-2.5 hover:bg-slate-50 flex items-center justify-between text-left"
                    >
                      <div className="flex items-center gap-3">
                        <span className="font-mono font-semibold text-[#017E84]">
                          {so.commitmentDate || so.orderDate}
                        </span>
                        <span className="font-semibold text-slate-900">
                          {so.orderNumber}
                        </span>
                        <span className="text-slate-600">
                          {partnerMap.get(so.clientId)?.name}
                        </span>
                      </div>
                      <span className="font-mono font-semibold text-slate-800">
                        {formatIDR(so.totalAmount)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {viewMode === 'pivot' && (
              <div className="bg-white border border-slate-200 rounded overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-700">
                      <th className="py-2.5 px-4">{t('sales.view.colCustomer')}</th>
                      <th className="py-2.5 px-4 text-right">{t('sales.view.pivotHeaderDraft')}</th>
                      <th className="py-2.5 px-4 text-right">{t('sales.view.pivotHeaderActive')}</th>
                      <th className="py-2.5 px-4 text-right">{t('sales.view.pivotHeaderTotalVal')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {isLoading ? (
                      <SkeletonTable bodyOnly rows={5} cols={4} />
                    ) : Array.from(
                      filteredOrders
                        .reduce((map, so) => {
                          const prev = map.get(so.clientId) || {
                            draft: 0,
                            active: 0,
                            total: 0,
                          };
                          if (so.state === 'draft') prev.draft += so.totalAmount;
                          else if (so.state !== 'cancelled') prev.active += so.totalAmount;
                          prev.total += so.totalAmount;
                          map.set(so.clientId, prev);
                          return map;
                        }, new Map<number, { draft: number; active: number; total: number }>())
                        .entries()
                    ).map(([cid, stats]) => (
                      <tr key={cid}>
                        <td className="py-2.5 px-4 font-medium text-slate-900">
                          {partnerMap.get(cid)?.name}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                          {formatIDR(stats.draft)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                          {formatIDR(stats.active)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">
                          {formatIDR(stats.total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {viewMode === 'chart' && (
              <div className="bg-white border border-slate-200 rounded p-5 space-y-3">
                <div className="text-xs font-semibold text-slate-800">
                  {t('sales.view.chartTitle')}
                </div>
                <div className="space-y-2.5">
                  {filteredOrders.map((so) => {
                    const maxVal = Math.max(
                      1,
                      ...filteredOrders.map((x) => x.totalAmount)
                    );
                    const pct = Math.max(4, Math.round((so.totalAmount / maxVal) * 100));
                    return (
                      <div key={so.id} className="space-y-1 text-xs">
                        <div className="flex justify-between">
                          <span className="font-mono font-medium text-slate-800">
                            {so.orderNumber} — {partnerMap.get(so.clientId)?.name}
                          </span>
                          <span className="font-mono font-semibold text-slate-900">
                            {formatIDR(so.totalAmount)}
                          </span>
                        </div>
                        <div className="h-2.5 bg-slate-100 rounded overflow-hidden">
                          <div
                            className="h-full rounded"
                            style={{ width: `${pct}%`, backgroundColor: accentColor }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {viewMode === 'activity' && (
              <div className="bg-white border border-slate-200 rounded overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 text-xs font-semibold text-slate-800">
                  {t('sales.view.activityListTitle')}
                </div>
                <div className="divide-y divide-slate-100 text-xs">
                  {filteredOrders.map((so) => (
                    <div
                      key={so.id}
                      onClick={() => openForm(so)}
                      className="px-4 py-2.5 hover:bg-slate-50 flex items-center justify-between cursor-pointer"
                    >
                      <div>
                        <span className="font-mono font-semibold text-[#017E84]">
                          {so.orderNumber}
                        </span>
                        <span className="ml-2 text-slate-700">
                          {partnerMap.get(so.clientId)?.name}
                        </span>
                      </div>
                      <span className="text-slate-500">
                        {activityNotes[so.id] || t('sales.view.activityNone')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {viewMode === 'form' && (isCreatingNew || selectedSo) && (
              <OdooSalesFormSheet
                data={data}
                selectedSo={isCreatingNew ? null : selectedSo}
                isNew={isCreatingNew}
                busyId={busyId}
                saveSignal={saveSignal}
                onSaveNewSo={async (payload, confirmAfter) => {
                  const newId = await onCreateSo(payload, confirmAfter);
                  if (newId) {
                    setIsCreatingNew(false);
                    setSelectedSoId(newId);
                  }
                  return newId;
                }}
                onUpdateDraftSo={onUpdateDraftSo}
                onConfirmSo={onConfirmSo}
                onCancelSo={onCancelSo}
                onDeliverSo={onDeliverSo}
                onUnlockSo={onUnlockSo}
                onLockSo={onLockSo}
                onCreateInvoiceForSo={async (soId) => {
                  await onCreateInvoiceForSo([soId]);
                }}
                onCreateMaklonPoFromSo={onCreateMaklonPoFromSo}
                onCreateMoFromSo={onCreateMoFromSo}
                onOpenPurchaseOrder={onOpenPurchaseOrder}
                onCreateTradingSalesInvoiceDraft={onCreateTradingSalesInvoiceDraft}
                onCreateShiServiceInvoiceDraft={onCreateShiServiceInvoiceDraft}
                onOpenNewPartner={onOpenNewPartner}
                onJumpToMo={onJumpToMo}
                onOpenDelivery={onOpenDelivery}
                onJumpToApp={onJumpToApp}
              />
            )}
          </>
        )}

        {subMenu === 'products' && (
          <div className="space-y-4">
            {Array.from(
              finishedProducts
                .reduce((map, p) => {
                  const owner = p.ownerPartnerId ? partnerMap.get(p.ownerPartnerId) : null;
                  const key =
                    subGroupBy === 'owner'
                      ? owner?.name || t('sales.sub.generalProduct')
                      : subGroupBy === 'uom'
                        ? p.uom
                        : '';
                  const list = map.get(key) || [];
                  list.push(p);
                  map.set(key, list);
                  return map;
                }, new Map<string, typeof finishedProducts>())
                .entries()
            ).map(([grpLabel, rows]) => (
              <div key={grpLabel || 'all'} className="space-y-2.5">
                {subGroupBy && (
                  <div className="px-3 py-1.5 bg-slate-100 border border-slate-200 rounded text-xs font-semibold text-slate-800">
                    {grpLabel} ({rows.length})
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {rows.map((p) => {
                    const owner = p.ownerPartnerId ? partnerMap.get(p.ownerPartnerId) : null;
                    return (
                      <button
                        type="button"
                        key={p.id}
                        onClick={() => {
                          setSelectedProductId(p.id);
                          setProductFormMode('edit');
                        }}
                        className="text-left bg-white border border-slate-200 hover:border-[#2E7D32] rounded p-4 flex flex-col justify-between transition-colors"
                      >
                        <div>
                          <div className="text-[11px] font-mono text-slate-400">{p.sku}</div>
                          <h3 className="mt-1 text-sm font-semibold text-slate-900">{p.name}</h3>
                          <p className="mt-1 text-xs text-slate-500">
                            {t('sales.view.prodClientLabel', { name: owner?.name || t('common.general') })}
                          </p>
                        </div>
                        <div className="mt-4 pt-2 border-t border-slate-100 flex items-center justify-between text-xs w-full">
                          <span className="text-slate-500">{t('sales.view.prodSalePriceLabel')}</span>
                          <span className="font-mono tabular-nums font-semibold text-[#2E7D32]">
                            {formatIDR(p.salePrice)} / {p.uom}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        {subMenu === 'customers' && (
          <div className="space-y-4">
            {Array.from(
              customers
                .reduce((map, c) => {
                  const key =
                    subGroupBy === 'city'
                      ? c.city || t('sales.view.lblNoCity')
                      : subGroupBy === 'bpom'
                        ? c.bpomRegPrefix
                          ? t('sales.view.fltHasBpom')
                          : t('sales.view.lblBpomMissing')
                        : '';
                  const list = map.get(key) || [];
                  list.push(c);
                  map.set(key, list);
                  return map;
                }, new Map<string, typeof customers>())
                .entries()
            ).map(([grpLabel, rows]) => (
              <div key={grpLabel || 'all'} className="space-y-2.5">
                {subGroupBy && (
                  <div className="px-3 py-1.5 bg-slate-100 border border-slate-200 rounded text-xs font-semibold text-slate-800">
                    {grpLabel} ({rows.length})
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {rows.map((c) => (
                    <div key={c.id} className="bg-white border border-slate-200 rounded p-4">
                      <h3 className="text-sm font-semibold text-slate-900">{c.name}</h3>
                      <p className="text-xs text-slate-500 mt-1">
                        {c.city || '-'} {c.bpomRegPrefix ? `· BPOM ${c.bpomRegPrefix}` : ''}
                      </p>
                      <p className="text-xs text-slate-600 mt-2">
                        {c.phone || '-'} · {c.email || '-'}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {isReportMenu && (() => {
          const activeSales = data.salesOrders.filter((s) => s.state !== 'cancelled');
          const nonCancelledInvoices = data.invoices.filter(
            (i) => i.moveType === 'out_invoice' && i.state !== 'cancelled'
          );
          const companyLabel =
            data.activeCompany?.shortName ||
            data.activeCompany?.code ||
            data.user?.companyName ||
            'ERP';
          const isTradingCo = data.activeCompany?.companyRole === 'trading';
          const activeTotalRevenue = activeSales.reduce((s, o) => s + Number(o.totalAmount || 0), 0);

          const customerGroups = Array.from(
            activeSales
              .reduce((acc, so) => {
                const partner = partnerMap.get(so.clientId);
                const key = so.clientId;
                const row = acc.get(key) ?? {
                  partnerId: key,
                  name: partner?.name || t('sales.view.rptPartnerFallback', { id: key }),
                  city: partner?.city || '-',
                  orderCount: 0,
                  qtyOrdered: 0,
                  qtyDelivered: 0,
                  totalAmount: 0,
                  invoicedAmount: 0,
                };
                row.orderCount += 1;
                row.qtyOrdered += Number(so.qtyOrdered || 0);
                row.qtyDelivered += getSoDeliveredQty(so);
                row.totalAmount += Number(so.totalAmount || 0);
                row.invoicedAmount += nonCancelledInvoices
                  .filter((inv) => inv.salesOrderId === so.id)
                  .reduce((sum, inv) => sum + Number(inv.amount || 0), 0);
                acc.set(key, row);
                return acc;
              }, new Map<number, {
                partnerId: number;
                name: string;
                city: string;
                orderCount: number;
                qtyOrdered: number;
                qtyDelivered: number;
                totalAmount: number;
                invoicedAmount: number;
              }>())
              .values()
          ).sort((a, b) => b.totalAmount - a.totalAmount);

          const productGroupsMap = new Map<
            number,
            {
              productId: number;
              sku: string;
              name: string;
              uom: string;
              orderIds: Set<number>;
              qtyOrdered: number;
              qtyDelivered: number;
              totalAmount: number;
            }
          >();
          for (const so of activeSales) {
            const lines = (data.salesOrderLines || []).filter(
              (l) => l.salesOrderId === so.id && l.lineType === 'product' && l.productId
            );
            if (lines.length > 0) {
              for (const line of lines) {
                const pid = Number(line.productId);
                const prod = productMap.get(pid);
                const row = productGroupsMap.get(pid) ?? {
                  productId: pid,
                  sku: prod?.sku || '-',
                  name: prod?.name || line.description || t('sales.view.rptProductFallback', { id: pid }),
                  uom: line.uom || prod?.uom || 'Unit',
                  orderIds: new Set<number>(),
                  qtyOrdered: 0,
                  qtyDelivered: 0,
                  totalAmount: 0,
                };
                row.orderIds.add(so.id);
                row.qtyOrdered += Number(line.qtyOrdered || 0);
                row.qtyDelivered += Number(line.qtyDelivered || 0);
                row.totalAmount += Number(line.subtotal || Number(line.qtyOrdered || 0) * Number(line.unitPrice || 0));
                productGroupsMap.set(pid, row);
              }
            } else if (so.productId) {
              const pid = so.productId;
              const prod = productMap.get(pid);
              const row = productGroupsMap.get(pid) ?? {
                productId: pid,
                sku: prod?.sku || '-',
                name: prod?.name || t('sales.view.rptProductFallback', { id: pid }),
                uom: prod?.uom || 'Unit',
                orderIds: new Set<number>(),
                qtyOrdered: 0,
                qtyDelivered: 0,
                totalAmount: 0,
              };
              row.orderIds.add(so.id);
              row.qtyOrdered += Number(so.qtyOrdered || 0);
              row.qtyDelivered += getSoDeliveredQty(so);
              row.totalAmount += Number(so.totalAmount || 0);
              productGroupsMap.set(pid, row);
            }
          }
          const productGroups = Array.from(productGroupsMap.values()).sort(
            (a, b) => b.totalAmount - a.totalAmount
          );

          const scopeLabel = (scope?: string | null) => {
            switch (scope) {
              case 'trading_customer':
                return t('sales.view.rptScopeTrading', { company: companyLabel });
              case 'maklon_jasa_only':
                return t('sales.view.rptScopeMaklonOnly');
              case 'maklon_internal':
                return t('sales.view.rptScopeIntercompany');
              case 'maklon_jasa_and_material':
              default:
                return isTradingCo
                  ? t('sales.view.rptScopeTradingDefault', { company: companyLabel })
                  : t('sales.view.rptScopeMaklonDefault', { company: companyLabel });
            }
          };
          const teamGroups = Array.from(
            activeSales
              .reduce((acc, so) => {
                const key = scopeLabel(so.soScope);
                const row = acc.get(key) ?? {
                  channel: key,
                  pic: data.user.displayName || data.user.email || t('sales.sub.salesPic'),
                  draftCount: 0,
                  confirmedCount: 0,
                  deliveredCount: 0,
                  totalAmount: 0,
                };
                if (so.state === 'draft') row.draftCount += 1;
                else row.confirmedCount += 1;
                if (getSoDeliveredQty(so) > 0) row.deliveredCount += 1;
                row.totalAmount += Number(so.totalAmount || 0);
                acc.set(key, row);
                return acc;
              }, new Map<string, {
                channel: string;
                pic: string;
                draftCount: number;
                confirmedCount: number;
                deliveredCount: number;
                totalAmount: number;
              }>())
              .values()
          ).sort((a, b) => b.totalAmount - a.totalAmount);

          const exportSalesReportCsv = () => {
            const esc = (v: unknown) => {
              const s = String(v ?? '');
              return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
            };
            let headers: string[] = [];
            let rows: Array<Array<string | number>> = [];
            if (subMenu === 'report_customer') {
              headers = [
                t('sales.view.colCustomer'),
                t('sales.view.cfCity'),
                t('sales.view.rptColOrderCount'),
                t('sales.view.rptColQtyOrdered'),
                t('sales.view.rptColQtyDelivered'),
                t('sales.view.rptColOrderVal'),
                t('sales.view.invInvoiced'),
              ];
              rows = customerGroups.map((r) => [
                r.name,
                r.city,
                r.orderCount,
                r.qtyOrdered,
                r.qtyDelivered,
                r.totalAmount,
                r.invoicedAmount,
              ]);
            } else if (subMenu === 'report_product') {
              headers = [
                'SKU',
                t('sales.form.colProduct'),
                t('sales.view.cfUom'),
                t('sales.view.rptColOrderCount'),
                t('sales.view.rptColQtyOrdered'),
                t('sales.view.rptColQtyDelivered'),
                t('sales.view.rptColSalesVal'),
              ];
              rows = productGroups.map((r) => [
                r.sku,
                r.name,
                r.uom,
                r.orderIds.size,
                r.qtyOrdered,
                r.qtyDelivered,
                r.totalAmount,
              ]);
            } else if (subMenu === 'report_salesperson') {
              headers = [
                t('sales.view.rptColTeamChannel'),
                t('sales.view.rptColPic'),
                t('sales.view.rptColDraft'),
                t('sales.view.rptColConfirmed'),
                t('sales.view.rptColDelivered'),
                t('sales.view.pivotHeaderTotalVal'),
              ];
              rows = teamGroups.map((r) => [
                r.channel,
                r.pic,
                r.draftCount,
                r.confirmedCount,
                r.deliveredCount,
                r.totalAmount,
              ]);
            } else {
              headers = [
                t('sales.view.expCsvNum'),
                t('common.date'),
                t('sales.view.colCustomer'),
                t('sales.form.colProduct'),
                t('sales.view.rptColQtyOrdered'),
                t('sales.view.rptColQtyDelivered'),
                t('common.status'),
                t('sales.view.rptColSalesVal'),
              ];
              rows = activeSales.map((so) => [
                so.orderNumber,
                so.orderDate,
                partnerMap.get(so.clientId)?.name || '-',
                so.productId ? productMap.get(so.productId)?.name || '-' : '-',
                Number(so.qtyOrdered || 0),
                getSoDeliveredQty(so),
                getStateLabel(SO_STATE_LABEL, so.state, language).label,
                Number(so.totalAmount || 0),
              ]);
            }
            const csv = [headers, ...rows].map((r) => r.map(esc).join(',')).join('\r\n');
            const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            const reportFileSlug =
              subMenu === 'report_customer'
                ? t('sales.view.rptFileCustomer')
                : subMenu === 'report_product'
                  ? t('sales.view.rptFileProduct')
                  : subMenu === 'report_salesperson'
                    ? t('sales.view.rptFileSalesperson')
                    : t('sales.view.rptFileSales');
            a.download = `${reportFileSlug}_${data.activeCompany?.code || 'ERP'}_${new Date().toISOString().slice(0, 10)}.csv`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            onNotify('ok', t('sales.view.toastReportExported'));
          };

          return (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-white border border-slate-200 rounded p-5">
                  <p className="text-xs text-slate-500">
                    {t('sales.view.rptTotalOrderVal', { company: companyLabel })}
                  </p>
                  <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
                    {formatIDR(activeTotalRevenue)}
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded p-5">
                  <p className="text-xs text-slate-500">
                    {isTradingCo ? t('sales.view.rptActiveTrading') : t('sales.view.rptActiveMaklon')}
                  </p>
                  <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-amber-700">
                    {
                      activeSales.filter((s) =>
                        ['locked', 'confirmed', 'in_production'].includes(s.state)
                      ).length
                    }
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded p-5">
                  <p className="text-xs text-slate-500">{t('sales.view.rptReadyOrDelivered')}</p>
                  <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-emerald-700">
                    {
                      activeSales.filter((s) =>
                        ['ready', 'delivered', 'delivered_unlocked', 'invoiced', 'invoiced_unlocked'].includes(
                          s.state
                        )
                      ).length
                    }
                  </p>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700">
                    {subMenu === 'report_customer'
                      ? t('sales.view.rptByCustomer', { company: companyLabel })
                      : subMenu === 'report_product'
                        ? t('sales.view.rptByProduct', { company: companyLabel })
                        : subMenu === 'report_salesperson'
                          ? t('sales.view.rptByTeam', { company: companyLabel })
                          : t('sales.view.rptOrderDetail', { company: companyLabel })}
                  </span>
                  <button
                    type="button"
                    onClick={exportSalesReportCsv}
                    className="px-3 py-1.5 text-[11px] font-medium border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 rounded inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" /> {t('common.exportCsv')}
                  </button>
                </div>

                {subMenu === 'report_customer' && (
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                        <th className="py-2 px-4">{t('sales.view.colCustomer')}</th>
                        <th className="py-2 px-4">{t('sales.view.cfCity')}</th>
                        <th className="py-2 px-4 text-right">{t('sales.view.csvColOrder')}</th>
                        <th className="py-2 px-4 text-right">{t('sales.view.rptColQtyOrdered')}</th>
                        <th className="py-2 px-4 text-right">{t('sales.view.rptColQtyDelivered')}</th>
                        <th className="py-2 px-4 text-right">{t('sales.view.rptColOrderVal')}</th>
                        <th className="py-2 px-4 text-right">{t('sales.view.rptColInvoiced')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {customerGroups.map((r) => (
                        <tr key={r.partnerId} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-4 font-medium text-slate-900">{r.name}</td>
                          <td className="py-2.5 px-4 text-slate-600">{r.city}</td>
                          <td className="py-2.5 px-4 text-right font-mono">{r.orderCount}</td>
                          <td className="py-2.5 px-4 text-right font-mono">{formatQty(r.qtyOrdered)}</td>
                          <td className="py-2.5 px-4 text-right font-mono">{formatQty(r.qtyDelivered)}</td>
                          <td className="py-2.5 px-4 text-right font-mono font-semibold text-slate-900">
                            {formatIDR(r.totalAmount)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono text-emerald-700">
                            {formatIDR(r.invoicedAmount)}
                          </td>
                        </tr>
                      ))}
                      {customerGroups.length === 0 && (
                        <tr>
                          <td colSpan={7} className="py-8 text-center text-slate-400">
                            {t('sales.view.rptEmptyCustomer', { company: companyLabel })}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                )}

                {subMenu === 'report_product' && (
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                        <th className="py-2 px-4">SKU</th>
                        <th className="py-2 px-4">{t('sales.form.colProduct')}</th>
                        <th className="py-2 px-4 text-right">{t('sales.view.csvColOrder')}</th>
                        <th className="py-2 px-4 text-right">{t('sales.view.rptColQtyOrdered')}</th>
                        <th className="py-2 px-4 text-right">{t('sales.view.rptColQtyDelivered')}</th>
                        <th className="py-2 px-4 text-right">{t('sales.view.rptColSalesVal')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {productGroups.map((r) => (
                        <tr key={r.productId} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-4 font-mono text-[#017E84]">{r.sku}</td>
                          <td className="py-2.5 px-4 font-medium text-slate-900">{r.name}</td>
                          <td className="py-2.5 px-4 text-right font-mono">{r.orderIds.size}</td>
                          <td className="py-2.5 px-4 text-right font-mono">
                            {formatQty(r.qtyOrdered)} {r.uom}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono">
                            {formatQty(r.qtyDelivered)} {r.uom}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono font-semibold text-slate-900">
                            {formatIDR(r.totalAmount)}
                          </td>
                        </tr>
                      ))}
                      {productGroups.length === 0 && (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-slate-400">
                            {t('sales.view.rptEmptyProduct', { company: companyLabel })}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                )}

                {subMenu === 'report_salesperson' && (
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                        <th className="py-2 px-4">{t('sales.view.rptColTeamChannel')}</th>
                        <th className="py-2 px-4">{t('sales.view.rptColPic')}</th>
                        <th className="py-2 px-4 text-right">{t('sales.view.rptColDraftShort')}</th>
                        <th className="py-2 px-4 text-right">{t('sales.view.rptColConfirmedShort')}</th>
                        <th className="py-2 px-4 text-right">{t('sales.view.rptColDeliveredShort')}</th>
                        <th className="py-2 px-4 text-right">{t('sales.view.pivotHeaderTotalVal')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {teamGroups.map((r) => (
                        <tr key={r.channel} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-4 font-medium text-slate-900">{r.channel}</td>
                          <td className="py-2.5 px-4 text-slate-600">{r.pic}</td>
                          <td className="py-2.5 px-4 text-right font-mono">{r.draftCount}</td>
                          <td className="py-2.5 px-4 text-right font-mono">{r.confirmedCount}</td>
                          <td className="py-2.5 px-4 text-right font-mono">{r.deliveredCount}</td>
                          <td className="py-2.5 px-4 text-right font-mono font-semibold text-slate-900">
                            {formatIDR(r.totalAmount)}
                          </td>
                        </tr>
                      ))}
                      {teamGroups.length === 0 && (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-slate-400">
                            {t('sales.view.rptEmptyTeam', { company: companyLabel })}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                )}

                {subMenu === 'report_sales' && (
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                        <th className="py-2 px-4">{t('sales.view.csvColOrder')}</th>
                        <th className="py-2 px-4">{t('common.date')}</th>
                        <th className="py-2 px-4">{t('sales.view.colCustomer')}</th>
                        <th className="py-2 px-4">{t('sales.form.colProduct')}</th>
                        <th className="py-2 px-4 text-right">{t('sales.view.rptColQty')}</th>
                        <th className="py-2 px-4 text-right">{t('sales.view.csvColDelivered')}</th>
                        <th className="py-2 px-4">{t('common.status')}</th>
                        <th className="py-2 px-4 text-right">{t('sales.view.rptColSalesVal')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {activeSales.map((so) => (
                        <tr key={so.id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-4 font-mono text-[#017E84]">
                            {so.orderNumber}
                          </td>
                          <td className="py-2.5 px-4 font-mono text-slate-500">{so.orderDate}</td>
                          <td className="py-2.5 px-4 font-medium text-slate-900">
                            {partnerMap.get(so.clientId)?.name || '-'}
                          </td>
                          <td className="py-2.5 px-4 text-slate-700">
                            {so.productId ? productMap.get(so.productId)?.name || '-' : '-'}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                            {formatQty(so.qtyOrdered)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                            {formatQty(getSoDeliveredQty(so))}
                          </td>
                          <td className="py-2.5 px-4 text-slate-600">
                            {getStateLabel(SO_STATE_LABEL, so.state, language).label}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">
                            {formatIDR(so.totalAmount)}
                          </td>
                        </tr>
                      ))}
                      {activeSales.length === 0 && (
                        <tr>
                          <td colSpan={8} className="py-8 text-center text-slate-400">
                            {t('sales.view.rptEmptyOrders', { company: companyLabel })}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          );
        })()}

        {(isSubViewMenu || isConfigMenu) && (
          <OdooSalesSubViews
            subMenu={subMenu}
            data={data}
            accentColor={accentColor}
            busyId={busyId}
            defaultDp={defaultDp}
            defaultLeadDays={defaultLeadDays}
            autoTriggerMto={autoTriggerMto}
            onChangeDefaultDp={setDefaultDp}
            onChangeDefaultLeadDays={setDefaultLeadDays}
            onChangeAutoTriggerMto={setAutoTriggerMto}
            onSaveSalesConfig={() =>
              onSaveSalesConfig({
                defaultDpPercent: defaultDp,
                defaultLeadDays,
                autoTriggerMto,
              })
            }
            onOpenProduct={(pid) => {
              setSelectedProductId(pid);
              setProductFormMode('edit');
            }}
            onOpenQuotationList={() => {
              setViewMode('list');
              onSelectSubMenu?.('quotations');
            }}
            onNotify={onNotify}
          />
        )}
      </>

      {/* Odoo Unified Ekspor Data Modal */}
      <OdooExportDialog<SalesOrder>
        isOpen={showExportModal}
        moduleKey="sales"
        moduleLabel={t('sales.view.expModuleLabel')}
        filePrefix={t('sales.view.expFilePrefix')}
        sheetName={t('sales.view.expSheetName')}
        fields={salesExportFields}
        builtinTemplates={salesBuiltinTemplates}
        legacyTemplateKeys={['shi_sales_export_templates_v1']}
        rows={filteredOrders}
        selectedRows={selectedOrderList}
        accentColor={accentColor}
        onClose={() => setShowExportModal(false)}
        onExported={(msg) => onNotify('ok', msg)}
      />

      {/* Delete Confirmation Modal */}
      {showDeleteModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
          onClick={() => setShowDeleteModal(false)}
        >
          <div
            className="bg-white rounded-md shadow-2xl border border-slate-200 w-full max-w-md p-5 space-y-4 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h3 className="text-sm font-semibold text-slate-900">{t('sales.view.delTitle')}</h3>
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-slate-600 leading-relaxed">
              {t('sales.view.delConfirmPre')}{' '}
              <span className="font-semibold text-slate-900">
                {t('sales.view.delConfirmCount', { n: selectedOrderList.length })}
              </span>{' '}
              {t('sales.view.delConfirmPost')}
            </p>
            {selectedOrderList.some(
              (o) => o.state !== 'draft' && o.state !== 'cancelled'
            ) && (
              <div className="p-2.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[11px]">
                {t('sales.view.delWarnConfirmed')}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                className="px-3.5 py-1.5 border border-slate-300 rounded text-slate-700 hover:bg-slate-50"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                disabled={busyId === 'bulk-del-so'}
                onClick={async () => {
                  const deletable = selectedOrderList
                    .filter((o) => o.state === 'draft' || o.state === 'cancelled')
                    .map((o) => o.id);
                  setShowDeleteModal(false);
                  if (deletable.length === 0) {
                    onNotify(
                      'err',
                      t('sales.view.toastConfirmBeforeDelete')
                    );
                    return;
                  }
                  await onDeleteSo(deletable);
                  soSelection.clear();
                }}
                className="px-4 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-semibold rounded inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-wait active:scale-95 transition-transform"
              >
                {busyId === 'bulk-del-so' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{busyId === 'bulk-del-so' ? t('sales.view.delDeleting') : t('sales.view.delConfirmBtn')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Send Email Modal */}
      {showEmailModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
          onClick={() => setShowEmailModal(false)}
        >
          <div
            className="bg-white rounded-md shadow-2xl border border-slate-200 w-full max-w-lg p-5 space-y-3.5 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <Mail className="w-4 h-4 text-[#017E84]" /> {t('sales.view.emailTitle')}
              </h3>
              <button
                type="button"
                onClick={() => setShowEmailModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <div className="text-[11px] font-semibold text-slate-600 mb-1">{t('sales.view.emailRecipients')}</div>
              <div className="flex flex-wrap gap-1.5">
                {selectedOrderList.map((o) => {
                  const partner = partnerMap.get(o.clientId);
                  return (
                    <span
                      key={o.id}
                      className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px]"
                    >
                      {partner?.name} {partner?.email ? `<${partner.email}>` : ''}
                    </span>
                  );
                })}
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                {t('sales.view.emailSubjectLabel')}
              </label>
              <input
                type="text"
                value={emailSubject}
                onChange={(e) => setEmailSubject(e.target.value)}
                className="w-full px-3 py-1.5 border border-slate-300 rounded focus:outline-none focus:border-[#017E84]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                {t('sales.view.emailBodyLabel')}
              </label>
              <textarea
                rows={5}
                value={emailBody}
                onChange={(e) => setEmailBody(e.target.value)}
                className="w-full px-3 py-1.5 border border-slate-300 rounded focus:outline-none focus:border-[#017E84]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowEmailModal(false)}
                className="px-3.5 py-1.5 border border-slate-300 rounded text-slate-700 hover:bg-slate-50"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setQuotationSentIds((prev) => {
                    const next = { ...prev };
                    selectedOrderList.forEach((o) => {
                      next[o.id] = true;
                    });
                    return next;
                  });
                  setShowEmailModal(false);
                  onNotify(
                    'ok',
                    t('sales.view.toastEmailSent', { n: selectedOrderList.length })
                  );
                  soSelection.clear();
                }}
                className="px-4 py-1.5 text-white font-semibold rounded"
                style={{ backgroundColor: accentColor }}
              >
                {t('sales.view.emailSendBtn')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Followers Modal */}
      {showFollowersModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
          onClick={() => setShowFollowersModal(false)}
        >
          <div
            className="bg-white rounded-md shadow-2xl border border-slate-200 w-full max-w-md p-5 space-y-4 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-[#017E84]" /> {t('sales.view.followersTitle')}
              </h3>
              <button
                type="button"
                onClick={() => setShowFollowersModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={followerInput}
                onChange={(e) => setFollowerInput(e.target.value)}
                placeholder={t('sales.view.followersPh')}
                className="flex-1 px-3 py-1.5 border border-slate-300 rounded focus:outline-none focus:border-[#017E84]"
              />
              <button
                type="button"
                onClick={() => {
                  const val = followerInput.trim();
                  if (!val) return;
                  setFollowersBySoId((prev) => {
                    const next = { ...prev };
                    selectedOrderList.forEach((o) => {
                      const curr = next[o.id] || [];
                      if (!curr.includes(val)) next[o.id] = [...curr, val];
                    });
                    return next;
                  });
                  setFollowerInput('');
                }}
                className="px-3 py-1.5 text-white font-semibold rounded"
                style={{ backgroundColor: accentColor }}
              >
                {t('sales.view.followersAddBtn')}
              </button>
            </div>
            <div className="border border-slate-200 rounded divide-y divide-slate-100 max-h-44 overflow-y-auto">
              {selectedOrderList.map((o) => {
                const list = followersBySoId[o.id] || [salespersonName];
                return (
                  <div key={o.id} className="p-2.5 space-y-1">
                    <div className="font-mono font-semibold text-slate-800">{o.orderNumber}</div>
                    <div className="flex flex-wrap gap-1">
                      {list.map((f) => (
                        <span
                          key={f}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px]"
                        >
                          {f}
                          <button
                            type="button"
                            onClick={() =>
                              setFollowersBySoId((prev) => ({
                                ...prev,
                                [o.id]: (prev[o.id] || [salespersonName]).filter((x) => x !== f),
                              }))
                            }
                            className="hover:text-rose-600"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowFollowersModal(false);
                  onNotify(
                    'ok',
                    t('sales.view.toastFollowersUpdated', { n: selectedOrderList.length })
                  );
                }}
                className="px-4 py-1.5 text-white font-semibold rounded"
                style={{ backgroundColor: accentColor }}
              >
                {t('sales.view.followersDoneBtn')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Printable Preview Modal */}
      {showPrintModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4"
          onClick={() => setShowPrintModal(false)}
        >
          <div
            className="bg-white rounded-md shadow-2xl border border-slate-200 w-full max-w-2xl p-6 space-y-4 text-xs max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {t('sales.view.printTitle')}
                </h3>
                <p className="text-slate-500 text-[11px]">
                  {data.activeCompany?.legalName ||
                    data.activeCompany?.shortName ||
                    data.user.companyName ||
                    t('sales.view.printCompanyFallback')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPrintModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <table className="w-full text-left border-collapse border border-slate-200">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-700">
                  <th className="py-2 px-3">{t('sales.view.colOrderNumber')}</th>
                  <th className="py-2 px-3">{t('common.date')}</th>
                  <th className="py-2 px-3">{t('sales.view.colCustomer')}</th>
                  <th className="py-2 px-3">{t('sales.form.colProduct')}</th>
                  <th className="py-2 px-3 text-right">{t('sales.view.rptColQty')}</th>
                  <th className="py-2 px-3 text-right">{t('common.total')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {selectedOrderList.map((o) => (
                  <tr key={o.id}>
                    <td className="py-2 px-3 font-mono font-semibold">{o.orderNumber}</td>
                    <td className="py-2 px-3">{formatShortDate(o.orderDate)}</td>
                    <td className="py-2 px-3">{partnerMap.get(o.clientId)?.name || '-'}</td>
                    <td className="py-2 px-3">{o.productId ? (productMap.get(o.productId)?.name || '-') : '-'}</td>
                    <td className="py-2 px-3 text-right font-mono">{formatQty(o.qtyOrdered)}</td>
                    <td className="py-2 px-3 text-right font-mono font-semibold">
                      {formatIDR(o.totalAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-slate-300 bg-slate-50 font-bold">
                  <td colSpan={5} className="py-2 px-3 text-right">
                    {t('sales.view.printGrandTotal')}
                  </td>
                  <td className="py-2 px-3 text-right font-mono">
                    {formatIDR(selectedOrderList.reduce((s, o) => s + o.totalAmount, 0))}
                  </td>
                </tr>
              </tfoot>
            </table>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowPrintModal(false)}
                className="px-3.5 py-1.5 border border-slate-300 rounded text-slate-700 hover:bg-slate-50"
              >
                {t('common.close')}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-1.5 text-white font-semibold rounded inline-flex items-center gap-1.5"
                style={{ backgroundColor: accentColor }}
              >
                <Printer className="w-3.5 h-3.5" /> {t('sales.view.printBtn')}
              </button>
            </div>
          </div>
        </div>
      )}
    </OdooListPage>
  );
}

function FragmentGroup({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
