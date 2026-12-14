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

const PRODUCT_ROUTE_OPTIONS: Array<{ key: string; label: string }> = [
  {
    key: 'supply_indoherb',
    label: 'Sentra Herbal Internasional: Supply Product from Indoherb Global Manufacture',
  },
  { key: 'terima_cv_shi', label: 'Terima BB/BK dari CV ke SHI Stock' },
  { key: 'terima_cv_gsf', label: 'Terima BB/BK dari CV ke GSF Stock' },
  {
    key: 'supply_greensafa',
    label: 'Sentra Herbal Internasional: Supply Product from Greensafa',
  },
  { key: 'mto', label: 'Replenish on Order (MTO)' },
  { key: 'dropship_subcontractor', label: 'Dropship Subcontractor on Order' },
  { key: 'manufacture', label: 'Manufacture' },
  { key: 'buy', label: 'Buy' },
  { key: 'resupply_subcontractor', label: 'Resupply Subcontractor on Order' },
  { key: 'dropship', label: 'Dropship' },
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
  useI18n();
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
      setValidationError(
        'Simpan produk terlebih dahulu sebelum membuka Prakiraan, BOM, atau Riwayat Pergerakan.'
      );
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
      setValidationError('Produk ini belum memiliki Formula (BoM) terdaftar.');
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
      setValidationError('Nama produk wajib diisi sebelum menyimpan.');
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
      setValidationError('Ukuran gambar maksimal 1 MB.');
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
    if (rate === 12) return '12% (Non-Luxury Good)';
    if (rate === 11) return '11% (PPN)';
    return '0% (Bebas Pajak)';
  };

  const systemTimeline: ChatterEntry[] = isNew
    ? [
        {
          id: 'new-rec',
          author: userName,
          time: 'Hari Ini',
          body: 'Membuat record baru...',
          kind: 'system',
        },
      ]
    : [
        ...(selectedProduct
          ? [
              {
                id: `lot-summary-${selectedProduct.id}`,
                author: userName,
                time: 'Hari Ini',
                body: `Stok aktif: ${formatQty(qtyOnHand)} ${selectedProduct.uom} (${productLots.length} lot) · SKU ${selectedProduct.sku}`,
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
            Baru
          </button>

          <div className="leading-tight">
            <button
              type="button"
              onClick={onBackToList}
              className="text-[11px] font-medium text-[#017E84] hover:underline block"
            >
              Produk
            </button>
            <div className="flex items-center gap-1 relative">
              <span className="text-xs font-medium text-slate-800 truncate max-w-[200px]">
                {isNew ? 'Baru' : name || selectedProduct?.name}
              </span>
              <button
                type="button"
                onClick={() => setShowActionsMenu((p) => !p)}
                className="p-0.5 text-slate-500 hover:text-slate-900 rounded"
                title="Aksi Produk"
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
                    Simpan Produk
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowActionsMenu(false);
                      onResetToNew();
                    }}
                    className="w-full text-left px-3 py-1.5 hover:bg-slate-50 text-slate-700"
                  >
                    Duplikat / Buat Baru
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowActionsMenu(false);
                      onBackToList();
                    }}
                    className="w-full text-left px-3 py-1.5 hover:bg-slate-50 text-rose-700"
                  >
                    Tutup Form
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
              title="Simpan secara manual"
              className="px-2.5 py-1 rounded text-xs font-semibold text-white flex items-center gap-1.5 transition-all disabled:opacity-60 disabled:cursor-wait active:scale-95 whitespace-nowrap"
              style={{ backgroundColor: accentColor }}
            >
              {isSaving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CloudUpload className="w-3.5 h-3.5" />
              )}
              <span>{isSaving ? 'Menyimpan...' : 'Simpan'}</span>
            </button>
            <button
              type="button"
              onClick={onBackToList}
              title="Buang perubahan / Kembali ke daftar"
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
                title="Buka Laporan Prakiraan Persediaan"
              >
                <TrendingUp className="w-4 h-4 text-slate-600 shrink-0" />
                <div>
                  <div className="leading-tight">
                    <span className="font-mono font-semibold text-slate-900">
                      {formatQty(qtyOnHand)}
                    </span>{' '}
                    <span className="text-slate-700 font-medium">Di Tangan</span>
                  </div>
                  <div className="leading-tight text-[#017E84]">
                    <span className="font-mono font-semibold">{formatQty(forecastedQty)}</span>{' '}
                    <span>Diprakirakan</span>
                  </div>
                </div>
              </button>
            )}

            <button
              type="button"
              onClick={() => openSubView('bom')}
              className="px-2.5 py-1 hover:bg-slate-50 flex items-center gap-2 text-left whitespace-nowrap"
              title="Kelola Daftar Kebutuhan Material (BOM) produk ini"
            >
              <FlaskConical className="w-4 h-4 text-slate-600 shrink-0" />
              <div>
                <div className="text-slate-700 font-medium leading-tight">
                  Daftar Kebutuhan Material (BOM)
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
                <div className="text-slate-700 font-medium leading-tight">Dokumen</div>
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
                    {formatQty(qtyPurchased)} Dibeli
                  </div>
                  <div className="font-mono text-[#017E84] leading-tight">
                    {formatQty(qtyPurchasedReceived)} Masuk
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
                    {formatQty(qtySold)} Dijual
                  </div>
                  <div className="font-mono text-[#017E84] leading-tight">
                    {formatQty(qtyDelivered)} Keluar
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
                <div className="text-slate-700 font-medium leading-tight">Aturan Order Ulang</div>
                <div className="font-mono font-semibold text-slate-900 leading-tight">
                  {reorderingRulesCount}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => openSubView('moves')}
              className="px-2.5 py-1 hover:bg-slate-50 flex items-center gap-2 text-left whitespace-nowrap"
              title="Lihat Riwayat Pergerakan Stok (Masuk / Keluar)"
            >
              <ArrowLeftRight className="w-4 h-4 text-slate-600 shrink-0" />
              <div>
                <div className="font-mono text-slate-700 leading-tight">Masuk: {qtyInMoves}</div>
                <div className="font-mono text-slate-700 leading-tight">
                  Keluar: {formatQty(qtyOutMoves)}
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
                    title="Tandai Favorit"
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
                    placeholder="contohnya Kapsul Ekstrak Kunyit"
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
                    <span className="font-semibold text-slate-800">Can be Sold (Penjualan)</span>
                    <HelpHint text="Centang agar tab Penjualan muncul dan produk dapat ditawarkan serta dijual di modul Sales." />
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
                      Can be Purchased (Pembelian)
                    </span>
                    <HelpHint text="Centang agar tab Pembelian muncul dan produk/bahan dapat dibeli dari vendor di modul Purchase." />
                  </label>

                  <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={canExpense}
                      onChange={(e) => setCanExpense(e.target.checked)}
                      className="w-3.5 h-3.5 rounded accent-[#017E84]"
                    />
                    <span className="font-semibold text-slate-800">
                      Can be Expensed (Biaya Akuntansi)
                    </span>
                    <HelpHint text="Centang agar produk masuk kategori Biaya/Expense dan dapat dipilih langsung pada Tagihan Vendor di modul Akuntansi." />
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
                  title="Unggah foto produk"
                  className="w-[72px] h-[72px] border border-slate-200 rounded bg-slate-50/80 hover:border-[#017E84] flex items-center justify-center overflow-hidden relative group"
                >
                  {photoPreview ? (
                    <img
                      src={photoPreview}
                      alt={name || 'Produk'}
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
                { key: 'general', label: 'Informasi Umum', visible: true },
                { key: 'sales', label: 'Penjualan', visible: canSell },
                { key: 'purchase', label: 'Pembelian', visible: canPurchase },
                {
                  key: 'inventory',
                  label: 'Stok Persediaan (Inventory)',
                  visible: productType !== 'service',
                },
                { key: 'accounting', label: 'Akuntansi', visible: true },
              ]
                .filter((t) => t.visible)
                .map((t) => {
                  const isActive = activeTab === t.key;
                  return (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => setActiveTab(t.key as typeof activeTab)}
                      className={`px-4 py-2 rounded-t transition-colors whitespace-nowrap ${
                        isActive
                          ? 'bg-white border-t-2 border-t-[#714B67] border-x border-slate-200 -mb-px font-medium text-slate-900'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {t.label}
                      {t.key === 'accounting' && canExpense && (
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
                        Tipe Produk
                        <HelpHint text="Barang: produk fisik yang dikelola stoknya; Layanan: jasa tanpa stok fisik; Kombo: paket gabungan beberapa produk." />
                      </label>
                      <div className="col-span-2 flex flex-wrap items-center gap-3.5">
                        {[
                          { val: 'goods', label: 'Barang' },
                          { val: 'service', label: 'Layanan' },
                          { val: 'combo', label: 'Kombo' },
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
                        Kebijakan Penagihan
                        <HelpHint text="Jumlah dipesan: tagih sesuai kuantitas Sales Order; Jumlah terkirim: tagih sesuai kuantitas yang sudah dikirim (DO)." />
                      </label>
                      <div className="col-span-2">
                        <select
                          value={invoicePolicy}
                          onChange={(e) => setInvoicePolicy(e.target.value)}
                          className="w-full py-1 border-b border-slate-200 focus:border-[#017E84] bg-transparent text-slate-800 focus:outline-none"
                        >
                          <option value="ordered">Jumlah dipesan</option>
                          <option value="delivered">Jumlah terkirim</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        Lacak Inventaris
                        <HelpHint text="Aktifkan untuk mencatat jumlah stok masuk, keluar, dan saldo persediaan produk ini di gudang." />
                      </label>
                      <div className="col-span-2">
                        <button
                          type="button"
                          onClick={() => setTrackInventory((t) => !t)}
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
                        Kuantitas Di Tangan
                        <HelpHint text="Total stok fisik produk yang saat ini tersedia di seluruh lokasi gudang aktif." />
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
                            title="Buka Laporan Prakiraan"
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
                        Purchase UoM
                        <HelpHint text="Satuan default yang digunakan saat membeli bahan atau produk ini dari pemasok (Purchase Order)." />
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
                        Kepemilikan
                        <HelpHint text="Tentukan apakah stok milik pabrik sendiri (Factory) atau bahan titipan maklon milik klien (Client-Consigned)." />
                      </label>
                      <div className="col-span-2">
                        <select
                          value={ownership}
                          onChange={(e) => setOwnership(e.target.value)}
                          className="w-full py-1 border-b border-slate-200 focus:border-[#017E84] bg-transparent text-slate-800 focus:outline-none"
                        >
                          <option value="factory">Milik Pabrik (WH/Stock/Factory)</option>
                          <option value="client_consigned">
                            Titipan Klien (WH/Stock/Client-Consigned)
                          </option>
                        </select>
                      </div>
                    </div>

                    {ownership === 'client_consigned' && (
                      <div className="grid grid-cols-3 items-center gap-2">
                        <label className="font-semibold text-indigo-800">Klien Pemilik</label>
                        <div className="col-span-2">
                          <select
                            value={ownerPartnerId}
                            onChange={(e) => setOwnerPartnerId(e.target.value)}
                            className="w-full py-1 border-b border-indigo-200 focus:border-[#017E84] bg-transparent text-slate-800 focus:outline-none"
                          >
                            <option value="">Pilih Klien Pemilik...</option>
                            {clients.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Right Column */}
                  <div className="space-y-3">
                    <div className="grid grid-cols-3 items-center gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        Harga Jual
                        <HelpHint text="Harga dasar penjualan per satuan produk ke pelanggan sebelum pajak (PPN)." />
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
                        Pajak Penjualan
                        <HelpHint text="Tarif PPN default yang diterapkan saat produk ini dijual kepada pelanggan." />
                      </label>
                      <div className="col-span-2 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSalesTaxRate(cycleTax(salesTaxRate))}
                          title="Klik untuk ganti tarif pajak"
                          className="px-2.5 py-0.5 bg-[#E2E8F0] hover:bg-slate-300 text-slate-700 rounded-full text-[11px] inline-flex items-center gap-1.5"
                        >
                          <span>{taxBadgeText(salesTaxRate)}</span>
                          <span className="text-slate-500 font-bold">×</span>
                        </button>
                        <span className="text-[11px] text-slate-600 font-mono tabular-nums">
                          (= {formatTaxIncluded(taxIncludedPrice)} Termasuk Pajak)
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        Modal (Cost)
                        <HelpHint text="Harga pokok / biaya standar per unit produk yang digunakan untuk valuasi stok dan perhitungan margin." />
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
                            Compute Price from BoM
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        Pajak Pembelian
                        <HelpHint text="Tarif PPN masukan default yang diterapkan saat membeli produk atau bahan ini dari supplier." />
                      </label>
                      <div className="col-span-2">
                        <button
                          type="button"
                          onClick={() => setPurchaseTaxRate(cycleTax(purchaseTaxRate))}
                          title="Klik untuk ganti tarif pajak"
                          className="px-2.5 py-0.5 bg-[#E2E8F0] hover:bg-slate-300 text-slate-700 rounded-full text-[11px] inline-flex items-center gap-1.5"
                        >
                          <span>{taxBadgeText(purchaseTaxRate)}</span>
                          <span className="text-slate-500 font-bold">×</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        Kategori
                        <HelpHint text="Klasifikasi produk (Produk Jadi Herbal, Bahan Baku Herbal, atau Kemasan) yang menentukan lokasi gudang dan laporan." />
                      </label>
                      <div className="col-span-2">
                        <select
                          value={category}
                          onChange={(e) => setCategory(e.target.value)}
                          className="w-full py-1 border-b border-slate-200 focus:border-[#017E84] bg-transparent text-slate-800 focus:outline-none"
                        >
                          <option value="finished_good">Produk Jadi Herbal</option>
                          <option value="raw_material">Bahan Baku Herbal</option>
                          <option value="packaging">Kemasan &amp; Botol</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        Referensi Internal
                        <HelpHint text="Kode SKU unik internal perusahaan untuk identifikasi cepat produk di gudang, produksi, dan faktur." />
                      </label>
                      <div className="col-span-2">
                        <input
                          type="text"
                          value={sku}
                          onChange={(e) => setSku(e.target.value)}
                          placeholder="SKU otomatis jika dikosongkan"
                          className="w-full py-0.5 border-b border-slate-200 focus:border-[#017E84] font-mono focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        Barcode
                        <HelpHint text="Kode batang (EAN-13/internal) untuk pemindaian cepat saat penerimaan gudang, QC, atau pengiriman." />
                      </label>
                      <div className="col-span-2">
                        <input
                          type="text"
                          value={barcode}
                          onChange={(e) => setBarcode(e.target.value)}
                          placeholder="EAN-13 / Barcode internal"
                          className="w-full py-0.5 border-b border-slate-200 focus:border-[#017E84] font-mono focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        Allow Negative Stock
                        <HelpHint text="Jika dicentang, sistem tetap mengizinkan pengeluaran atau pengiriman barang meski stok di sistem bernilai nol/minus." />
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
                        Label
                        <HelpHint text="Penanda atau tag tambahan untuk mempermudah pencarian dan pengelompokan produk." />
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
                    CATATAN INTERNAL
                  </div>
                  <textarea
                    rows={3}
                    value={internalNotes}
                    onChange={(e) => setInternalNotes(e.target.value)}
                    placeholder="Catatan ini hanya untuk keperluan internal."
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
                    UPSELL &amp; CROSS-SELL
                  </div>
                  <div className="grid grid-cols-3 items-start gap-2">
                    <label className="font-semibold text-slate-800 inline-flex items-center gap-1 pt-1">
                      Produk Opsional
                      <HelpHint text="Produk pelengkap atau varian lain yang disarankan kepada pelanggan saat membuat penawaran penjualan." />
                    </label>
                    <div className="col-span-2 space-y-2">
                      <select
                        value=""
                        onChange={(e) => {
                          const id = Number(e.target.value);
                          if (id && !optionalProductIds.includes(id)) {
                            setOptionalProductIds((prev) => [...prev, id]);
                          }
                        }}
                        className="w-full py-1 border-b border-slate-200 focus:border-[#017E84] bg-transparent text-slate-600 focus:outline-none"
                      >
                        <option value="">
                          Rekomendasikan saat &apos;Menambahkan ke Keranjang&apos;...
                        </option>
                        {data.products
                          .filter((p) => p.id !== selectedProduct?.id)
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} ({formatIDR(p.salePrice)})
                            </option>
                          ))}
                      </select>

                      {optionalProductIds.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {optionalProductIds.map((id) => {
                            const prod = data.products.find((p) => p.id === id);
                            if (!prod) return null;
                            return (
                              <span
                                key={id}
                                className="px-2 py-0.5 bg-slate-100 border border-slate-200 rounded text-[11px] inline-flex items-center gap-1"
                              >
                                {prod.name}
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
                    DESKRIPSI SINGKAT
                  </div>
                  <textarea
                    rows={4}
                    value={salesNotes}
                    onChange={(e) => setSalesNotes(e.target.value)}
                    placeholder="Catatan ini ditambahkan ke pesanan penjualan dan faktur."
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
                        <th className="py-2 pr-4">Vendor</th>
                        <th className="py-2 px-3 text-right">Kuantitas</th>
                        <th className="py-2 px-3 text-right">Harga Satuan</th>
                        <th className="py-2 px-3 text-right">Lama Waktu</th>
                        <th className="py-2 pl-2 w-8 text-right">
                          <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500 inline" />
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {vendorLines.map((line) => (
                        <tr key={line.id}>
                          <td className="py-2 pr-4">
                            <select
                              value={line.vendorId}
                              onChange={(e) =>
                                setVendorLines((prev) =>
                                  prev.map((x) =>
                                    x.id === line.id ? { ...x, vendorId: Number(e.target.value) } : x
                                  )
                                )
                              }
                              className="w-full py-0.5 bg-transparent border-b border-slate-200 focus:outline-none"
                            >
                              {(vendors.length > 0 ? vendors : data.partners).map((v) => (
                                <option key={v.id} value={v.id}>
                                  {v.name}
                                </option>
                              ))}
                            </select>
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
                            <span className="text-slate-500">hari</span>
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
                            Tambahkan baris
                          </button>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                  <div>
                    <div className="text-[11px] font-bold tracking-wide uppercase text-slate-800 border-b border-slate-200 pb-1 mb-3">
                      TAGIHAN VENDOR
                    </div>
                    <div className="grid grid-cols-3 items-start gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        Kebijakan Kontrol
                        <HelpHint text="Menentukan dasar penagihan Tagihan Vendor: berdasarkan jumlah yang dipesan di PO atau jumlah yang benar-benar diterima di gudang." />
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
                          <span>Jumlah yang dipesan</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="radio"
                            name="purchaseControlPolicy"
                            checked={purchaseControlPolicy === 'received'}
                            onChange={() => setPurchaseControlPolicy('received')}
                            className="accent-[#017E84]"
                          />
                          <span>Jumlah yang diterima</span>
                        </label>
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] font-bold tracking-wide uppercase text-slate-800 border-b border-slate-200 pb-1 mb-3">
                      DESKRIPSI PEMBELIAN
                    </div>
                    <textarea
                      rows={3}
                      value={purchaseNotes}
                      onChange={(e) => setPurchaseNotes(e.target.value)}
                      placeholder="Catatan ini ditambahkan ke SPB."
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
                      OPERATIONS
                    </div>

                    <div className="grid grid-cols-3 items-start gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1 pt-0.5">
                        Routes
                        <HelpHint text="Menentukan dari mana produk berasal atau diproses (diproduksi sendiri/Manufacture, dibeli/Buy, dibuat saat ada pesanan/MTO, atau suplai antar entitas)." />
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
                            <span>{rt.label}</span>
                          </label>
                        ))}
                        <button
                          type="button"
                          onClick={() => setShowRouteDiagram((v) => !v)}
                          className="pt-1 text-[#017E84] font-semibold hover:underline inline-flex items-center gap-1"
                        >
                          &rarr; {showRouteDiagram ? 'Tutup Diagram' : 'View Diagram'}
                        </button>
                      </div>
                    </div>

                    {showRouteDiagram && (
                      <div className="bg-slate-50 border border-slate-200 rounded p-3 text-[11px] space-y-1.5">
                        <div className="font-semibold text-slate-800">
                          Alur Rute Produk Aktif:
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-slate-700">
                          {routes.includes('buy') && (
                            <span className="px-2 py-0.5 bg-white border border-slate-300 rounded">
                              Vendor &rarr; Gudang SHI
                            </span>
                          )}
                          {(routes.includes('terima_cv_shi') || routes.includes('terima_cv_gsf')) && (
                            <span className="px-2 py-0.5 bg-white border border-slate-300 rounded">
                              Titipan Klien CV &rarr; Stok Konsinyasi
                            </span>
                          )}
                          {routes.includes('manufacture') && (
                            <span className="px-2 py-0.5 bg-white border border-slate-300 rounded">
                              Bahan Baku &rarr; Produksi CPOBAB ({manufLeadDays}h) &rarr;{' '}
                              {warehousePreview}
                            </span>
                          )}
                          {routes.includes('mto') && (
                            <span className="px-2 py-0.5 bg-white border border-slate-300 rounded">
                              Order Sales (MTO) &rarr; Otomatis Trigger MO/PO
                            </span>
                          )}
                          {routes.length === 0 && (
                            <span className="text-slate-500">Belum ada rute dipilih.</span>
                          )}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-3 items-start gap-2 pt-1">
                      <label className="font-semibold text-slate-800">Category Routes</label>
                      <div className="col-span-2 flex flex-wrap gap-1.5">
                        {routes.length > 0 ? (
                          routes.map((rk) => {
                            const label =
                              PRODUCT_ROUTE_OPTIONS.find((o) => o.key === rk)?.label || rk;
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
                      LOGISTICS
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        Responsible
                        <HelpHint text="Penanggung jawab operasional yang menangani pengadaan, pergerakan stok, dan penanganan produk ini." />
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
                        Weight
                        <HelpHint text="Berat bersih per unit produk dalam kilogram (kg) untuk perhitungan ongkos kirim dan kapasitas muat." />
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
                        <HelpHint text="Volume kemasan per unit produk dalam meter kubik (m³) untuk perencanaan kapasitas ruang gudang dan ekspedisi." />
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
                        <HelpHint text="Estimasi rata-rata jumlah hari yang dibutuhkan untuk memproduksi produk jadi ini hingga selesai QC." />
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
                        <span className="text-slate-600">hari</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1 leading-tight">
                        Days to prepare Manufacturing Order
                        <HelpHint text="Waktu tunggu (hari) untuk menyiapkan bahan baku, kemasan, dan jadwal sebelum Manufacturing Order dijalankan." />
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
                        <span className="text-slate-600">hari</span>
                        {!isNew && bomCount > 0 && (
                          <button
                            type="button"
                            onClick={computeFromBom}
                            className="text-[11px] font-semibold text-[#017E84] hover:underline"
                          >
                            Compute from BoM
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        Customer Lead Time
                        <HelpHint text="Janji waktu pengiriman (dalam hari) kepada pelanggan sejak Sales Order dikonfirmasi hingga barang dikirim." />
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
                        <span className="text-slate-600">hari</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        Minimum Stok
                        <HelpHint text="Batas stok pengaman (safety stock) minimal di gudang sebelum sistem memberi peringatan pengadaan ulang." />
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
                        <label className="font-semibold text-[#017E84]">Nomor Lot Awal</label>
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
                      TRACEABILITY
                    </div>

                    <div className="grid grid-cols-3 items-start gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1 pt-0.5">
                        Tracking
                        <HelpHint text="Metode pelacakan stok sesuai standar CPOBAB: Nomor Seri Unik per unit, Nomor Lot/Batch produksi, atau Tanpa Pelacakan." />
                      </label>
                      <div className="col-span-2 space-y-2">
                        {[
                          { val: 'serial', label: 'By Unique Serial Number' },
                          { val: 'lot', label: 'By Lots' },
                          { val: 'none', label: 'No Tracking' },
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
                        Expiration Date
                        <HelpHint text="Aktifkan manajemen tanggal kedaluwarsa dan masa simpan (shelf-life) untuk setiap nomor Lot/Batch produk." />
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
                      <label className="font-semibold text-slate-800">Lokasi Gudang Aktif</label>
                      <div className="col-span-2 font-mono text-[#017E84] font-medium">
                        {warehousePreview}
                      </div>
                    </div>
                  </div>

                  {/* RIGHT: DATES */}
                  <div className="space-y-3">
                    <div className="text-[11px] font-bold tracking-wide uppercase text-slate-800 border-b border-slate-200 pb-1 mb-2">
                      DATES
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        Expiration Date
                        <HelpHint text="Jumlah hari sejak tanggal penerimaan atau produksi hingga produk mencapai tanggal kedaluwarsa resmi (Expired)." />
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
                        <span className="text-slate-600">days after receipt</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        Best Before Date
                        <HelpHint text="Jumlah hari sebelum tanggal kedaluwarsa di mana kualitas produk mulai menurun namun masih aman digunakan." />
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
                        <span className="text-slate-600">days before expiration date</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        Removal Date
                        <HelpHint text="Jumlah hari sebelum tanggal kedaluwarsa ketika stok wajib ditarik dari rak distribusi (FEFO / Karantina)." />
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
                        <span className="text-slate-600">days before expiration date</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        Alert Date
                        <HelpHint text="Jumlah hari sebelum tanggal kedaluwarsa untuk memunculkan peringatan dini kepada tim gudang dan QC." />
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
                        <span className="text-slate-600">days before expiration date</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Row 3: Bottom Descriptions */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                  <div>
                    <div className="text-[11px] font-bold tracking-wide uppercase text-slate-800 border-b border-slate-200 pb-1 mb-2">
                      DESCRIPTION FOR RECEIPTS
                    </div>
                    <textarea
                      rows={3}
                      value={receiptDescription}
                      onChange={(e) => setReceiptDescription(e.target.value)}
                      placeholder="Catatan ini ditambahkan ke order tanda terima (contoh lokasi penyimpanan di gudang)."
                      className="w-full text-xs text-slate-700 placeholder:text-slate-300 bg-transparent focus:outline-none resize-y"
                    />
                  </div>
                  <div>
                    <div className="text-[11px] font-bold tracking-wide uppercase text-slate-800 border-b border-slate-200 pb-1 mb-2">
                      DESCRIPTION FOR DELIVERY ORDERS
                    </div>
                    <textarea
                      rows={3}
                      value={deliveryDescription}
                      onChange={(e) => setDeliveryDescription(e.target.value)}
                      placeholder="Catatan ini ditambahkan ke order pengiriman (Delivery Order)."
                      className="w-full text-xs text-slate-700 placeholder:text-slate-300 bg-transparent focus:outline-none resize-y"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                  <div>
                    <div className="text-[11px] font-bold tracking-wide uppercase text-slate-800 border-b border-slate-200 pb-1 mb-2">
                      DESCRIPTION FOR INTERNAL TRANSFERS
                    </div>
                    <textarea
                      rows={3}
                      value={internalTransferDescription}
                      onChange={(e) => setInternalTransferDescription(e.target.value)}
                      placeholder="Catatan ini ditambahkan ke transfer internal (contoh rak pengambilan bahan di gudang)."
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
                      <span className="font-bold">Aktif di Biaya / Expense Akuntansi:</span> Produk ini akan menggunakan Akun Beban di bawah saat dicatat pada Tagihan Vendor / Pengeluaran di modul Akuntansi.
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                  <div className="space-y-3">
                    <div className="text-[11px] font-bold tracking-wide uppercase text-slate-800 border-b border-slate-200 pb-1 mb-2">
                      BIAYA DAN PENDAPATAN
                    </div>

                    <div className="grid grid-cols-3 items-center gap-2">
                      <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                        Akun Pendapatan
                        <HelpHint text="Akun buku besar (COA) yang dikreditkan saat penjualan produk ini ditagihkan pada faktur pelanggan." />
                      </label>
                      <div className="col-span-2">
                        <select
                          value={incomeAccount}
                          onChange={(e) => setIncomeAccount(e.target.value)}
                          className="w-full py-1 border-b border-slate-200 focus:border-[#017E84] bg-transparent text-slate-700 focus:outline-none"
                        >
                          <option value="">Dari Kategori</option>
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
                        Akun Beban / Expense
                        <HelpHint text="Akun beban/biaya (COA) yang didebitkan saat produk atau biaya ini dicatat pada Tagihan Vendor atau HPP." />
                      </label>
                      <div className="col-span-2">
                        <select
                          value={expenseAccount}
                          onChange={(e) => setExpenseAccount(e.target.value)}
                          className="w-full py-1 border-b border-slate-200 focus:border-[#017E84] bg-transparent text-slate-700 focus:outline-none"
                        >
                          <option value="">Dari Kategori</option>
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
                        Kode Produk
                        <HelpHint text="Kode referensi barang atau jasa untuk pelaporan pajak dan pembuatan faktur pajak E-Faktur." />
                      </label>
                      <div className="col-span-2">
                        <select
                          value={efakturCode}
                          onChange={(e) => setEfakturCode(e.target.value)}
                          className="w-full py-1 border-b border-slate-200 focus:border-[#017E84] bg-transparent text-slate-800 focus:outline-none"
                        >
                          <option value="000000 - Barang">000000 - Barang</option>
                          <option value="010000 - Jasa Maklon Herbal">010000 - Jasa Maklon Herbal</option>
                          <option value="020000 - Ekstrak & Bahan Baku">
                            020000 - Ekstrak &amp; Bahan Baku
                          </option>
                          <option value="030000 - Kemasan Produk">030000 - Kemasan Produk</option>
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
                  Kirim pesan
                </button>
                <button
                  type="button"
                  onClick={() => setChatterMode((m) => (m === 'note' ? 'closed' : 'note'))}
                  className="px-3 py-1.5 font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded"
                >
                  Log catatan
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setChatterMode((m) => (m === 'activity' ? 'closed' : 'activity'))
                  }
                  className="px-3 py-1.5 font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded"
                >
                  Aktivitas
                </button>
              </div>

              <div className="flex items-center gap-2 text-slate-500 text-xs">
                <button
                  type="button"
                  onClick={() => setShowChatterSearch((s) => !s)}
                  className="p-1 hover:text-slate-800"
                  title="Cari riwayat"
                >
                  <Search className="w-3.5 h-3.5" />
                </button>
                <span className="p-1" title="Lampiran">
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
                placeholder="Cari log produk..."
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
                      ? 'Kirim pesan ke follower produk...'
                      : chatterMode === 'note'
                        ? 'Catat log internal tim...'
                        : 'Jadwalkan aktivitas follow-up produk (BPOM / Uji Stabilitas)...'
                  }
                  className="w-full p-2 border border-slate-200 rounded focus:outline-none focus:border-[#017E84]"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setChatterMode('closed')}
                    className="px-2.5 py-1 text-slate-600 hover:text-slate-900"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={submitChatter}
                    className="px-3 py-1 text-white font-semibold rounded"
                    style={{ backgroundColor: accentColor }}
                  >
                    Posting
                  </button>
                </div>
              </div>
            )}

            {/* Hari Ini divider */}
            <div className="relative flex items-center justify-center py-1">
              <div className="w-full border-t border-slate-200" />
              <span className="px-3 bg-[#F8F9FA] text-[11px] text-slate-400 whitespace-nowrap">
                Hari Ini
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
                      {entry.time !== 'Hari Ini' && (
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
