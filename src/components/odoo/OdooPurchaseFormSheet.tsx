import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  Factory,
  Loader2,
  Lock,
  Mail,
  PackageCheck,
  Plus,
  SlidersHorizontal,
  Trash2,
  Truck,
  Unlock,
  X,
} from 'lucide-react';
import { ErpWorkspace, GoodsReceipt, PoMessage, PurchaseOrder } from '../../types/erp';
import {
  formatDate,
  formatIDR,
  formatQty,
  getStateLabel,
  GR_STATUS_LABEL as SHARED_GR_STATUS_LABEL,
  PO_STATE_LABEL,
} from '../../lib/format';
import { useI18n } from '../../lib/i18n';
import {
  OdooMany2One,
  type LookupPartnerItem,
  type LookupProductItem,
} from './OdooMany2One';
import { OdooAppKey } from './OdooAppSwitcher';
import { DocumentPdfActionGroup } from './DocumentPdfActionGroup';
import { CreatePoMessagePayload, OdooPurchaseChatter } from './OdooPurchaseChatter';

const PURCHASE_VENDOR_PARAMS = { type: 'supplier' } as const;
const PURCHASE_ALL_PARTNER_PARAMS = { type: 'all' } as const;
const PURCHASE_PRODUCT_PARAMS = { type: 'purchasable' } as const;
const PURCHASE_MAKLON_PRODUCT_PARAMS = { type: 'all' } as const;

export interface PurchaseOrderLinePayload {
  productId: number | null;
  sourceSoLineId?: number | null;
  description: string;
  uom: string;
  qtyOrdered: number;
  unitCost: number;
  taxRate: number;
}

export interface PurchaseOrderPayload {
  supplierId?: number | null;
  productId?: number | null;
  qty?: number;
  unitCost?: number;
  expectedDate: string;
  sourceMoId?: number | null;
  sourceSalesOrderId?: number | null;
  sourcePrIds?: number[];
  poScope?: 'trading_procurement' | 'intercompany_maklon' | 'shi_operational';
  buyerCompanyId?: number | null;
  deliveryWarehouseId?: number | null;
  deliveryLocationCode?: string | null;
  shippingAddress?: string | null;
  vendorRef?: string | null;
  notes?: string | null;
  state?: 'rfq' | 'sent' | 'ordered';
  lines?: PurchaseOrderLinePayload[];
}

interface PoLineRow extends PurchaseOrderLinePayload {
  key: string;
  poLineId?: number | null;
}

interface OdooPurchaseFormSheetProps {
  data: ErpWorkspace;
  selectedPo: PurchaseOrder | null;
  isNew: boolean;
  busyId: string | null;
  initialDraft?: {
    productId?: number | null;
    qty?: number;
    sourceMoId?: number | null;
    sourcePrIds?: number[];
    buyerCompanyId?: number | null;
    poScope?: 'trading_procurement' | 'intercompany_maklon' | 'shi_operational';
    notes?: string;
    lines?: PurchaseOrderLinePayload[];
  } | null;
  onSaveNewPo: (payload: PurchaseOrderPayload) => Promise<number | void>;
  onUpdatePo: (poId: number, payload: PurchaseOrderPayload) => Promise<void>;
  onUpdatePoState: (poId: number, state: string) => Promise<void>;
  onReceivePo: (poId: number) => Promise<void>;
  onCreateShiSoFromPo?: (poId: number) => Promise<number | void>;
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
  onJumpToApp: (app: OdooAppKey) => void;
}

const PO_STEPS = [
  { key: 'rfq', labelKey: 'purchase.form.stepRfq' },
  { key: 'sent', labelKey: 'purchase.form.stepSent' },
  { key: 'ordered', labelKey: 'purchase.form.stepOrdered' },
  { key: 'locked', labelKey: 'purchase.form.stepLocked' },
];

const GR_STATUS_CLS: Record<string, string> = {
  completed:
    'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-500/20 dark:border-emerald-500/35 dark:text-emerald-300',
  qc_pending:
    'bg-amber-50 border-amber-200 text-amber-800 dark:bg-amber-500/20 dark:border-amber-500/35 dark:text-amber-300',
  qc_in_progress:
    'bg-sky-50 border-sky-200 text-sky-800 dark:bg-sky-500/20 dark:border-sky-500/35 dark:text-sky-300',
  quarantined:
    'bg-amber-50 border-amber-200 text-amber-800 dark:bg-amber-500/20 dark:border-amber-500/35 dark:text-amber-300',
  rejected:
    'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-500/20 dark:border-rose-500/35 dark:text-rose-300',
  draft:
    'bg-slate-100 border-slate-200 text-slate-700 dark:bg-slate-700/60 dark:border-slate-600 dark:text-slate-300',
};

function defaultDeadlineIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function OdooPurchaseFormSheet({
  data,
  selectedPo,
  isNew,
  busyId,
  initialDraft,
  onSaveNewPo,
  onUpdatePo,
  onUpdatePoState,
  onReceivePo,
  onCreateShiSoFromPo,
  onCreateVendorBillFromPo,
  onOpenVendorBills,
  onOpenSalesOrder,
  onOpenReceipts,
  onLoadPoMessages,
  onCreatePoMessage,
  onTogglePoActivity,
  onJumpToApp,
}: OdooPurchaseFormSheetProps) {
  const { t, language } = useI18n();
  const isTradingCompany = data.activeCompany?.companyRole === 'trading';
  const isShiCompany = data.activeCompany?.companyRole === 'manufacturer_maklon';

  const companyCatalog = [...(data.allCompanies || []), ...(data.companies || [])];
  const companyMap = new Map(companyCatalog.map((c) => [c.id, c]));
  const shiCompany = companyCatalog.find((c) => c.companyRole === 'manufacturer_maklon');
  const tradingCompanies = Array.from(
    new Map(
      companyCatalog
        .filter((c) => c.companyRole === 'trading')
        .map((c) => [c.id, c])
    ).values()
  );
  const defaultTradingCompany = isTradingCompany
    ? data.activeCompany ?? tradingCompanies[0]
    : tradingCompanies[0];
  const defaultShiShippingAddress = shiCompany
    ? [shiCompany.legalName, shiCompany.address].filter(Boolean).join(' — ')
    : 'Gudang PT Sentra Herbal Internasional (WH-SHI/RM)';
  const shiPartner = shiCompany
    ? data.partners.find(
        (p) => p.linkedCompanyId === shiCompany.id || p.name === shiCompany.legalName
      )
    : undefined;

  const suppliers = data.partners.filter(
    (p) => p.partnerType === 'supplier' || p.partnerType === 'both'
  );
  const purchasableProducts = data.products.filter(
    (p) =>
      p.canPurchase !== false &&
      (p.category !== 'finished_good' || (p.routes || []).includes('buy'))
  );
  const productOptions = purchasableProducts.length > 0 ? purchasableProducts : data.products;
  const maklonProducts = data.products.filter(
    (p) => p.category === 'finished_good' || p.canSell !== false || p.canPurchase !== false
  );
  const maklonProductOptions = maklonProducts.length > 0 ? maklonProducts : data.products;
  const supplierOptions = suppliers.length > 0 ? suppliers : data.partners;

  const defaultScope: 'trading_procurement' | 'intercompany_maklon' | 'shi_operational' =
    isTradingCompany || tradingCompanies.length > 0 ? 'trading_procurement' : 'shi_operational';

  const defaultTax = data.appSettings?.defaultTaxRate ?? 11;

  const [poScope, setPoScope] = useState<
    'trading_procurement' | 'intercompany_maklon' | 'shi_operational'
  >(
    (selectedPo?.poScope as 'trading_procurement' | 'intercompany_maklon' | 'shi_operational') ||
      defaultScope
  );
  const [buyerCompanyId, setBuyerCompanyId] = useState<number | null>(
    selectedPo?.buyerCompanyId ??
      selectedPo?.companyId ??
      initialDraft?.buyerCompanyId ??
      defaultTradingCompany?.id ??
      data.activeCompany?.id ??
      null
  );
  const [sourcePrIds, setSourcePrIds] = useState<number[]>(initialDraft?.sourcePrIds || []);
  const [deliveryLocationCode, setDeliveryLocationCode] = useState<string>(
    selectedPo?.deliveryLocationCode || 'WH-SHI/RM'
  );
  const [shippingAddress, setShippingAddress] = useState<string>(
    selectedPo?.shippingAddress || defaultShiShippingAddress
  );
  const [supplierId, setSupplierId] = useState<number>(
    selectedPo?.supplierId || supplierOptions[0]?.id || 0
  );
  const [poLines, setPoLines] = useState<PoLineRow[]>([
    {
      key: 'init-1',
      poLineId: null,
      productId: selectedPo?.productId ?? productOptions[0]?.id ?? null,
      sourceSoLineId: null,
      description:
        (selectedPo?.productId
          ? data.products.find((p) => p.id === selectedPo.productId)?.name
          : productOptions[0]?.name) || 'Item PO',
      uom:
        (selectedPo?.productId
          ? data.products.find((p) => p.id === selectedPo.productId)?.uom
          : productOptions[0]?.uom) || 'Unit',
      qtyOrdered: selectedPo ? Number(selectedPo.qty) : 10,
      unitCost: selectedPo ? selectedPo.unitCost : productOptions[0]?.unitCost || 0,
      taxRate: defaultTax,
    },
  ]);
  const [expectedDate, setExpectedDate] = useState<string>(
    selectedPo?.expectedDate || defaultDeadlineIso(5)
  );
  const [sourceMoId, setSourceMoId] = useState<number | null>(selectedPo?.sourceMoId || null);
  const [sourceSalesOrderId, setSourceSalesOrderId] = useState<number | null>(
    selectedPo?.sourceSalesOrderId || null
  );
  const [vendorRef, setVendorRef] = useState<string>(selectedPo?.vendorRef || '');
  const [notes, setNotes] = useState<string>(selectedPo?.notes || '');
  const [paymentTerm, setPaymentTerm] = useState<string>('14 Hari');
  const [incoterm, setIncoterm] = useState<string>('EXW - Pabrik / Gudang Supplier');

  const [tab, setTab] = useState<'products' | 'other'>('products');
  const [showColMenu, setShowColMenu] = useState(false);
  const [showTaxCol, setShowTaxCol] = useState(true);
  const [showUomCol, setShowUomCol] = useState(true);
  const [showReceivedCol, setShowReceivedCol] = useState(true);
  const [showBilledCol, setShowBilledCol] = useState(true);

  const [relatedModal, setRelatedModal] = useState<'receipts' | 'backorders' | null>(null);

  useEffect(() => {
    if (isNew) {
      const defSup = supplierOptions[0]?.id || 0;
      const draftProd = initialDraft?.productId
        ? data.products.find((p) => p.id === initialDraft.productId) || productOptions[0]
        : productOptions[0];
      const draftQty =
        initialDraft?.qty && initialDraft.qty > 0 ? Number(initialDraft.qty) : 10;
      const initScope =
        initialDraft?.poScope ||
        (initialDraft?.sourcePrIds?.length
          ? 'trading_procurement'
          : isTradingCompany || tradingCompanies.length > 0
            ? 'trading_procurement'
            : 'shi_operational');
      setPoScope(initScope);
      setBuyerCompanyId(
        initialDraft?.buyerCompanyId ??
          (initScope === 'shi_operational'
            ? shiCompany?.id ?? data.activeCompany?.id ?? null
            : defaultTradingCompany?.id ?? data.activeCompany?.id ?? null)
      );
      setSourcePrIds(initialDraft?.sourcePrIds || []);
      setDeliveryLocationCode('WH-SHI/RM');
      setShippingAddress(defaultShiShippingAddress);
      setSupplierId(defSup);
      if (initialDraft?.lines && initialDraft.lines.length > 0) {
        setPoLines(
          initialDraft.lines.map((l, idx) => ({
            key: `draft-${Date.now()}-${idx}`,
            poLineId: null,
            productId: l.productId ?? null,
            sourceSoLineId: l.sourceSoLineId ?? null,
            description: l.description || 'Item PO',
            uom: l.uom || 'Unit',
            qtyOrdered: Number(l.qtyOrdered || 1),
            unitCost: Number(l.unitCost || 0),
            taxRate: l.taxRate ?? defaultTax,
          }))
        );
      } else {
        setPoLines([
          {
            key: `new-${Date.now()}`,
            poLineId: null,
            productId: draftProd?.id ?? null,
            sourceSoLineId: null,
            description: draftProd?.name || 'Item PO',
            uom: draftProd?.uom || 'Unit',
            qtyOrdered: draftQty,
            unitCost: draftProd?.unitCost || 0,
            taxRate: defaultTax,
          },
        ]);
      }
      setExpectedDate(defaultDeadlineIso(5));
      setSourceMoId(initialDraft?.sourceMoId ?? null);
      setSourceSalesOrderId(null);
      setVendorRef('');
      setNotes(initialDraft?.notes || '');
    } else if (selectedPo) {
      const scope =
        (selectedPo.poScope as
          | 'trading_procurement'
          | 'intercompany_maklon'
          | 'shi_operational') || defaultScope;
      setPoScope(scope);
      setBuyerCompanyId(selectedPo.buyerCompanyId ?? selectedPo.companyId ?? null);
      let parsedPrIds: number[] = [];
      if (selectedPo.sourcePrIdsJson) {
        try {
          const parsed = JSON.parse(selectedPo.sourcePrIdsJson);
          if (Array.isArray(parsed)) parsedPrIds = parsed.map(Number).filter(Boolean);
        } catch {
          parsedPrIds = [];
        }
      }
      setSourcePrIds(parsedPrIds);
      setDeliveryLocationCode(selectedPo.deliveryLocationCode || 'WH-SHI/RM');
      setShippingAddress(selectedPo.shippingAddress || defaultShiShippingAddress);
      setSupplierId(selectedPo.supplierId);
      setExpectedDate(selectedPo.expectedDate);
      setSourceMoId(selectedPo.sourceMoId);
      setSourceSalesOrderId(selectedPo.sourceSalesOrderId ?? null);
      setVendorRef(selectedPo.vendorRef || '');
      setNotes(selectedPo.notes || '');

      const matchedLines = (data.purchaseOrderLines || [])
        .filter((l) => l.purchaseOrderId === selectedPo.id)
        .sort((a, b) => a.lineOrder - b.lineOrder || a.id - b.id);

      if (matchedLines.length > 0) {
        setPoLines(
          matchedLines.map((l) => ({
            key: `line-${l.id}`,
            poLineId: l.id,
            productId: l.productId ?? null,
            sourceSoLineId: l.sourceSoLineId ?? null,
            description: l.description,
            uom: l.uom || 'Unit',
            qtyOrdered: Number(l.qtyOrdered || 1),
            unitCost: Number(l.unitCost || 0),
            taxRate: Number(l.taxRate || 0),
          }))
        );
      } else {
        const legacyProd = selectedPo.productId
          ? data.products.find((p) => p.id === selectedPo.productId)
          : undefined;
        setPoLines([
          {
            key: `legacy-${selectedPo.id}`,
            poLineId: null,
            productId: selectedPo.productId ?? null,
            sourceSoLineId: null,
            description: legacyProd?.name || 'Item PO',
            uom: legacyProd?.uom || 'Unit',
            qtyOrdered: Number(selectedPo.qty || 1),
            unitCost: Number(selectedPo.unitCost || 0),
            taxRate: 0,
          },
        ]);
      }
    }
    setTab('products');
    setRelatedModal(null);
  }, [isNew, selectedPo?.id, data.purchaseOrderLines?.length, initialDraft]);

  const partnerMap = new Map(data.partners.map((p) => [p.id, p]));
  const productMap = new Map(data.products.map((p) => [p.id, p]));
  const moMap = new Map(data.manufacturingOrders.map((m) => [m.id, m]));
  const soMap = new Map(data.salesOrders.map((s) => [s.id, s]));

  const isIntercompanyMaklon = poScope === 'intercompany_maklon';
  const isReadOnlyIntercompanyAtShi = Boolean(
    !isNew && isShiCompany && selectedPo?.poScope === 'intercompany_maklon'
  );
  const isPoLockedState = !isNew && selectedPo?.state === 'locked';
  const isLocked =
    (!isNew &&
      (selectedPo?.state === 'received' ||
        selectedPo?.state === 'locked' ||
        selectedPo?.state === 'cancelled')) ||
    isReadOnlyIntercompanyAtShi;

  // Real Goods Receipts & Back Orders for selected PO
  const poGoodsReceipts = useMemo<GoodsReceipt[]>(() => {
    if (!selectedPo) return [];
    return (data.goodsReceipts || [])
      .filter((gr) => gr.poId === selectedPo.id)
      .sort((a, b) => (a.receivedDate || '').localeCompare(b.receivedDate || '') || a.id - b.id);
  }, [data.goodsReceipts, selectedPo]);

  const grLinesByGrId = useMemo(() => {
    const map = new Map<number, NonNullable<typeof data.goodsReceiptLines>>();
    for (const line of data.goodsReceiptLines || []) {
      const list = map.get(line.goodsReceiptId) || [];
      list.push(line);
      map.set(line.goodsReceiptId, list);
    }
    return map;
  }, [data.goodsReceiptLines]);

  const poGrLines = useMemo(() => {
    const grIds = new Set(poGoodsReceipts.map((gr) => gr.id));
    return (data.goodsReceiptLines || []).filter((l) => grIds.has(l.goodsReceiptId));
  }, [data.goodsReceiptLines, poGoodsReceipts]);

  const isGrBackorder = (gr: GoodsReceipt, idx: number): boolean => {
    if (idx > 0) return true;
    if (gr.status === 'rejected' || gr.status === 'quarantined') return true;
    const lines = grLinesByGrId.get(gr.id) || [];
    const ordered = lines.reduce((s, l) => s + Number(l.qtyOrderedRef || 0), 0);
    const received = lines.reduce((s, l) => s + Number(l.qtyReceived || 0), 0);
    return ordered > 0 && received < ordered;
  };

  const poBackorders = useMemo(
    () => poGoodsReceipts.filter((gr, idx) => isGrBackorder(gr, idx)),
    [poGoodsReceipts, grLinesByGrId]
  );

  const hasCompletedReceipt =
    selectedPo?.state === 'received' ||
    poGoodsReceipts.some((gr) => gr.status === 'completed');

  const receiptCount =
    poGoodsReceipts.length > 0 ? poGoodsReceipts.length : selectedPo?.state === 'received' ? 1 : 0;
  const backorderCount = poBackorders.length;

  // Confirmation Date (real audit log `confirm_po`) & Arrival Date (real GR `receivedDate`)
  const confirmationDate = useMemo(() => {
    if (!selectedPo) return null;
    const confirmLogs = (data.auditLogs || [])
      .filter(
        (log) =>
          log.entityType === 'purchase_order' &&
          log.entityId === selectedPo.id &&
          log.action === 'confirm_po' &&
          log.createdAt
      )
      .sort((a, b) => new Date(a.createdAt!).getTime() - new Date(b.createdAt!).getTime());
    return confirmLogs[0]?.createdAt ?? null;
  }, [data.auditLogs, selectedPo]);

  const arrivalDate = useMemo(() => {
    if (poGoodsReceipts.length === 0) return null;
    const dates = poGoodsReceipts
      .map((gr) => gr.receivedDate)
      .filter((d): d is string => Boolean(d))
      .sort();
    return dates[dates.length - 1] ?? null;
  }, [poGoodsReceipts]);

  // Real Vendor Bills & Billed quantities per PO line
  const poVendorBills = useMemo(() => {
    if (!selectedPo) return [];
    return data.invoices.filter(
      (inv) =>
        inv.purchaseOrderId === selectedPo.id &&
        inv.moveType === 'in_bill' &&
        inv.state !== 'cancelled'
    );
  }, [data.invoices, selectedPo]);

  const existingVendorBill = poVendorBills[0];

  const poBillLines = useMemo(() => {
    const billIds = new Set(poVendorBills.map((b) => b.id));
    return (data.invoiceLines || []).filter((l) => billIds.has(l.invoiceId));
  }, [data.invoiceLines, poVendorBills]);

  const getLineReceivedQty = (row: PoLineRow): number => {
    if (!selectedPo) return 0;
    if (poGrLines.length === 0) {
      return selectedPo.state === 'received' ? Number(row.qtyOrdered || 0) : 0;
    }
    const byLineId = row.poLineId
      ? poGrLines.filter((l) => l.poLineId === row.poLineId)
      : [];
    const matched =
      byLineId.length > 0
        ? byLineId
        : row.productId
          ? poGrLines.filter((l) => !l.poLineId && l.productId === row.productId)
          : [];
    return matched.reduce((s, l) => s + Number(l.qtyReceived || 0), 0);
  };

  const getLineBilledQty = (row: PoLineRow): number => {
    if (!selectedPo || poVendorBills.length === 0) return 0;
    if (poBillLines.length === 0) {
      const billedRatio = Math.min(
        1,
        poVendorBills.reduce((s, b) => s + b.amount, 0) / Math.max(1, selectedPo.totalCost)
      );
      return Number((Number(row.qtyOrdered || 0) * billedRatio).toFixed(2));
    }
    const byLineId = row.poLineId
      ? poBillLines.filter((l) => l.poLineId === row.poLineId)
      : [];
    const matched =
      byLineId.length > 0
        ? byLineId
        : row.productId
          ? poBillLines.filter((l) => !l.poLineId && l.productId === row.productId)
          : [];
    return matched.reduce((s, l) => s + Number(l.qty || 0), 0);
  };

  const existingShiSo = selectedPo
    ? data.salesOrders.find(
        (s) => s.sourceIntercompanyPoId === selectedPo.id && s.state !== 'cancelled'
      )
    : undefined;
  const buyerCompany = selectedPo
    ? companyMap.get(selectedPo.buyerCompanyId ?? selectedPo.companyId ?? 0)
    : buyerCompanyId
      ? companyMap.get(buyerCompanyId)
      : undefined;

  const tradingCustomerSos = data.salesOrders.filter(
    (s) =>
      s.state !== 'draft' &&
      s.state !== 'cancelled' &&
      s.soScope !== 'shi_maklon_service' &&
      (!data.activeCompany?.id || s.companyId === data.activeCompany.id)
  );

  const rowProductChoices = isIntercompanyMaklon ? maklonProductOptions : productOptions;

  const subtotalBeforeTax = poLines.reduce(
    (sum, l) => sum + Math.round((Number(l.qtyOrdered) || 0) * (Number(l.unitCost) || 0)),
    0
  );
  const taxAmount = poLines.reduce((sum, l) => {
    const base = Math.round((Number(l.qtyOrdered) || 0) * (Number(l.unitCost) || 0));
    return sum + Math.round((base * (Number(l.taxRate) || 0)) / 100);
  }, 0);
  const grandTotal = subtotalBeforeTax + taxAmount;

  const accentColor = data.appSettings?.accentColor || '#2E7D32';
  const buyerName = data.user.displayName || data.user.email || t('purchase.form.defaultBuyer');

  const handleScopeChange = (
    nextScope: 'trading_procurement' | 'intercompany_maklon' | 'shi_operational'
  ) => {
    setPoScope(nextScope);
    if (nextScope === 'shi_operational') {
      setBuyerCompanyId(shiCompany?.id ?? data.activeCompany?.id ?? null);
    } else if (nextScope === 'trading_procurement') {
      setBuyerCompanyId(defaultTradingCompany?.id ?? data.activeCompany?.id ?? null);
    }
    if (nextScope === 'intercompany_maklon') {
      if (shiPartner) setSupplierId(shiPartner.id);
      const defFg = maklonProductOptions[0];
      setPoLines((prev) =>
        prev.length > 0
          ? prev.map((l) => ({ ...l, taxRate: 0 }))
          : [
              {
                key: `mk-${Date.now()}`,
                poLineId: null,
                productId: defFg?.id ?? null,
                sourceSoLineId: null,
                description: defFg?.name || 'Jasa Maklon Produk Jadi',
                uom: defFg?.uom || 'Unit',
                qtyOrdered: 100,
                unitCost: defFg?.unitCost || 0,
                taxRate: 0,
              },
            ]
      );
    } else {
      setSourceSalesOrderId(null);
    }
  };

  const handleSelectSourceTradingSo = (nextSoIdStr: string) => {
    const nextSoId = nextSoIdStr ? Number(nextSoIdStr) : null;
    setSourceSalesOrderId(nextSoId);
    if (!nextSoId) return;

    const so = soMap.get(nextSoId);
    if (!so) return;
    setVendorRef(so.orderNumber);
    if (so.commitmentDate) setExpectedDate(so.commitmentDate);

    const soLines = (data.salesOrderLines || [])
      .filter((l) => l.salesOrderId === so.id && l.lineType === 'product' && l.productId)
      .sort((a, b) => a.lineOrder - b.lineOrder || a.id - b.id);

    if (soLines.length > 0) {
      setPoLines(
        soLines.map((l, idx) => {
          const prod = l.productId ? productMap.get(l.productId) : undefined;
          const cost =
            l.maklonFeePerUnit && l.maklonFeePerUnit > 0
              ? l.maklonFeePerUnit
              : prod?.unitCost || l.unitPrice || 0;
          return {
            key: `so-line-${l.id}-${idx}`,
            poLineId: null,
            productId: l.productId,
            sourceSoLineId: l.id,
            description: l.description || prod?.name || 'Jasa Maklon',
            uom: l.uom || prod?.uom || 'Unit',
            qtyOrdered: Number(l.qtyOrdered || 1),
            unitCost: cost,
            taxRate: 0,
          };
        })
      );
    } else if (so.productId) {
      const prod = productMap.get(so.productId);
      setPoLines([
        {
          key: `so-hdr-${so.id}`,
          poLineId: null,
          productId: so.productId,
          sourceSoLineId: null,
          description: prod?.name || 'Jasa Maklon Produk Jadi',
          uom: prod?.uom || 'Unit',
          qtyOrdered: Number(so.qtyOrdered || 1),
          unitCost: prod?.unitCost || so.unitPrice || 0,
          taxRate: 0,
        },
      ]);
    }
  };

  const handleLineProductChange = (
    key: string,
    newProdId: number,
    lookupProd?: LookupProductItem | null
  ) => {
    const prod = productMap.get(newProdId);
    setPoLines((prev) =>
      prev.map((row) =>
        row.key === key
          ? {
              ...row,
              productId: newProdId || null,
              description: prod?.name || lookupProd?.name || row.description,
              uom: prod?.uom || lookupProd?.uom || row.uom,
              unitCost: prod?.unitCost ?? lookupProd?.unitCost ?? row.unitCost,
            }
          : row
      )
    );
  };

  const handleLineChange = (key: string, patch: Partial<PoLineRow>) => {
    setPoLines((prev) => prev.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  };

  const handleAddLine = () => {
    setPoLines((prev) => [
      ...prev,
      {
        key: `line-${Date.now()}-${prev.length}`,
        poLineId: null,
        productId: null,
        sourceSoLineId: null,
        description: '',
        uom: 'Unit',
        qtyOrdered: 10,
        unitCost: 0,
        taxRate: isIntercompanyMaklon ? 0 : defaultTax,
      },
    ]);
  };

  const handleRemoveLine = (key: string) => {
    setPoLines((prev) => (prev.length > 1 ? prev.filter((r) => r.key !== key) : prev));
  };

  const handleClickReceiptsSmartBtn = () => {
    if (!selectedPo) return;
    if (onOpenReceipts) {
      const navigated = onOpenReceipts(selectedPo.poNumber, false);
      if (navigated !== false) return;
    }
    setRelatedModal('receipts');
  };

  const handleClickBackordersSmartBtn = () => {
    if (!selectedPo) return;
    if (onOpenReceipts && backorderCount > 0) {
      const navigated = onOpenReceipts(selectedPo.poNumber, true);
      if (navigated !== false) return;
    }
    setRelatedModal('backorders');
  };

  const validLines = poLines.filter(
    (l) => Number(l.qtyOrdered) > 0 && (Boolean(l.productId) || Boolean(l.description.trim()))
  );
  const canSubmitPo = (Boolean(supplierId) || isIntercompanyMaklon) && validLines.length > 0;

  const buildPayload = (stateOverride?: 'rfq' | 'sent' | 'ordered'): PurchaseOrderPayload => {
    const first = validLines[0] || poLines[0];
    return {
      supplierId: supplierId || null,
      productId: first?.productId ?? null,
      qty: first?.qtyOrdered ?? 1,
      unitCost: first?.unitCost ?? 0,
      expectedDate,
      sourceMoId: isIntercompanyMaklon ? null : sourceMoId,
      sourceSalesOrderId: isIntercompanyMaklon ? sourceSalesOrderId : null,
      ...(isNew && sourcePrIds.length > 0 ? { sourcePrIds } : {}),
      poScope,
      buyerCompanyId:
        poScope === 'trading_procurement'
          ? buyerCompanyId ?? defaultTradingCompany?.id ?? null
          : undefined,
      deliveryLocationCode: isIntercompanyMaklon
        ? null
        : deliveryLocationCode.trim() || 'WH-SHI/RM',
      shippingAddress: isIntercompanyMaklon
        ? null
        : shippingAddress.trim() || defaultShiShippingAddress,
      vendorRef: vendorRef.trim() || null,
      notes: notes.trim() || null,
      lines: validLines.map((l) => ({
        productId: l.productId,
        sourceSoLineId: l.sourceSoLineId ?? null,
        description: l.description,
        uom: l.uom,
        qtyOrdered: Number(l.qtyOrdered),
        unitCost: Number(l.unitCost),
        taxRate: Number(l.taxRate || 0),
      })),
      ...(stateOverride ? { state: stateOverride } : {}),
    };
  };

  const activeState = isNew ? 'rfq' : selectedPo?.state || 'rfq';
  const statusbarActiveKey =
    activeState === 'received' ? 'ordered' : activeState === 'locked' ? 'locked' : activeState;

  const canReceiveProducts =
    !isNew &&
    selectedPo &&
    !isIntercompanyMaklon &&
    !isTradingCompany &&
    (selectedPo.state === 'ordered' || (selectedPo.state === 'locked' && !hasCompletedReceipt));

  const canCreateBillTrading =
    !isNew &&
    selectedPo &&
    isTradingCompany &&
    !isIntercompanyMaklon &&
    (selectedPo.state === 'ordered' ||
      selectedPo.state === 'received' ||
      selectedPo.state === 'locked');

  const unlockTargetState = hasCompletedReceipt ? 'received' : 'ordered';
  const modalRows = relatedModal === 'backorders' ? poBackorders : poGoodsReceipts;

  return (
    <>
      <div className="max-w-[1440px] mx-auto grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_360px] gap-4 items-start">
        <div className="min-w-0 space-y-3">
          {/* Action Bar + Odoo Statusbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {isNew ? (
            <>
              <button
                disabled={busyId === 'save-po' || !canSubmitPo}
                onClick={() => onSaveNewPo(buildPayload('rfq'))}
                className="px-3.5 py-1.5 text-xs font-semibold text-white rounded disabled:opacity-50"
                style={{ backgroundColor: accentColor }}
              >
                {isIntercompanyMaklon ? t('purchase.form.saveDraftMaklon') : t('purchase.form.saveRfq')}
              </button>
              <button
                disabled={busyId === 'save-po' || !canSubmitPo}
                onClick={() => onSaveNewPo(buildPayload('sent'))}
                className="px-3.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 rounded inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <Mail className="w-3.5 h-3.5" />{' '}
                {isIntercompanyMaklon ? t('purchase.form.sendToShi') : t('purchase.form.sendByEmail')}
              </button>
              <button
                disabled={busyId === 'save-po' || !canSubmitPo}
                onClick={() => onSaveNewPo(buildPayload('ordered'))}
                className="px-3.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 rounded inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-wait active:scale-95 transition-transform"
              >
                {busyId === 'save-po' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {busyId === 'save-po' ? t('purchase.form.processing') : t('purchase.form.confirmOrder')}
                </span>
              </button>
            </>
          ) : selectedPo ? (
            <>
              {/* PT SHI viewing incoming Trading Maklon PO -> Read-only + Create/Open SHI SO CTA */}
              {isReadOnlyIntercompanyAtShi ? (
                <>
                  {existingShiSo ? (
                    onOpenSalesOrder && (
                      <button
                        onClick={() => onOpenSalesOrder(existingShiSo.id)}
                        className="px-3.5 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5"
                        style={{ backgroundColor: '#017E84' }}
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>{t('purchase.form.openShiSo', { doc: existingShiSo.orderNumber })}</span>
                      </button>
                    )
                  ) : (
                    onCreateShiSoFromPo &&
                    (selectedPo.state === 'sent' || selectedPo.state === 'ordered') && (
                      <button
                        disabled={busyId === `shi-so-from-po-${selectedPo.id}`}
                        onClick={() => onCreateShiSoFromPo(selectedPo.id)}
                        className="px-3.5 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-wait"
                        style={{ backgroundColor: accentColor }}
                      >
                        {busyId === `shi-so-from-po-${selectedPo.id}` ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Factory className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {busyId === `shi-so-from-po-${selectedPo.id}`
                            ? t('purchase.form.creatingShiSo')
                            : t('purchase.form.createShiSo')}
                        </span>
                      </button>
                    )
                  )}
                </>
              ) : (
                <>
                  {!isLocked && (
                    <button
                      disabled={busyId === 'save-po' || !canSubmitPo}
                      onClick={() => onUpdatePo(selectedPo.id, buildPayload())}
                      className="px-3.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 rounded inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-wait active:scale-95 transition-transform"
                    >
                      {busyId === 'save-po' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>{busyId === 'save-po' ? t('common.saving') : t('common.save')}</span>
                    </button>
                  )}

                  {(selectedPo.state === 'rfq' || selectedPo.state === 'sent') && (
                    <>
                      {selectedPo.state === 'rfq' && (
                        <button
                          disabled={busyId === `order-po-${selectedPo.id}`}
                          onClick={() => onUpdatePoState(selectedPo.id, 'sent')}
                          className="px-3.5 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-wait active:scale-95 transition-transform"
                          style={{ backgroundColor: accentColor }}
                        >
                          {busyId === `order-po-${selectedPo.id}` ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Mail className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {busyId === `order-po-${selectedPo.id}`
                              ? t('purchase.form.processing')
                              : isIntercompanyMaklon
                                ? t('purchase.form.sendToShi')
                                : t('purchase.form.sendByEmail')}
                          </span>
                        </button>
                      )}
                      <button
                        disabled={busyId === `order-po-${selectedPo.id}`}
                        onClick={() => onUpdatePoState(selectedPo.id, 'ordered')}
                        className="px-3.5 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-wait active:scale-95 transition-transform"
                        style={{
                          backgroundColor: selectedPo.state === 'sent' ? accentColor : '#017E84',
                        }}
                      >
                        {busyId === `order-po-${selectedPo.id}` && (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        )}
                        <span>
                          {busyId === `order-po-${selectedPo.id}`
                            ? t('purchase.form.confirming')
                            : t('purchase.form.confirmOrder')}
                        </span>
                      </button>
                    </>
                  )}

                  {canReceiveProducts && (
                    <button
                      disabled={busyId === `receive-po-${selectedPo.id}`}
                      onClick={() => onReceivePo(selectedPo.id)}
                      className="px-3.5 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-wait active:scale-95 transition-transform"
                      style={{ backgroundColor: accentColor }}
                    >
                      {busyId === `receive-po-${selectedPo.id}` ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <PackageCheck className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {busyId === `receive-po-${selectedPo.id}`
                          ? t('purchase.form.receiving')
                          : t('purchase.form.receiveProducts')}
                      </span>
                    </button>
                  )}

                  {canCreateBillTrading &&
                    (existingVendorBill ? (
                      <>
                        <button
                          onClick={() =>
                            onOpenVendorBills ? onOpenVendorBills() : onJumpToApp('invoicing')
                          }
                          className="px-3.5 py-1.5 text-xs font-semibold bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 rounded inline-flex items-center gap-1.5"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>
                            {t('purchase.form.vendorBillBtn', {
                              doc: existingVendorBill.invoiceNumber,
                            })}
                          </span>
                        </button>
                        <DocumentPdfActionGroup
                          docType="invoice"
                          docId={existingVendorBill.id}
                          docNumber={existingVendorBill.invoiceNumber}
                          partnerId={selectedPo.supplierId}
                          isBill
                          variant="toolbar"
                          accentColor="#714B67"
                        />
                      </>
                    ) : (
                      onCreateVendorBillFromPo && (
                        <button
                          disabled={busyId === `create-bill-po-${selectedPo.id}`}
                          onClick={() => onCreateVendorBillFromPo(selectedPo.id, 'draft')}
                          className="px-3.5 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5 disabled:opacity-60"
                          style={{ backgroundColor: '#714B67' }}
                        >
                          {busyId === `create-bill-po-${selectedPo.id}` && (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          )}
                          <span>
                            {busyId === `create-bill-po-${selectedPo.id}`
                              ? t('purchase.form.creatingBill')
                              : t('purchase.form.createBill')}
                          </span>
                        </button>
                      )
                    ))}

                  {(selectedPo.state === 'ordered' || selectedPo.state === 'received') && (
                    <button
                      disabled={busyId === `order-po-${selectedPo.id}`}
                      onClick={() => onUpdatePoState(selectedPo.id, 'locked')}
                      className="px-3.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 rounded inline-flex items-center gap-1.5 disabled:opacity-60"
                    >
                      {busyId === `order-po-${selectedPo.id}` ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Lock className="w-3.5 h-3.5" />
                      )}
                      <span>{t('purchase.form.lock')}</span>
                    </button>
                  )}

                  {isPoLockedState && (
                    <button
                      disabled={busyId === `order-po-${selectedPo.id}`}
                      onClick={() => onUpdatePoState(selectedPo.id, unlockTargetState)}
                      className="px-3.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-500/50 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 rounded inline-flex items-center gap-1.5 disabled:opacity-60"
                    >
                      {busyId === `order-po-${selectedPo.id}` ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Unlock className="w-3.5 h-3.5" />
                      )}
                      <span>{t('purchase.form.unlock')}</span>
                    </button>
                  )}

                  {selectedPo.state !== 'received' &&
                    selectedPo.state !== 'locked' &&
                    selectedPo.state !== 'cancelled' && (
                      <button
                        disabled={busyId === `order-po-${selectedPo.id}`}
                        onClick={() => onUpdatePoState(selectedPo.id, 'cancelled')}
                        className="px-3.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/40 dark:hover:text-rose-300 rounded inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-wait active:scale-95 transition-transform"
                      >
                        {busyId === `order-po-${selectedPo.id}`
                          ? t('purchase.form.processing')
                          : t('common.cancel')}
                      </button>
                    )}

                  {selectedPo.state === 'received' && !isTradingCompany && !existingVendorBill && (
                    <button
                      onClick={() =>
                        onOpenVendorBills ? onOpenVendorBills() : onJumpToApp('invoicing')
                      }
                      className="px-3.5 py-1.5 text-xs font-medium bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-[#017E84] dark:text-teal-300 hover:bg-slate-50 dark:hover:bg-slate-700 rounded inline-flex items-center gap-1.5"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> {t('purchase.form.viewVendorBills')}
                    </button>
                  )}

                  <DocumentPdfActionGroup
                    docType="purchase_order"
                    docId={selectedPo.id}
                    docNumber={selectedPo.poNumber}
                    partnerId={selectedPo.supplierId}
                    variant="toolbar"
                    accentColor={accentColor}
                  />
                </>
              )}
            </>
          ) : null}
        </div>

        {/* Odoo Statusbar: RFQ > RFQ Sent > Purchase Order > Locked */}
        <div className="flex items-center gap-2">
          {activeState === 'cancelled' && (
            <span className="px-2.5 py-1 rounded border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 text-[11px] font-semibold">
              {t('purchase.form.cancelled')}
            </span>
          )}
          <div className="flex items-center border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 rounded overflow-hidden text-[11px]">
            {PO_STEPS.map((st, idx) => {
              const isActive = statusbarActiveKey === st.key;
              return (
                <div
                  key={st.key}
                  className={`px-3 py-1.5 whitespace-nowrap ${
                    idx > 0 ? 'border-l border-slate-200 dark:border-slate-700' : ''
                  } ${
                    isActive
                      ? 'bg-[#714B67]/15 dark:bg-purple-500/25 text-[#714B67] dark:text-purple-200 font-semibold'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {t(st.labelKey)}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Form Sheet */}
      <div className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded shadow-xs p-5 sm:p-7 relative">
        {isReadOnlyIntercompanyAtShi && selectedPo && (
          <div className="mb-4 px-3.5 py-2.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-500/40 rounded text-xs text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
              <div>
                <span className="font-semibold">
                  {t('purchase.form.roIcTitle', {
                    company: buyerCompany?.shortName || buyerCompany?.code || 'Trading',
                  })}
                </span>
                <span className="block text-[11px] text-amber-800 dark:text-amber-200/80">
                  {t('purchase.form.roIcDescPre')}{' '}
                  <strong>{buyerCompany?.legalName || 'Trading Company'}</strong>.{' '}
                  {t('purchase.form.roIcDescPost')}
                </span>
              </div>
            </div>
            <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-500/40 text-[11px] font-semibold font-mono text-amber-800 dark:text-amber-300">
              {getStateLabel(PO_STATE_LABEL, selectedPo.state, language).label}
            </span>
          </div>
        )}

        {!isNew && !isShiCompany && isIntercompanyMaklon && selectedPo && (
          <div className="mb-4 px-3.5 py-2 bg-[#E6F2F3]/70 dark:bg-teal-950/40 border border-[#017E84]/30 dark:border-teal-500/40 rounded text-xs text-[#015D61] dark:text-teal-200 flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Building2 className="w-4 h-4 text-[#017E84] dark:text-teal-400" />
              {t('purchase.form.icBannerPre')}{' '}
              <strong>{shiCompany?.legalName || 'PT Sentra Herbal Internasional'}</strong>{' '}
              {t('purchase.form.icBannerPost')}
            </span>
            {selectedPo.sourceSalesOrderId && onOpenSalesOrder && (
              <button
                type="button"
                onClick={() => onOpenSalesOrder(selectedPo.sourceSalesOrderId!)}
                className="font-mono font-semibold text-[#017E84] dark:text-teal-300 hover:underline"
              >
                {t('purchase.form.viewCustomerSo')}
              </button>
            )}
          </div>
        )}

        {!isNew && isPoLockedState && (
          <div className="mb-4 px-3.5 py-2 bg-slate-100 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-600 rounded text-xs text-slate-700 dark:text-slate-200 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Lock className="w-4 h-4 text-slate-500 dark:text-slate-300" />
              {t('purchase.form.lockedBannerPre')}{' '}
              <strong>{t('purchase.form.unlock')}</strong>{' '}
              {t('purchase.form.lockedBannerPost')}
            </span>
          </div>
        )}

        {!isNew && selectedPo?.state === 'received' && (
          <div className="mb-4 px-3 py-2 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-500/40 rounded text-xs text-emerald-800 dark:text-emerald-200 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              {t('purchase.form.receivedBanner')}
            </span>
            <span className="font-mono font-semibold">
              {t('purchase.form.receiptCountBadge', { n: receiptCount })}
            </span>
          </div>
        )}

        {!isIntercompanyMaklon && poScope === 'trading_procurement' && (
          <div className="mb-4 px-3.5 py-2.5 bg-teal-50/70 dark:bg-teal-950/35 border border-teal-200 dark:border-teal-500/35 rounded text-xs text-teal-900 dark:text-teal-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Truck className="w-4 h-4 text-[#017E84] dark:text-teal-400 shrink-0" />
              <div>
                <span className="font-semibold">
                  {t('purchase.form.legalBuyerLabel')}{' '}
                  {buyerCompany?.legalName || defaultTradingCompany?.legalName || 'Trading Company'}
                </span>
                <span className="block text-[11px] text-teal-800 dark:text-teal-200/80">
                  {t('purchase.form.shipToWarehouseLabel')}{' '}
                  <strong>{shippingAddress || defaultShiShippingAddress}</strong> (
                  <span className="font-mono">{deliveryLocationCode || 'WH-SHI/RM'}</span>)
                  {sourcePrIds.length > 0
                    ? ` · ${t('purchase.form.sourcePrShortageCount', { n: sourcePrIds.length })}`
                    : ''}
                </span>
              </div>
            </div>
            {existingVendorBill && (
              <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-teal-300 dark:border-teal-500/40 font-mono text-[11px] font-semibold text-teal-800 dark:text-teal-300">
                {t('purchase.form.billBadge', { doc: existingVendorBill.invoiceNumber })}
              </span>
            )}
          </div>
        )}

        {/* Title + Smart Buttons */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400 font-medium flex items-center gap-2">
              <span>
                {isIntercompanyMaklon
                  ? t('purchase.form.titleMaklonPo')
                  : activeState === 'ordered' ||
                      activeState === 'received' ||
                      activeState === 'locked'
                    ? t('purchase.form.titlePo')
                    : t('purchase.form.titleRfq')}
              </span>
              {buyerCompany && (
                <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] font-mono font-semibold text-slate-700 dark:text-slate-300">
                  {t('purchase.form.buyerBadge', {
                    code: buyerCompany.shortName || buyerCompany.code,
                  })}
                </span>
              )}
            </div>
            <h2 className="text-2xl font-bold font-mono text-slate-900 dark:text-slate-100 mt-0.5">
              {isNew ? t('purchase.form.newDoc') : selectedPo?.poNumber}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isNew && selectedPo && !isIntercompanyMaklon && (
              <>
                <button
                  type="button"
                  onClick={handleClickReceiptsSmartBtn}
                  className="px-3 py-1.5 border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 rounded hover:bg-slate-50 dark:hover:bg-slate-700 text-xs flex items-center gap-2 text-slate-800 dark:text-slate-100 transition-colors"
                >
                  <Truck className="w-4 h-4 text-[#017E84] dark:text-teal-400" />
                  <div className="text-left leading-tight">
                    <div className="font-mono font-bold tabular-nums">{receiptCount}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {t('purchase.form.smartReceipt')}
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={handleClickBackordersSmartBtn}
                  className="px-3 py-1.5 border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 rounded hover:bg-slate-50 dark:hover:bg-slate-700 text-xs flex items-center gap-2 text-slate-800 dark:text-slate-100 transition-colors"
                >
                  <AlertTriangle
                    className={`w-4 h-4 ${
                      backorderCount > 0
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  />
                  <div className="text-left leading-tight">
                    <div className="font-mono font-bold tabular-nums">{backorderCount}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {t('purchase.form.smartBackOrders')}
                    </div>
                  </div>
                </button>
              </>
            )}

            {!isNew && existingShiSo && onOpenSalesOrder && (
              <button
                type="button"
                onClick={() => onOpenSalesOrder(existingShiSo.id)}
                className="px-3 py-1.5 border border-emerald-200 dark:border-emerald-500/40 bg-emerald-50/70 dark:bg-emerald-950/40 rounded hover:bg-emerald-100/70 dark:hover:bg-emerald-900/50 text-xs flex items-center gap-2 text-emerald-800 dark:text-emerald-200"
              >
                <Factory className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                <div className="text-left leading-tight">
                  <div className="font-mono font-semibold">{existingShiSo.orderNumber}</div>
                  <div className="text-[11px] text-emerald-700 dark:text-emerald-300">
                    {t('purchase.form.smartShiSo')}
                  </div>
                </div>
              </button>
            )}

            {!isNew && selectedPo?.sourceMoId && (
              <button
                type="button"
                onClick={() => onJumpToApp('manufacturing')}
                className="px-3 py-1.5 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 rounded hover:bg-slate-50 dark:hover:bg-slate-700 text-xs flex items-center gap-2 text-slate-700 dark:text-slate-200"
              >
                <ClipboardList className="w-4 h-4 text-[#017E84] dark:text-teal-400" />
                <div className="text-left leading-tight">
                  <div className="font-mono font-semibold">
                    {moMap.get(selectedPo.sourceMoId)?.moNumber || `MO #${selectedPo.sourceMoId}`}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {t('purchase.form.smartMto')}
                  </div>
                </div>
              </button>
            )}
          </div>
        </div>

        {/* Two-column Odoo Header Fields */}
        <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-3 text-xs">
          <div className="space-y-2.5">
            {(isTradingCompany || tradingCompanies.length > 0) && (
              <div className="grid grid-cols-3 items-center border-b border-slate-100 dark:border-slate-800 pb-1.5">
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  {t('purchase.form.lblPoType')}
                </label>
                <div className="col-span-2">
                  {!isNew || isLocked ? (
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {isIntercompanyMaklon
                        ? t('purchase.form.scopeMaklonRead')
                        : poScope === 'trading_procurement'
                          ? t('purchase.form.scopeTradingRead')
                          : t('purchase.form.scopeShiRead')}
                    </span>
                  ) : (
                    <select
                      value={poScope}
                      onChange={(e) =>
                        handleScopeChange(
                          e.target.value as
                            | 'trading_procurement'
                            | 'intercompany_maklon'
                            | 'shi_operational'
                        )
                      }
                      className="w-full py-1 bg-transparent border-b border-slate-200 dark:border-slate-700 focus:border-[#017E84] focus:outline-none text-slate-900 dark:text-slate-100 font-medium"
                    >
                      <option value="trading_procurement">
                        {t('purchase.form.scopeTradingOpt')}
                      </option>
                      {isTradingCompany && (
                        <option value="intercompany_maklon">
                          {t('purchase.form.scopeMaklonRead')}
                        </option>
                      )}
                      {isShiCompany && (
                        <option value="shi_operational">
                          {t('purchase.form.scopeShiRead')}
                        </option>
                      )}
                    </select>
                  )}
                </div>
              </div>
            )}

            {poScope === 'trading_procurement' && tradingCompanies.length > 0 && (
              <div className="grid grid-cols-3 items-center border-b border-slate-100 dark:border-slate-800 pb-1.5">
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  {t('purchase.form.lblLegalBuyer')}
                </label>
                <div className="col-span-2">
                  {!isNew || isLocked || isTradingCompany ? (
                    <span className="font-medium text-[#017E84] dark:text-teal-400">
                      {buyerCompany?.legalName ||
                        defaultTradingCompany?.legalName ||
                        'Trading Company'}
                    </span>
                  ) : (
                    <select
                      value={buyerCompanyId ?? defaultTradingCompany?.id ?? ''}
                      onChange={(e) =>
                        setBuyerCompanyId(e.target.value ? Number(e.target.value) : null)
                      }
                      className="w-full py-1 bg-transparent border-b border-slate-200 dark:border-slate-700 focus:border-[#017E84] focus:outline-none text-slate-900 dark:text-slate-100 font-medium"
                    >
                      {tradingCompanies.map((tc) => (
                        <option key={tc.id} value={tc.id}>
                          {tc.legalName} ({tc.shortName})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>
            )}

            <div className="grid grid-cols-3 items-center border-b border-slate-100 dark:border-slate-800 pb-1.5">
              <label className="font-semibold text-slate-700 dark:text-slate-300">
                {t('purchase.form.lblVendor')}
              </label>
              <div className="col-span-2">
                {isLocked || (isIntercompanyMaklon && shiPartner && !isNew) ? (
                  <span className="font-medium text-[#017E84] dark:text-teal-400">
                    {partnerMap.get(supplierId)?.name || shiCompany?.legalName || '-'}
                  </span>
                ) : (
                  <OdooMany2One<LookupPartnerItem>
                    entity="partners"
                    source="purchase"
                    value={supplierId || null}
                    selectedLabel={
                      partnerMap.get(supplierId)?.name || shiCompany?.legalName || ''
                    }
                    extraParams={
                      isIntercompanyMaklon
                        ? PURCHASE_ALL_PARTNER_PARAMS
                        : PURCHASE_VENDOR_PARAMS
                    }
                    placeholder={t('purchase.form.lblVendor')}
                    modalTitle={t('purchase.form.lblVendor')}
                    getLabel={(p) => p.name}
                    getSublabel={(p) => p.city || p.email || undefined}
                    modalColumns={[
                      {
                        key: 'name',
                        label: t('many2one.colName'),
                        render: (p) => (
                          <span className="font-medium text-slate-900 dark:text-slate-100">
                            {p.name}
                          </span>
                        ),
                      },
                      {
                        key: 'detail',
                        label: t('many2one.colDetail'),
                        render: (p) => (
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            {[p.city, p.phone || p.email].filter(Boolean).join(' · ') || '-'}
                          </span>
                        ),
                      },
                    ]}
                    onChange={(nextId) => setSupplierId(nextId || 0)}
                  />
                )}
              </div>
            </div>

            <div className="grid grid-cols-3 items-center border-b border-slate-100 dark:border-slate-800 pb-1.5">
              <label className="font-semibold text-slate-700 dark:text-slate-300">
                {t('purchase.form.lblVendorRef')}
              </label>
              <div className="col-span-2">
                <input
                  type="text"
                  disabled={isLocked}
                  value={vendorRef}
                  onChange={(e) => setVendorRef(e.target.value)}
                  placeholder={
                    isIntercompanyMaklon
                      ? t('purchase.form.phVendorRefMaklon')
                      : t('purchase.form.phVendorRefSupplier')
                  }
                  className="w-full py-1 bg-transparent border-b border-slate-200 dark:border-slate-700 focus:border-[#017E84] focus:outline-none text-slate-900 dark:text-slate-100 disabled:text-slate-600 dark:disabled:text-slate-400"
                />
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="grid grid-cols-3 items-center border-b border-slate-100 dark:border-slate-800 pb-1.5">
              <label className="font-semibold text-slate-700 dark:text-slate-300">
                {t('purchase.form.lblConfirmDate')}
              </label>
              <div className="col-span-2 font-mono text-slate-700 dark:text-slate-200">
                {confirmationDate ? formatDate(confirmationDate) : '-'}
              </div>
            </div>

            <div className="grid grid-cols-3 items-center border-b border-slate-100 dark:border-slate-800 pb-1.5">
              <label className="font-semibold text-slate-700 dark:text-slate-300">
                {t('purchase.form.lblExpectedArrival')}
              </label>
              <div className="col-span-2">
                {isLocked ? (
                  <span className="font-mono text-slate-800 dark:text-slate-200">
                    {formatDate(expectedDate)}
                  </span>
                ) : (
                  <input
                    type="date"
                    value={expectedDate}
                    onChange={(e) => setExpectedDate(e.target.value)}
                    className="py-1 bg-transparent border-b border-slate-200 dark:border-slate-700 font-mono text-slate-900 dark:text-slate-100 focus:border-[#017E84] focus:outline-none"
                  />
                )}
              </div>
            </div>

            <div className="grid grid-cols-3 items-center border-b border-slate-100 dark:border-slate-800 pb-1.5">
              <label className="font-semibold text-slate-700 dark:text-slate-300">
                {t('purchase.form.lblArrival')}
              </label>
              <div className="col-span-2 font-mono text-slate-700 dark:text-slate-200">
                {arrivalDate ? formatDate(arrivalDate) : '-'}
              </div>
            </div>

            {isIntercompanyMaklon ? (
              <div className="grid grid-cols-3 items-center border-b border-slate-100 dark:border-slate-800 pb-1.5">
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  {t('purchase.form.lblSourceSo')}
                </label>
                <div className="col-span-2">
                  {isLocked ? (
                    <span className="font-mono text-slate-700 dark:text-slate-200">
                      {sourceSalesOrderId
                        ? soMap.get(sourceSalesOrderId)?.orderNumber ||
                          selectedPo?.vendorRef ||
                          `SO #${sourceSalesOrderId}`
                        : selectedPo?.vendorRef || '-'}
                    </span>
                  ) : (
                    <select
                      value={sourceSalesOrderId || ''}
                      onChange={(e) => handleSelectSourceTradingSo(e.target.value)}
                      className="w-full py-1 bg-transparent border-b border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-[#017E84] focus:outline-none"
                    >
                      <option value="">{t('purchase.form.optNoSourceSo')}</option>
                      {tradingCustomerSos.map((so) => (
                        <option key={so.id} value={so.id}>
                          {so.orderNumber} —{' '}
                          {partnerMap.get(so.clientId)?.name || t('purchase.form.customerFallback')}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-3 items-center border-b border-slate-100 dark:border-slate-800 pb-1.5">
                <label className="font-semibold text-slate-700 dark:text-slate-300">
                  {t('purchase.form.lblSourceMo')}
                </label>
                <div className="col-span-2">
                  {isLocked ? (
                    <span className="font-mono text-slate-600 dark:text-slate-300">
                      {sourceMoId
                        ? moMap.get(sourceMoId)?.moNumber || '-'
                        : t('purchase.form.regularStockPurchase')}
                    </span>
                  ) : (
                    <select
                      value={sourceMoId || ''}
                      onChange={(e) =>
                        setSourceMoId(e.target.value ? Number(e.target.value) : null)
                      }
                      className="w-full py-1 bg-transparent border-b border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-[#017E84] focus:outline-none"
                    >
                      <option value="">{t('purchase.form.optNoSourceMo')}</option>
                      {data.manufacturingOrders.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.moNumber} ({m.batchLotNumber})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Odoo Notebook Tabs: Products | Other Information */}
        <div className="mt-7 flex border-b border-slate-200 dark:border-slate-700 gap-1 text-xs">
          <button
            type="button"
            onClick={() => setTab('products')}
            className={`px-4 py-2 rounded-t ${
              tab === 'products'
                ? 'bg-white dark:bg-slate-900 border-t-2 border-t-[#714B67] border-x border-slate-200 dark:border-slate-700 -mb-px font-semibold text-slate-900 dark:text-slate-100'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {t('purchase.form.tabProducts', { n: poLines.length })}
          </button>
          <button
            type="button"
            onClick={() => setTab('other')}
            className={`px-4 py-2 rounded-t ${
              tab === 'other'
                ? 'bg-white dark:bg-slate-900 border-t-2 border-t-[#714B67] border-x border-slate-200 dark:border-slate-700 -mb-px font-semibold text-slate-900 dark:text-slate-100'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {t('purchase.form.tabOther')}
          </button>
        </div>

        {tab === 'products' ? (
          <div className="pt-3 relative">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold">
                    <th className="py-2 pr-3 whitespace-nowrap">{t('purchase.form.colProduct')}</th>
                    <th className="py-2 px-2 whitespace-nowrap">{t('purchase.form.colDescription')}</th>
                    <th className="py-2 px-2 text-right whitespace-nowrap">
                      {t('purchase.form.colQuantity')}
                    </th>
                    {showReceivedCol && (
                      <th className="py-2 px-2 text-right whitespace-nowrap">
                        {t('purchase.form.colReceived')}
                      </th>
                    )}
                    {showBilledCol && (
                      <th className="py-2 px-2 text-right whitespace-nowrap">
                        {t('purchase.form.colBilled')}
                      </th>
                    )}
                    {showUomCol && (
                      <th className="py-2 px-2 whitespace-nowrap">{t('purchase.form.colUom')}</th>
                    )}
                    <th className="py-2 px-2 text-right whitespace-nowrap">
                      {t('purchase.form.colUnitPrice')}
                    </th>
                    {showTaxCol && (
                      <th className="py-2 px-2 whitespace-nowrap">{t('purchase.form.colTaxes')}</th>
                    )}
                    <th className="py-2 pl-2 text-right whitespace-nowrap">
                      {t('purchase.form.colSubtotal')}
                    </th>
                    <th className="py-2 pl-2 text-right w-10 relative">
                      <button
                        type="button"
                        onClick={() => setShowColMenu((p) => !p)}
                        className="p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                        title={t('purchase.form.configureColumns')}
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                      </button>

                      {showColMenu && (
                        <div className="absolute right-0 top-full mt-1 w-44 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded shadow-lg p-2 z-30 text-left font-normal text-slate-700 dark:text-slate-200">
                          <label className="flex items-center gap-2 px-2 py-1 hover:bg-slate-50 dark:hover:bg-slate-700/70 rounded cursor-pointer">
                            <input
                              type="checkbox"
                              checked={showReceivedCol}
                              onChange={(e) => setShowReceivedCol(e.target.checked)}
                            />
                            {t('purchase.form.colReceived')}
                          </label>
                          <label className="flex items-center gap-2 px-2 py-1 hover:bg-slate-50 dark:hover:bg-slate-700/70 rounded cursor-pointer">
                            <input
                              type="checkbox"
                              checked={showBilledCol}
                              onChange={(e) => setShowBilledCol(e.target.checked)}
                            />
                            {t('purchase.form.colBilled')}
                          </label>
                          <label className="flex items-center gap-2 px-2 py-1 hover:bg-slate-50 dark:hover:bg-slate-700/70 rounded cursor-pointer">
                            <input
                              type="checkbox"
                              checked={showUomCol}
                              onChange={(e) => setShowUomCol(e.target.checked)}
                            />
                            {t('purchase.form.colUom')}
                          </label>
                          <label className="flex items-center gap-2 px-2 py-1 hover:bg-slate-50 dark:hover:bg-slate-700/70 rounded cursor-pointer">
                            <input
                              type="checkbox"
                              checked={showTaxCol}
                              onChange={(e) => setShowTaxCol(e.target.checked)}
                            />
                            {t('purchase.form.colTaxes')}
                          </label>
                        </div>
                      )}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {poLines.map((row) => {
                    const rowProd = row.productId ? productMap.get(row.productId) : undefined;
                    const baseSub = Math.round(
                      (Number(row.qtyOrdered) || 0) * (Number(row.unitCost) || 0)
                    );
                    const rowSub =
                      baseSub + Math.round((baseSub * (Number(row.taxRate) || 0)) / 100);
                    const receivedQty = getLineReceivedQty(row);
                    const billedQty = getLineBilledQty(row);

                    return (
                      <tr
                        key={row.key}
                        className="border-b border-slate-100 dark:border-slate-800"
                      >
                        {/* Product */}
                        <td className="py-2.5 pr-3 min-w-[180px]">
                          {isLocked ? (
                            <span className="font-medium text-slate-900 dark:text-slate-100">
                              {rowProd
                                ? `[${rowProd.sku}] ${rowProd.name}`
                                : row.description || '-'}
                            </span>
                          ) : (
                            <OdooMany2One<LookupProductItem>
                              entity="products"
                              source="purchase"
                              value={row.productId || null}
                              selectedLabel={
                                rowProd
                                  ? `[${rowProd.sku}] ${rowProd.name}`
                                  : row.productId
                                    ? row.description
                                    : ''
                              }
                              extraParams={
                                isIntercompanyMaklon
                                  ? PURCHASE_MAKLON_PRODUCT_PARAMS
                                  : PURCHASE_PRODUCT_PARAMS
                              }
                              placeholder={t('purchase.form.selectProduct')}
                              modalTitle={t('purchase.form.selectProduct')}
                              getLabel={(p) => `[${p.sku}] ${p.name}`}
                              getSublabel={(p) =>
                                p.uom ? `${p.uom} · ${formatIDR(p.unitCost || 0)}` : undefined
                              }
                              modalColumns={[
                                {
                                  key: 'sku',
                                  label: t('many2one.colCode'),
                                  render: (p) => (
                                    <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
                                      {p.sku}
                                    </span>
                                  ),
                                },
                                {
                                  key: 'name',
                                  label: t('many2one.colName'),
                                  render: (p) => (
                                    <span className="font-medium text-slate-900 dark:text-slate-100">
                                      {p.name}
                                    </span>
                                  ),
                                },
                                {
                                  key: 'cost',
                                  label: t('many2one.colDetail'),
                                  align: 'right',
                                  render: (p) => (
                                    <span className="font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-400">
                                      {p.uom} · {formatIDR(p.unitCost || 0)}
                                    </span>
                                  ),
                                },
                              ]}
                              onChange={(nextId, item) =>
                                handleLineProductChange(row.key, nextId || 0, item)
                              }
                            />
                          )}
                        </td>

                        {/* Description */}
                        <td className="py-2.5 px-2 min-w-[180px]">
                          {isLocked ? (
                            <span className="text-slate-700 dark:text-slate-300">
                              {row.description || rowProd?.name || '-'}
                            </span>
                          ) : (
                            <input
                              type="text"
                              value={row.description}
                              onChange={(e) =>
                                handleLineChange(row.key, { description: e.target.value })
                              }
                              placeholder={t('purchase.form.phItemDesc')}
                              className="w-full py-1 text-slate-700 dark:text-slate-200 bg-transparent border-b border-slate-200 dark:border-slate-700 focus:outline-none focus:border-[#017E84]"
                            />
                          )}
                        </td>

                        {/* Quantity */}
                        <td className="py-2.5 px-2 text-right">
                          {isLocked ? (
                            <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                              {formatQty(row.qtyOrdered)}
                            </span>
                          ) : (
                            <input
                              type="number"
                              min={0.01}
                              step="0.01"
                              value={row.qtyOrdered}
                              onChange={(e) =>
                                handleLineChange(row.key, { qtyOrdered: Number(e.target.value) })
                              }
                              className="w-20 text-right border-b border-slate-300 dark:border-slate-600 bg-transparent text-slate-900 dark:text-slate-100 py-1 font-mono tabular-nums focus:outline-none focus:border-[#017E84]"
                            />
                          )}
                        </td>

                        {/* Received */}
                        {showReceivedCol && (
                          <td
                            className={`py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap ${
                              receivedQty >= Number(row.qtyOrdered || 0) &&
                              Number(row.qtyOrdered || 0) > 0
                                ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                                : receivedQty > 0
                                  ? 'text-amber-700 dark:text-amber-400 font-semibold'
                                  : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {formatQty(receivedQty)}
                          </td>
                        )}

                        {/* Billed */}
                        {showBilledCol && (
                          <td
                            className={`py-2.5 px-2 text-right font-mono tabular-nums whitespace-nowrap ${
                              billedQty >= Number(row.qtyOrdered || 0) &&
                              Number(row.qtyOrdered || 0) > 0
                                ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                                : billedQty > 0
                                  ? 'text-sky-700 dark:text-sky-400 font-semibold'
                                  : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {formatQty(billedQty)}
                          </td>
                        )}

                        {/* UoM */}
                        {showUomCol && (
                          <td className="py-2.5 px-2 text-slate-600 dark:text-slate-300">
                            {isLocked ? (
                              row.uom || rowProd?.uom || 'Unit'
                            ) : (
                              <input
                                type="text"
                                value={row.uom}
                                onChange={(e) =>
                                  handleLineChange(row.key, { uom: e.target.value })
                                }
                                className="w-16 border-b border-slate-200 dark:border-slate-700 py-1 bg-transparent text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#017E84]"
                              />
                            )}
                          </td>
                        )}

                        {/* Unit Price */}
                        <td className="py-2.5 px-2 text-right">
                          {isLocked ? (
                            <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                              {formatIDR(row.unitCost)}
                            </span>
                          ) : (
                            <input
                              type="number"
                              min={0}
                              value={row.unitCost}
                              onChange={(e) =>
                                handleLineChange(row.key, { unitCost: Number(e.target.value) })
                              }
                              className="w-28 text-right border-b border-slate-300 dark:border-slate-600 bg-transparent text-slate-900 dark:text-slate-100 py-1 font-mono tabular-nums focus:outline-none focus:border-[#017E84]"
                            />
                          )}
                        </td>

                        {/* Taxes */}
                        {showTaxCol && (
                          <td className="py-2.5 px-2 whitespace-nowrap">
                            {isLocked ? (
                              <span className="inline-block px-2 py-0.5 text-[11px] bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-slate-700 dark:text-slate-300">
                                {row.taxRate > 0
                                  ? t('purchase.form.vatOption', { rate: row.taxRate })
                                  : t('purchase.form.nonVat')}
                              </span>
                            ) : (
                              <select
                                value={row.taxRate}
                                onChange={(e) =>
                                  handleLineChange(row.key, { taxRate: Number(e.target.value) })
                                }
                                className="px-1.5 py-1 text-[11px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-slate-700 dark:text-slate-200 focus:outline-none"
                              >
                                <option value={0}>0%</option>
                                <option value={11}>{t('purchase.form.vatOption', { rate: 11 })}</option>
                                <option value={12}>{t('purchase.form.vatOption', { rate: 12 })}</option>
                              </select>
                            )}
                          </td>
                        )}

                        {/* Subtotal */}
                        <td className="py-2.5 pl-2 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {formatIDR(rowSub)}
                        </td>

                        <td className="py-2.5 pl-2 text-right">
                          {!isLocked && poLines.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveLine(row.key)}
                              className="p-1 text-slate-400 hover:text-rose-600 rounded"
                              title={t('purchase.form.removeLine')}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {!isLocked && (
              <div className="mt-2.5">
                <button
                  type="button"
                  onClick={handleAddLine}
                  className="text-xs font-medium text-[#017E84] dark:text-teal-400 hover:underline inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> {t('purchase.form.addProduct')}
                </button>
              </div>
            )}

            <div className="mt-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="text-[11px] text-slate-500 dark:text-slate-400 max-w-md space-y-1.5">
                {!isLocked ? (
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder={
                      isIntercompanyMaklon
                        ? t('purchase.form.phNotesMaklon')
                        : t('purchase.form.phNotesStandard')
                    }
                    className="w-full p-2 border border-slate-200 dark:border-slate-700 bg-transparent rounded text-xs text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#017E84]"
                  />
                ) : (
                  <div>{notes || t('purchase.form.defaultTermsNote')}</div>
                )}
              </div>

              <div className="w-full sm:w-72 space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>{t('purchase.form.untaxedAmount')}</span>
                  <span className="font-mono tabular-nums">{formatIDR(subtotalBeforeTax)}</span>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>{t('purchase.form.taxesLabel')}</span>
                  <span className="font-mono tabular-nums">{formatIDR(taxAmount)}</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-slate-100">
                  <span>{t('purchase.form.totalLabel')}</span>
                  <span className="font-mono tabular-nums">{formatIDR(grandTotal)}</span>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="pt-4 grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
            <div className="space-y-3">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800 pb-1">
                {t('purchase.form.secDeliveryScope')}
              </div>
              <div className="grid grid-cols-3 items-center">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  {t('purchase.form.lblPhysicalWarehouse')}
                </span>
                <div className="col-span-2">
                  {isIntercompanyMaklon ? (
                    <span className="font-mono text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5">
                      <Truck className="w-3.5 h-3.5 text-[#017E84] dark:text-teal-400" />{' '}
                      {t('purchase.form.maklonDeliveryVal')}
                    </span>
                  ) : isLocked ? (
                    <span className="font-mono text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5">
                      <Truck className="w-3.5 h-3.5 text-[#017E84] dark:text-teal-400" />{' '}
                      {deliveryLocationCode || 'WH-SHI/RM'}
                    </span>
                  ) : (
                    <input
                      type="text"
                      value={deliveryLocationCode}
                      onChange={(e) => setDeliveryLocationCode(e.target.value)}
                      placeholder="WH-SHI/RM"
                      className="w-full py-1 border-b border-slate-200 dark:border-slate-700 bg-transparent font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#017E84]"
                    />
                  )}
                </div>
              </div>
              {!isIntercompanyMaklon && (
                <div className="grid grid-cols-3 items-center">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    {t('purchase.form.lblShipToAddress')}
                  </span>
                  <div className="col-span-2">
                    {isLocked ? (
                      <span className="text-slate-700 dark:text-slate-300">
                        {shippingAddress || defaultShiShippingAddress}
                      </span>
                    ) : (
                      <input
                        type="text"
                        value={shippingAddress}
                        onChange={(e) => setShippingAddress(e.target.value)}
                        placeholder={defaultShiShippingAddress}
                        className="w-full py-1 border-b border-slate-200 dark:border-slate-700 bg-transparent text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#017E84]"
                      />
                    )}
                  </div>
                </div>
              )}
              <div className="grid grid-cols-3 items-center">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  {t('purchase.form.lblIncoterm')}
                </span>
                <input
                  type="text"
                  disabled={isLocked}
                  value={incoterm}
                  onChange={(e) => setIncoterm(e.target.value)}
                  className="col-span-2 py-1 border-b border-slate-200 dark:border-slate-700 bg-transparent text-slate-900 dark:text-slate-100 focus:outline-none disabled:text-slate-500 dark:disabled:text-slate-400"
                />
              </div>
            </div>

            <div className="space-y-3">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800 pb-1">
                {t('purchase.form.secInvoicingBuyer')}
              </div>
              <div className="grid grid-cols-3 items-center">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  {t('purchase.form.lblBuyer')}
                </span>
                <span className="col-span-2 text-slate-800 dark:text-slate-200 font-medium">
                  {buyerCompany ? `${buyerCompany.shortName} · ` : ''}
                  {buyerName}
                </span>
              </div>
              <div className="grid grid-cols-3 items-center">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  {t('purchase.form.lblPaymentTerms')}
                </span>
                <select
                  disabled={isLocked}
                  value={paymentTerm}
                  onChange={(e) => setPaymentTerm(e.target.value)}
                  className="col-span-2 py-1 border-b border-slate-200 dark:border-slate-700 bg-transparent text-slate-900 dark:text-slate-100 focus:outline-none disabled:text-slate-500 dark:disabled:text-slate-400"
                >
                  <option value="Langsung">{t('purchase.form.termImmediate')}</option>
                  <option value="14 Hari">{t('purchase.form.term14Days')}</option>
                  <option value="30 Hari">{t('purchase.form.term30Days')}</option>
                </select>
              </div>
              <div className="grid grid-cols-3 items-center">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  {t('purchase.form.lblSourceDoc')}
                </span>
                <span className="col-span-2 font-mono text-slate-700 dark:text-slate-300">
                  {sourceMoId
                    ? moMap.get(sourceMoId)?.moNumber || `MO #${sourceMoId}`
                    : sourceSalesOrderId
                      ? soMap.get(sourceSalesOrderId)?.orderNumber || `SO #${sourceSalesOrderId}`
                      : sourcePrIds.length > 0
                        ? t('purchase.form.prShortageCount', { n: sourcePrIds.length })
                        : '-'}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
      </div>

        {/* Right-side persistent Chatter Panel */}
        <OdooPurchaseChatter
          poId={isNew ? null : selectedPo?.id ?? null}
          poNumber={selectedPo?.poNumber ?? null}
          poState={selectedPo?.state ?? null}
          isNew={isNew}
          accentColor={accentColor}
          currentAuthorName={buyerName}
          onLoadMessages={onLoadPoMessages}
          onCreateMessage={onCreatePoMessage}
          onToggleActivity={onTogglePoActivity}
        />
      </div>

      {/* Inline Fallback Modal for Receipt / Back Orders list */}
      {relatedModal && selectedPo && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setRelatedModal(null)}
        >
          <div
            className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {relatedModal === 'backorders'
                  ? t('purchase.form.modalBackOrdersTitle', { doc: selectedPo.poNumber })
                  : t('purchase.form.modalReceiptsTitle', { doc: selectedPo.poNumber })}
              </h3>
              <button
                type="button"
                onClick={() => setRelatedModal(null)}
                className="p-1 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 max-h-96 overflow-y-auto">
              {modalRows.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  {relatedModal === 'backorders'
                    ? t('purchase.form.emptyBackOrders')
                    : t('purchase.form.emptyReceipts')}
                </div>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold">
                      <th className="py-2 pr-3">{t('purchase.form.colRef')}</th>
                      <th className="py-2 px-2">{t('purchase.form.colReceivedDate')}</th>
                      <th className="py-2 px-2">{t('purchase.form.colLocation')}</th>
                      <th className="py-2 px-2 text-right">{t('purchase.form.colQtyReceived')}</th>
                      <th className="py-2 pl-2">{t('common.status')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {modalRows.map((gr) => {
                      const lines = grLinesByGrId.get(gr.id) || [];
                      const qtySum = lines.reduce((s, l) => s + Number(l.qtyReceived || 0), 0);
                      const statusLabel = getStateLabel(
                        SHARED_GR_STATUS_LABEL,
                        gr.status,
                        language
                      ).label;
                      const badgeCls =
                        GR_STATUS_CLS[gr.status] ||
                        'bg-slate-100 border-slate-200 text-slate-700 dark:bg-slate-700/60 dark:border-slate-600 dark:text-slate-300';
                      return (
                        <tr key={gr.id}>
                          <td className="py-2 pr-3 font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                            {gr.grNumber}
                          </td>
                          <td className="py-2 px-2 font-mono text-slate-700 dark:text-slate-300">
                            {gr.receivedDate ? formatDate(gr.receivedDate) : '-'}
                          </td>
                          <td className="py-2 px-2 font-mono text-slate-600 dark:text-slate-400">
                            {gr.locationCode}
                          </td>
                          <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                            {formatQty(qtySum)}
                          </td>
                          <td className="py-2 pl-2">
                            <span
                              className={`inline-block px-2 py-0.5 rounded border text-[11px] font-medium ${badgeCls}`}
                            >
                              {statusLabel}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
