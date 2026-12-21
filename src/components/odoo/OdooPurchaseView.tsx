import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BarChart3,
  Building2,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Columns3,
  Factory,
  FileText,
  LayoutGrid,
  List,
  Loader2,
  Lock,
  MoreVertical,
  SlidersHorizontal,
  Upload,
  X,
} from 'lucide-react';
import {
  ErpWorkspace,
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
import { OdooAppKey } from './OdooAppSwitcher';
import {
  OdooPurchaseFormSheet,
  PurchaseOrderLinePayload,
  PurchaseOrderPayload,
} from './OdooPurchaseFormSheet';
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
  onReceivePo,
  onCreateShiSoFromPo,
  onConvertPrsToPo,
  onCreateVendorBillFromPo,
  onOpenVendorBills,
  onOpenSalesOrder,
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

  // Column configurator
  const [showColMenu, setShowColMenu] = useState(false);
  const [showBuyerCol, setShowBuyerCol] = useState(true);
  const [showRfqDateCol, setShowRfqDateCol] = useState(true);
  const [showDeadlineCol, setShowDeadlineCol] = useState(true);
  const [showActivityCol, setShowActivityCol] = useState(true);
  const [rfqDateSort, setRfqDateSort] = useState<'none' | 'desc' | 'asc'>('none');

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
    setActiveFilters(subMenu === 'po' ? ['ordered_or_done'] : []);
    setCustomFilters([]);
    setGroupBy('');
    setSearch('');
    setRfqDateSort('none');
  }, [subMenu]);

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

  // KPI Counters matching Odoo Purchase screenshots
  const countBaru = data.purchaseOrders.filter((p) => p.state === 'rfq').length;
  const countSent = data.purchaseOrders.filter((p) => p.state === 'sent').length;
  const countLateRfq = data.purchaseOrders.filter(
    (p) => (p.state === 'rfq' || p.state === 'sent') && p.expectedDate < todayIso
  ).length;
  const countUnacked = data.purchaseOrders.filter((p) => p.state === 'ordered').length;
  const countLateReceipt = data.purchaseOrders.filter(
    (p) => p.state === 'ordered' && p.expectedDate < todayIso
  ).length;

  const totalConfirmedOrDone = data.purchaseOrders.filter(
    (p) => p.state === 'ordered' || p.state === 'received'
  );
  const onTimeCount = totalConfirmedOrDone.filter(
    (p) => p.state === 'received' || p.expectedDate >= todayIso
  ).length;
  const otdPercent =
    totalConfirmedOrDone.length > 0
      ? Math.round((onTimeCount / totalConfirmedOrDone.length) * 100)
      : 100;

  const todayDateObj = new Date();
  const sevenDaysAgo = new Date(todayDateObj.getTime() - 7 * 86400000)
    .toISOString()
    .slice(0, 10);
  const monthPrefix = todayIso.slice(0, 7);
  const yearPrefix = todayIso.slice(0, 4);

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
      if (po.state !== 'ordered' && po.state !== 'received') return false;
    }

    for (const fk of activeFilters) {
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

    if (kpiFilter === 'rfq' && po.state !== 'rfq') return false;
    if (kpiFilter === 'sent' && po.state !== 'sent') return false;
    if (
      kpiFilter === 'late_rfq' &&
      !((po.state === 'rfq' || po.state === 'sent') && po.expectedDate < todayIso)
    ) {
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

  const visiblePoColCount =
    6 +
    (showBuyerCol ? 1 : 0) +
    (showRfqDateCol ? 1 : 0) +
    (showDeadlineCol ? 1 : 0) +
    (showActivityCol ? 1 : 0);

  const groupedPos = useMemo(() => {
    if (!groupBy) return [{ label: '', rows: filteredPos }];
    const map = new Map<string, PurchaseOrder[]>();
    filteredPos.forEach((po) => {
      const poLines = poLinesByPoId.get(po.id) || [];
      let label = 'Lainnya';
      if (groupBy === 'vendor') {
        label = partnerMap.get(po.supplierId)?.name || 'Vendor';
      } else if (groupBy === 'buyer') {
        label = buyerName;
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
    filteredPos,
    groupBy,
    buyerName,
    data.partners,
    data.products,
    data.manufacturingOrders,
    poLinesByPoId,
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
      {/* Control Panel matching Odoo Purchase Screenshots */}
      <div className="erp-sticky-controlbar border-b border-[#2E7D32]/15 dark:border-slate-700 px-4 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {(isOrderMenu || subMenu === 'products' || subMenu === 'vendors') && (
            <button
              onClick={() => {
                if (subMenu === 'products') {
                  setSelectedProductId(null);
                  setProductFormMode('new');
                } else if (subMenu === 'vendors') onOpenNewPartner();
                else openNewRfq();
              }}
              className={`px-3 py-1.5 text-xs font-semibold rounded whitespace-nowrap shrink-0 transition-colors ${
                viewMode === 'form'
                  ? 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-50'
                  : 'text-white'
              }`}
              style={viewMode === 'form' ? undefined : { backgroundColor: accentColor }}
            >
              Baru
            </button>
          )}

          {isOrderMenu && viewMode !== 'form' && (
            <button
              onClick={() => setShowUploadModal(true)}
              className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-800 rounded hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              Unggah
            </button>
          )}

          {viewMode === 'form' && isOrderMenu ? (
            <div className="leading-tight ml-1">
              <button
                onClick={() => {
                  setViewMode('list');
                  setSelectedPoId(null);
                  setIsCreatingNew(false);
                }}
                className="text-[11px] font-medium text-[#017E84] hover:underline block"
              >
                {subTitleMap[subMenu]}
              </button>
              <div className="text-xs font-semibold text-slate-900 font-mono">
                {isCreatingNew ? 'Baru' : selectedPo?.poNumber}
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-1 ml-1">
              <h1 className="text-sm font-medium text-slate-800 whitespace-nowrap">
                {subTitleMap[subMenu]}
              </h1>
              <MoreVertical className="w-3.5 h-3.5 text-slate-400" />
            </div>
          )}
        </div>

        {/* Centered 3-Column Odoo Search Bar */}
        {viewMode !== 'form' && subMenu !== 'reporting' && !subMenu.startsWith('config_') && (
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
                    {
                      key: 'order_date_grp',
                      label: 'Tanggal Order',
                      children: [
                        { key: 'date_year', label: 'Tahun' },
                        { key: 'date_month', label: 'Bulan' },
                        { key: 'date_day', label: 'Hari' },
                      ],
                    },
                    { key: 'status', label: 'Status' },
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
        )}

        {/* Right View Switcher matching Odoo Purchase toolbar */}
        {isOrderMenu && viewMode !== 'form' && (
          <div className="flex items-center border border-slate-300 rounded overflow-hidden bg-white shrink-0">
            <button
              onClick={() => setViewMode('list')}
              title="Daftar"
              className={`p-1.5 ${
                viewMode === 'list' ? 'bg-slate-200 text-slate-900' : 'text-slate-500 hover:bg-slate-50'
              }`}
            >
              <List className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setViewMode('kanban')}
              title="Kanban"
              className={`p-1.5 border-l border-slate-300 ${
                viewMode === 'kanban'
                  ? 'bg-slate-200 text-slate-900'
                  : 'text-slate-500 hover:bg-slate-50'
              }`}
            >
              <Columns3 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => onChangeSubMenu('config_pricelists')}
              title="Daftar Harga Vendor"
              className="p-1.5 border-l border-slate-300 text-slate-500 hover:bg-slate-50"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => onChangeSubMenu('reporting')}
              title="Analisis Pembelian"
              className="p-1.5 border-l border-slate-300 text-slate-500 hover:bg-slate-50"
            >
              <BarChart3 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setViewMode('list')}
              title="Jadwal Order"
              className="p-1.5 border-l border-slate-300 text-slate-500 hover:bg-slate-50"
            >
              <Calendar className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => onChangeSubMenu('cmr')}
              title="Titipan Bahan Klien"
              className="p-1.5 border-l border-slate-300 text-slate-500 hover:bg-slate-50"
            >
              <Clock className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {isOrderMenu && viewMode === 'form' && !isCreatingNew && selectedPo && (
          <div className="flex items-center gap-2 text-xs text-slate-600 shrink-0">
            <span className="font-mono tabular-nums">
              {currentIdx + 1} / {data.purchaseOrders.length}
            </span>
            <div className="flex items-center border border-slate-300 rounded overflow-hidden bg-white">
              <button
                disabled={currentIdx <= 0}
                onClick={() => {
                  if (currentIdx > 0) setSelectedPoId(data.purchaseOrders[currentIdx - 1].id);
                }}
                className="p-1.5 hover:bg-slate-100 disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                disabled={currentIdx < 0 || currentIdx >= data.purchaseOrders.length - 1}
                onClick={() => {
                  if (currentIdx < data.purchaseOrders.length - 1) {
                    setSelectedPoId(data.purchaseOrders[currentIdx + 1].id);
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

      {/* BODY */}
      <div className="flex-1">
        {/* 1. PERMINTAAN PENAWARAN & ORDER PEMBELIAN */}
        {isOrderMenu && (
          <>
            {viewMode === 'list' && (
              <div className="bg-transparent min-h-[calc(100vh-96px)] flex flex-col">
                {/* 5 Left KPI Cards + 2 Right KPI Cards matching exact Odoo Purchase screenshots */}
                <div className="px-4 sm:px-5 py-3 border-b border-[#2E7D32]/12 dark:border-slate-700/80 flex flex-col xl:flex-row xl:items-center justify-between gap-3 bg-white/85 dark:bg-slate-900/70 backdrop-blur-xs">
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 flex-1">
                    <button
                      onClick={() => setKpiFilter(kpiFilter === 'rfq' ? 'all' : 'rfq')}
                      className={`px-4 py-2.5 rounded border text-center transition-colors ${
                        kpiFilter === 'rfq'
                          ? 'bg-[#2E7D32]/15 border-[#2E7D32] dark:bg-emerald-500/20 dark:border-emerald-400'
                          : 'bg-[#E5ECE6]/85 border-[#2E7D32]/15 hover:bg-[#DAE7DC] dark:bg-slate-800/90 dark:border-slate-700 dark:hover:bg-slate-700/80'
                      }`}
                    >
                      <div className="text-sm font-bold font-mono tabular-nums text-slate-800 dark:text-slate-100">
                        {countBaru}
                      </div>
                      <div className="text-[11px] font-medium text-slate-700 dark:text-slate-300 mt-0.5">Baru</div>
                    </button>

                    <button
                      onClick={() => setKpiFilter(kpiFilter === 'sent' ? 'all' : 'sent')}
                      className={`px-4 py-2.5 rounded border text-center transition-colors ${
                        kpiFilter === 'sent'
                          ? 'bg-[#2E7D32]/15 border-[#2E7D32] dark:bg-emerald-500/20 dark:border-emerald-400'
                          : 'bg-[#E5ECE6]/85 border-[#2E7D32]/15 hover:bg-[#DAE7DC] dark:bg-slate-800/90 dark:border-slate-700 dark:hover:bg-slate-700/80'
                      }`}
                    >
                      <div className="text-sm font-bold font-mono tabular-nums text-slate-800 dark:text-slate-100">
                        {countSent}
                      </div>
                      <div className="text-[11px] font-medium text-slate-700 dark:text-slate-300 mt-0.5">
                        PPw Dikirim
                      </div>
                    </button>

                    <button
                      onClick={() =>
                        setKpiFilter(kpiFilter === 'late_rfq' ? 'all' : 'late_rfq')
                      }
                      className={`px-4 py-2.5 rounded border text-center transition-colors ${
                        kpiFilter === 'late_rfq'
                          ? 'bg-rose-100 border-rose-400 dark:bg-rose-500/20 dark:border-rose-400'
                          : 'bg-[#E5ECE6]/85 border-[#2E7D32]/15 hover:bg-[#DAE7DC] dark:bg-slate-800/90 dark:border-slate-700 dark:hover:bg-slate-700/80'
                      }`}
                    >
                      <div className="text-sm font-bold font-mono tabular-nums text-slate-800 dark:text-slate-100">
                        {countLateRfq}
                      </div>
                      <div className="text-[11px] font-medium text-slate-700 dark:text-slate-300 mt-0.5">
                        PPw Terlambat
                      </div>
                    </button>

                    <button
                      onClick={() => setKpiFilter(kpiFilter === 'unacked' ? 'all' : 'unacked')}
                      className={`px-4 py-2.5 rounded border text-center transition-colors ${
                        kpiFilter === 'unacked'
                          ? 'bg-[#2E7D32]/15 border-[#2E7D32] dark:bg-emerald-500/20 dark:border-emerald-400'
                          : 'bg-[#E5ECE6]/85 border-[#2E7D32]/15 hover:bg-[#DAE7DC] dark:bg-slate-800/90 dark:border-slate-700 dark:hover:bg-slate-700/80'
                      }`}
                    >
                      <div className="text-sm font-bold font-mono tabular-nums text-slate-800 dark:text-slate-100">
                        {countUnacked}
                      </div>
                      <div className="text-[11px] font-medium text-slate-700 dark:text-slate-300 mt-0.5">
                        Tidak Diakui
                      </div>
                    </button>

                    <button
                      onClick={() =>
                        setKpiFilter(kpiFilter === 'late_receipt' ? 'all' : 'late_receipt')
                      }
                      className={`px-4 py-2.5 rounded border text-center transition-colors ${
                        kpiFilter === 'late_receipt'
                          ? 'bg-rose-100 border-rose-400 dark:bg-rose-500/20 dark:border-rose-400'
                          : 'bg-[#D6D9DF]/70 border-slate-300/70 hover:bg-[#D6D9DF] dark:bg-slate-800/90 dark:border-slate-700 dark:hover:bg-slate-700/80'
                      }`}
                    >
                      <div className="text-sm font-bold font-mono tabular-nums text-slate-800 dark:text-slate-100">
                        {countLateReceipt}
                      </div>
                      <div className="text-[11px] font-medium text-slate-700 dark:text-slate-300 mt-0.5">
                        Penerimaan Terlambat
                      </div>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 xl:w-72 shrink-0">
                    <div className="px-4 py-2.5 rounded bg-[#EBEDF0] dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 text-center">
                      <div className="text-sm font-bold font-mono tabular-nums text-slate-800 dark:text-slate-100">
                        {otdPercent} %
                      </div>
                      <div className="text-[11px] font-medium text-slate-600 dark:text-slate-300 mt-0.5">OTD</div>
                    </div>
                    <div className="px-4 py-2.5 rounded bg-[#EBEDF0] dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 text-center">
                      <div className="text-sm font-bold font-mono tabular-nums text-slate-800 dark:text-slate-100">
                        2.00
                      </div>
                      <div className="text-[11px] font-medium text-slate-600 dark:text-slate-300 mt-0.5">
                        Hari untuk Memesan
                      </div>
                    </div>
                  </div>
                </div>

                {/* Purchase Table matching exact screenshot columns */}
                <div className="erp-table-scroll flex-1 max-h-[calc(100vh-210px)]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="erp-sticky-thead">
                      <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 text-[12px] font-semibold text-slate-800 dark:text-slate-100">
                        <th className="w-10 py-2.5 px-3 sticky left-0 z-20 bg-slate-100 dark:bg-slate-900">
                          <input type="checkbox" className="rounded border-slate-300 dark:border-slate-600" />
                        </th>
                        <th className="py-2.5 px-3">Referensi</th>
                        <th className="py-2.5 px-3">Vendor</th>
                        {showBuyerCol && <th className="py-2.5 px-3">Pembeli</th>}
                        {showRfqDateCol && (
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
                        {showDeadlineCol && <th className="py-2.5 px-3">Deadline Order</th>}
                        {showActivityCol && <th className="py-2.5 px-3">Aktivitas</th>}
                        <th className="py-2.5 px-3 text-right">Total</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="w-10 py-2.5 px-3 text-right relative">
                          <button
                            onClick={() => setShowColMenu((p) => !p)}
                            className="p-1 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                            title="Atur Kolom"
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5" />
                          </button>

                          {showColMenu && (
                            <div className="absolute right-3 top-full mt-1 w-48 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded shadow-lg p-2 z-30 text-left font-normal text-slate-700 dark:text-slate-200">
                              <label className="flex items-center gap-2 px-2 py-1 hover:bg-slate-50 dark:hover:bg-slate-700/70 rounded cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={showBuyerCol}
                                  onChange={(e) => setShowBuyerCol(e.target.checked)}
                                />
                                Pembeli
                              </label>
                              <label className="flex items-center gap-2 px-2 py-1 hover:bg-slate-50 dark:hover:bg-slate-700/70 rounded cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={showRfqDateCol}
                                  onChange={(e) => setShowRfqDateCol(e.target.checked)}
                                />
                                Tanggal RFQ
                              </label>
                              <label className="flex items-center gap-2 px-2 py-1 hover:bg-slate-50 dark:hover:bg-slate-700/70 rounded cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={showDeadlineCol}
                                  onChange={(e) => setShowDeadlineCol(e.target.checked)}
                                />
                                Deadline Order
                              </label>
                              <label className="flex items-center gap-2 px-2 py-1 hover:bg-slate-50 dark:hover:bg-slate-700/70 rounded cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={showActivityCol}
                                  onChange={(e) => setShowActivityCol(e.target.checked)}
                                />
                                Aktivitas
                              </label>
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

                                return (
                                  <tr
                                    key={po.id}
                                    onClick={() => openFormForPo(po)}
                                    className="hover:bg-[#E6F2F3]/40 cursor-pointer transition-colors"
                                  >
                                    <td
                                      className="py-2.5 px-3"
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      <input
                                        type="checkbox"
                                        className="rounded border-slate-300"
                                      />
                                    </td>
                                    <td className="py-2.5 px-3 font-mono font-semibold text-emerald-700 dark:text-emerald-400 hover:dark:text-emerald-300">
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
                                    <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-slate-100">
                                      {supplier?.name || '-'}
                                    </td>
                                    {showBuyerCol && (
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
                                    {showRfqDateCol && (
                                      <td className="py-2.5 px-3 font-mono whitespace-nowrap text-slate-600 dark:text-slate-300">
                                        {po.createdAt ? formatDate(po.createdAt) : '-'}
                                      </td>
                                    )}
                                    {showDeadlineCol && (
                                      <td
                                        className={`py-2.5 px-3 font-mono ${
                                          isLate
                                            ? 'text-red-600 dark:text-rose-400 font-medium'
                                            : 'text-slate-600 dark:text-slate-300'
                                        }`}
                                      >
                                        {formatDate(po.expectedDate)}
                                      </td>
                                    )}
                                    {showActivityCol && (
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
                                        {po.vendorRef && (
                                          <span className="ml-1.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                            · Ref: {po.vendorRef}
                                          </span>
                                        )}
                                        {mo ? (
                                          <span className="ml-1.5 font-mono text-[11px] text-teal-700 dark:text-teal-400">
                                            · {mo.moNumber}
                                          </span>
                                        ) : null}
                                      </td>
                                    )}
                                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                                      {formatIDR(po.totalCost)}
                                    </td>
                                    <td className="py-2.5 px-3">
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
                                                  : po.state === 'cancelled'
                                                    ? 'bg-slate-100 border-slate-200 text-slate-600 dark:bg-slate-700/60 dark:border-slate-600 dark:text-slate-300'
                                                    : `bg-slate-100 border-slate-200 dark:bg-slate-700/60 dark:border-slate-600 ${st.tone}`
                                        }`}
                                      >
                                        {st.label}
                                      </span>
                                    </td>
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
    </div>
  );
}
