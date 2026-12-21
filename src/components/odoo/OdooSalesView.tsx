import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BarChart2,
  Building2,
  Calendar,
  Check,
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
  Mail,
  MapPin,
  MoreVertical,
  Plus,
  Printer,
  Search,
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
import { formatDate, formatIDR, formatQty, getStateLabel, SO_STATE_LABEL } from '../../lib/format';
import { useI18n } from '../../lib/i18n';
import { OdooAppKey } from './OdooAppSwitcher';
import { OdooSalesFormSheet, SalesOrderPayload } from './OdooSalesFormSheet';
import { OdooProductFormSheet, ProductFormPayload } from './OdooProductFormSheet';
import { OdooExportDialog, ExportDialogField, ExportDialogTemplate } from './OdooExportDialog';
import { OdooSelectionBar, SELECTED_ROW_CLASS, SELECTED_STICKY_CELL_CLASS } from './OdooSelectionBar';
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
  label: string;
  defaultVisible: boolean;
  alignRight?: boolean;
  isCustom?: boolean;
}

const DEFAULT_SALES_COLUMNS: SalesColumnDef[] = [
  { key: 'orderDate', label: 'Tanggal Order', defaultVisible: true },
  { key: 'shippingDate', label: 'Tanggal Pengiriman', defaultVisible: false },
  { key: 'commitmentDate', label: 'Janji Pengiriman', defaultVisible: true },
  { key: 'salesperson', label: 'Penjual', defaultVisible: false },
  { key: 'salesTeam', label: 'Tim Penjualan', defaultVisible: false },
  {
    key: 'untaxedAmount',
    label: 'Jumlah Sebelum Pajak',
    defaultVisible: false,
    alignRight: true,
  },
  { key: 'taxAmount', label: 'Pajak', defaultVisible: false, alignRight: true },
  { key: 'total', label: 'Total', defaultVisible: true, alignRight: true },
  { key: 'tags', label: 'Label', defaultVisible: false },
  { key: 'status', label: 'Status', defaultVisible: true },
  { key: 'invoiceStatus', label: 'Status Faktur', defaultVisible: true },
  { key: 'activity', label: 'Aktivitas', defaultVisible: true },
  { key: 'clientRef', label: 'Referensi Pelanggan', defaultVisible: false },
  { key: 'expiryDate', label: 'Kedaluwarsa', defaultVisible: false },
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

const FILTER_LABELS: Record<SalesFilterKey, string> = {
  my_quotations: 'Penawaran Saya',
  quotations_only: 'Penawaran',
  sales_orders: 'Order Penjualan',
  not_cancelled: 'Tidak Dibatalkan',
  to_confirm: 'Untuk Dikonfirmasi',
  to_deliver: 'Untuk Dikirim',
  to_invoice: 'Siap Difakturkan',
  to_upsell: 'Untuk di-Upsell',
  created_today: 'Dibuat: Hari Ini',
  created_7d: 'Dibuat: 7 Hari Terakhir',
  created_month: 'Dibuat: Bulan Ini',
  created_year: 'Dibuat: Tahun Ini',
  expired: 'Kedaluwarsa',
};

type SalesGroupByKey =
  | ''
  | 'salesperson'
  | 'client'
  | 'orderDate_year'
  | 'orderDate_month'
  | 'orderDate_day'
  | 'paymentMethod'
  | 'status'
  | 'invoiceStatus'
  | 'product'
  | 'dpPercent'
  | `custom:${string}`;

const GROUP_LABELS: Record<string, string> = {
  salesperson: 'Penjual',
  client: 'Pelanggan',
  orderDate_year: 'Tanggal Order: Tahun',
  orderDate_month: 'Tanggal Order: Bulan',
  orderDate_day: 'Tanggal Order: Hari',
  paymentMethod: 'Metode Pembayaran',
  status: 'Status',
  invoiceStatus: 'Status Faktur',
  product: 'Produk Maklon',
  dpPercent: 'Termin DP',
};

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
  { key: 'draft', label: 'Quotation' },
  { key: 'locked', label: 'Locked / Produksi' },
  { key: 'delivered', label: 'DO Tervalidasi' },
  { key: 'invoiced', label: 'Sudah Difakturkan' },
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
  const { language } = useI18n();
  const accentColor = data.appSettings?.accentColor || '#2E7D32';
  const salespersonName =
    data.user.displayName || data.user.email.split('@')[0] || 'Sales Maklon';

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
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [page, setPage] = useState(0);

  // KPI Date Period Selector
  const [kpiRange, setKpiRange] = useState<'7d' | '30d' | 'month' | 'all'>('7d');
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
        label: 'Pemfakturan Ditutup',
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
        label: 'Sudah Difakturkan',
        pillClass: 'bg-emerald-100 text-emerald-800',
      };
    }
    if (so.invoiceStatus === 'partial' || (invoicedQty > 0 && invoicedQty < orderedQty - 0.001)) {
      return {
        key: 'partial',
        label: deliveredQty > invoicedQty + 0.001 ? 'Siap Difakturkan (Sebagian)' : 'Difakturkan Sebagian',
        pillClass: 'bg-teal-100 text-teal-800',
      };
    }
    if (deliveredQty <= 0 && invs.length === 0) {
      return {
        key: 'not_invoiced',
        label: 'Belum Selesai',
        pillClass: 'bg-slate-200/80 text-slate-700',
      };
    }
    if (
      so.invoiceStatus === 'to_invoice' ||
      (deliveredQty > 0 && (invoicedQty <= 0.001 || billed < billableAmount))
    ) {
      return {
        key: 'to_invoice',
        label: invs.some((i) => i.state === 'draft') ? 'Draft Faktur · Siap Post' : 'Siap Difakturkan',
        pillClass: 'bg-cyan-100 text-cyan-800',
      };
    }
    if (postedInvs.length > 0 && billed >= billableAmount) {
      return {
        key: 'invoiced',
        label: 'Sudah Difakturkan',
        pillClass: 'bg-emerald-100 text-emerald-800',
      };
    }
    return {
      key: 'not_invoiced',
      label: 'Belum Selesai',
      pillClass: 'bg-slate-200/80 text-slate-700',
    };
  };

  const getStatusBadge = (so: SalesOrder) => {
    if (so.state === 'draft') {
      if (quotationSentIds[so.id]) {
        return { label: 'Quotation Sent', pillClass: 'bg-indigo-100 border border-indigo-200/70 text-indigo-800 dark:bg-indigo-500/20 dark:border-indigo-500/35 dark:text-indigo-300' };
      }
      return { label: 'Quotation', pillClass: 'bg-sky-100 border border-sky-200/70 text-sky-800 dark:bg-sky-500/20 dark:border-sky-500/35 dark:text-sky-300' };
    }
    if (so.state === 'locked') {
      if (so.deliveryStatus === 'partial') {
        return { label: 'Locked · Terkirim Sebagian', pillClass: 'bg-amber-100 border border-amber-200/70 text-amber-800 dark:bg-amber-500/20 dark:border-amber-500/35 dark:text-amber-300' };
      }
      return { label: 'Locked', pillClass: 'bg-[#E9F5EC] border border-emerald-200/70 text-[#2E7D32] dark:bg-emerald-500/20 dark:border-emerald-500/35 dark:text-emerald-300' };
    }
    if (so.state === 'confirmed' || so.state === 'in_production') {
      if (so.deliveryStatus === 'partial') {
        return { label: 'Sales Order · Terkirim Sebagian', pillClass: 'bg-amber-100 border border-amber-200/70 text-amber-800 dark:bg-amber-500/20 dark:border-amber-500/35 dark:text-amber-300' };
      }
      return { label: 'Sales Order', pillClass: 'bg-emerald-50 border border-emerald-200/70 text-emerald-700 dark:bg-emerald-500/20 dark:border-emerald-500/35 dark:text-emerald-300' };
    }
    if (so.state === 'ready') {
      return { label: 'Siap Kirim', pillClass: 'bg-teal-100 border border-teal-200/70 text-teal-800 dark:bg-teal-500/20 dark:border-teal-500/35 dark:text-teal-300' };
    }
    if (so.state === 'delivered' || so.state === 'delivered_unlocked') {
      const lockedFlag = so.isLocked ?? so.state === 'delivered';
      return {
        label: lockedFlag ? 'Locked · DO Tervalidasi' : 'DO Tervalidasi',
        pillClass: 'bg-emerald-100 border border-emerald-200/70 text-emerald-800 dark:bg-emerald-500/20 dark:border-emerald-400/35 dark:text-emerald-200',
      };
    }
    if (so.state === 'invoiced' || so.state === 'invoiced_unlocked') {
      const lockedFlag = so.isLocked ?? so.state === 'invoiced';
      return {
        label: lockedFlag ? 'Locked · Difakturkan' : 'Sudah Difakturkan',
        pillClass: 'bg-teal-100 border border-teal-200/70 text-teal-900 dark:bg-teal-500/20 dark:border-teal-400/35 dark:text-teal-200',
      };
    }
    if (so.state === 'cancelled') {
      return { label: 'Dibatalkan', pillClass: 'bg-rose-100 border border-rose-200/70 text-rose-700 dark:bg-rose-500/20 dark:border-rose-500/35 dark:text-rose-300' };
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
    todayIso,
    sevenDaysAgoIso,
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

  // Grouped rows for table
  const groupedOrders = useMemo(() => {
    if (!groupBy) return [{ groupLabel: '', rows: pagedOrders }];
    const map = new Map<string, SalesOrder[]>();
    pagedOrders.forEach((so) => {
      const clientName = partnerMap.get(so.clientId)?.name || 'Tanpa Pelanggan';
      const prodName = so.productId
        ? productMap.get(so.productId)?.name || 'Produk Herbal'
        : 'Produk Multi-Item';
      let label = 'Lainnya';
      if (groupBy === 'salesperson') label = salespersonName;
      else if (groupBy === 'client') label = clientName;
      else if (groupBy === 'orderDate_year') label = so.orderDate.slice(0, 4);
      else if (groupBy === 'orderDate_month') label = so.orderDate.slice(0, 7);
      else if (groupBy === 'orderDate_day') label = so.orderDate;
      else if (groupBy === 'paymentMethod') {
        label = so.dpPercent > 0 ? `DP ${so.dpPercent}% + Pelunasan` : 'Langsung';
      } else if (groupBy === 'status') label = getStatusBadge(so).label;
      else if (groupBy === 'invoiceStatus') label = getInvoiceStatus(so).label;
      else if (groupBy === 'product') label = prodName;
      else if (groupBy === 'dpPercent') label = `DP ${so.dpPercent}%`;
      else if (groupBy.startsWith('custom:')) {
        const fname = groupBy.replace('custom:', '');
        label = customValues[so.id]?.[fname] || '(Kosong)';
      }
      const list = map.get(label) || [];
      list.push(so);
      map.set(label, list);
    });
    return Array.from(map.entries()).map(([groupLabel, rows]) => ({ groupLabel, rows }));
  }, [pagedOrders, groupBy, partnerMap, productMap, salespersonName, customValues]);

  const filteredTotalSum = useMemo(
    () => filteredOrders.reduce((acc, s) => acc + s.totalAmount, 0),
    [filteredOrders]
  );

  const allColumnDefs: SalesColumnDef[] = useMemo(() => {
    const extras: SalesColumnDef[] = customFields.map((name) => ({
      key: `custom:${name}` as SalesColumnKey,
      label: name,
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
    const getSoInvs = (so: SalesOrder) =>
      data.invoices.filter((i) => i.salesOrderId === so.id && i.moveType === 'out_invoice');
    const getInvStatus = (so: SalesOrder) => {
      const invs = getSoInvs(so);
      if (invs.length === 0) return 'Belum Selesai';
      const allPaid = invs.every((i) => i.state === 'paid');
      const billed = invs.reduce((s, i) => s + i.amount, 0);
      if (allPaid && billed >= so.totalAmount) return 'Sudah Difakturkan';
      if (so.state === 'ready' || so.state === 'delivered' || so.state === 'delivered_unlocked') {
        return 'Siap Difakturkan';
      }
      return 'DP Ditagih';
    };
    return [
      { id: 'name', label: 'Referensi Order', group: 'Order', defaultSelected: true, getter: (so) => so.orderNumber },
      { id: 'date_order', label: 'Tanggal Order', group: 'Order', defaultSelected: true, getter: (so) => so.orderDate },
      { id: 'commitment_date', label: 'Janji Pengiriman', group: 'Order', defaultSelected: true, getter: (so) => so.commitmentDate || '' },
      { id: 'partner_id', label: 'Pelanggan', group: 'Pelanggan', defaultSelected: true, getter: (so) => partnerMap.get(so.clientId)?.name || '-' },
      { id: 'amount_total', label: 'Total', group: 'Keuangan', defaultSelected: true, getter: (so) => Number(so.totalAmount || 0) },
      { id: 'state', label: 'Status', group: 'Order', defaultSelected: true, getter: (so) => SO_STATE_LABEL[so.state]?.label || so.state },
      { id: 'invoice_status', label: 'Status Faktur', group: 'Faktur', defaultSelected: true, getter: (so) => getInvStatus(so) },
      { id: 'activity_ids', label: 'Aktivitas', group: 'Aktivitas', defaultSelected: true, getter: (so) => activityNotes[so.id] || '' },
      { id: 'id', label: 'ID', group: 'Order', getter: (so) => so.id },
      { id: 'external_id', label: 'ID Eksternal', group: 'Order', getter: (so) => `shi.sale_order_${so.id}` },
      { id: 'note', label: 'Catatan Order', group: 'Order', getter: (so) => so.notes || '' },
      { id: 'origin', label: 'Dokumen Sumber', group: 'Order', getter: (so) => (so.bomId ? bomMap.get(so.bomId)?.code || '' : '') },
      { id: 'locked', label: 'Dikunci', group: 'Order', getter: (so) => (so.isLocked || ['locked', 'delivered', 'invoiced'].includes(so.state) ? 'Ya' : 'Tidak') },
      { id: 'partner_id/name', label: 'Nama Pelanggan', group: 'Pelanggan', getter: (so) => partnerMap.get(so.clientId)?.name || '-' },
      { id: 'partner_id/email', label: 'Email Pelanggan', group: 'Pelanggan', getter: (so) => partnerMap.get(so.clientId)?.email || '' },
      { id: 'partner_id/phone', label: 'Telepon Pelanggan', group: 'Pelanggan', getter: (so) => partnerMap.get(so.clientId)?.phone || '' },
      { id: 'partner_id/city', label: 'Kota', group: 'Pelanggan', getter: (so) => partnerMap.get(so.clientId)?.city || '' },
      { id: 'partner_id/bpom', label: 'Prefix BPOM', group: 'Pelanggan', getter: (so) => partnerMap.get(so.clientId)?.bpomRegPrefix || '' },
      { id: 'order_line/product', label: 'Produk', group: 'Detail Order', getter: (so) => (so.productId ? productMap.get(so.productId)?.name || '' : '') },
      { id: 'order_line/sku', label: 'Referensi Internal (SKU)', group: 'Detail Order', getter: (so) => (so.productId ? productMap.get(so.productId)?.sku || '' : '') },
      { id: 'order_line/qty', label: 'Kuantitas Order', group: 'Detail Order', getter: (so) => Number(so.qtyOrdered || 0) },
      { id: 'order_line/uom', label: 'Satuan (UoM)', group: 'Detail Order', getter: (so) => (so.productId ? productMap.get(so.productId)?.uom || 'Unit' : 'Unit') },
      { id: 'order_line/price_unit', label: 'Harga Satuan', group: 'Detail Order', getter: (so) => Number(so.unitPrice || 0) },
      { id: 'order_line/bom', label: 'Formula BoM', group: 'Detail Order', getter: (so) => (so.bomId ? bomMap.get(so.bomId)?.code || '' : '') },
      { id: 'order_line/subtotal', label: 'Subtotal', group: 'Detail Order', getter: (so) => Number(so.totalAmount || 0) },
      { id: 'amount_untaxed', label: 'Jumlah Sebelum Pajak', group: 'Keuangan', getter: (so) => Number(so.totalAmount || 0) },
      { id: 'amount_tax', label: 'Pajak', group: 'Keuangan', getter: () => 0 },
      { id: 'payment_term_id', label: 'Syarat Pembayaran', group: 'Faktur', getter: (so) => `DP ${so.dpPercent}%` },
      { id: 'payment_term_id/dp', label: 'Persentase DP (%)', group: 'Faktur', getter: (so) => `${so.dpPercent}%` },
      { id: 'payment_term_id/dp_paid', label: 'Status DP Lunas', group: 'Faktur', getter: (so) => (so.dpPaid ? 'Lunas' : 'Belum') },
      { id: 'invoice_count', label: 'Jumlah Faktur', group: 'Faktur', getter: (so) => getSoInvs(so).length },
      { id: 'invoice_ids/number', label: 'Nomor Faktur', group: 'Faktur', getter: (so) => getSoInvs(so).map((i) => i.invoiceNumber).join(', ') },
      { id: 'invoice_ids/amount', label: 'Total Tagihan', group: 'Faktur', getter: (so) => getSoInvs(so).reduce((s, i) => s + i.amount, 0) },
      { id: 'invoice_ids/state', label: 'Status Pembayaran', group: 'Faktur', getter: (so) => getSoInvs(so).map((i) => i.state).join(', ') },
      { id: 'user_id/name', label: 'Nama Salesperson', group: 'Tim & Gudang', getter: () => salesperson },
      { id: 'user_id/email', label: 'Email Salesperson', group: 'Tim & Gudang', getter: () => data.user.email },
      { id: 'team_id', label: 'Tim Penjualan', group: 'Tim & Gudang', getter: () => (data.activeCompany?.companyRole === 'trading' ? `Tim Penjualan ${coLabel}` : `Tim Maklon & OEM ${coLabel}`) },
      { id: 'warehouse_id/name', label: 'Nama Gudang', group: 'Tim & Gudang', getter: () => (primaryWh ? `${primaryWh.name} (${primaryWh.code})` : `Gudang ${coLabel}`) },
      { id: 'warehouse_id/location', label: 'Lokasi Gudang', group: 'Tim & Gudang', getter: () => primaryWh?.address || data.activeCompany?.address || data.appSettings?.companyAddress || '-' },
      { id: 'pricelist_id/name', label: 'Nama Daftar Harga', group: 'Keuangan', getter: () => (data.activeCompany?.companyRole === 'trading' ? `Daftar Harga Penjualan ${coLabel} (IDR)` : `Daftar Harga Maklon ${coLabel} (IDR)`) },
      { id: 'pricelist_id/currency', label: 'Mata Uang', group: 'Keuangan', getter: () => 'IDR' },
    ];
  }, [data.user, data.activeCompany, data.warehouses, data.appSettings, data.invoices, data.boms, partnerMap, productMap, activityNotes]);

  const salesBuiltinTemplates = useMemo<ExportDialogTemplate[]>(
    () => [
      {
        id: 'tpl-maklon-detail',
        name: 'Detail Maklon & Formula BoM',
        fieldIds: ['name', 'partner_id/name', 'partner_id/bpom', 'order_line/product', 'order_line/bom', 'order_line/qty', 'order_line/price_unit', 'amount_total', 'state'],
      },
      {
        id: 'tpl-invoice-audit',
        name: 'Audit Penagihan & DP',
        fieldIds: ['name', 'partner_id', 'date_order', 'payment_term_id/dp', 'payment_term_id/dp_paid', 'invoice_count', 'invoice_ids/number', 'invoice_status', 'amount_total'],
      },
    ],
    []
  );

  const exportQuickSpreadsheetCsv = () => {
    if (selectedOrderList.length === 0) return;
    const headers = ['Nomor', 'Tanggal Order', 'Pelanggan', 'Produk', 'Qty', 'Total', 'Status'];
    const rows = selectedOrderList.map((so) => [
      so.orderNumber,
      so.orderDate,
      partnerMap.get(so.clientId)?.name || '-',
      (so.productId ? productMap.get(so.productId)?.name : null) || 'Multi-Produk',
      so.qtyOrdered,
      so.totalAmount,
      getStatusBadge(so).label,
    ]);
    const blob = buildCsvBlob(headers, rows);
    triggerBlobDownload(blob, `spreadsheet_sales_${new Date().toISOString().slice(0, 10)}.csv`);
    onNotify('ok', `${selectedOrderList.length} baris order dimasukkan ke spreadsheet CSV.`);
  };

  const subTitleMap: Record<SalesSubMenu, string> = {
    quotations: 'Penawaran',
    orders: 'Order',
    sales_teams: 'Tim Penjualan',
    customers: 'Pelanggan',
    to_invoice_orders: 'Order untuk Difakturkan',
    to_upsell_orders: 'Order untuk di-Upsell',
    products: 'Produk',
    product_variants: 'Varian Produk',
    pricelists: 'Daftar Harga',
    loyalty: 'Program Diskon & Loyalitas',
    report_sales: 'Analisis Penjualan',
    report_salesperson: 'Laporan per Salesperson',
    report_product: 'Laporan per Produk',
    report_customer: 'Laporan per Pelanggan',
    config_settings: 'Pengaturan Sales',
    config_team: 'Tim Penjualan',
    config_tags: 'Tag',
    config_template: 'Template Penawaran',
    config_categories: 'Kategori Produk',
    config_attributes: 'Atribut',
    config_uom: 'Satuan Ukuran',
    config_payment: 'Termin Pembayaran',
    config_activity_types: 'Tipe Aktivitas',
    config_shipping: 'Metode Pengiriman',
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
    const rowPad =
      data.appSettings?.uiDensity === 'comfortable' ? 'py-3 px-3.5' : 'py-2 px-3.5';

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
            Penjualan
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
              Maklon Herbal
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
              title={activityNotes[so.id] || 'Jadwalkan Aktivitas'}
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
                  Aktivitas — {so.orderNumber}
                </div>
                <input
                  type="text"
                  value={activityInput}
                  onChange={(e) => setActivityInput(e.target.value)}
                  placeholder="Misal: Follow up approval PO..."
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs focus:outline-none focus:border-[#2E7D32]"
                />
                <div className="mt-2 flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setActivitySoId(null)}
                    className="px-2 py-1 text-[11px] border border-slate-300 rounded text-slate-600"
                  >
                    Tutup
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
                    Jadwalkan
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
                placeholder="Isi..."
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
      ? '7 hari terakhir'
      : kpiRange === '30d'
        ? '30 hari terakhir'
        : kpiRange === 'month'
          ? 'Bulan ini'
          : 'Semua waktu';

  return (
    <div className="min-h-[calc(100vh-48px)] bg-transparent flex flex-col relative z-10">
      {/* Odoo Sales Control Panel */}
      <div className="erp-sticky-controlbar border-b border-[#2E7D32]/15 dark:border-slate-700 px-4 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-3">
        {/* Left: Baru + Title / Form Breadcrumb + Save/Discard */}
        <div className="flex items-center gap-2.5">
          {showNewButton && (
            <button
              type="button"
              onClick={handleNewAction}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                viewMode === 'form'
                  ? 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-50'
                  : 'text-white'
              }`}
              style={viewMode === 'form' ? undefined : { backgroundColor: accentColor }}
            >
              {viewMode !== 'form' && <Plus className="w-3.5 h-3.5" />}
              Baru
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
                  className="text-[11px] font-medium text-[#017E84] hover:underline block"
                >
                  {subTitleMap[subMenu]}
                </button>
                <div className="flex items-center gap-1 text-xs font-semibold text-slate-900 font-mono">
                  <span>{isCreatingNew ? 'Baru' : selectedSo?.orderNumber}</span>
                  <div ref={actionsMenuRef} className="relative inline-block">
                    <button
                      type="button"
                      onClick={() => setShowActionsMenu((p) => !p)}
                      className="p-0.5 text-slate-500 hover:text-slate-900 rounded"
                      title="Aksi Dokumen"
                    >
                      <MoreVertical className="w-3.5 h-3.5" />
                    </button>
                    {showActionsMenu && (
                      <div className="absolute left-0 top-full mt-1 w-44 bg-white border border-slate-200 rounded shadow-lg py-1 z-40 text-xs font-sans font-normal">
                        <button
                          type="button"
                          onClick={() => {
                            setShowActionsMenu(false);
                            openNewForm();
                          }}
                          className="w-full text-left px-3 py-1.5 hover:bg-slate-50 text-slate-700"
                        >
                          Buat Penawaran Baru
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowActionsMenu(false);
                            setViewMode('list');
                            setSelectedSoId(null);
                            setIsCreatingNew(false);
                          }}
                          className="w-full text-left px-3 py-1.5 hover:bg-slate-50 text-slate-700"
                        >
                          Kembali ke Daftar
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
                    title="Simpan Penawaran"
                    className="p-1.5 text-slate-600 hover:text-[#2E7D32] hover:bg-[#E9F5EC] rounded transition-colors"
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
                    title="Buang Perubahan & Kembali"
                    className="p-1.5 text-slate-600 hover:text-rose-700 hover:bg-rose-50 rounded transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div ref={actionsMenuRef} className="flex items-center gap-1 relative">
              <div className="text-sm font-semibold text-slate-900">
                {subTitleMap[subMenu]}
              </div>
              {isOrderListMenu && (
                <button
                  type="button"
                  onClick={() => setShowActionsMenu((p) => !p)}
                  className="p-0.5 text-slate-500 hover:text-slate-900 rounded"
                  title="Aksi Penawaran"
                >
                  <MoreVertical className="w-3.5 h-3.5" />
                </button>
              )}
              {showActionsMenu && (
                <div className="absolute left-0 top-full mt-1 w-48 bg-white border border-slate-200 rounded shadow-lg py-1 z-40 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setShowActionsMenu(false);
                      openNewForm();
                    }}
                    className="w-full text-left px-3 py-1.5 hover:bg-slate-50 text-slate-700"
                  >
                    Buat Penawaran Baru
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowActionsMenu(false);
                      setActiveFilters([]);
                      setCustomFilters([]);
                      setGroupBy('');
                      setSearch('');
                    }}
                    className="w-full text-left px-3 py-1.5 hover:bg-slate-50 text-slate-700"
                  >
                    Reset Filter &amp; Pencarian
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Center Search Bar with Double-Click 3-Column Odoo Search Menu */}
        {viewMode !== 'form' &&
          !isReportMenu &&
          !isConfigMenu &&
          !isOrderListMenu &&
          !isSubViewMenu && (
          <OdooSearchBar
            storageKey={`herbamaklon_sales_${subMenu}`}
            accentColor={accentColor}
            search={search}
            onSearchChange={setSearch}
            filterSections={
              subMenu === 'products'
                ? [
                    [
                      { key: 'client_owned', label: 'Produk Khusus Klien' },
                      { key: 'general', label: 'Produk Umum' },
                    ],
                    [{ key: 'high_price', label: 'Harga Jual ≥ Rp 50.000' }],
                  ]
                : [
                    [
                      { key: 'companies', label: 'Perusahaan' },
                      { key: 'has_bpom', label: 'Terdaftar BPOM' },
                      { key: 'has_email', label: 'Memiliki Email' },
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
                    { key: 'name', label: 'Nama Produk' },
                    { key: 'sku', label: 'Referensi Internal (SKU)' },
                    { key: 'uom', label: 'Satuan' },
                  ]
                : [
                    { key: 'name', label: 'Nama Pelanggan' },
                    { key: 'city', label: 'Kota' },
                    { key: 'bpom', label: 'Prefix BPOM' },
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
                    { key: 'owner', label: 'Klien Pemilik' },
                    { key: 'uom', label: 'Satuan (UoM)' },
                  ]
                : [
                    { key: 'city', label: 'Kota' },
                    { key: 'bpom', label: 'Status BPOM' },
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
        )}

        {viewMode !== 'form' &&
          !isReportMenu &&
          !isConfigMenu &&
          isOrderListMenu &&
          soSelection.count > 0 && (
            <div className="flex flex-wrap items-center justify-center gap-1.5 flex-1">
              <OdooSelectionBar
                count={soSelection.count}
                onClear={soSelection.clear}
                menuLabel="Tindakan"
                primaryActions={[
                  {
                    id: 'bulk-invoice',
                    label: busyId === 'bulk-inv-so' ? 'Membuat Faktur...' : 'Buat Faktur',
                    disabled: busyId === 'bulk-inv-so',
                    icon: busyId === 'bulk-inv-so' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : undefined,
                    onClick: async () => {
                      await onCreateInvoiceForSo(selectedOrderList.map((o) => o.id));
                      soSelection.clear();
                    },
                  },
                ]}
                printActions={[
                  {
                    id: 'print-so',
                    label: 'Cetak',
                    icon: <Printer className="w-3.5 h-3.5" />,
                    onClick: () => setShowPrintModal(true),
                  },
                ]}
                menuActions={[
                  {
                    id: 'export',
                    label: 'Ekspor',
                    icon: <Upload className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />,
                    onClick: () => setShowExportModal(true),
                  },
                  {
                    id: 'spreadsheet-csv',
                    label: 'Masukkan di spreadsheet',
                    icon: <Table2 className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />,
                    onClick: exportQuickSpreadsheetCsv,
                  },
                  {
                    id: 'duplicate',
                    label: 'Gandakan',
                    icon: <Copy className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />,
                    onClick: async () => {
                      await onDuplicateSo(selectedOrderList.map((o) => o.id));
                      soSelection.clear();
                    },
                  },
                  {
                    id: 'delete',
                    label: 'Hapus',
                    danger: true,
                    icon: <Trash2 className="w-3.5 h-3.5" />,
                    onClick: () => setShowDeleteModal(true),
                  },
                  {
                    id: 'cancel',
                    label: 'Batal',
                    onClick: async () => {
                      await onBulkCancelSo(selectedOrderList.map((o) => o.id));
                      soSelection.clear();
                    },
                  },
                  {
                    id: 'create-invoice',
                    label: 'Buat faktur',
                    onClick: async () => {
                      await onCreateInvoiceForSo(selectedOrderList.map((o) => o.id));
                      soSelection.clear();
                    },
                  },
                  {
                    id: 'followers',
                    label: 'Tambahkan/Hapus Pengikut',
                    onClick: () => {
                      setFollowerInput('');
                      setShowFollowersModal(true);
                    },
                  },
                  {
                    id: 'email',
                    label: 'Kirim email',
                    onClick: () => {
                      const orderNums = selectedOrderList.map((o) => o.orderNumber).join(', ');
                      setEmailSubject(`Penawaran & Order Maklon (${orderNums})`);
                      setEmailBody(
                        `Yth. Bapak/Ibu Pelanggan PT. Sentra Herbal Internasional,\n\nBerikut kami sampaikan rincian dokumen penjualan: ${orderNums}.\nSilakan tinjau dan konfirmasikan agar dapat segera kami jadwalkan.\n\nHormat kami,\n${salespersonName}`
                      );
                      setShowEmailModal(true);
                    },
                  },
                  {
                    id: 'mark-sent',
                    label: 'Tandai sebagai Terkirim',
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
                          `${draftIds.length} penawaran ditandai sebagai Terkirim ke pelanggan.`
                        );
                      }
                      soSelection.clear();
                    },
                  },
                  {
                    id: 'confirm',
                    label: 'Konfirmasi Pesanan',
                    onClick: async () => {
                      const draftIds = selectedOrderList
                        .filter((o) => o.state === 'draft')
                        .map((o) => o.id);
                      if (draftIds.length === 0) {
                        onNotify('err', 'Pilih minimal satu Penawaran berstatus Draft untuk dikonfirmasi.');
                        return;
                      }
                      await onBulkConfirmSo(draftIds);
                      soSelection.clear();
                    },
                  },
                  {
                    id: 'close-invoicing',
                    label: 'Tutup Pemfakturan',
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
                        `Pemfakturan untuk ${selectedOrderList.length} order telah ditutup.`
                      );
                      soSelection.clear();
                    },
                  },
                ]}
              />
            </div>
          )}

        {viewMode !== 'form' &&
          !isReportMenu &&
          !isConfigMenu &&
          isOrderListMenu &&
          selectedOrderList.length === 0 && (
          <div ref={searchContainerRef} className="relative flex-1 max-w-xl mx-auto">
            <div
              onDoubleClick={() => setShowSearchMenu(true)}
              title="Klik 2x untuk membuka menu Filter, Dikelompokkan & Favorit"
              className={`w-full min-h-[32px] flex flex-wrap items-center gap-1.5 px-3 py-1 border rounded-full bg-white transition-colors ${
                showSearchMenu
                  ? 'border-[#017E84] ring-1 ring-[#017E84]/30'
                  : 'border-[#017E84]/45 hover:border-[#017E84]'
              }`}
            >
              <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />

              {isOrderListMenu &&
                activeFilters.map((fk) => (
                  <span
                    key={fk}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#2E7D32]/12 text-[#2E7D32] text-[11px] font-medium whitespace-nowrap"
                  >
                    <Filter className="w-2.5 h-2.5" />
                    {FILTER_LABELS[fk]}
                    <button
                      type="button"
                      onClick={() => toggleFilter(fk)}
                      className="hover:text-rose-700"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}

              {isOrderListMenu &&
                customFilters.map((cf) => (
                  <span
                    key={cf.id}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#2E7D32]/12 text-[#2E7D32] text-[11px] font-medium whitespace-nowrap"
                  >
                    <Filter className="w-2.5 h-2.5" />
                    {cf.field}: &quot;{cf.value}&quot;
                    <button
                      type="button"
                      onClick={() =>
                        setCustomFilters((prev) => prev.filter((item) => item.id !== cf.id))
                      }
                      className="hover:text-rose-700"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}

              {isOrderListMenu && groupBy && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#017E84]/12 text-[#017E84] text-[11px] font-medium whitespace-nowrap">
                  <Layers className="w-2.5 h-2.5" />
                  {GROUP_LABELS[groupBy] || groupBy.replace('custom:', '')}
                  <button
                    type="button"
                    onClick={() => setGroupBy('')}
                    className="hover:text-rose-700"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}

              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(0);
                }}
                onDoubleClick={() => setShowSearchMenu(true)}
                placeholder="Cari ..."
                className="flex-1 min-w-[100px] text-xs bg-transparent focus:outline-none text-slate-800 placeholder:text-slate-400"
              />

              {isOrderListMenu && (
                <button
                  type="button"
                  onClick={() => setShowSearchMenu((o) => !o)}
                  title="Buka Filter, Pengelompokan & Favorit (atau klik 2x kotak pencarian)"
                  className="p-0.5 text-slate-400 hover:text-[#017E84] rounded"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* 3-COLUMN ODOO SEARCH PANEL (Matches image_3c47c250.png) */}
            {isOrderListMenu && showSearchMenu && (
              <div className="absolute left-1/2 -translate-x-1/2 top-full mt-1.5 w-[min(95vw,690px)] bg-white border border-slate-200 rounded-md shadow-xl z-50 grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 text-xs">
                {/* COLUMN 1: FILTER */}
                <div className="py-2.5">
                  <div className="px-3.5 pb-2 font-semibold text-slate-800 flex items-center gap-1.5">
                    <Filter className="w-3.5 h-3.5 text-[#714B67]" />
                    <span>Filter</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleFilter('my_quotations')}
                    className="w-full px-3.5 py-1 text-left hover:bg-slate-100 flex items-center justify-between text-slate-700"
                  >
                    <span>Penawaran Saya</span>
                    {activeFilters.includes('my_quotations') && (
                      <Check className="w-3.5 h-3.5 text-[#2E7D32]" />
                    )}
                  </button>

                  <div className="my-1.5 border-t border-slate-100" />

                  <div className="space-y-0.5">
                    {(
                      ['quotations_only', 'sales_orders', 'not_cancelled'] as SalesFilterKey[]
                    ).map((fk) => (
                      <button
                        key={fk}
                        type="button"
                        onClick={() => toggleFilter(fk)}
                        className="w-full px-3.5 py-1 text-left hover:bg-slate-100 flex items-center justify-between text-slate-700"
                      >
                        <span>{FILTER_LABELS[fk]}</span>
                        {activeFilters.includes(fk) && (
                          <Check className="w-3.5 h-3.5 text-[#2E7D32]" />
                        )}
                      </button>
                    ))}
                  </div>

                  <div className="my-1.5 border-t border-slate-100" />

                  <div className="space-y-0.5">
                    {(
                      ['to_confirm', 'to_deliver', 'to_invoice', 'to_upsell'] as SalesFilterKey[]
                    ).map((fk) => (
                      <button
                        key={fk}
                        type="button"
                        onClick={() => toggleFilter(fk)}
                        className="w-full px-3.5 py-1 text-left hover:bg-slate-100 flex items-center justify-between text-slate-700"
                      >
                        <span>{FILTER_LABELS[fk]}</span>
                        {activeFilters.includes(fk) && (
                          <Check className="w-3.5 h-3.5 text-[#2E7D32]" />
                        )}
                      </button>
                    ))}
                  </div>

                  <div className="my-1.5 border-t border-slate-100" />

                  <div>
                    <button
                      type="button"
                      onClick={() => setShowCreatedDateSub((s) => !s)}
                      className="w-full px-3.5 py-1 text-left hover:bg-slate-100 flex items-center justify-between text-slate-700"
                    >
                      <span>Tanggal dibuat</span>
                      <span className="text-[10px] text-slate-500">
                        {showCreatedDateSub ? '▾' : '▸'}
                      </span>
                    </button>
                    {showCreatedDateSub && (
                      <div className="pl-6 pr-3 py-1 space-y-0.5 bg-slate-50/70">
                        {(
                          [
                            { k: 'created_today', label: 'Hari Ini' },
                            { k: 'created_7d', label: '7 Hari Terakhir' },
                            { k: 'created_month', label: 'Bulan Ini' },
                            { k: 'created_year', label: 'Tahun Ini' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.k}
                            type="button"
                            onClick={() => toggleFilter(opt.k)}
                            className="w-full py-0.5 text-left hover:text-[#2E7D32] flex items-center justify-between text-slate-600"
                          >
                            <span>{opt.label}</span>
                            {activeFilters.includes(opt.k) && (
                              <Check className="w-3 h-3 text-[#2E7D32]" />
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="my-1.5 border-t border-slate-100" />

                  <button
                    type="button"
                    onClick={() => toggleFilter('expired')}
                    className="w-full px-3.5 py-1 text-left hover:bg-slate-100 flex items-center justify-between text-slate-700"
                  >
                    <span>Kedaluwarsa</span>
                    {activeFilters.includes('expired') && (
                      <Check className="w-3.5 h-3.5 text-[#2E7D32]" />
                    )}
                  </button>

                  <div className="my-1.5 border-t border-slate-100" />

                  <button
                    type="button"
                    onClick={() => setShowCustomFilterForm((v) => !v)}
                    className="w-full px-3.5 py-1 text-left hover:bg-slate-100 font-medium text-slate-700"
                  >
                    Filter Kustom...
                  </button>

                  {showCustomFilterForm && (
                    <div className="px-3.5 pt-2 pb-1 space-y-1.5 bg-slate-50 border-t border-slate-100 mt-1">
                      <select
                        value={customFilterField}
                        onChange={(e) =>
                          setCustomFilterField(e.target.value as CustomFilterRule['field'])
                        }
                        className="w-full px-2 py-1 border border-slate-300 rounded bg-white text-[11px]"
                      >
                        <option value="client">Pelanggan</option>
                        <option value="orderNumber">Nomor</option>
                        <option value="product">Produk</option>
                        <option value="status">Status</option>
                      </select>
                      <input
                        type="text"
                        value={customFilterVal}
                        onChange={(e) => setCustomFilterVal(e.target.value)}
                        placeholder="Mengandung teks..."
                        className="w-full px-2 py-1 border border-slate-300 rounded bg-white text-[11px]"
                      />
                      <button
                        type="button"
                        onClick={addCustomFilter}
                        className="w-full py-1 rounded text-[11px] font-semibold text-white"
                        style={{ backgroundColor: accentColor }}
                      >
                        Terapkan Filter
                      </button>
                    </div>
                  )}
                </div>

                {/* COLUMN 2: DIKELOMPOKKAN BERDASARKAN */}
                <div className="py-2.5">
                  <div className="px-3.5 pb-2 font-semibold text-slate-800 flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-[#017E84]" />
                    <span>Dikelompokkan berdasarkan</span>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setGroupBy((g) => (g === 'salesperson' ? '' : 'salesperson'))
                    }
                    className="w-full px-3.5 py-1 text-left hover:bg-slate-100 flex items-center justify-between text-slate-700"
                  >
                    <span>Penjual</span>
                    {groupBy === 'salesperson' && (
                      <Check className="w-3.5 h-3.5 text-[#017E84]" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setGroupBy((g) => (g === 'client' ? '' : 'client'))}
                    className="w-full px-3.5 py-1 text-left hover:bg-slate-100 flex items-center justify-between text-slate-700"
                  >
                    <span>Pelanggan</span>
                    {groupBy === 'client' && (
                      <Check className="w-3.5 h-3.5 text-[#017E84]" />
                    )}
                  </button>

                  <div>
                    <button
                      type="button"
                      onClick={() => setShowOrderDateGroupSub((s) => !s)}
                      className="w-full px-3.5 py-1 text-left hover:bg-slate-100 flex items-center justify-between text-slate-700"
                    >
                      <span>Tanggal Order</span>
                      <span className="text-[10px] text-slate-500">
                        {showOrderDateGroupSub ? '▾' : '▸'}
                      </span>
                    </button>
                    {showOrderDateGroupSub && (
                      <div className="pl-6 pr-3 py-1 space-y-0.5 bg-slate-50/70">
                        {(
                          [
                            { k: 'orderDate_year', label: 'Tahun' },
                            { k: 'orderDate_month', label: 'Bulan' },
                            { k: 'orderDate_day', label: 'Hari' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.k}
                            type="button"
                            onClick={() => setGroupBy((g) => (g === opt.k ? '' : opt.k))}
                            className="w-full py-0.5 text-left hover:text-[#017E84] flex items-center justify-between text-slate-600"
                          >
                            <span>{opt.label}</span>
                            {groupBy === opt.k && (
                              <Check className="w-3 h-3 text-[#017E84]" />
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setGroupBy((g) => (g === 'paymentMethod' ? '' : 'paymentMethod'))
                    }
                    className="w-full px-3.5 py-1 text-left hover:bg-slate-100 flex items-center justify-between text-slate-700"
                  >
                    <span>Metode Pembayaran</span>
                    {groupBy === 'paymentMethod' && (
                      <Check className="w-3.5 h-3.5 text-[#017E84]" />
                    )}
                  </button>

                  <div className="my-1.5 border-t border-slate-100" />

                  <div>
                    <button
                      type="button"
                      onClick={() => setShowCustomGroupSub((s) => !s)}
                      className="w-full px-3.5 py-1 text-left hover:bg-slate-100 flex items-center justify-between text-slate-700"
                    >
                      <span>Kelompok Kustom</span>
                      <span className="text-[10px] text-slate-500">
                        {showCustomGroupSub ? '▾' : '▸'}
                      </span>
                    </button>
                    {showCustomGroupSub && (
                      <div className="pl-6 pr-3 py-1 space-y-0.5 bg-slate-50/70">
                        {(
                          [
                            { k: 'status', label: 'Status' },
                            { k: 'invoiceStatus', label: 'Status Faktur' },
                            { k: 'product', label: 'Produk Maklon' },
                            { k: 'dpPercent', label: 'Termin DP' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.k}
                            type="button"
                            onClick={() => setGroupBy((g) => (g === opt.k ? '' : opt.k))}
                            className="w-full py-0.5 text-left hover:text-[#017E84] flex items-center justify-between text-slate-600"
                          >
                            <span>{opt.label}</span>
                            {groupBy === opt.k && (
                              <Check className="w-3 h-3 text-[#017E84]" />
                            )}
                          </button>
                        ))}
                        {customFields.map((cf) => (
                          <button
                            key={cf}
                            type="button"
                            onClick={() =>
                              setGroupBy((g) =>
                                g === `custom:${cf}` ? '' : (`custom:${cf}` as SalesGroupByKey)
                              )
                            }
                            className="w-full py-0.5 text-left hover:text-[#017E84] flex items-center justify-between text-slate-600"
                          >
                            <span>{cf}</span>
                            {groupBy === `custom:${cf}` && (
                              <Check className="w-3 h-3 text-[#017E84]" />
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* COLUMN 3: FAVORIT */}
                <div className="py-2.5 flex flex-col justify-between">
                  <div>
                    <div className="px-3.5 pb-2 font-semibold text-slate-800 flex items-center gap-1.5">
                      <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
                      <span>Favorit</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowSaveFavForm((s) => !s)}
                      className="w-full px-3.5 py-1 text-left hover:bg-slate-100 flex items-center justify-between text-slate-700"
                    >
                      <span>Save search</span>
                      <span className="text-[10px] text-slate-500">▾</span>
                    </button>

                    {showSaveFavForm && (
                      <div className="px-3.5 py-2 bg-slate-50 border-y border-slate-100 space-y-1.5 mt-1">
                        <input
                          type="text"
                          value={favNameInput}
                          onChange={(e) => setFavNameInput(e.target.value)}
                          placeholder="Nama pencarian favorit..."
                          className="w-full px-2 py-1 border border-slate-300 rounded bg-white text-[11px]"
                        />
                        <button
                          type="button"
                          onClick={saveFavoriteSearch}
                          className="w-full py-1 rounded text-[11px] font-semibold text-white"
                          style={{ backgroundColor: accentColor }}
                        >
                          Simpan
                        </button>
                      </div>
                    )}

                    {favorites.length > 0 && (
                      <div className="mt-1.5 divide-y divide-slate-100">
                        {favorites.map((fav) => (
                          <div
                            key={fav.id}
                            className="px-3.5 py-1 flex items-center justify-between hover:bg-slate-50"
                          >
                            <button
                              type="button"
                              onClick={() => applyFavorite(fav)}
                              className="text-left text-slate-700 hover:text-[#2E7D32] truncate flex-1"
                            >
                              {fav.name}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setFavorites((prev) => prev.filter((f) => f.id !== fav.id))
                              }
                              className="text-slate-400 hover:text-rose-600 ml-2"
                              title="Hapus"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="px-3.5 pt-3 border-t border-slate-100 mt-3 text-[11px] text-slate-400">
                    Tips: Klik 2x bilah pencarian kapan saja untuk membuka menu ini.
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Right: Pager + Multi-View Switcher (matching image_f51d7ab5.png) OR Form Pager */}
        {isOrderListMenu && viewMode !== 'form' && (
          <div className="flex items-center gap-3 shrink-0">
            <div className="flex items-center gap-2 text-xs text-slate-600">
              <span className="font-mono tabular-nums">
                {rangeStart}-{rangeEnd} / {totalFiltered}
              </span>
              <div className="flex items-center border border-slate-300 rounded overflow-hidden bg-white">
                <button
                  type="button"
                  disabled={safePage <= 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  className="p-1.5 hover:bg-slate-100 disabled:opacity-40"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages - 1}
                  onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                  className="p-1.5 border-l border-slate-300 hover:bg-slate-100 disabled:opacity-40"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="flex items-center border border-slate-300 rounded overflow-hidden bg-white">
              {(
                [
                  { id: 'list', title: 'Daftar', icon: List },
                  { id: 'kanban', title: 'Kanban', icon: Columns3 },
                  { id: 'map', title: 'Sebaran Wilayah', icon: MapPin },
                  { id: 'calendar', title: 'Kalender Pengiriman', icon: Calendar },
                  { id: 'pivot', title: 'Tabel Pivot', icon: Table2 },
                  { id: 'chart', title: 'Grafik Penjualan', icon: BarChart2 },
                  { id: 'activity', title: 'Jadwal Aktivitas', icon: Clock },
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
                      idx > 0 ? 'border-l border-slate-300' : ''
                    } ${
                      active
                        ? 'bg-slate-200 text-slate-900'
                        : 'bg-white text-slate-500 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {isOrderListMenu && viewMode === 'form' && !isCreatingNew && selectedSo && (
          <div className="flex items-center gap-2 text-xs text-slate-600 shrink-0">
            <span className="font-mono tabular-nums">
              {currentIdx + 1} / {data.salesOrders.length}
            </span>
            <div className="flex items-center border border-slate-300 rounded overflow-hidden bg-white">
              <button
                type="button"
                disabled={currentIdx <= 0}
                onClick={() => {
                  if (currentIdx > 0) setSelectedSoId(data.salesOrders[currentIdx - 1].id);
                }}
                className="p-1.5 hover:bg-slate-100 disabled:opacity-40"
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
                className="p-1.5 border-l border-slate-300 hover:bg-slate-100 disabled:opacity-40"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Body */}
      <div
        className={
          isOrderListMenu && viewMode === 'list'
            ? 'flex-1 flex flex-col w-full bg-white'
            : isOrderListMenu && viewMode === 'form'
              ? 'px-3 sm:px-4 py-3 flex-1 w-full'
              : 'p-4 sm:p-5 flex-1'
        }
      >
        {isOrderListMenu && (
          <>
            {viewMode === 'list' && (
              <div className="flex-1 flex flex-col w-full">
                {/* Odoo Sales Summary Strip matching image_a5a229b2.png */}
                {(data.appSettings?.showSalesSummary ?? true) && (
                  <div className="px-4 py-2.5 bg-white dark:bg-slate-900/75 border-b border-slate-200/70 dark:border-slate-700/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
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
                        <div className={UI_CONTRAST.kpiCard.amber.value}>
                          {countToConfirm}
                        </div>
                        <div className={UI_CONTRAST.kpiCard.amber.label}>
                          Untuk Dikonfirmasi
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
                        <div className={UI_CONTRAST.kpiCard.indigo.value}>
                          {countToDeliver}
                        </div>
                        <div className={UI_CONTRAST.kpiCard.indigo.label}>
                          Untuk Dikirim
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
                        <div className={UI_CONTRAST.kpiCard.emerald.value}>
                          {countToInvoice}
                        </div>
                        <div className={UI_CONTRAST.kpiCard.emerald.label}>
                          Siap Difakturkan
                        </div>
                      </button>
                    </div>

                    {/* Right KPI Box matching image_f51d7ab5.png */}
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
                          Order Penjualan
                        </div>
                        <div className={UI_CONTRAST.kpiCard.neutral.value}>
                          {kpiSalesCount}{' '}
                          <span className="text-[10px] font-normal text-slate-400 dark:text-slate-400">
                            {kpiSalesCount === 0 ? 'N/A' : 'order'}
                          </span>
                        </div>
                      </div>
                      <div>
                        <div className={UI_CONTRAST.kpiCard.neutral.label}>
                          Pendapatan Penjualan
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
                            PO Maklon Masuk
                          </div>
                          <div className={`${UI_CONTRAST.summaryChip.emerald.value} flex items-center gap-1.5`}>
                            <span>{unprocessedMaklonCount} belum diproses</span>
                          </div>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Antrean PO Jasa Maklon Masuk dari Trading (Compact Collapsible Banner + Drawer) */}
                {isShiCompany && !isLoading && (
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
                )}

                {/* Full-Width Edge-to-Edge Sales Table matching image_a5a229b2.png */}
                <div className="flex-1 w-full bg-white dark:bg-slate-900/75 border-t border-slate-200 dark:border-slate-700">
                  <div className="erp-table-scroll max-h-[calc(100vh-175px)] w-full">
                    <table className="w-full text-left border-collapse">
                      <thead className="erp-sticky-thead">
                        <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 text-[11px] font-semibold text-slate-800 dark:text-slate-100">
                          <th className="py-2.5 px-3.5 w-8 sticky left-0 z-20 bg-slate-100 dark:bg-slate-900">
                            <input
                              ref={headerCheckboxRef}
                              type="checkbox"
                              checked={allChecked}
                              onChange={toggleAllRows}
                              aria-label="Pilih semua order di halaman ini"
                              className="rounded border-slate-300 dark:border-slate-600 accent-[#017E84]"
                            />
                          </th>
                          <th className="py-2.5 px-3.5 whitespace-nowrap">Nomor</th>
                          {visibleCols.orderDate && (
                            <th className="py-2.5 px-3.5 whitespace-nowrap">Tanggal Order</th>
                          )}
                          {visibleCols.shippingDate && (
                            <th className="py-2.5 px-3.5 whitespace-nowrap">
                              Tanggal Pengiriman
                            </th>
                          )}
                          {visibleCols.commitmentDate && (
                            <th className="py-2.5 px-3.5 whitespace-nowrap">
                              Janji Pengiriman
                            </th>
                          )}
                          <th className="py-2.5 px-3.5 whitespace-nowrap">Pelanggan</th>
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
                                  {col.label}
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
                              title="Atur & Tambah Field Kustom"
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
                                            <span>{col.label}</span>
                                          </button>
                                          {col.isCustom && (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                handleRemoveCustomField(col.label)
                                              }
                                              className="text-slate-400 hover:text-rose-600 p-0.5"
                                              title="Hapus field kustom"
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
                                          placeholder="Nama field kustom..."
                                          className="w-full px-2 py-1 border border-slate-300 rounded text-xs"
                                        />
                                        <div className="flex gap-1.5">
                                          <button
                                            type="button"
                                            onClick={handleAddCustomField}
                                            className="flex-1 py-1 text-[11px] font-semibold text-white rounded"
                                            style={{ backgroundColor: accentColor }}
                                          >
                                            Tambah
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setAddingCustomCol(false)}
                                            className="px-2 py-1 text-[11px] border border-slate-300 rounded text-slate-600"
                                          >
                                            Batal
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
                                        Tambahkan Field Kustom
                                      </button>
                                    )}
                                  </div>
                                </div>,
                                document.body
                              )}
                          </th>
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-slate-100 text-xs">
                        {isLoading ? (
                          <SkeletonTable bodyOnly rows={6} cols={visibleColCount + 1} />
                        ) : (
                        <>
                        {groupedOrders.map((grp) => {
                          const isCollapsed = Boolean(collapsedGroups[grp.groupLabel]);
                          const grpSum = grp.rows.reduce((acc, s) => acc + s.totalAmount, 0);
                          return (
                            <FragmentGroup key={grp.groupLabel || 'all'}>
                              {groupBy && (
                                <tr className="bg-slate-50/90 border-b border-slate-200 font-semibold text-slate-800">
                                  <td
                                    colSpan={visibleColCount + 1}
                                    className="py-2 px-3.5"
                                  >
                                    <div className="flex items-center justify-between">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setCollapsedGroups((prev) => ({
                                            ...prev,
                                            [grp.groupLabel]: !prev[grp.groupLabel],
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
                                          {grp.groupLabel} ({grp.rows.length})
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
                                grp.rows.map((so) => (
                                  <tr
                                    key={so.id}
                                    onClick={() => openForm(so)}
                                    className={`group cursor-pointer transition-colors ${
                                      soSelection.isSelected(so.id)
                                        ? SELECTED_ROW_CLASS
                                        : 'hover:bg-[#2E7D32]/5 dark:hover:bg-slate-800/70'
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
                              Tidak ada penawaran atau order yang sesuai filter.{' '}
                              {(activeFilters.length > 0 ||
                                customFilters.length > 0 ||
                                search) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActiveFilters([]);
                                    setCustomFilters([]);
                                    setSearch('');
                                  }}
                                  className="text-[#017E84] font-medium hover:underline ml-1"
                                >
                                  Tampilkan semua order
                                </button>
                              )}
                            </td>
                          </tr>
                        )}
                        </>
                        )}
                      </tbody>

                      {/* Bottom Total Sum Footer Row matching image_a5a229b2.png */}
                      {filteredOrders.length > 0 && visibleCols.total && (
                        <tfoot className="erp-sticky-tfoot">
                          <tr className={UI_CONTRAST.tableFooter.row}>
                            <td className="py-2.5 px-3.5" />
                            <td className="py-2.5 px-3.5" />
                            {visibleCols.orderDate && <td className="py-2.5 px-3.5" />}
                            {visibleCols.shippingDate && <td className="py-2.5 px-3.5" />}
                            {visibleCols.commitmentDate && <td className="py-2.5 px-3.5" />}
                            <td className="py-2.5 px-3.5" />
                            {allColumnDefs
                              .filter(
                                (col) =>
                                  col.key !== 'orderDate' &&
                                  col.key !== 'shippingDate' &&
                                  col.key !== 'commitmentDate'
                              )
                              .map((col) => {
                                if (!visibleCols[col.key]) return null;
                                if (col.key === 'total') {
                                  return (
                                    <td
                                      key={col.key}
                                      className={UI_CONTRAST.tableFooter.totalCell}
                                    >
                                      {formatIDR(filteredTotalSum)}
                                    </td>
                                  );
                                }
                                return <td key={col.key} className="py-2.5 px-3.5" />;
                              })}
                            <td className="py-2.5 px-2" />
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </div>
                </div>
              </div>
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
                          {col.label}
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
                              {prod?.name || 'Produk Multi-Item'} · {formatQty(so.qtyOrdered)}{' '}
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
                  Sebaran Wilayah Pelanggan Maklon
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
                  Jadwal Janji Pengiriman &amp; Tanggal Order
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
                      <th className="py-2.5 px-4">Pelanggan</th>
                      <th className="py-2.5 px-4 text-right">Penawaran</th>
                      <th className="py-2.5 px-4 text-right">Order Berjalan</th>
                      <th className="py-2.5 px-4 text-right">Total Nilai</th>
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
                  Grafik Nilai Penjualan per Nomor Order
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
                  Daftar Aktivitas Penawaran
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
                        {activityNotes[so.id] || 'Belum ada aktivitas terjadwal'}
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
                      ? owner?.name || 'Produk Umum'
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
                            Klien: {owner?.name || 'Umum'}
                          </p>
                        </div>
                        <div className="mt-4 pt-2 border-t border-slate-100 flex items-center justify-between text-xs w-full">
                          <span className="text-slate-500">Harga Jual</span>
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
                      ? c.city || 'Tanpa Kota'
                      : subGroupBy === 'bpom'
                        ? c.bpomRegPrefix
                          ? 'Terdaftar BPOM'
                          : 'Belum Ada Prefix BPOM'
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
                  name: partner?.name || `Partner #${key}`,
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
                  name: prod?.name || line.description || `Produk #${pid}`,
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
                name: prod?.name || `Produk #${pid}`,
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
                return `Penjualan Customer (${companyLabel})`;
              case 'maklon_jasa_only':
                return 'Jasa Maklon Murni';
              case 'maklon_internal':
                return 'Order Internal / Intercompany';
              case 'maklon_jasa_and_material':
              default:
                return isTradingCo ? `Penjualan ${companyLabel}` : `Maklon B2B & OEM (${companyLabel})`;
            }
          };
          const teamGroups = Array.from(
            activeSales
              .reduce((acc, so) => {
                const key = scopeLabel(so.soScope);
                const row = acc.get(key) ?? {
                  channel: key,
                  pic: data.user.displayName || data.user.email || 'PIC Penjualan',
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
              headers = ['Pelanggan', 'Kota', 'Jumlah Order', 'Qty Dipesan', 'Qty Terkirim', 'Nilai Order', 'Sudah Difakturkan'];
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
              headers = ['SKU', 'Produk', 'Satuan', 'Jumlah Order', 'Qty Dipesan', 'Qty Terkirim', 'Nilai Penjualan'];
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
              headers = ['Kanal / Tim', 'PIC Aktif', 'Penawaran Draft', 'Order Dikonfirmasi', 'Order Terkirim', 'Total Nilai'];
              rows = teamGroups.map((r) => [
                r.channel,
                r.pic,
                r.draftCount,
                r.confirmedCount,
                r.deliveredCount,
                r.totalAmount,
              ]);
            } else {
              headers = ['Nomor Order', 'Tanggal', 'Pelanggan', 'Produk', 'Qty Dipesan', 'Qty Terkirim', 'Status', 'Nilai Penjualan'];
              rows = activeSales.map((so) => [
                so.orderNumber,
                so.orderDate,
                partnerMap.get(so.clientId)?.name || '-',
                so.productId ? productMap.get(so.productId)?.name || '-' : '-',
                Number(so.qtyOrdered || 0),
                getSoDeliveredQty(so),
                SO_STATE_LABEL[so.state]?.label || so.state,
                Number(so.totalAmount || 0),
              ]);
            }
            const csv = [headers, ...rows].map((r) => r.map(esc).join(',')).join('\r\n');
            const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${subMenu}_${data.activeCompany?.code || 'ERP'}_${new Date().toISOString().slice(0, 10)}.csv`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            onNotify('ok', 'Laporan penjualan berhasil diekspor ke CSV.');
          };

          return (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-white border border-slate-200 rounded p-5">
                  <p className="text-xs text-slate-500">
                    Total Nilai Order — {companyLabel}
                  </p>
                  <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-900">
                    {formatIDR(activeTotalRevenue)}
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded p-5">
                  <p className="text-xs text-slate-500">
                    {isTradingCo ? 'Order Aktif / Diproses' : 'Sedang Produksi'}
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
                  <p className="text-xs text-slate-500">Siap Kirim / Terkirim</p>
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
                      ? `Rekap Penjualan per Pelanggan — ${companyLabel}`
                      : subMenu === 'report_product'
                        ? `Rekap Penjualan per Produk — ${companyLabel}`
                        : subMenu === 'report_salesperson'
                          ? `Rekap Penjualan per Tim / Kanal — ${companyLabel}`
                          : `Detail Analisis Order Penjualan — ${companyLabel}`}
                  </span>
                  <button
                    type="button"
                    onClick={exportSalesReportCsv}
                    className="px-3 py-1.5 text-[11px] font-medium border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 rounded inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" /> Ekspor CSV
                  </button>
                </div>

                {subMenu === 'report_customer' && (
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                        <th className="py-2 px-4">Pelanggan</th>
                        <th className="py-2 px-4">Kota</th>
                        <th className="py-2 px-4 text-right">Order</th>
                        <th className="py-2 px-4 text-right">Qty Dipesan</th>
                        <th className="py-2 px-4 text-right">Qty Terkirim</th>
                        <th className="py-2 px-4 text-right">Nilai Order</th>
                        <th className="py-2 px-4 text-right">Difakturkan</th>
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
                            Belum ada transaksi penjualan pada {companyLabel}.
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
                        <th className="py-2 px-4">Produk</th>
                        <th className="py-2 px-4 text-right">Order</th>
                        <th className="py-2 px-4 text-right">Qty Dipesan</th>
                        <th className="py-2 px-4 text-right">Qty Terkirim</th>
                        <th className="py-2 px-4 text-right">Nilai Penjualan</th>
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
                            Belum ada produk terjual pada {companyLabel}.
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
                        <th className="py-2 px-4">Tim / Kanal Penjualan</th>
                        <th className="py-2 px-4">PIC Aktif</th>
                        <th className="py-2 px-4 text-right">Draft</th>
                        <th className="py-2 px-4 text-right">Dikonfirmasi</th>
                        <th className="py-2 px-4 text-right">Terkirim</th>
                        <th className="py-2 px-4 text-right">Total Nilai</th>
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
                            Belum ada aktivitas tim penjualan pada {companyLabel}.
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
                        <th className="py-2 px-4">Order</th>
                        <th className="py-2 px-4">Tanggal</th>
                        <th className="py-2 px-4">Pelanggan</th>
                        <th className="py-2 px-4">Produk</th>
                        <th className="py-2 px-4 text-right">Qty</th>
                        <th className="py-2 px-4 text-right">Terkirim</th>
                        <th className="py-2 px-4">Status</th>
                        <th className="py-2 px-4 text-right">Nilai Penjualan</th>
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
                            {SO_STATE_LABEL[so.state]?.label || so.state}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">
                            {formatIDR(so.totalAmount)}
                          </td>
                        </tr>
                      ))}
                      {activeSales.length === 0 && (
                        <tr>
                          <td colSpan={8} className="py-8 text-center text-slate-400">
                            Belum ada order penjualan aktif pada {companyLabel}.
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
      </div>

      {/* Odoo Unified Ekspor Data Modal */}
      <OdooExportDialog<SalesOrder>
        isOpen={showExportModal}
        moduleKey="sales"
        moduleLabel="Sales Order"
        filePrefix="sale_order"
        sheetName="Sales Orders"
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
              <h3 className="text-sm font-semibold text-slate-900">Konfirmasi Hapus</h3>
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-slate-600 leading-relaxed">
              Apakah Anda yakin ingin menghapus{' '}
              <span className="font-semibold text-slate-900">
                {selectedOrderList.length} penawaran/order
              </span>{' '}
              yang dipilih? Tindakan ini tidak dapat dibatalkan.
            </p>
            {selectedOrderList.some(
              (o) => o.state !== 'draft' && o.state !== 'cancelled'
            ) && (
              <div className="p-2.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[11px]">
                Catatan: Order yang sudah dikonfirmasi tidak dapat langsung dihapus sebelum
                dibatalkan terlebih dahulu.
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                className="px-3.5 py-1.5 border border-slate-300 rounded text-slate-700 hover:bg-slate-50"
              >
                Batal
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
                      'Order yang sudah dikonfirmasi harus dibatalkan terlebih dahulu sebelum dihapus.'
                    );
                    return;
                  }
                  await onDeleteSo(deletable);
                  soSelection.clear();
                }}
                className="px-4 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-semibold rounded inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-wait active:scale-95 transition-transform"
              >
                {busyId === 'bulk-del-so' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{busyId === 'bulk-del-so' ? 'Menghapus...' : 'Hapus Permanen'}</span>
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
                <Mail className="w-4 h-4 text-[#017E84]" /> Kirim Email Penawaran / Order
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
              <div className="text-[11px] font-semibold text-slate-600 mb-1">Penerima:</div>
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
                Subjek Email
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
                Pesan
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
                Batal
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
                    `Email penawaran untuk ${selectedOrderList.length} order dikirim & status diperbarui.`
                  );
                  soSelection.clear();
                }}
                className="px-4 py-1.5 text-white font-semibold rounded"
                style={{ backgroundColor: accentColor }}
              >
                Kirim Email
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
                <UserPlus className="w-4 h-4 text-[#017E84]" /> Tambahkan / Hapus Pengikut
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
                placeholder="Nama / Email pengikut tim..."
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
                Tambahkan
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
                    `Daftar pengikut untuk ${selectedOrderList.length} order berhasil diperbarui.`
                  );
                }}
                className="px-4 py-1.5 text-white font-semibold rounded"
                style={{ backgroundColor: accentColor }}
              >
                Selesai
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
                  Cetak Ringkasan Penawaran &amp; Order Maklon
                </h3>
                <p className="text-slate-500 text-[11px]">
                  {data.activeCompany?.legalName ||
                    data.activeCompany?.shortName ||
                    data.user.companyName ||
                    'Perusahaan Aktif'}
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
                  <th className="py-2 px-3">Nomor</th>
                  <th className="py-2 px-3">Tanggal</th>
                  <th className="py-2 px-3">Pelanggan</th>
                  <th className="py-2 px-3">Produk</th>
                  <th className="py-2 px-3 text-right">Qty</th>
                  <th className="py-2 px-3 text-right">Total</th>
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
                    Total Keseluruhan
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
                Tutup
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-1.5 text-white font-semibold rounded inline-flex items-center gap-1.5"
                style={{ backgroundColor: accentColor }}
              >
                <Printer className="w-3.5 h-3.5" /> Cetak Dokumen
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function FragmentGroup({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
