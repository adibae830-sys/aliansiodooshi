import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Camera,
  ChevronLeft,
  ChevronRight,
  CloudUpload,
  CreditCard,
  FileText,
  FlaskConical,
  HelpCircle,
  Loader2,
  MoreVertical,
  Paperclip,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Star,
  Trash2,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { ErpWorkspace, Product } from '../../types/erp';
import { formatIDR, formatNumber, formatQty } from '../../lib/format';
import { useI18n } from '../../lib/i18n';
import { OdooAppKey } from './OdooAppSwitcher';
import { OdooProductForecastView } from './OdooProductForecastView';
import { OdooProductBomSubView } from './OdooProductBomSubView';
import { OdooProductMovesSubView } from './OdooProductMovesSubView';
import {
  OdooMany2One,
  type LookupPartnerItem,
  type LookupProductItem,
} from './OdooMany2One';

const PRODUCT_OWNER_CLIENT_PARAMS = { type: 'customer' } as const;
const PRODUCT_VENDOR_PARAMS = { type: 'supplier' } as const;

export interface ProductFormPayload {
  sku?: string;
  name: string;
  category: string;
  ownership: string;
  ownerPartnerId?: number | null;
  uom: string;
  unitCost: number;
  salePrice: number;
  minStock: number;
  initialQty?: number;
  initialLotNumber?: string;
  initialExpiryDate?: string;
  productType: string;
  canSell: boolean;
  canPurchase: boolean;
  invoicePolicy: string;
  trackInventory: boolean;
  salesTaxRate: number;
  purchaseTaxRate: number;
  barcode?: string | null;
  tags?: string | null;
  internalNotes?: string | null;
  salesNotes?: string | null;
  purchaseNotes?: string | null;
  purchaseControlPolicy: string;
  weight: number;
  volume: number;
  deliveryLeadDays: number;
  receiptDescription?: string | null;
  deliveryDescription?: string | null;
  incomeAccount?: string | null;
  expenseAccount?: string | null;
  efakturCode: string;
  isFavorite: boolean;
  canExpense: boolean;
  purchaseUom: string;
  allowNegativeStock: boolean;
  routes: string[];
  manufLeadDays: number;
  prepareMoDays: number;
  trackingMode: string;
  useExpirationDate: boolean;
  expirationDays: number;
  bestBeforeDays: number;
  removalDays: number;
  alertDays: number;
  internalTransferDescription?: string | null;
}

const PRODUCT_ROUTE_OPTIONS: Array<{ key: string; labelKey: string }> = [
  { key: 'supply_indoherb', labelKey: 'inventory.productForm.routeSupplyIndoherb' },
  { key: 'terima_cv_shi', labelKey: 'inventory.productForm.routeTerimaCvShi' },
  { key: 'terima_cv_gsf', labelKey: 'inventory.productForm.routeTerimaCvGsf' },
  { key: 'supply_greensafa', labelKey: 'inventory.productForm.routeSupplyGreensafa' },
  { key: 'mto', labelKey: 'inventory.productForm.routeMto' },
  { key: 'dropship_subcontractor', labelKey: 'inventory.productForm.routeDropshipSub' },
  { key: 'manufacture', labelKey: 'inventory.productForm.routeManufacture' },
  { key: 'buy', labelKey: 'inventory.productForm.routeBuy' },
  { key: 'resupply_subcontractor', labelKey: 'inventory.productForm.routeResupplySub' },
  { key: 'dropship', labelKey: 'inventory.productForm.routeDropship' },
];

function getDefaultRoutes(cat: string, own: string): string[] {
  if (cat === 'finished_good') return ['mto', 'manufacture'];
  if (own === 'client_consigned') return ['terima_cv_shi'];
  return ['buy'];
}

interface VendorLine {
  id: string;
  vendorId: number;
  minQty: number;
  price: number;
  leadDays: number;
}

interface ChatterEntry {
  id: string;
  author: string;
  time: string;
  isToday?: boolean;
  body: string;
  kind: 'system' | 'message' | 'note';
}

interface OdooProductFormSheetProps {
  data: ErpWorkspace;
  selectedProduct: Product | null;
  isNew: boolean;
  busyId: string | null;
  defaultCategory?: string;
  onSaveNewProduct: (payload: ProductFormPayload) => Promise<number | void>;
  onUpdateProduct: (productId: number, payload: ProductFormPayload) => Promise<void>;
  onBackToList: () => void;
  onResetToNew: () => void;
  onOpenAddLot?: (productId: number) => void;
  onJumpToApp: (app: OdooAppKey) => void;
}

const SAFE_IMAGE_DATA_URL = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;

function HelpHint({ text }: { text: string }) {
  return (
    <span
      title={text}
      tabIndex={0}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      className="relative inline-flex items-center group cursor-help focus:outline-none align-middle"
    >
      <HelpCircle className="w-3.5 h-3.5 text-[#017E84]" />
      <span
        role="tooltip"
        className="pointer-events-none hidden group-hover:block group-focus-within:block absolute left-0 bottom-full mb-1.5 w-64 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-normal text-slate-700 leading-snug shadow-md z-50 whitespace-normal text-left"
      >
        {text}
      </span>
    </span>
  );
}

export function OdooProductFormSheet({
  data,
  selectedProduct,
  isNew,
  busyId,
  defaultCategory = 'finished_good',
  onSaveNewProduct,
  onUpdateProduct,
  onBackToList,
  onResetToNew,
  onOpenAddLot,
  onJumpToApp,
}: OdooProductFormSheetProps) {
  const { t } = useI18n();
  const accentColor = data.appSettings?.accentColor || '#2E7D32';
  const userName = data.user.displayName || data.user.email.split('@')[0] || 'User';
  const userInitial = userName.charAt(0).toUpperCase();

  const clients = useMemo(
    () => data.partners.filter((p) => p.partnerType === 'client' || p.partnerType === 'both'),
    [data.partners]
  );
  const vendors = useMemo(
    () => data.partners.filter((p) => p.partnerType === 'supplier' || p.partnerType === 'both'),
    [data.partners]
  );

  // Form states
  const [name, setName] = useState(selectedProduct?.name || '');
  const [isFavorite, setIsFavorite] = useState(selectedProduct?.isFavorite ?? false);
  const [canSell, setCanSell] = useState(selectedProduct?.canSell ?? true);
  const [canPurchase, setCanPurchase] = useState(selectedProduct?.canPurchase ?? true);
  const [canExpense, setCanExpense] = useState(selectedProduct?.canExpense ?? false);
  const [activeTab, setActiveTab] = useState<
    'general' | 'sales' | 'purchase' | 'inventory' | 'accounting'
  >('general');

  // Informasi Umum
  const [productType, setProductType] = useState(selectedProduct?.productType || 'goods');
  const [invoicePolicy, setInvoicePolicy] = useState(selectedProduct?.invoicePolicy || 'delivered');
  const [trackInventory, setTrackInventory] = useState(selectedProduct?.trackInventory ?? true);
  const [salePrice, setSalePrice] = useState<number>(selectedProduct?.salePrice ?? 1);
  const [uom, setUom] = useState(selectedProduct?.uom || 'Pcs');
  const [purchaseUom, setPurchaseUom] = useState(
    selectedProduct?.purchaseUom || selectedProduct?.uom || 'Pcs'
  );
  const [salesTaxRate, setSalesTaxRate] = useState<number>(selectedProduct?.salesTaxRate ?? 12);
  const [unitCost, setUnitCost] = useState<number>(selectedProduct?.unitCost ?? 0);
  const [purchaseTaxRate, setPurchaseTaxRate] = useState<number>(
    selectedProduct?.purchaseTaxRate ?? 12
  );
  const [category, setCategory] = useState(selectedProduct?.category || defaultCategory);
  const [ownership, setOwnership] = useState(selectedProduct?.ownership || 'factory');
  const [ownerPartnerId, setOwnerPartnerId] = useState<string>(
    selectedProduct?.ownerPartnerId ? String(selectedProduct.ownerPartnerId) : ''
  );
  const [sku, setSku] = useState(selectedProduct?.sku || '');
  const [barcode, setBarcode] = useState(selectedProduct?.barcode || '');
  const [allowNegativeStock, setAllowNegativeStock] = useState(
    selectedProduct?.allowNegativeStock ?? false
  );
  const [tags, setTags] = useState(selectedProduct?.tags || '');
  const [internalNotes, setInternalNotes] = useState(selectedProduct?.internalNotes || '');

  // Penjualan
  const [optionalProductIds, setOptionalProductIds] = useState<number[]>([]);
  const [optionalProductLabels, setOptionalProductLabels] = useState<Record<number, string>>({});
  const [salesNotes, setSalesNotes] = useState(selectedProduct?.salesNotes || '');

  // Pembelian
  const [vendorLines, setVendorLines] = useState<VendorLine[]>([]);
  const [purchaseControlPolicy, setPurchaseControlPolicy] = useState(
    selectedProduct?.purchaseControlPolicy || 'received'
  );
  const [purchaseNotes, setPurchaseNotes] = useState(selectedProduct?.purchaseNotes || '');

  // Stok Persediaan (Operations, Logistics, Traceability, Dates, Descriptions)
  const [routes, setRoutes] = useState<string[]>(
    selectedProduct?.routes ||
      getDefaultRoutes(selectedProduct?.category || defaultCategory, selectedProduct?.ownership || 'factory')
  );
  const [showRouteDiagram, setShowRouteDiagram] = useState(false);
  const [weight, setWeight] = useState<number>(Number(selectedProduct?.weight || 0));
  const [volume, setVolume] = useState<number>(Number(selectedProduct?.volume || 0));
  const [manufLeadDays, setManufLeadDays] = useState<number>(
    selectedProduct?.manufLeadDays ?? (defaultCategory === 'finished_good' ? 14 : 0)
  );
  const [prepareMoDays, setPrepareMoDays] = useState<number>(
    selectedProduct?.prepareMoDays ?? (defaultCategory === 'finished_good' ? 1 : 0)
  );
  const [deliveryLeadDays, setDeliveryLeadDays] = useState<number>(
    selectedProduct?.deliveryLeadDays ?? 0
  );
  const [minStock, setMinStock] = useState<number>(Number(selectedProduct?.minStock || 0));
  const [initialQty, setInitialQty] = useState<number>(0);
  const [initialLotNumber, setInitialLotNumber] = useState('');
  const [initialExpiryDate, setInitialExpiryDate] = useState('2028-12-31');
  const [trackingMode, setTrackingMode] = useState<string>(
    selectedProduct?.trackingMode || 'lot'
  );
  const [useExpirationDate, setUseExpirationDate] = useState<boolean>(
    selectedProduct?.useExpirationDate ?? true
  );
  const [expirationDays, setExpirationDays] = useState<number>(
    selectedProduct?.expirationDays ?? 0
  );
  const [bestBeforeDays, setBestBeforeDays] = useState<number>(
    selectedProduct?.bestBeforeDays ?? 0
  );
  const [removalDays, setRemovalDays] = useState<number>(selectedProduct?.removalDays ?? 0);
  const [alertDays, setAlertDays] = useState<number>(selectedProduct?.alertDays ?? 0);
  const [receiptDescription, setReceiptDescription] = useState(
    selectedProduct?.receiptDescription || ''
  );
  const [deliveryDescription, setDeliveryDescription] = useState(
    selectedProduct?.deliveryDescription || ''
  );
  const [internalTransferDescription, setInternalTransferDescription] = useState(
    selectedProduct?.internalTransferDescription || ''
  );

  // Akuntansi
  const [incomeAccount, setIncomeAccount] = useState(selectedProduct?.incomeAccount || '');
  const [expenseAccount, setExpenseAccount] = useState(selectedProduct?.expenseAccount || '');
  const [efakturCode, setEfakturCode] = useState(
    selectedProduct?.efakturCode || '000000 - Barang'
  );

  // Photo preview (local session preview, validated data URL)
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  // Chatter
  const [chatterMode, setChatterMode] = useState<'closed' | 'message' | 'note' | 'activity'>(
    'closed'
  );
  const [chatterText, setChatterText] = useState('');
  const [chatterSearch, setChatterSearch] = useState('');
  const [showChatterSearch, setShowChatterSearch] = useState(false);
  const [customLogs, setCustomLogs] = useState<ChatterEntry[]>([]);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [showActionsMenu, setShowActionsMenu] = useState(false);
  const [subView, setSubView] = useState<'form' | 'forecast' | 'bom' | 'moves'>('form');

  // Re-sync when selectedProduct or isNew changes
  useEffect(() => {
    setValidationError(null);
    setShowActionsMenu(false);
    setSubView('form');
    if (isNew) {
      setName('');
      setIsFavorite(false);
      setCanSell(defaultCategory === 'finished_good');
      setCanPurchase(defaultCategory !== 'finished_good');
      setCanExpense(false);
      setProductType('goods');
      setInvoicePolicy('delivered');
      setTrackInventory(true);
      setSalePrice(defaultCategory === 'finished_good' ? 20000 : 0);
      setUom('Pcs');
      setPurchaseUom('Pcs');
      setSalesTaxRate(12);
      setUnitCost(0);
      setPurchaseTaxRate(12);
      setCategory(defaultCategory);
      setOwnership('factory');
      setOwnerPartnerId('');
      setSku('');
      setBarcode('');
      setAllowNegativeStock(false);
      setTags('');
      setInternalNotes('');
      setOptionalProductIds([]);
      setSalesNotes('');
      setVendorLines([]);
      setPurchaseControlPolicy('received');
      setPurchaseNotes('');
      setRoutes(getDefaultRoutes(defaultCategory, 'factory'));
      setShowRouteDiagram(false);
      setWeight(0);
      setVolume(0);
      setManufLeadDays(defaultCategory === 'finished_good' ? 14 : 0);
      setPrepareMoDays(defaultCategory === 'finished_good' ? 1 : 0);
      setDeliveryLeadDays(0);
      setMinStock(0);
      setInitialQty(0);
      setInitialLotNumber('');
      setInitialExpiryDate('2028-12-31');
      setTrackingMode('lot');
      setUseExpirationDate(defaultCategory !== 'packaging');
      setExpirationDays(0);
      setBestBeforeDays(0);
      setRemovalDays(0);
      setAlertDays(0);
      setReceiptDescription('');
      setDeliveryDescription('');
      setInternalTransferDescription('');
      setIncomeAccount('');
      setExpenseAccount('');
      setEfakturCode('000000 - Barang');
      setPhotoPreview(null);
      setCustomLogs([]);
    } else if (selectedProduct) {
      setName(selectedProduct.name);
      setIsFavorite(Boolean(selectedProduct.isFavorite));
      setCanSell(selectedProduct.canSell ?? true);
      setCanPurchase(selectedProduct.canPurchase ?? true);
      setCanExpense(Boolean(selectedProduct.canExpense));
      setProductType(selectedProduct.productType || 'goods');
      setInvoicePolicy(selectedProduct.invoicePolicy || 'delivered');
      setTrackInventory(selectedProduct.trackInventory ?? selectedProduct.requiresLot ?? true);
      setSalePrice(selectedProduct.salePrice ?? 0);
      setUom(selectedProduct.uom || 'Pcs');
      setPurchaseUom(selectedProduct.purchaseUom || selectedProduct.uom || 'Pcs');
      setSalesTaxRate(selectedProduct.salesTaxRate ?? 12);
      setUnitCost(selectedProduct.unitCost ?? 0);
      setPurchaseTaxRate(selectedProduct.purchaseTaxRate ?? 12);
      setCategory(selectedProduct.category || 'finished_good');
      setOwnership(selectedProduct.ownership || 'factory');
      setOwnerPartnerId(
        selectedProduct.ownerPartnerId ? String(selectedProduct.ownerPartnerId) : ''
      );
      setSku(selectedProduct.sku || '');
      setBarcode(selectedProduct.barcode || '');
      setAllowNegativeStock(Boolean(selectedProduct.allowNegativeStock));
      setTags(selectedProduct.tags || '');
      setInternalNotes(selectedProduct.internalNotes || '');
      setSalesNotes(selectedProduct.salesNotes || '');
      setPurchaseControlPolicy(selectedProduct.purchaseControlPolicy || 'received');
      setPurchaseNotes(selectedProduct.purchaseNotes || '');
      setRoutes(
        Array.isArray(selectedProduct.routes)
          ? selectedProduct.routes
          : getDefaultRoutes(selectedProduct.category, selectedProduct.ownership)
      );
      setShowRouteDiagram(false);
      setWeight(Number(selectedProduct.weight || 0));
      setVolume(Number(selectedProduct.volume || 0));
      setManufLeadDays(
        selectedProduct.manufLeadDays ?? (selectedProduct.category === 'finished_good' ? 14 : 0)
      );
      setPrepareMoDays(
        selectedProduct.prepareMoDays ?? (selectedProduct.category === 'finished_good' ? 1 : 0)
      );
      setDeliveryLeadDays(selectedProduct.deliveryLeadDays ?? 0);
      setMinStock(Number(selectedProduct.minStock || 0));
      setInitialQty(0);
      setInitialLotNumber('');
      setTrackingMode(
        selectedProduct.trackingMode ||
          (selectedProduct.trackInventory || selectedProduct.requiresLot ? 'lot' : 'none')
      );
      setUseExpirationDate(
        selectedProduct.useExpirationDate ?? selectedProduct.category !== 'packaging'
      );
      setExpirationDays(selectedProduct.expirationDays ?? 0);
      setBestBeforeDays(selectedProduct.bestBeforeDays ?? 0);
      setRemovalDays(selectedProduct.removalDays ?? 0);
      setAlertDays(selectedProduct.alertDays ?? 0);
      setReceiptDescription(selectedProduct.receiptDescription || '');
      setDeliveryDescription(selectedProduct.deliveryDescription || '');
      setInternalTransferDescription(selectedProduct.internalTransferDescription || '');
      setIncomeAccount(selectedProduct.incomeAccount || '');
      setExpenseAccount(selectedProduct.expenseAccount || '');
      setEfakturCode(selectedProduct.efakturCode || '000000 - Barang');

      // Seed vendor lines from existing POs for this product
      const existingPos = data.purchaseOrders.filter((p) => p.productId === selectedProduct.id);
      const seenVendors = new Set<number>();
      const derivedLines: VendorLine[] = [];
      existingPos.forEach((po) => {
        if (!seenVendors.has(po.supplierId)) {
          seenVendors.add(po.supplierId);
          derivedLines.push({
            id: `po-v-${po.id}`,
            vendorId: po.supplierId,
            minQty: Number(po.qty) || 1,
            price: po.unitCost,
            leadDays: 5,
          });
        }
      });
      setVendorLines(derivedLines);
      setCustomLogs([]);
    }
  }, [isNew, selectedProduct?.id, defaultCategory, data.purchaseOrders]);

  // Smart Stat Buttons metrics from real ERP workspace
  const productLots = selectedProduct
    ? data.stockLots.filter((l) => l.productId === selectedProduct.id)
    : [];
  const qtyOnHand = isNew
    ? initialQty
    : productLots.reduce((sum, l) => sum + Number(l.qtyOnHand || 0), 0);

  const bomCount = selectedProduct
    ? data.boms.filter(
        (b) =>
          b.productId === selectedProduct.id ||
          data.bomLines.some((l) => l.bomId === b.id && l.componentId === selectedProduct.id)
      ).length
    : 0;

  const qtyPurchased = selectedProduct
    ? data.purchaseOrders
        .filter((p) => p.productId === selectedProduct.id && p.state !== 'cancelled')
        .reduce((s, p) => s + Number(p.qty || 0), 0)
    : 0;

  const qtyPurchasedReceived = selectedProduct
    ? data.purchaseOrders
        .filter((p) => p.productId === selectedProduct.id && p.state === 'received')
        .reduce((s, p) => s + Number(p.qty || 0), 0)
    : 0;

  const qtySold = selectedProduct
    ? data.salesOrders
        .filter((s) => s.productId === selectedProduct.id && s.state !== 'cancelled')
        .reduce((sum, s) => sum + Number(s.qtyOrdered || 0), 0)
    : 0;

  const qtyDelivered = selectedProduct
    ? data.salesOrders
        .filter((s) => s.productId === selectedProduct.id && s.state !== 'cancelled')
        .reduce(
          (sum, s) =>
            sum +
            (Number(s.qtyDelivered || 0) > 0
              ? Number(s.qtyDelivered)
              : ['delivered', 'delivered_unlocked', 'invoiced', 'invoiced_unlocked'].includes(
                    s.state
                  )
                ? Number(s.qtyOrdered || 0)
                : 0),
          0
        )
    : 0;

  const docCount = selectedProduct
    ? data.purchaseOrders.filter((p) => p.productId === selectedProduct.id).length +
      data.salesOrders.filter((s) => s.productId === selectedProduct.id).length +
      data.manufacturingOrders.filter((m) => m.productId === selectedProduct.id).length
    : 0;

  const reorderingRulesCount = minStock > 0 || (selectedProduct && Number(selectedProduct.minStock) > 0) ? 1 : 0;

  const qtyOutMoves = selectedProduct
    ? data.moMaterialMoves
        .filter((m) => m.componentId === selectedProduct.id && m.status === 'consumed')
        .reduce((s, m) => s + Number(m.qtyConsumed || 0), 0) + qtyDelivered
    : 0;

  const qtyInMoves = selectedProduct ? qtyPurchasedReceived + productLots.length : 0;

  const incomingQty = selectedProduct
    ? data.purchaseOrders
        .filter(
          (p) =>
            p.productId === selectedProduct.id &&
            (p.state === 'rfq' || p.state === 'sent' || p.state === 'ordered')
        )
        .reduce((s, p) => s + Number(p.qty || 0), 0) +
      data.manufacturingOrders
        .filter((m) => m.productId === selectedProduct.id && m.stage !== 'done')
        .reduce((s, m) => s + Number(m.qtyToProduce || 0), 0) +
      data.clientMaterialReceipts
        .filter((c) => c.productId === selectedProduct.id && c.state !== 'received')
        .reduce((s, c) => s + Number(c.qtyExpected || 0), 0)
    : 0;

  const outgoingQty = selectedProduct
    ? data.salesOrders
        .filter(
          (s) =>
            s.productId === selectedProduct.id &&
            ['draft', 'quotation', 'confirmed', 'locked', 'in_production', 'ready'].includes(
              s.state
            )
        )
        .reduce((sum, s) => sum + Number(s.qtyOrdered || 0), 0) +
      data.moMaterialMoves
        .filter((m) => m.componentId === selectedProduct.id && m.status === 'reserved')
        .reduce((sum, m) => sum + Number(m.qtyRequired || 0), 0)
    : 0;

  const forecastedQty = isNew ? initialQty : qtyOnHand + incomingQty - outgoingQty;

  const openSubView = (target: 'forecast' | 'bom' | 'moves') => {
    if (isNew || !selectedProduct) {
      setValidationError(t('inventory.productForm.errSaveFirst'));
      return;
    }
    setValidationError(null);
    setSubView(target);
  };

  // Tax-included preview formula
  const taxIncludedPrice = salePrice * (1 + salesTaxRate / 100);
  const formatTaxIncluded = (val: number) =>
    `Rp ${formatNumber(val, { minDecimals: 2, maxDecimals: 2 })}`;

  const warehousePreview =
    category === 'finished_good'
      ? 'WH/Finished-Goods'
      : ownership === 'client_consigned'
        ? 'WH/Stock/Client-Consigned'
        : 'WH/Stock/Factory';

  const incomeAccounts = data.accounts.filter(
    (a) =>
      a.accountType.toLowerCase().includes('penghasilan') ||
      a.accountType.toLowerCase().includes('pendapatan') ||
      a.code.startsWith('4')
  );
  const expenseAccounts = data.accounts.filter(
    (a) =>
      a.accountType.toLowerCase().includes('biaya') ||
      a.accountType.toLowerCase().includes('beban') ||
      a.code.startsWith('5') ||
      a.code.startsWith('6')
  );

  const buildPayload = (): ProductFormPayload => ({
    sku: sku.trim() || undefined,
    name: name.trim(),
    category,
    ownership,
    ownerPartnerId:
      ownership === 'client_consigned' && ownerPartnerId ? Number(ownerPartnerId) : null,
    uom,
    unitCost: ownership === 'client_consigned' ? 0 : Math.max(0, Math.round(unitCost || 0)),
    salePrice: Math.max(0, Math.round(salePrice || 0)),
    minStock: Math.max(0, Number(minStock || 0)),
    ...(isNew && initialQty > 0
      ? {
          initialQty,
          initialLotNumber: initialLotNumber.trim() || undefined,
          initialExpiryDate: initialExpiryDate || undefined,
        }
      : {}),
    productType,
    canSell,
    canPurchase,
    invoicePolicy,
    trackInventory,
    salesTaxRate,
    purchaseTaxRate,
    barcode: barcode.trim() || null,
    tags: tags.trim() || null,
    internalNotes: internalNotes.trim() || null,
    salesNotes: salesNotes.trim() || null,
    purchaseNotes: purchaseNotes.trim() || null,
    purchaseControlPolicy,
    weight: Math.max(0, Number(weight || 0)),
    volume: Math.max(0, Number(volume || 0)),
    deliveryLeadDays: Math.max(0, Math.round(deliveryLeadDays || 0)),
    receiptDescription: receiptDescription.trim() || null,
    deliveryDescription: deliveryDescription.trim() || null,
    incomeAccount: incomeAccount || null,
    expenseAccount: expenseAccount || null,
    efakturCode,
    isFavorite,
    canExpense,
    purchaseUom,
    allowNegativeStock,
    routes,
    manufLeadDays: Math.max(0, Number(manufLeadDays || 0)),
    prepareMoDays: Math.max(0, Number(prepareMoDays || 0)),
    trackingMode,
    useExpirationDate,
    expirationDays: Math.max(0, Number(expirationDays || 0)),
    bestBeforeDays: Math.max(0, Number(bestBeforeDays || 0)),
    removalDays: Math.max(0, Number(removalDays || 0)),
    alertDays: Math.max(0, Number(alertDays || 0)),
    internalTransferDescription: internalTransferDescription.trim() || null,
  });

  const computeFromBom = () => {
    if (!selectedProduct) return;
    const bom = data.boms.find((b) => b.productId === selectedProduct.id);
    if (!bom) {
      setValidationError(t('inventory.productForm.errNoBom'));
      return;
    }
    const lines = data.bomLines.filter((l) => l.bomId === bom.id);
    const batchQty = Math.max(1, Number(bom.batchSize || 1));
    const materialCost = lines.reduce((sum, line) => {
      if (line.supplySource === 'client_provided') return sum;
      const comp = data.products.find((p) => p.id === line.componentId);
      return sum + Number(line.qtyPerBatch || 0) * (comp?.unitCost || 0);
    }, 0);
    const perUnitCost = Math.round(materialCost / batchQty + (bom.maklonFeePerUnit || 0));
    setUnitCost(perUnitCost);
    setPrepareMoDays(1);
    setValidationError(null);
  };

  const toggleRoute = (key: string) => {
    setRoutes((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleSave = async () => {
    if (!name.trim()) {
      setValidationError(t('inventory.productForm.errNameRequired'));
      return;
    }
    setValidationError(null);
    const payload = buildPayload();
    if (isNew) {
      await onSaveNewProduct(payload);
    } else if (selectedProduct) {
      await onUpdateProduct(selectedProduct.id, payload);
    }
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_000_000) {
      setValidationError(t('inventory.productForm.errMaxImage'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && SAFE_IMAGE_DATA_URL.test(reader.result)) {
        setPhotoPreview(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const addVendorLine = () => {
    const fallbackVendor = vendors[0] || data.partners[0];
    if (!fallbackVendor) return;
    setVendorLines((prev) => [
      ...prev,
      {
        id: `vl-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        vendorId: fallbackVendor.id,
        minQty: 1,
        price: unitCost || 0,
        leadDays: 3,
      },
    ]);
  };

  const submitChatter = () => {
    if (!chatterText.trim()) return;
    const now = new Date();
    const hhmm = `${String(now.getHours()).padStart(2, '0')}.${String(now.getMinutes()).padStart(2, '0')}`;
    setCustomLogs((prev) => [
      {
        id: `log-${Date.now()}`,
        author: userName,
        time: hhmm,
        body: chatterText.trim(),
        kind: chatterMode === 'note' ? 'note' : 'message',
      },
      ...prev,
    ]);
    setChatterText('');
    setChatterMode('closed');
  };

  const cycleTax = (current: number) => {
    if (current === 12) return 11;
    if (current === 11) return 0;
    return 12;
  };

  const taxBadgeText = (rate: number) => {
    if (rate === 12) return t('inventory.productForm.tax12');
    if (rate === 11) return t('inventory.productForm.tax11');
    return t('inventory.productForm.tax0');
  };

  const systemTimeline: ChatterEntry[] = isNew
    ? [
        {
          id: 'new-rec',
          author: userName,
          time: t('inventory.productForm.today'),
          isToday: true,
          body: t('inventory.productForm.newRecordBody'),
          kind: 'system',
        },
      ]
    : [
        ...(selectedProduct
          ? [
              {
                id: `lot-summary-${selectedProduct.id}`,
                author: userName,
                time: t('inventory.productForm.today'),
                isToday: true,
                body: t('inventory.productForm.lotSummaryBody', {
                  qty: formatQty(qtyOnHand),
                  uom: selectedProduct.uom,
                  lots: productLots.length,
                  sku: selectedProduct.sku,
                }),
                kind: 'system' as const,
              },
            ]
          : []),
      ];

  const allTimeline = [...customLogs, ...systemTimeline].filter(
    (item) =>
      !chatterSearch.trim() ||
      item.body.toLowerCase().includes(chatterSearch.toLowerCase()) ||
      item.author.toLowerCase().includes(chatterSearch.toLowerCase())
  );

  const isSaving = busyId === 'save-product';

  if (!isNew && selectedProduct && subView === 'forecast') {
    return (
      <OdooProductForecastView
        data={data}
        product={selectedProduct}
        busyId={busyId}
        onBackToProduct={() => setSubView('form')}
        onBackToList={onBackToList}
      />
    );
  }

  if (!isNew && selectedProduct && subView === 'bom') {
    return (
      <OdooProductBomSubView
        data={data}
        product={selectedProduct}
        busyId={busyId}
        onBackToProduct={() => setSubView('form')}
      />
    );
  }

  if (!isNew && selectedProduct && subView === 'moves') {
    return (
      <OdooProductMovesSubView
        data={data}
        product={selectedProduct}
        onBackToProduct={() => setSubView('form')}
        onBackToList={onBackToList}
      />
    );
  }

  return (
    <div className="min-h-[calc(100vh-48px)] bg-transparent flex flex-col relative z-10">
      {/* Top Odoo Product Control Panel (Matches all 5 screenshots) */}
      <div className="bg-white/92 backdrop-blur-xs border-b border-[#2E7D32]/15 px-4 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onResetToNew}
            className="px-3 py-1 text-xs font-medium bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 rounded whitespace-nowrap"
          >
            {t('inventory.productForm.btnNew')}
          </button>

          <div className="leading-tight">
            <button
              type="button"
              onClick={onBackToList}
              className="text-[11px] font-medium text-[#017E84] hover:underline block"
            >
              {t('inventory.productForm.breadcrumbProducts')}
            </button>
            <div className="flex items-center gap-1 relative">
              <span className="text-xs font-medium text-slate-800 truncate max-w-[200px]">
                {isNew ? t('inventory.productForm.btnNew') : name || selectedProduct?.name}
              </span>
              <button
                type="button"
                onClick={() => setShowActionsMenu((p) => !p)}
                className="p-0.5 text-slate-500 hover:text-slate-900 rounded"
                title={t('inventory.productForm.actionsTitle')}
              >
                <MoreVertical className="w-3.5 h-3.5" />
              </button>
              {showActionsMenu && (
                <div className="absolute left-0 top-full mt-1 w-44 bg-white border border-slate-200 rounded shadow-lg py-1 z-40 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setShowActionsMenu(false);
                      handleSave();
                    }}
                    className="w-full text-left px-3 py-1.5 hover:bg-slate-50 text-slate-700"
                  >
                    {t('inventory.productForm.actionSave')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowActionsMenu(false);
                      onResetToNew();
                    }}
                    className="w-full text-left px-3 py-1.5 hover:bg-slate-50 text-slate-700"
                  >
                    {t('inventory.productForm.actionDuplicate')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowActionsMenu(false);
                      onBackToList();
                    }}
                    className="w-full text-left px-3 py-1.5 hover:bg-slate-50 text-rose-700"
                  >
                    {t('inventory.productForm.actionClose')}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Save Cloud Icon + Explicit Simpan + Discard X */}
          <div className="flex items-center gap-1.5 ml-1">
            <button
              type="button"
              disabled={isSaving}
              onClick={handleSave}
              title={t('inventory.productForm.saveManualTitle')}
              className="px-2.5 py-1 rounded text-xs font-semibold text-white flex items-center gap-1.5 transition-all disabled:opacity-60 disabled:cursor-wait active:scale-95 whitespace-nowrap"
              style={{ backgroundColor: accentColor }}
            >
              {isSaving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CloudUpload className="w-3.5 h-3.5" />
              )}
              <span>{isSaving ? t('common.saving') : t('common.save')}</span>
            </button>
            <button
              type="button"
              onClick={onBackToList}
              title={t('inventory.productForm.discardTitle')}
              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Odoo Smart Stat Buttons Bar + Pager (Matches image_4950500f.png) */}
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-stretch border border-slate-200 rounded overflow-x-auto bg-white divide-x divide-slate-200 text-[11px]">
            {!isNew && selectedProduct && (
              <button
                type="button"
                onClick={() => openSubView('forecast')}
                className="px-2.5 py-1 hover:bg-slate-50 flex items-center gap-2 text-left whitespace-nowrap"
                title={t('inventory.productForm.smartForecastTitle')}
              >
                <TrendingUp className="w-4 h-4 text-slate-600 shrink-0" />
                <div>
                  <div className="leading-tight">
                    <span className="font-mono font-semibold text-slate-900">
                      {formatQty(qtyOnHand)}
                    </span>{' '}
                    <span className="text-slate-700 font-medium">
                      {t('inventory.productForm.onHand')}
                    </span>
                  </div>
                  <div className="leading-tight text-[#017E84]">
                    <span className="font-mono font-semibold">{formatQty(forecastedQty)}</span>{' '}
                    <span>{t('inventory.productForm.forecasted')}</span>
                  </div>
                </div>
              </button>
            )}

            <button
              type="button"
              onClick={() => openSubView('bom')}
              className="px-2.5 py-1 hover:bg-slate-50 flex items-center gap-2 text-left whitespace-nowrap"
              title={t('inventory.productForm.smartBomTitle')}
            >
              <FlaskConical className="w-4 h-4 text-slate-600 shrink-0" />
              <div>
                <div className="text-slate-700 font-medium leading-tight">
                  {t('inventory.productForm.bomLabel')}
                </div>
                <div className="font-mono font-semibold text-slate-900 leading-tight">
                  {bomCount}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('inventory')}
              className="px-2.5 py-1 hover:bg-slate-50 flex items-center gap-2 text-left whitespace-nowrap"
            >
              <FileText className="w-4 h-4 text-slate-600 shrink-0" />
              <div>
                <div className="text-slate-700 font-medium leading-tight">
                  {t('inventory.productForm.documents')}
                </div>
                <div className="font-mono font-semibold text-slate-900 leading-tight">
                  {docCount}
                </div>
              </div>
            </button>

            {canPurchase && (
              <button
                type="button"
                onClick={() => onJumpToApp('purchase')}
                className="px-2.5 py-1 hover:bg-slate-50 flex items-center gap-2 text-left whitespace-nowrap"
              >
                <CreditCard className="w-4 h-4 text-slate-600 shrink-0" />
                <div>
                  <div className="font-mono font-semibold text-slate-900 leading-tight">
                    {t('inventory.productForm.purchased', { qty: formatQty(qtyPurchased) })}
                  </div>
                  <div className="font-mono text-[#017E84] leading-tight">
                    {t('inventory.productForm.inCount', { qty: formatQty(qtyPurchasedReceived) })}
                  </div>
                </div>
              </button>
            )}

            {canSell && (
              <button
                type="button"
                onClick={() => onJumpToApp('sales')}
                className="px-2.5 py-1 hover:bg-slate-50 flex items-center gap-2 text-left whitespace-nowrap"
              >
                <BarChart3 className="w-4 h-4 text-slate-600 shrink-0" />
                <div>
                  <div className="font-mono font-semibold text-slate-900 leading-tight">
                    {t('inventory.productForm.sold', { qty: formatQty(qtySold) })}
                  </div>
                  <div className="font-mono text-[#017E84] leading-tight">
                    {t('inventory.productForm.outCount', { qty: formatQty(qtyDelivered) })}
                  </div>
                </div>
              </button>
            )}

            <button
              type="button"
              onClick={() => setActiveTab('inventory')}
              className="px-2.5 py-1 hover:bg-slate-50 flex items-center gap-2 text-left whitespace-nowrap"
            >
              <RefreshCw className="w-4 h-4 text-slate-600 shrink-0" />
              <div>
                <div className="text-slate-700 font-medium leading-tight">
                  {t('inventory.productForm.reorderRules')}
                </div>
                <div className="font-mono font-semibold text-slate-900 leading-tight">
                  {reorderingRulesCount}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => openSubView('moves')}
              className="px-2.5 py-1 hover:bg-slate-50 flex items-center gap-2 text-left whitespace-nowrap"
              title={t('inventory.productForm.smartMovesTitle')}
            >
              <ArrowLeftRight className="w-4 h-4 text-slate-600 shrink-0" />
              <div>
                <div className="font-mono text-slate-700 leading-tight">
                  {t('inventory.productForm.inColon', { qty: qtyInMoves })}
                </div>
                <div className="font-mono text-slate-700 leading-tight">
                  {t('inventory.productForm.outColon', { qty: formatQty(qtyOutMoves) })}
                </div>
              </div>
            </button>
          </div>

          {!isNew && selectedProduct && (
            <div className="hidden xl:flex items-center gap-1 text-xs text-slate-600">
              <span className="font-mono tabular-nums">1 / 1</span>
              <button
                type="button"
                disabled
                className="p-1 border border-slate-200 rounded bg-slate-50 text-slate-400"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled
                className="p-1 border border-slate-200 rounded bg-slate-50 text-slate-400"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Main Content: Form Sheet (Left 8 cols) + Chatter (Right 4 cols) */}
      <div className="p-4 sm:p-5 flex-1">
        <div className="max-w-[1440px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT FORM SHEET */}
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded shadow-2xs p-5 sm:p-7">
            {validationError && (
              <div className="mb-4 px-3 py-2 text-xs bg-rose-50 border border-rose-200 text-rose-800 rounded">
                {validationError}
              </div>
            )}

            {/* Header: Favorite Star + Big Product Name + Photo Box */}
            <div className="flex items-start justify-between gap-5">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsFavorite((f) => !f)}
                    title={t('inventory.productForm.markFavorite')}
                    className="text-slate-400 hover:text-amber-500 shrink-0"
                  >
                    <Star
                      className={`w-6 h-6 ${
                        isFavorite ? 'fill-amber-400 text-amber-500' : 'text-slate-400'
                      }`}
                    />
                  </button>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={t('inventory.productForm.namePlaceholder')}
                    className="w-full text-2xl font-normal text-slate-900 placeholder:text-slate-300 border-b-2 border-[#017E84]/55 focus:border-[#017E84] pb-1 bg-transparent focus:outline-none"
                  />
                </div>

                {/* Checkboxes: Can be Sold, Can be Purchased, Can be Expensed */}
                <div className="mt-3.5 flex flex-wrap items-center gap-5 text-xs">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={canSell}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setCanSell(checked);
                        if (!checked && activeTab === 'sales') {
                          setActiveTab('general');
                        }
                      }}
                      className="w-3.5 h-3.5 rounded accent-[#017E84]"
                    />
                    <span className="font-semibold text-slate-800">
                      {t('inventory.productForm.canSell')}
                    </span>
                    <HelpHint text={t('inventory.productForm.canSellHint')} />
                  </label>

                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={canPurchase}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setCanPurchase(checked);
                        if (!checked && activeTab === 'purchase') {
                          setActiveTab('general');
                        }
                      }}
                      className="w-3.5 h-3.5 rounded accent-[#017E84]"
                    />
                    <span className="font-semibold text-slate-800">
                      {t('inventory.productForm.canPurchase')}
                    </span>
                    <HelpHint text={t('inventory.productForm.canPurchaseHint')} />
                  </label>

                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={canExpense}
                      onChange={(e) => setCanExpense(e.target.checked)}
                      className="w-3.5 h-3.5 rounded accent-[#017E84]"
                    />
                    <span className="font-semibold text-slate-800">
                      {t('inventory.productForm.canExpense')}
                    </span>
                    <HelpHint text={t('inventory.productForm.canExpenseHint')} />
                  </label>
                </div>
              </div>

              {/* Camera Photo Box */}
              <div className="shrink-0">
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  title={t('inventory.productForm.uploadPhotoTitle')}
                  className="w-[72px] h-[72px] border border-slate-200 rounded bg-slate-50/80 hover:border-[#017E84] flex items-center justify-center overflow-hidden relative group"
                >
                  {photoPreview ? (
                    <img
                      src={photoPreview}
                      alt={name || t('inventory.productForm.breadcrumbProducts')}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Camera className="w-8 h-8 text-slate-300 group-hover:text-[#017E84] transition-colors" />
                  )}
                </button>
              </div>
            </div>

            {/* Dynamic Odoo Notebook Tabs (Sales shows only if canSell; Purchase shows only if canPurchase) */}
            <div className="mt-6 flex flex-wrap border-b border-slate-200 gap-1 text-xs">
              {[
                { key: 'general', label: t('inventory.productForm.tabGeneral'), visible: true },
                { key: 'sales', label: t('inventory.productForm.tabSales'), visible: canSell },
                {
                  key: 'purchase',
                  label: t('inventory.productForm.tabPurchase'),
                  visible: canPurchase,
                },
                {
                  key: 'inventory',
                  label: t('inventory.productForm.tabInventory'),
                  visible: productType !== 'service',
                },
                {
                  key: 'accounting',
                  label: t('inventory.productForm.tabAccounting'),
                  visible: true,
                },
              ]
                .filter((tab) => tab.visible)
                .map((tab) => {
                  const isActive = activeTab === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setActiveTab(tab.key as typeof activeTab)}
                      className={`px-4 py-2 rounded-t transition-colors whitespace-nowrap ${
                        isActive
                          ? 'bg-white border-t-2 border-t-[#714B67] border-x border-slate-200 -mb-px font-medium text-slate-900'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab.label}
                      {tab.key === 'accounting' && canExpense && (
                        <span className="ml-1.5 text-[10px] font-semibold text-amber-700">
                          · Expense
                        </span>
                      )}
                    </button>
                  );
                })}
            </div>

            {/* TAB 1: INFORMASI UMUM */}
            {activeTab === 'general' && (
              <div className="pt-5 space-y-6 text-xs">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-3">
                  {/* Left Column */}
                  <div className="space-y-3.5">
                    <div className="grid grid-cols-3 items-center gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        {t('inventory.productForm.productType')}
                        <HelpHint text={t('inventory.productForm.productTypeHint')} />
                      </label>
                      <div className="col-span-2 flex flex-wrap items-center gap-3.5">
                        {[
                          { val: 'goods', label: t('inventory.productForm.typeGoods') },
                          { val: 'service', label: t('inventory.productForm.typeService') },
                          { val: 'combo', label: t('inventory.productForm.typeCombo') },
                        ].map((opt) => (
                          <label
                            key={opt.val}
                            className="inline-flex items-center gap-1.5 cursor-pointer text-slate-800"
                          >
                            <input
                              type="radio"
                              name="productType"
                              checked={productType === opt.val}
                              onChange={() => {
                                setProductType(opt.val);
                                if (opt.val === 'service') setTrackInventory(false);
                              }}
                              className="accent-[#017E84]"
                            />
                            <span>{opt.label}</span>
                          </label>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        {t('inventory.productForm.invoicePolicy')}
                        <HelpHint text={t('inventory.productForm.invoicePolicyHint')} />
                      </label>
                      <div className="col-span-2">
                        <select
                          value={invoicePolicy}
                          onChange={(e) => setInvoicePolicy(e.target.value)}
                          className="w-full py-1 border-b border-slate-200 focus:border-[#017E84] bg-transparent text-slate-800 focus:outline-none"
                        >
                          <option value="ordered">
                            {t('inventory.productForm.policyOrdered')}
                          </option>
                          <option value="delivered">
                            {t('inventory.productForm.policyDelivered')}
                          </option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        {t('inventory.productForm.trackInventory')}
                        <HelpHint text={t('inventory.productForm.trackInventoryHint')} />
                      </label>
                      <div className="col-span-2">
                        <button
                          type="button"
                          onClick={() => setTrackInventory((prev) => !prev)}
                          className={`w-9 h-5 rounded-full transition-colors relative ${
                            trackInventory ? 'bg-[#00A04A]' : 'bg-slate-300'
                          }`}
                        >
                          <span
                            className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${
                              trackInventory ? 'left-4.5' : 'left-0.5'
                            }`}
                          />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        {t('inventory.productForm.qtyOnHand')}
                        <HelpHint text={t('inventory.productForm.qtyOnHandHint')} />
                      </label>
                      <div className="col-span-2 flex items-center gap-2">
                        {isNew ? (
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={initialQty}
                            onChange={(e) => setInitialQty(Math.max(0, Number(e.target.value)))}
                            className="w-28 py-0.5 border-b border-slate-200 focus:border-[#017E84] font-mono tabular-nums focus:outline-none"
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() => openSubView('forecast')}
                            className="font-mono tabular-nums text-[#017E84] hover:underline font-medium"
                            title={t('inventory.productForm.openForecastTitle')}
                          >
                            {formatQty(qtyOnHand)}
                          </button>
                        )}
                        <span className="text-slate-500">{uom}</span>
                        {!isNew && selectedProduct && onOpenAddLot && (
                          <button
                            type="button"
                            onClick={() => onOpenAddLot(selectedProduct.id)}
                            className="text-[11px] text-[#017E84] hover:underline font-medium"
                          >
                            + Lot
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        {t('inventory.productForm.purchaseUom')}
                        <HelpHint text={t('inventory.productForm.purchaseUomHint')} />
                      </label>
                      <div className="col-span-2">
                        <select
                          value={purchaseUom}
                          onChange={(e) => setPurchaseUom(e.target.value)}
                          className="w-full py-1 border-b border-slate-200 focus:border-[#017E84] bg-transparent text-slate-800 focus:outline-none"
                        >
                          <option value="Pcs">Pcs</option>
                          <option value="Unit">Unit</option>
                          <option value="botol">botol</option>
                          <option value="box">box</option>
                          <option value="kg">kg</option>
                          <option value="gram">gram</option>
                          <option value="liter">liter</option>
                          <option value="ml">ml</option>
                        </select>
                      </div>
                    </div>

                    {/* HerbaMaklon Ownership Extension integrated seamlessly */}
                    <div className="grid grid-cols-3 items-center gap-2 pt-1">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        {t('inventory.productForm.ownership')}
                        <HelpHint text={t('inventory.productForm.ownershipHint')} />
                      </label>
                      <div className="col-span-2">
                        <select
                          value={ownership}
                          onChange={(e) => setOwnership(e.target.value)}
                          className="w-full py-1 border-b border-slate-200 focus:border-[#017E84] bg-transparent text-slate-800 focus:outline-none"
                        >
                          <option value="factory">{t('inventory.productForm.ownFactory')}</option>
                          <option value="client_consigned">
                            {t('inventory.productForm.ownClient')}
                          </option>
                        </select>
                      </div>
                    </div>

                    {ownership === 'client_consigned' && (
                      <div className="grid grid-cols-3 items-center gap-2">
                        <label className="font-semibold text-indigo-800">
                          {t('inventory.productForm.ownerClient')}
                        </label>
                        <div className="col-span-2">
                          <OdooMany2One<LookupPartnerItem>
                            entity="partners"
                            source="inventory"
                            value={ownerPartnerId ? Number(ownerPartnerId) || null : null}
                            selectedLabel={
                              ownerPartnerId
                                ? clients.find((c) => String(c.id) === ownerPartnerId)?.name
                                : undefined
                            }
                            extraParams={PRODUCT_OWNER_CLIENT_PARAMS}
                            allowClear
                            placeholder={t('inventory.productForm.selectOwnerClient')}
                            getLabel={(p) => p.name}
                            getSublabel={(p) => p.city || p.partnerType || undefined}
                            onChange={(id) => setOwnerPartnerId(id ? String(id) : '')}
                            inputClassName="w-full py-1 border-b border-indigo-200 focus:border-[#017E84] bg-transparent text-slate-800 focus:outline-none"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Right Column */}
                  <div className="space-y-3">
                    <div className="grid grid-cols-3 items-center gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        {t('inventory.productForm.salePrice')}
                        <HelpHint text={t('inventory.productForm.salePriceHint')} />
                      </label>
                      <div className="col-span-2 flex items-center gap-2">
                        <span className="text-slate-600">Rp</span>
                        <input
                          type="number"
                          min={0}
                          value={salePrice}
                          onChange={(e) => setSalePrice(Math.max(0, Number(e.target.value)))}
                          className="w-28 py-0.5 border-b border-slate-200 focus:border-[#017E84] font-mono tabular-nums focus:outline-none"
                        />
                        <span className="text-slate-500">per</span>
                        <select
                          value={uom}
                          onChange={(e) => setUom(e.target.value)}
                          className="py-0.5 border-b border-slate-200 bg-transparent text-slate-800 focus:outline-none"
                        >
                          <option value="Pcs">Pcs</option>
                          <option value="Unit">Unit</option>
                          <option value="botol">botol</option>
                          <option value="pcs">pcs</option>
                          <option value="box">box</option>
                          <option value="kg">kg</option>
                          <option value="gram">gram</option>
                          <option value="liter">liter</option>
                          <option value="ml">ml</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-start gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1 pt-0.5">
                        {t('inventory.productForm.salesTax')}
                        <HelpHint text={t('inventory.productForm.salesTaxHint')} />
                      </label>
                      <div className="col-span-2 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSalesTaxRate(cycleTax(salesTaxRate))}
                          title={t('inventory.productForm.clickTaxTitle')}
                          className="px-2.5 py-0.5 bg-[#E2E8F0] hover:bg-slate-300 text-slate-700 rounded-full text-[11px] inline-flex items-center gap-1.5"
                        >
                          <span>{taxBadgeText(salesTaxRate)}</span>
                          <span className="text-slate-500 font-bold">×</span>
                        </button>
                        <span className="text-[11px] text-slate-600 font-mono tabular-nums">
                          (= {formatTaxIncluded(taxIncludedPrice)}{' '}
                          {t('inventory.productForm.taxIncluded')})
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        {t('inventory.productForm.costLabel')}
                        <HelpHint text={t('inventory.productForm.costHint')} />
                      </label>
                      <div className="col-span-2 flex flex-wrap items-center gap-2">
                        <span className="text-slate-600">Rp</span>
                        <input
                          type="number"
                          min={0}
                          disabled={ownership === 'client_consigned'}
                          value={ownership === 'client_consigned' ? 0 : unitCost}
                          onChange={(e) => setUnitCost(Math.max(0, Number(e.target.value)))}
                          className="w-28 py-0.5 border-b border-slate-200 focus:border-[#017E84] font-mono tabular-nums focus:outline-none disabled:text-slate-400"
                        />
                        <span className="text-slate-500">per {uom}</span>
                        {!isNew && bomCount > 0 && (
                          <button
                            type="button"
                            onClick={computeFromBom}
                            className="text-[11px] font-semibold text-[#017E84] hover:underline"
                          >
                            {t('inventory.productForm.computePriceBom')}
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        {t('inventory.productForm.purchaseTax')}
                        <HelpHint text={t('inventory.productForm.purchaseTaxHint')} />
                      </label>
                      <div className="col-span-2">
                        <button
                          type="button"
                          onClick={() => setPurchaseTaxRate(cycleTax(purchaseTaxRate))}
                          title={t('inventory.productForm.clickTaxTitle')}
                          className="px-2.5 py-0.5 bg-[#E2E8F0] hover:bg-slate-300 text-slate-700 rounded-full text-[11px] inline-flex items-center gap-1.5"
                        >
                          <span>{taxBadgeText(purchaseTaxRate)}</span>
                          <span className="text-slate-500 font-bold">×</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        {t('inventory.productForm.category')}
                        <HelpHint text={t('inventory.productForm.categoryHint')} />
                      </label>
                      <div className="col-span-2">
                        <select
                          value={category}
                          onChange={(e) => setCategory(e.target.value)}
                          className="w-full py-1 border-b border-slate-200 focus:border-[#017E84] bg-transparent text-slate-800 focus:outline-none"
                        >
                          <option value="finished_good">
                            {t('inventory.productForm.catFg')}
                          </option>
                          <option value="raw_material">
                            {t('inventory.productForm.catRm')}
                          </option>
                          <option value="packaging">{t('inventory.productForm.catPkg')}</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        {t('inventory.productForm.internalRef')}
                        <HelpHint text={t('inventory.productForm.internalRefHint')} />
                      </label>
                      <div className="col-span-2">
                        <input
                          type="text"
                          value={sku}
                          onChange={(e) => setSku(e.target.value)}
                          placeholder={t('inventory.productForm.skuPlaceholder')}
                          className="w-full py-0.5 border-b border-slate-200 focus:border-[#017E84] font-mono focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        Barcode
                        <HelpHint text={t('inventory.productForm.barcodeHint')} />
                      </label>
                      <div className="col-span-2">
                        <input
                          type="text"
                          value={barcode}
                          onChange={(e) => setBarcode(e.target.value)}
                          placeholder={t('inventory.productForm.barcodePlaceholder')}
                          className="w-full py-0.5 border-b border-slate-200 focus:border-[#017E84] font-mono focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        {t('inventory.productForm.allowNegStock')}
                        <HelpHint text={t('inventory.productForm.allowNegStockHint')} />
                      </label>
                      <div className="col-span-2">
                        <input
                          type="checkbox"
                          checked={allowNegativeStock}
                          onChange={(e) => setAllowNegativeStock(e.target.checked)}
                          className="w-3.5 h-3.5 accent-[#017E84]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        {t('inventory.productForm.tagsLabel')}
                        <HelpHint text={t('inventory.productForm.tagsHint')} />
                      </label>
                      <div className="col-span-2">
                        <input
                          type="text"
                          value={tags}
                          onChange={(e) => setTags(e.target.value)}
                          placeholder="Herbal, BPOM, CPOBAB"
                          className="w-full py-0.5 border-b border-slate-200 focus:border-[#017E84] focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* CATATAN INTERNAL */}
                <div className="pt-2">
                  <div className="text-[11px] font-bold tracking-wide uppercase text-slate-800 border-b border-slate-200 pb-1 mb-2">
                    {t('inventory.productForm.internalNotesHeader')}
                  </div>
                  <textarea
                    rows={3}
                    value={internalNotes}
                    onChange={(e) => setInternalNotes(e.target.value)}
                    placeholder={t('inventory.productForm.internalNotesPlaceholder')}
                    className="w-full text-xs text-slate-700 placeholder:text-slate-300 bg-transparent focus:outline-none resize-y"
                  />
                </div>
              </div>
            )}

            {/* TAB 2: PENJUALAN */}
            {activeTab === 'sales' && (
              <div className="pt-5 grid grid-cols-1 md:grid-cols-2 gap-10 text-xs">
                <div>
                  <div className="text-[11px] font-bold tracking-wide uppercase text-slate-800 border-b border-slate-200 pb-1 mb-3">
                    {t('inventory.productForm.upsellHeader')}
                  </div>
                  <div className="grid grid-cols-3 items-start gap-2">
                    <label className="font-semibold text-slate-800 inline-flex items-center gap-1 pt-1">
                      {t('inventory.productForm.optionalProducts')}
                      <HelpHint text={t('inventory.productForm.optionalProductsHint')} />
                    </label>
                    <div className="col-span-2 space-y-2">
                      <OdooMany2One<LookupProductItem>
                        entity="products"
                        source="inventory"
                        value={null}
                        placeholder={t('inventory.productForm.optionalProductsPlaceholder')}
                        getLabel={(p) => `${p.name} (${formatIDR(p.salePrice)})`}
                        getSublabel={(p) => p.sku || undefined}
                        onChange={(id, item) => {
                          if (!id || id === selectedProduct?.id) return;
                          if (item) {
                            setOptionalProductLabels((prev) => ({ ...prev, [id]: item.name }));
                          }
                          if (!optionalProductIds.includes(id)) {
                            setOptionalProductIds((prev) => [...prev, id]);
                          }
                        }}
                        inputClassName="w-full py-1 border-b border-slate-200 focus:border-[#017E84] bg-transparent text-slate-600 focus:outline-none"
                      />

                      {optionalProductIds.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {optionalProductIds.map((id) => {
                            const prodName =
                              optionalProductLabels[id] ||
                              data.products.find((p) => p.id === id)?.name ||
                              `#${id}`;
                            return (
                              <span
                                key={id}
                                className="px-2 py-0.5 bg-slate-100 border border-slate-200 rounded text-[11px] inline-flex items-center gap-1"
                              >
                                {prodName}
                                <button
                                  type="button"
                                  onClick={() =>
                                    setOptionalProductIds((prev) => prev.filter((x) => x !== id))
                                  }
                                  className="text-slate-400 hover:text-rose-600"
                                >
                                  ×
                                </button>
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-bold tracking-wide uppercase text-slate-800 border-b border-slate-200 pb-1 mb-3">
                    {t('inventory.productForm.salesDescHeader')}
                  </div>
                  <textarea
                    rows={4}
                    value={salesNotes}
                    onChange={(e) => setSalesNotes(e.target.value)}
                    placeholder={t('inventory.productForm.salesNotesPlaceholder')}
                    className="w-full text-xs text-slate-700 placeholder:text-slate-300 bg-transparent focus:outline-none resize-y"
                  />
                </div>
              </div>
            )}

            {/* TAB 3: PEMBELIAN */}
            {activeTab === 'purchase' && (
              <div className="pt-4 space-y-6 text-xs">
                <div className="border-b border-slate-200 overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-800 font-semibold">
                        <th className="py-2 pr-4">{t('inventory.productForm.colVendor')}</th>
                        <th className="py-2 px-3 text-right">
                          {t('inventory.productForm.colQty')}
                        </th>
                        <th className="py-2 px-3 text-right">
                          {t('inventory.productForm.colUnitPrice')}
                        </th>
                        <th className="py-2 px-3 text-right">
                          {t('inventory.productForm.colLeadTime')}
                        </th>
                        <th className="py-2 pl-2 w-8 text-right">
                          <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500 inline" />
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {vendorLines.map((line) => (
                        <tr key={line.id}>
                          <td className="py-2 pr-4 min-w-[200px]">
                            <OdooMany2One<LookupPartnerItem>
                              entity="partners"
                              source="inventory"
                              value={line.vendorId > 0 ? line.vendorId : null}
                              selectedLabel={
                                (vendors.length > 0 ? vendors : data.partners).find(
                                  (v) => v.id === line.vendorId
                                )?.name
                              }
                              extraParams={PRODUCT_VENDOR_PARAMS}
                              placeholder={t('inventory.productForm.colVendor')}
                              getLabel={(p) => p.name}
                              getSublabel={(p) => p.city || p.partnerType || undefined}
                              onChange={(id) =>
                                setVendorLines((prev) =>
                                  prev.map((x) =>
                                    x.id === line.id ? { ...x, vendorId: id ?? 0 } : x
                                  )
                                )
                              }
                              inputClassName="w-full py-0.5 bg-transparent border-b border-slate-200 focus:outline-none"
                            />
                          </td>
                          <td className="py-2 px-3 text-right">
                            <input
                              type="number"
                              min={1}
                              value={line.minQty}
                              onChange={(e) =>
                                setVendorLines((prev) =>
                                  prev.map((x) =>
                                    x.id === line.id
                                      ? { ...x, minQty: Math.max(1, Number(e.target.value)) }
                                      : x
                                  )
                                )
                              }
                              className="w-20 text-right border-b border-slate-200 py-0.5 font-mono tabular-nums focus:outline-none"
                            />
                          </td>
                          <td className="py-2 px-3 text-right">
                            <input
                              type="number"
                              min={0}
                              value={line.price}
                              onChange={(e) =>
                                setVendorLines((prev) =>
                                  prev.map((x) =>
                                    x.id === line.id
                                      ? { ...x, price: Math.max(0, Number(e.target.value)) }
                                      : x
                                  )
                                )
                              }
                              className="w-28 text-right border-b border-slate-200 py-0.5 font-mono tabular-nums focus:outline-none"
                            />
                          </td>
                          <td className="py-2 px-3 text-right">
                            <input
                              type="number"
                              min={0}
                              value={line.leadDays}
                              onChange={(e) =>
                                setVendorLines((prev) =>
                                  prev.map((x) =>
                                    x.id === line.id
                                      ? { ...x, leadDays: Math.max(0, Number(e.target.value)) }
                                      : x
                                  )
                                )
                              }
                              className="w-16 text-right border-b border-slate-200 py-0.5 font-mono tabular-nums focus:outline-none"
                            />{' '}
                            <span className="text-slate-500">
                              {t('inventory.productForm.days')}
                            </span>
                          </td>
                          <td className="py-2 pl-2 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                setVendorLines((prev) => prev.filter((x) => x.id !== line.id))
                              }
                              className="text-slate-400 hover:text-rose-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                      <tr>
                        <td colSpan={5} className="py-2.5">
                          <button
                            type="button"
                            onClick={addVendorLine}
                            className="text-[#017E84] font-medium hover:underline"
                          >
                            {t('inventory.productForm.addLine')}
                          </button>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                  <div>
                    <div className="text-[11px] font-bold tracking-wide uppercase text-slate-800 border-b border-slate-200 pb-1 mb-3">
                      {t('inventory.productForm.vendorBillHeader')}
                    </div>
                    <div className="grid grid-cols-3 items-start gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        {t('inventory.productForm.controlPolicy')}
                        <HelpHint text={t('inventory.productForm.controlPolicyHint')} />
                      </label>
                      <div className="col-span-2 space-y-2">
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="radio"
                            name="purchaseControlPolicy"
                            checked={purchaseControlPolicy === 'ordered'}
                            onChange={() => setPurchaseControlPolicy('ordered')}
                            className="accent-[#017E84]"
                          />
                          <span>{t('inventory.productForm.ctrlOrdered')}</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="radio"
                            name="purchaseControlPolicy"
                            checked={purchaseControlPolicy === 'received'}
                            onChange={() => setPurchaseControlPolicy('received')}
                            className="accent-[#017E84]"
                          />
                          <span>{t('inventory.productForm.ctrlReceived')}</span>
                        </label>
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] font-bold tracking-wide uppercase text-slate-800 border-b border-slate-200 pb-1 mb-3">
                      {t('inventory.productForm.purchaseDescHeader')}
                    </div>
                    <textarea
                      rows={3}
                      value={purchaseNotes}
                      onChange={(e) => setPurchaseNotes(e.target.value)}
                      placeholder={t('inventory.productForm.purchaseNotesPlaceholder')}
                      className="w-full text-xs text-slate-700 placeholder:text-slate-300 bg-transparent focus:outline-none resize-y"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: STOK PERSEDIAAN (INVENTORY - Routes, Logistics, Traceability, Dates, Descriptions) */}
            {activeTab === 'inventory' && (
              <div className="pt-5 space-y-7 text-xs">
                {/* Row 1: OPERATIONS (Routes) + LOGISTICS */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                  {/* LEFT: OPERATIONS */}
                  <div className="space-y-3">
                    <div className="text-[11px] font-bold tracking-wide uppercase text-slate-800 border-b border-slate-200 pb-1 mb-2">
                      {t('inventory.productForm.opsHeader')}
                    </div>

                    <div className="grid grid-cols-3 items-start gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1 pt-0.5">
                        {t('inventory.productForm.routesLabel')}
                        <HelpHint text={t('inventory.productForm.routesHint')} />
                      </label>
                      <div className="col-span-2 space-y-1.5">
                        {PRODUCT_ROUTE_OPTIONS.map((rt) => (
                          <label
                            key={rt.key}
                            className="flex items-start gap-2 cursor-pointer text-slate-800 leading-snug"
                          >
                            <input
                              type="checkbox"
                              checked={routes.includes(rt.key)}
                              onChange={() => toggleRoute(rt.key)}
                              className="mt-0.5 w-3.5 h-3.5 rounded accent-[#714B67] shrink-0"
                            />
                            <span>{t(rt.labelKey)}</span>
                          </label>
                        ))}
                        <button
                          type="button"
                          onClick={() => setShowRouteDiagram((v) => !v)}
                          className="pt-1 text-[#017E84] font-semibold hover:underline inline-flex items-center gap-1"
                        >
                          &rarr;{' '}
                          {showRouteDiagram
                            ? t('inventory.productForm.closeDiagram')
                            : t('inventory.productForm.viewDiagram')}
                        </button>
                      </div>
                    </div>

                    {showRouteDiagram && (
                      <div className="bg-slate-50 border border-slate-200 rounded p-3 text-[11px] space-y-1.5">
                        <div className="font-semibold text-slate-800">
                          {t('inventory.productForm.activeRouteTitle')}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-slate-700">
                          {routes.includes('buy') && (
                            <span className="px-2 py-0.5 bg-white border border-slate-300 rounded">
                              {t('inventory.productForm.routeNodeBuy')}
                            </span>
                          )}
                          {(routes.includes('terima_cv_shi') || routes.includes('terima_cv_gsf')) && (
                            <span className="px-2 py-0.5 bg-white border border-slate-300 rounded">
                              {t('inventory.productForm.routeNodeClient')}
                            </span>
                          )}
                          {routes.includes('manufacture') && (
                            <span className="px-2 py-0.5 bg-white border border-slate-300 rounded">
                              {t('inventory.productForm.routeNodeMfg', {
                                days: manufLeadDays,
                                wh: warehousePreview,
                              })}
                            </span>
                          )}
                          {routes.includes('mto') && (
                            <span className="px-2 py-0.5 bg-white border border-slate-300 rounded">
                              {t('inventory.productForm.routeNodeMto')}
                            </span>
                          )}
                          {routes.length === 0 && (
                            <span className="text-slate-500">
                              {t('inventory.productForm.noRouteSelected')}
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-3 items-start gap-2 pt-1">
                      <label className="font-semibold text-slate-800">
                        {t('inventory.productForm.categoryRoutes')}
                      </label>
                      <div className="col-span-2 flex flex-wrap gap-1.5">
                        {routes.length > 0 ? (
                          routes.map((rk) => {
                            const opt = PRODUCT_ROUTE_OPTIONS.find((o) => o.key === rk);
                            const label = opt ? t(opt.labelKey) : rk;
                            return (
                              <span
                                key={rk}
                                className="px-2 py-0.5 rounded-full border border-slate-300 bg-slate-50 text-[11px] text-slate-700"
                              >
                                {label}
                              </span>
                            );
                          })
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* RIGHT: LOGISTICS */}
                  <div className="space-y-3">
                    <div className="text-[11px] font-bold tracking-wide uppercase text-slate-800 border-b border-slate-200 pb-1 mb-2">
                      {t('inventory.productForm.logisticsHeader')}
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        {t('inventory.productForm.responsible')}
                        <HelpHint text={t('inventory.productForm.responsibleHint')} />
                      </label>
                      <div className="col-span-2 flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-[#7C5A2C] text-white text-[10px] font-semibold flex items-center justify-center shrink-0">
                          {userInitial}
                        </span>
                        <span className="font-medium text-slate-800">{userName}</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        {t('inventory.productForm.weight')}
                        <HelpHint text={t('inventory.productForm.weightHint')} />
                      </label>
                      <div className="col-span-2 flex items-center gap-3">
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={weight}
                          onChange={(e) => setWeight(Math.max(0, Number(e.target.value)))}
                          className="w-24 py-0.5 border-b border-slate-200 focus:border-[#017E84] font-mono tabular-nums focus:outline-none"
                        />
                        <span className="text-slate-600">kg</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        Volume
                        <HelpHint text={t('inventory.productForm.volumeHint')} />
                      </label>
                      <div className="col-span-2 flex items-center gap-3">
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={volume}
                          onChange={(e) => setVolume(Math.max(0, Number(e.target.value)))}
                          className="w-24 py-0.5 border-b border-slate-200 focus:border-[#017E84] font-mono tabular-nums focus:outline-none"
                        />
                        <span className="text-slate-600">m³</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        Manuf. Lead Time
                        <HelpHint text={t('inventory.productForm.manufLeadHint')} />
                      </label>
                      <div className="col-span-2 flex items-center gap-3">
                        <input
                          type="number"
                          min={0}
                          value={manufLeadDays}
                          onChange={(e) =>
                            setManufLeadDays(Math.max(0, Math.round(Number(e.target.value))))
                          }
                          className="w-24 py-0.5 border-b border-slate-200 focus:border-[#017E84] font-mono tabular-nums focus:outline-none"
                        />
                        <span className="text-slate-600">{t('inventory.productForm.days')}</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1 leading-tight">
                        {t('inventory.productForm.prepareMoDays')}
                        <HelpHint text={t('inventory.productForm.prepareMoHint')} />
                      </label>
                      <div className="col-span-2 flex flex-wrap items-center gap-2">
                        <input
                          type="number"
                          min={0}
                          value={prepareMoDays}
                          onChange={(e) =>
                            setPrepareMoDays(Math.max(0, Math.round(Number(e.target.value))))
                          }
                          className="w-24 py-0.5 border-b border-slate-200 focus:border-[#017E84] font-mono tabular-nums focus:outline-none"
                        />
                        <span className="text-slate-600">{t('inventory.productForm.days')}</span>
                        {!isNew && bomCount > 0 && (
                          <button
                            type="button"
                            onClick={computeFromBom}
                            className="text-[11px] font-semibold text-[#017E84] hover:underline"
                          >
                            {t('inventory.productForm.computeFromBom')}
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        Customer Lead Time
                        <HelpHint text={t('inventory.productForm.customerLeadHint')} />
                      </label>
                      <div className="col-span-2 flex items-center gap-3">
                        <input
                          type="number"
                          min={0}
                          value={deliveryLeadDays}
                          onChange={(e) =>
                            setDeliveryLeadDays(Math.max(0, Math.round(Number(e.target.value))))
                          }
                          className="w-24 py-0.5 border-b border-slate-200 focus:border-[#017E84] font-mono tabular-nums focus:outline-none"
                        />
                        <span className="text-slate-600">{t('inventory.productForm.days')}</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        {t('inventory.productForm.minStock')}
                        <HelpHint text={t('inventory.productForm.minStockHint')} />
                      </label>
                      <div className="col-span-2 flex items-center gap-3">
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={minStock}
                          onChange={(e) => setMinStock(Math.max(0, Number(e.target.value)))}
                          className="w-24 py-0.5 border-b border-slate-200 focus:border-[#017E84] font-mono tabular-nums focus:outline-none"
                        />
                        <span className="text-slate-600">{uom}</span>
                      </div>
                    </div>

                    {isNew && initialQty > 0 && (
                      <div className="grid grid-cols-3 items-center gap-2 pt-1">
                        <label className="font-semibold text-[#017E84]">
                          {t('inventory.productForm.initialLotNo')}
                        </label>
                        <div className="col-span-2">
                          <input
                            type="text"
                            value={initialLotNumber}
                            onChange={(e) => setInitialLotNumber(e.target.value)}
                            placeholder="LOT-2612-01"
                            className="w-full py-0.5 border-b border-slate-200 font-mono focus:outline-none"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Row 2: TRACEABILITY + DATES */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                  {/* LEFT: TRACEABILITY */}
                  <div className="space-y-3">
                    <div className="text-[11px] font-bold tracking-wide uppercase text-slate-800 border-b border-slate-200 pb-1 mb-2">
                      {t('inventory.productForm.traceHeader')}
                    </div>

                    <div className="grid grid-cols-3 items-start gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1 pt-0.5">
                        {t('inventory.productForm.tracking')}
                        <HelpHint text={t('inventory.productForm.trackingHint')} />
                      </label>
                      <div className="col-span-2 space-y-2">
                        {[
                          { val: 'serial', label: t('inventory.productForm.trackSerial') },
                          { val: 'lot', label: t('inventory.productForm.trackLot') },
                          { val: 'none', label: t('inventory.productForm.trackNone') },
                        ].map((opt) => (
                          <label
                            key={opt.val}
                            className="flex items-center gap-2 cursor-pointer text-slate-800"
                          >
                            <input
                              type="radio"
                              name="trackingMode"
                              checked={trackingMode === opt.val}
                              onChange={() => {
                                setTrackingMode(opt.val);
                                setTrackInventory(opt.val !== 'none');
                              }}
                              className="accent-[#714B67]"
                            />
                            <span>{opt.label}</span>
                          </label>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2 pt-1">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        {t('inventory.productForm.expirationDate')}
                        <HelpHint text={t('inventory.productForm.expirationDateHint')} />
                      </label>
                      <div className="col-span-2">
                        <input
                          type="checkbox"
                          checked={useExpirationDate}
                          onChange={(e) => setUseExpirationDate(e.target.checked)}
                          className="w-3.5 h-3.5 accent-[#714B67]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2 pt-1">
                      <label className="font-semibold text-slate-800">
                        {t('inventory.productForm.activeWhLoc')}
                      </label>
                      <div className="col-span-2 font-mono text-[#017E84] font-medium">
                        {warehousePreview}
                      </div>
                    </div>
                  </div>

                  {/* RIGHT: DATES */}
                  <div className="space-y-3">
                    <div className="text-[11px] font-bold tracking-wide uppercase text-slate-800 border-b border-slate-200 pb-1 mb-2">
                      {t('inventory.productForm.datesHeader')}
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        Expiration Date
                        <HelpHint text={t('inventory.productForm.expDaysHint')} />
                      </label>
                      <div className="col-span-2 flex items-center gap-3">
                        <input
                          type="number"
                          min={0}
                          disabled={!useExpirationDate}
                          value={expirationDays}
                          onChange={(e) =>
                            setExpirationDays(Math.max(0, Math.round(Number(e.target.value))))
                          }
                          className="w-20 py-0.5 border-b border-slate-200 focus:border-[#017E84] font-mono tabular-nums focus:outline-none disabled:text-slate-300"
                        />
                        <span className="text-slate-600">
                          {t('inventory.productForm.daysAfterReceipt')}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        Best Before Date
                        <HelpHint text={t('inventory.productForm.bestBeforeHint')} />
                      </label>
                      <div className="col-span-2 flex items-center gap-3">
                        <input
                          type="number"
                          min={0}
                          disabled={!useExpirationDate}
                          value={bestBeforeDays}
                          onChange={(e) =>
                            setBestBeforeDays(Math.max(0, Math.round(Number(e.target.value))))
                          }
                          className="w-20 py-0.5 border-b border-slate-200 focus:border-[#017E84] font-mono tabular-nums focus:outline-none disabled:text-slate-300"
                        />
                        <span className="text-slate-600">
                          {t('inventory.productForm.daysBeforeExp')}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        Removal Date
                        <HelpHint text={t('inventory.productForm.removalHint')} />
                      </label>
                      <div className="col-span-2 flex items-center gap-3">
                        <input
                          type="number"
                          min={0}
                          disabled={!useExpirationDate}
                          value={removalDays}
                          onChange={(e) =>
                            setRemovalDays(Math.max(0, Math.round(Number(e.target.value))))
                          }
                          className="w-20 py-0.5 border-b border-slate-200 focus:border-[#017E84] font-mono tabular-nums focus:outline-none disabled:text-slate-300"
                        />
                        <span className="text-slate-600">
                          {t('inventory.productForm.daysBeforeExp')}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        Alert Date
                        <HelpHint text={t('inventory.productForm.alertHint')} />
                      </label>
                      <div className="col-span-2 flex items-center gap-3">
                        <input
                          type="number"
                          min={0}
                          disabled={!useExpirationDate}
                          value={alertDays}
                          onChange={(e) =>
                            setAlertDays(Math.max(0, Math.round(Number(e.target.value))))
                          }
                          className="w-20 py-0.5 border-b border-slate-200 focus:border-[#017E84] font-mono tabular-nums focus:outline-none disabled:text-slate-300"
                        />
                        <span className="text-slate-600">
                          {t('inventory.productForm.daysBeforeExp')}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Row 3: Bottom Descriptions */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                  <div>
                    <div className="text-[11px] font-bold tracking-wide uppercase text-slate-800 border-b border-slate-200 pb-1 mb-2">
                      {t('inventory.productForm.descReceiptsHeader')}
                    </div>
                    <textarea
                      rows={3}
                      value={receiptDescription}
                      onChange={(e) => setReceiptDescription(e.target.value)}
                      placeholder={t('inventory.productForm.descReceiptsPlaceholder')}
                      className="w-full text-xs text-slate-700 placeholder:text-slate-300 bg-transparent focus:outline-none resize-y"
                    />
                  </div>
                  <div>
                    <div className="text-[11px] font-bold tracking-wide uppercase text-slate-800 border-b border-slate-200 pb-1 mb-2">
                      {t('inventory.productForm.descDeliveryHeader')}
                    </div>
                    <textarea
                      rows={3}
                      value={deliveryDescription}
                      onChange={(e) => setDeliveryDescription(e.target.value)}
                      placeholder={t('inventory.productForm.descDeliveryPlaceholder')}
                      className="w-full text-xs text-slate-700 placeholder:text-slate-300 bg-transparent focus:outline-none resize-y"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                  <div>
                    <div className="text-[11px] font-bold tracking-wide uppercase text-slate-800 border-b border-slate-200 pb-1 mb-2">
                      {t('inventory.productForm.descInternalHeader')}
                    </div>
                    <textarea
                      rows={3}
                      value={internalTransferDescription}
                      onChange={(e) => setInternalTransferDescription(e.target.value)}
                      placeholder={t('inventory.productForm.descInternalPlaceholder')}
                      className="w-full text-xs text-slate-700 placeholder:text-slate-300 bg-transparent focus:outline-none resize-y"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* TAB 5: AKUNTANSI */}
            {activeTab === 'accounting' && (
              <div className="pt-5 space-y-5 text-xs">
                {canExpense && (
                  <div className="bg-amber-50 border border-amber-200 rounded px-4 py-2.5 text-amber-900 flex items-center justify-between gap-3">
                    <div>
                      <span className="font-bold">
                        {t('inventory.productForm.expenseBannerTitle')}
                      </span>{' '}
                      {t('inventory.productForm.expenseBannerDesc')}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                  <div className="space-y-3">
                    <div className="text-[11px] font-bold tracking-wide uppercase text-slate-800 border-b border-slate-200 pb-1 mb-2">
                      {t('inventory.productForm.incomeExpenseHeader')}
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        {t('inventory.productForm.incomeAccount')}
                        <HelpHint text={t('inventory.productForm.incomeAccountHint')} />
                      </label>
                      <div className="col-span-2">
                        <select
                          value={incomeAccount}
                          onChange={(e) => setIncomeAccount(e.target.value)}
                          className="w-full py-1 border-b border-slate-200 focus:border-[#017E84] bg-transparent text-slate-700 focus:outline-none"
                        >
                          <option value="">{t('inventory.productForm.fromCategory')}</option>
                          {incomeAccounts.map((acc) => (
                            <option key={acc.id} value={`${acc.code} ${acc.name}`}>
                              {acc.code} {acc.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        {t('inventory.productForm.expenseAccount')}
                        <HelpHint text={t('inventory.productForm.expenseAccountHint')} />
                      </label>
                      <div className="col-span-2">
                        <select
                          value={expenseAccount}
                          onChange={(e) => setExpenseAccount(e.target.value)}
                          className="w-full py-1 border-b border-slate-200 focus:border-[#017E84] bg-transparent text-slate-700 focus:outline-none"
                        >
                          <option value="">{t('inventory.productForm.fromCategory')}</option>
                          {expenseAccounts.map((acc) => (
                            <option key={acc.id} value={`${acc.code} ${acc.name}`}>
                              {acc.code} {acc.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="text-[11px] font-bold tracking-wide uppercase text-slate-800 border-b border-slate-200 pb-1 mb-2">
                      E-FAKTUR
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        {t('inventory.productForm.efakturCode')}
                        <HelpHint text={t('inventory.productForm.efakturCodeHint')} />
                      </label>
                      <div className="col-span-2">
                        <select
                          value={efakturCode}
                          onChange={(e) => setEfakturCode(e.target.value)}
                          className="w-full py-1 border-b border-slate-200 focus:border-[#017E84] bg-transparent text-slate-800 focus:outline-none"
                        >
                          <option value="000000 - Barang">
                            {t('inventory.productForm.efaktur0')}
                          </option>
                          <option value="010000 - Jasa Maklon Herbal">
                            {t('inventory.productForm.efaktur1')}
                          </option>
                          <option value="020000 - Ekstrak & Bahan Baku">
                            {t('inventory.productForm.efaktur2')}
                          </option>
                          <option value="030000 - Kemasan Produk">
                            {t('inventory.productForm.efaktur3')}
                          </option>
                        </select>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* RIGHT ODOO CHATTER PANEL (Matches exact screenshot right sidebar) */}
          <div className="lg:col-span-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() =>
                    setChatterMode((m) => (m === 'message' ? 'closed' : 'message'))
                  }
                  className="px-3 py-1.5 font-semibold text-white rounded"
                  style={{ backgroundColor: accentColor }}
                >
                  {t('inventory.productForm.chatterSendMsg')}
                </button>
                <button
                  type="button"
                  onClick={() => setChatterMode((m) => (m === 'note' ? 'closed' : 'note'))}
                  className="px-3 py-1.5 font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded"
                >
                  {t('inventory.productForm.chatterLogNote')}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setChatterMode((m) => (m === 'activity' ? 'closed' : 'activity'))
                  }
                  className="px-3 py-1.5 font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded"
                >
                  {t('inventory.productForm.chatterActivity')}
                </button>
              </div>

              <div className="flex items-center gap-2 text-slate-500 text-xs">
                <button
                  type="button"
                  onClick={() => setShowChatterSearch((s) => !s)}
                  className="p-1 hover:text-slate-800"
                  title={t('inventory.productForm.chatterSearchTitle')}
                >
                  <Search className="w-3.5 h-3.5" />
                </button>
                <span className="p-1" title={t('inventory.productForm.chatterAttachmentTitle')}>
                  <Paperclip className="w-3.5 h-3.5" />
                </span>
                <span className="inline-flex items-center gap-1 px-1">
                  <Users className="w-3.5 h-3.5" />
                  <span className="font-mono text-[11px]">0</span>
                </span>
              </div>
            </div>

            {showChatterSearch && (
              <input
                type="text"
                value={chatterSearch}
                onChange={(e) => setChatterSearch(e.target.value)}
                placeholder={t('inventory.productForm.chatterSearchPlaceholder')}
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:border-[#017E84]"
              />
            )}

            {chatterMode !== 'closed' && (
              <div className="bg-white border border-slate-200 rounded p-3 space-y-2 text-xs">
                <textarea
                  rows={2}
                  value={chatterText}
                  onChange={(e) => setChatterText(e.target.value)}
                  placeholder={
                    chatterMode === 'message'
                      ? t('inventory.productForm.chatterMsgPlaceholder')
                      : chatterMode === 'note'
                        ? t('inventory.productForm.chatterNotePlaceholder')
                        : t('inventory.productForm.chatterActPlaceholder')
                  }
                  className="w-full p-2 border border-slate-200 rounded focus:outline-none focus:border-[#017E84]"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setChatterMode('closed')}
                    className="px-2.5 py-1 text-slate-600 hover:text-slate-900"
                  >
                    {t('common.cancel')}
                  </button>
                  <button
                    type="button"
                    onClick={submitChatter}
                    className="px-3 py-1 text-white font-semibold rounded"
                    style={{ backgroundColor: accentColor }}
                  >
                    {t('inventory.productForm.chatterPost')}
                  </button>
                </div>
              </div>
            )}

            {/* Hari Ini divider */}
            <div className="relative flex items-center justify-center py-1">
              <div className="w-full border-t border-slate-200" />
              <span className="px-3 bg-[#F8F9FA] text-[11px] text-slate-400 whitespace-nowrap">
                {t('inventory.productForm.today')}
              </span>
              <div className="w-full border-t border-slate-200" />
            </div>

            <div className="space-y-3">
              {allTimeline.map((entry) => (
                <div key={entry.id} className="flex items-start gap-2.5 text-xs">
                  <div className="w-8 h-8 rounded bg-[#7C5A2C] text-white font-semibold flex items-center justify-center shrink-0 text-xs">
                    {entry.author.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-800">
                      {entry.author}{' '}
                      {!entry.isToday && (
                        <span className="font-normal text-[11px] text-slate-400">
                          · {entry.time}
                        </span>
                      )}
                    </div>
                    <div
                      className={`mt-0.5 text-slate-600 ${
                        entry.kind === 'note'
                          ? 'bg-amber-50 border border-amber-200 rounded px-2 py-1 mt-1'
                          : ''
                      }`}
                    >
                      {entry.body}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
