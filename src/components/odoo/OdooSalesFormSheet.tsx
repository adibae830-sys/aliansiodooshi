import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen,
  Calendar,
  Check,
  ChevronDown,
  Factory,
  FileText,
  Globe,
  GripVertical,
  HelpCircle,
  Loader2,
  Lock,
  MessageSquare,
  Paperclip,
  Receipt,
  Search,
  Send,
  SlidersHorizontal,
  Trash2,
  Truck,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import { Building2 } from 'lucide-react';
import { ErpWorkspace, SalesOrder } from '../../types/erp';
import { formatDate, formatIDR, formatNumber, formatQty } from '../../lib/format';
import { useI18n } from '../../lib/i18n';
import { OdooAppKey } from './OdooAppSwitcher';
import { DocumentPdfActionGroup } from './DocumentPdfActionGroup';
import {
  OdooMany2One,
  type LookupBomItem,
  type LookupPartnerItem,
  type LookupProductItem,
} from './OdooMany2One';

const SALES_LINE_PRODUCT_PARAMS = { type: 'sellable' } as const;
const SALES_LINE_BOM_PARAMS = { sellableOnly: '1' } as const;
const SALES_CUSTOMER_PARAMS = { type: 'customer' } as const;

export interface SalesOrderPayload {
  clientId: number;
  bomId?: number | null;
  productId?: number | null;
  qtyOrdered: number;
  unitPrice: number;
  dpPercent: number;
  commitmentDate: string;
  expiryDate?: string | null;
  paymentTerm?: string | null;
  shippingPolicy?: string | null;
  customerOrderRef?: string | null;
  notes?: string;
  lines?: Array<{
    lineType: 'product' | 'section' | 'note' | string;
    productId: number | null;
    bomId: number | null;
    description: string;
    uom: string;
    qtyOrdered: number;
    unitPrice: number;
    taxRate: number;
  }>;
}

interface ColumnVisibility {
  product: boolean;
  variant: boolean;
  route: boolean;
  delivered: boolean;
  invoiced: boolean;
  leadTime: boolean;
  margin: boolean;
  marginPct: boolean;
  tax: boolean;
  unit: boolean;
  unitCost: boolean;
  subtotalExcl: boolean;
  subtotalIncl: boolean;
}

interface OrderLineRow {
  id: string;
  kind: 'product' | 'section' | 'note';
  productId: number | null;
  bomId: number | null;
  label: string;
  qty: number;
  qtyDelivered?: number;
  qtyInvoiced?: number;
  uom: string;
  unitPrice: number;
  taxRate: number;
}

interface ChatterEntry {
  id: string;
  author: string;
  time: string;
  body: string;
  kind: 'system' | 'message' | 'note';
}

interface OdooSalesFormSheetProps {
  data: ErpWorkspace;
  selectedSo: SalesOrder | null;
  isNew: boolean;
  busyId: string | null;
  saveSignal?: number;
  onSaveNewSo: (payload: SalesOrderPayload, confirmAfter?: boolean) => Promise<number | void>;
  onUpdateDraftSo: (soId: number, payload: SalesOrderPayload) => Promise<void>;
  onConfirmSo: (soId: number) => Promise<void>;
  onCancelSo: (soId: number) => Promise<void>;
  onDeliverSo: (soId: number) => Promise<void>;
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
  onOpenNewPartner: () => void;
  onJumpToMo: (moId: number) => void;
  onOpenDelivery?: () => void;
  onJumpToApp: (app: OdooAppKey) => void;
  onJumpToRepairOrder?: (repairOrderId: number) => void;
}

const COLUMN_STORAGE_KEY = 'herbamaklon_so_detail_columns_v3';

const DEFAULT_COLUMNS: ColumnVisibility = {
  product: false,
  variant: false,
  route: false,
  delivered: true,
  invoiced: true,
  leadTime: false,
  margin: false,
  marginPct: false,
  tax: true,
  unit: true,
  unitCost: false,
  subtotalExcl: false,
  subtotalIncl: false,
};

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function formatReadableDate(iso: string): string {
  if (!iso) return '';
  return formatDate(iso);
}

function loadSavedColumns(): ColumnVisibility {
  try {
    const raw = localStorage.getItem(COLUMN_STORAGE_KEY);
    if (!raw) return DEFAULT_COLUMNS;
    return { ...DEFAULT_COLUMNS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_COLUMNS;
  }
}

export function OdooSalesFormSheet({
  data,
  selectedSo,
  isNew,
  busyId,
  saveSignal = 0,
  onSaveNewSo,
  onUpdateDraftSo,
  onConfirmSo,
  onCancelSo,
  onDeliverSo: _onDeliverSo,
  onUnlockSo,
  onLockSo,
  onCreateInvoiceForSo,
  onCreateMaklonPoFromSo,
  onCreateMoFromSo,
  onOpenPurchaseOrder,
  onCreateTradingSalesInvoiceDraft,
  onCreateShiServiceInvoiceDraft,
  onOpenNewPartner,
  onJumpToMo,
  onOpenDelivery,
  onJumpToApp,
  onJumpToRepairOrder,
}: OdooSalesFormSheetProps) {
  const { t } = useI18n();
  const accentColor = data.appSettings?.accentColor || '#2E7D32';
  const isRepairSo = !isNew && Boolean(selectedSo?.sourceRepairOrderId);
  const isTradingRole =
    data.activeCompany?.companyRole === 'trading' ||
    (!isNew && selectedSo?.soScope === 'trading_customer_so');

  const clients = useMemo(
    () =>
      data.partners.filter(
        (p) => p.partnerType === 'client' || p.partnerType === 'both'
      ),
    [data.partners]
  );
  const partnerMap = useMemo(
    () => new Map(data.partners.map((p) => [p.id, p])),
    [data.partners]
  );
  const productMap = useMemo(
    () => new Map(data.products.map((p) => [p.id, p])),
    [data.products]
  );
  const bomMap = useMemo(() => new Map(data.boms.map((b) => [b.id, b])), [data.boms]);
  const sellableBoms = useMemo(
    () =>
      data.boms.filter((b) => {
        const p = productMap.get(b.productId);
        return p ? p.canSell !== false : true;
      }),
    [data.boms, productMap]
  );
  const sellableProducts = useMemo(() => {
    const finished = data.products.filter(
      (p) => p.canSell !== false && (p.category === 'finished_good' || p.salePrice > 0)
    );
    return finished.length > 0 ? finished : data.products.filter((p) => p.canSell !== false);
  }, [data.products]);
  const companyMap = useMemo(() => {
    const entries = [...(data.allCompanies || []), ...(data.companies || [])];
    return new Map(entries.map((c) => [c.id, c]));
  }, [data.allCompanies, data.companies]);
  const mosBySo = useMemo(() => {
    const map = new Map<number, typeof data.manufacturingOrders>();
    data.manufacturingOrders
      .filter((m) => m.salesOrderId !== null && m.stage !== 'cancelled')
      .forEach((m) => {
        const list = map.get(m.salesOrderId!) || [];
        list.push(m);
        map.set(m.salesOrderId!, list);
      });
    return map;
  }, [data.manufacturingOrders]);

  // Header & Quotation fields — EMPTY on "Baru" (Odoo standard)
  const [clientId, setClientId] = useState<number>(selectedSo?.clientId || 0);
  const [selectedClientItem, setSelectedClientItem] = useState<LookupPartnerItem | null>(null);

  const [expiryDate, setExpiryDate] = useState<string>(addDaysIso(30));
  const [quotationDate, setQuotationDate] = useState<string>(
    selectedSo?.orderDate || todayIso()
  );
  const [paymentTerm, setPaymentTerm] = useState<string>(
    selectedSo ? 'DP 50% + Pelunasan' : ''
  );
  const [commitmentDate, setCommitmentDate] = useState<string>(
    selectedSo?.commitmentDate || ''
  );
  const [notes, setNotes] = useState<string>(selectedSo?.notes || '');
  const [taxMode, setTaxMode] = useState<'excl' | 'incl'>('excl');
  const [quotationSent, setQuotationSent] = useState<boolean>(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  // Order lines — EMPTY array [] on "Baru" (Odoo standard)
  const [orderLines, setOrderLines] = useState<OrderLineRow[]>([]);

  // Notebook Tabs & Popovers
  const [activeTab, setActiveTab] = useState<'order_lines' | 'other_info'>('order_lines');
  const [cols, setCols] = useState<ColumnVisibility>(loadSavedColumns);
  const [colMenuOpen, setColMenuOpen] = useState(false);
  const [colMenuPos, setColMenuPos] = useState<{ top: number; right: number } | null>(null);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  // Info Lainnya settings (matching image_fb126932.png)
  const [onlineSignature, setOnlineSignature] = useState(true);
  const [dpPercent, setDpPercent] = useState<number>(
    selectedSo?.dpPercent ?? 0
  );
  const [fiscalPosition, setFiscalPosition] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [projectName, setProjectName] = useState('');
  const [journalName, setJournalName] = useState('');
  const [sourceDoc, setSourceDoc] = useState('');
  const [campaign, setCampaign] = useState('');
  const [media, setMedia] = useState('');
  const [utmSource, setUtmSource] = useState('');
  const [salesperson, setSalesperson] = useState('');
  const [salesTeam, setSalesTeam] = useState('Penjualan');
  const [templateBomId, setTemplateBomId] = useState<number>(0);
  const [clientRef, setClientRef] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [incoterm, setIncoterm] = useState('');
  const [incotermLoc, setIncotermLoc] = useState('');
  const [shippingPolicy, setShippingPolicy] = useState(
    'Secepatnya, dengan pesanan yang tertunda'
  );

  // Chatter composer & search
  const [chatterMode, setChatterMode] = useState<'closed' | 'message' | 'note'>('closed');
  const [chatterInput, setChatterInput] = useState('');
  const [chatterSearchOpen, setChatterSearchOpen] = useState(false);
  const [chatterSearch, setChatterSearch] = useState('');
  const [customLogs, setCustomLogs] = useState<ChatterEntry[]>([]);

  // Step 4: SO -> MO Multi-line / Split-batch planner modal state
  const [moPlannerOpen, setMoPlannerOpen] = useState(false);
  const [moPlannerError, setMoPlannerError] = useState<string | null>(null);
  const [moPlanLines, setMoPlanLines] = useState<
    Array<{
      salesOrderLineId: number | null;
      productId: number | null;
      productName: string;
      uom: string;
      orderedQty: number;
      scheduledAlready: number;
      remainingQty: number;
      bomId: number | null;
      batches: Array<{
        key: string;
        qtyToProduce: number;
        scheduledDate: string;
        batchLotNumber: string;
        notes: string;
      }>;
    }>
  >([]);

  const colMenuRef = useRef<HTMLDivElement | null>(null);
  const colMenuBtnRef = useRef<HTMLButtonElement | null>(null);
  const colMenuPopoverRef = useRef<HTMLDivElement | null>(null);

  const updateColMenuPosition = () => {
    const rect = colMenuBtnRef.current?.getBoundingClientRect();
    if (!rect) return;
    setColMenuPos({
      top: rect.bottom + 6,
      right: Math.max(8, window.innerWidth - rect.right),
    });
  };

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        colMenuRef.current &&
        !colMenuRef.current.contains(e.target as Node) &&
        (!colMenuPopoverRef.current || !colMenuPopoverRef.current.contains(e.target as Node))
      ) {
        setColMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!colMenuOpen) return;
    updateColMenuPosition();
    const handleReposition = () => updateColMenuPosition();
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [colMenuOpen]);

  // Re-sync state when selectedSo or isNew changes
  useEffect(() => {
    setValidationError(null);
    if (isNew) {
      setClientId(0);
      setSelectedClientItem(null);
      setExpiryDate(addDaysIso(30));
      setQuotationDate(todayIso());
      setPaymentTerm('');
      setCommitmentDate('');
      setNotes('');
      setOrderLines([]);
      setDpPercent(0);
      setFiscalPosition('');
      setPaymentMethod('');
      setProjectName('');
      setJournalName('');
      setSourceDoc('');
      setCampaign('');
      setMedia('');
      setUtmSource('');
      setSalesperson('');
      setSalesTeam('Penjualan');
      setTemplateBomId(0);
      setClientRef('');
      setTagsText('');
      setIncoterm('');
      setIncotermLoc('');
      setQuotationSent(false);
      setCustomLogs([]);
      setCatalogOpen(false);
    } else if (selectedSo) {
      const client = partnerMap.get(selectedSo.clientId);
      const bom = selectedSo.bomId ? bomMap.get(selectedSo.bomId) : undefined;
      const prod = bom
        ? productMap.get(bom.productId)
        : selectedSo.productId
          ? productMap.get(selectedSo.productId)
          : undefined;
      setClientId(selectedSo.clientId);
      setSelectedClientItem(
        client
          ? {
              id: client.id,
              name: client.name,
              partnerType: client.partnerType,
              city: client.city,
              phone: client.phone,
              email: client.email,
              address: client.address,
            }
          : null
      );
      setQuotationDate(selectedSo.orderDate);
      setCommitmentDate(selectedSo.commitmentDate);
      setExpiryDate(selectedSo.expiryDate || addDaysIso(30));
      setNotes(selectedSo.notes || '');
      setDpPercent(selectedSo.dpPercent);
      setPaymentTerm(
        selectedSo.paymentTerm ||
          (selectedSo.dpPercent > 0
            ? t('sales.form.dpPctLabel', { n: selectedSo.dpPercent })
            : t('sales.form.immediate'))
      );
      setShippingPolicy(
        selectedSo.shippingPolicy || 'Secepatnya, dengan pesanan yang tertunda'
      );
      setClientRef(selectedSo.customerOrderRef || '');
      setTemplateBomId(selectedSo.bomId || 0);

      const persistedLines = (data.salesOrderLines || [])
        .filter((l) => l.salesOrderId === selectedSo.id)
        .sort((a, b) => a.lineOrder - b.lineOrder || a.id - b.id);

      if (persistedLines.length > 0) {
        setOrderLines(
          persistedLines.map((l) => ({
            id: `so-line-${l.id}`,
            kind:
              l.lineType === 'section' || l.lineType === 'note'
                ? l.lineType
                : 'product',
            productId: l.productId ?? (l.bomId ? bomMap.get(l.bomId)?.productId ?? null : null),
            bomId: l.bomId ?? null,
            label: l.description,
            qty: Number(l.qtyOrdered),
            qtyDelivered: Number(l.qtyDelivered || 0),
            qtyInvoiced: Number(l.qtyInvoiced || 0),
            uom: l.uom || 'Unit',
            unitPrice: l.unitPrice,
            taxRate: l.taxRate || 0,
          }))
        );
      } else {
        setOrderLines([
          {
            id: `so-main-${selectedSo.id}`,
            kind: 'product',
            productId: selectedSo.productId ?? bom?.productId ?? null,
            bomId: selectedSo.bomId ?? null,
            label: prod
              ? `${prod.name}`
              : t('sales.form.formulaFallback', { code: bom?.code || '' }),
            qty: Number(selectedSo.qtyOrdered),
            qtyDelivered: Number(selectedSo.qtyDelivered || 0),
            qtyInvoiced: Number(selectedSo.qtyInvoiced || 0),
            uom: prod?.uom || 'Unit',
            unitPrice: selectedSo.unitPrice,
            taxRate: 0,
          },
        ]);
      }
      setQuotationSent(false);
    }
  }, [isNew, selectedSo?.id, selectedSo?.qtyDelivered, selectedSo?.qtyInvoiced, data.salesOrderLines, partnerMap, bomMap, productMap]);

  const activeClient = partnerMap.get(clientId);
  const isEditable = isNew || selectedSo?.state === 'draft';

  const productRows = orderLines.filter((l) => l.kind === 'product');
  const primaryLine =
    productRows.find((l) => (l.bomId || 0) > 0 || (l.productId || 0) > 0) || productRows[0];
  const activeBom = primaryLine?.bomId ? bomMap.get(primaryLine.bomId) : undefined;
  const activeProduct = primaryLine?.productId
    ? productMap.get(primaryLine.productId)
    : activeBom
      ? productMap.get(activeBom.productId)
      : undefined;

  // Totals across all product rows
  const { untaxedAmount, taxAmount, grandTotal, totalCost } = useMemo(() => {
    let untaxed = 0;
    let tax = 0;
    let cost = 0;

    productRows.forEach((line) => {
      const lineGross = Math.round(line.qty * line.unitPrice);
      const lineUntaxed =
        taxMode === 'incl' && line.taxRate > 0
          ? Math.round(lineGross / (1 + line.taxRate / 100))
          : lineGross;
      const lineTax = Math.round((lineUntaxed * line.taxRate) / 100);
      untaxed += lineUntaxed;
      tax += lineTax;

      const b = line.bomId ? bomMap.get(line.bomId) : undefined;
      if (b) {
        const batch = Math.max(1, Number(b.batchSize));
        const bLines = data.bomLines.filter((bl) => bl.bomId === b.id);
        const matPerBatch = bLines.reduce((sum, bl) => {
          if (bl.supplySource === 'client_provided') return sum;
          const comp = productMap.get(bl.componentId);
          return sum + Number(bl.qtyPerBatch) * (comp?.unitCost || 0);
        }, 0);
        const unitCost = Math.round(matPerBatch / batch + b.maklonFeePerUnit);
        cost += Math.round(line.qty * unitCost);
      } else if (line.productId) {
        const prod = productMap.get(line.productId);
        cost += Math.round(line.qty * (prod?.unitCost || 0));
      }
    });

    return {
      untaxedAmount: untaxed,
      taxAmount: tax,
      grandTotal: untaxed + tax,
      totalCost: cost,
    };
  }, [productRows, taxMode, bomMap, data.bomLines, productMap]);

  const dpNominal = Math.round((grandTotal * dpPercent) / 100);
  const marginValue = Math.max(0, untaxedAmount - totalCost);
  const marginPct =
    untaxedAmount > 0 ? Math.round((marginValue / untaxedAmount) * 100) : 0;

  const isDirty = useMemo(() => {
    if (!selectedSo || selectedSo.state !== 'draft') return false;
    if (!primaryLine) return true;
    const savedLineCount = (data.salesOrderLines || []).filter(
      (l) => l.salesOrderId === selectedSo.id
    ).length;
    if (savedLineCount > 0 && savedLineCount !== orderLines.length) return true;
    return (
      clientId !== selectedSo.clientId ||
      (primaryLine.bomId || null) !== (selectedSo.bomId || null) ||
      (primaryLine.productId || null) !== (selectedSo.productId || null) ||
      primaryLine.qty !== Number(selectedSo.qtyOrdered) ||
      primaryLine.unitPrice !== selectedSo.unitPrice ||
      Math.round(grandTotal) !== selectedSo.totalAmount ||
      dpPercent !== selectedSo.dpPercent ||
      commitmentDate !== selectedSo.commitmentDate ||
      clientRef !== (selectedSo.customerOrderRef || '') ||
      notes !== (selectedSo.notes || '')
    );
  }, [
    selectedSo,
    data.salesOrderLines,
    orderLines.length,
    primaryLine,
    clientId,
    grandTotal,
    dpPercent,
    commitmentDate,
    clientRef,
    notes,
  ]);

  const toggleCol = (key: keyof ColumnVisibility) => {
    setCols((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        localStorage.setItem(COLUMN_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  };

  const addProductLine = (selectedBomId = 0, selectedProductId = 0) => {
    const bom = selectedBomId ? bomMap.get(selectedBomId) : undefined;
    const prod = selectedProductId
      ? productMap.get(selectedProductId)
      : bom
        ? productMap.get(bom.productId)
        : undefined;
    setOrderLines((prev) => [
      ...prev,
      {
        id: `line-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        kind: 'product',
        productId: prod?.id || null,
        bomId: bom?.id || null,
        label: prod?.name || '',
        qty: bom ? Number(bom.batchSize || 1) : 1,
        uom: prod?.uom || 'Unit',
        unitPrice: prod?.salePrice || 0,
        taxRate: 0,
      },
    ]);
    setValidationError(null);
  };

  const addTextRow = (kind: 'section' | 'note') => {
    setOrderLines((prev) => [
      ...prev,
      {
        id: `${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        kind,
        productId: null,
        bomId: null,
        label:
          kind === 'section'
            ? t('sales.form.newSectionDefault')
            : t('sales.form.newNoteDefault'),
        qty: 0,
        uom: '',
        unitPrice: 0,
        taxRate: 0,
      },
    ]);
  };

  const updateLineBom = (
    rowId: string,
    nextBomId: number,
    lookupBom?: LookupBomItem | null
  ) => {
    const bom = bomMap.get(nextBomId);
    const prod = bom ? productMap.get(bom.productId) : undefined;
    const resolvedBatchSize = bom?.batchSize ?? lookupBom?.batchSize ?? null;
    const resolvedPrice = prod?.salePrice || lookupBom?.salePrice || 0;
    const resolvedTaxRate =
      typeof prod?.salesTaxRate === 'number'
        ? prod.salesTaxRate
        : typeof lookupBom?.salesTaxRate === 'number'
          ? lookupBom.salesTaxRate
          : undefined;
    setOrderLines((prev) =>
      prev.map((row) =>
        row.id === rowId
          ? {
              ...row,
              bomId: nextBomId || null,
              productId: prod?.id || lookupBom?.productId || row.productId,
              label: prod?.name || lookupBom?.productName || row.label,
              uom: prod?.uom || lookupBom?.uom || 'Unit',
              unitPrice: resolvedPrice || row.unitPrice,
              taxRate: resolvedTaxRate !== undefined ? resolvedTaxRate : row.taxRate,
              qty:
                row.qty <= 1 && resolvedBatchSize
                  ? Math.max(1, Number(resolvedBatchSize))
                  : row.qty,
            }
          : row
      )
    );
    setValidationError(null);
  };

  const updateLineProduct = (
    rowId: string,
    nextProductId: number,
    lookupProd?: LookupProductItem | null
  ) => {
    const prod = productMap.get(nextProductId);
    const matchingBom = data.boms.find((b) => b.productId === nextProductId);
    const resolvedPrice = prod?.salePrice || lookupProd?.salePrice || 0;
    const resolvedTaxRate =
      typeof prod?.salesTaxRate === 'number'
        ? prod.salesTaxRate
        : typeof lookupProd?.salesTaxRate === 'number'
          ? lookupProd.salesTaxRate
          : undefined;
    setOrderLines((prev) =>
      prev.map((row) =>
        row.id === rowId
          ? {
              ...row,
              productId: nextProductId || null,
              bomId: isTradingRole ? null : matchingBom?.id || null,
              label: prod?.name || lookupProd?.name || row.label,
              uom: prod?.uom || lookupProd?.uom || 'Unit',
              unitPrice: resolvedPrice || row.unitPrice,
              taxRate: resolvedTaxRate !== undefined ? resolvedTaxRate : row.taxRate,
            }
          : row
      )
    );
    setValidationError(null);
  };

  const buildPayload = (): SalesOrderPayload | null => {
    if (!clientId) {
      setValidationError(t('sales.form.valSelectClient'));
      return null;
    }
    const validProductLines = productRows.filter(
      (l) => (l.bomId || 0) > 0 || (l.productId || 0) > 0
    );
    if (validProductLines.length === 0) {
      setValidationError(
        isTradingRole
          ? t('sales.form.valSelectLineTrading')
          : t('sales.form.valSelectLineMaklon')
      );
      return null;
    }
    setValidationError(null);

    const firstValid = validProductLines[0];
    return {
      clientId,
      bomId: firstValid.bomId ?? null,
      productId: firstValid.productId ?? null,
      qtyOrdered: Math.max(
        1,
        validProductLines.reduce((sum, l) => sum + Number(l.qty || 0), 0)
      ),
      unitPrice: Math.max(0, Math.round(firstValid.unitPrice)),
      dpPercent,
      commitmentDate: commitmentDate || addDaysIso(14),
      expiryDate: expiryDate || null,
      paymentTerm: paymentTerm || null,
      shippingPolicy: shippingPolicy || null,
      customerOrderRef: clientRef.trim() || null,
      notes: notes.trim() || undefined,
      lines: orderLines
        .filter((l) =>
          l.kind === 'product'
            ? (l.bomId || 0) > 0 || (l.productId || 0) > 0
            : l.label.trim().length > 0
        )
        .map((l) => ({
          lineType: l.kind,
          productId: l.productId,
          bomId: l.bomId,
          description:
            l.label.trim() ||
            productMap.get(l.productId || 0)?.name ||
            t('sales.form.itemFallback'),
          uom: l.uom || 'Unit',
          qtyOrdered: l.kind === 'product' ? Math.max(0.01, Number(l.qty || 1)) : 0,
          unitPrice: l.kind === 'product' ? Math.max(0, Math.round(l.unitPrice || 0)) : 0,
          taxRate: l.kind === 'product' ? Math.max(0, Math.round(Number(l.taxRate || 0) * 100) / 100) : 0,
        })),
    };
  };

  const handleSave = async () => {
    const payload = buildPayload();
    if (!payload) return;
    if (isNew) {
      await onSaveNewSo(payload, false);
    } else if (selectedSo && isDirty) {
      await onUpdateDraftSo(selectedSo.id, payload);
    }
  };

  const handleConfirm = async () => {
    const payload = buildPayload();
    if (!payload) return;
    if (isNew) {
      await onSaveNewSo(payload, true);
      return;
    }
    if (selectedSo) {
      if (isDirty) {
        await onUpdateDraftSo(selectedSo.id, payload);
      }
      await onConfirmSo(selectedSo.id);
    }
  };

  const lastSaveSigRef = useRef(saveSignal);
  useEffect(() => {
    if (saveSignal > 0 && saveSignal !== lastSaveSigRef.current) {
      lastSaveSigRef.current = saveSignal;
      void handleSave();
    }
  }, [saveSignal]);

  const submitChatter = () => {
    if (!chatterInput.trim() || chatterMode === 'closed') return;
    const author =
      data.user.displayName || data.user.email.split('@')[0] || 'Sales Maklon';
    const now = new Date();
    const hhmm = `${String(now.getHours()).padStart(2, '0')}.${String(now.getMinutes()).padStart(2, '0')}`;
    setCustomLogs((prev) => [
      {
        id: `log-${Date.now()}`,
        author,
        time: hhmm,
        body: chatterInput.trim(),
        kind: chatterMode,
      },
      ...prev,
    ]);
    setChatterInput('');
    setChatterMode('closed');
  };

  const linkedMos = selectedSo ? mosBySo.get(selectedSo.id) || [] : [];
  const linkedMo = linkedMos[0];
  const linkedMaklonPos = selectedSo
    ? data.purchaseOrders.filter(
        (po) => po.sourceSalesOrderId === selectedSo.id && po.state !== 'cancelled'
      )
    : [];
  const linkedInvs = selectedSo
    ? data.invoices.filter((i) => i.salesOrderId === selectedSo.id && i.state !== 'cancelled')
    : [];
  const outInvoices = linkedInvs.filter((inv) => inv.moveType === 'out_invoice');
  const postedOutInvoices = outInvoices.filter(
    (inv) => inv.state === 'posted' || inv.state === 'paid'
  );
  const totalInvoicedAmount = postedOutInvoices.reduce((s, inv) => s + inv.amount, 0);

  const soProductLines = useMemo(() => {
    if (!selectedSo) return [];
    const persisted = (data.salesOrderLines || [])
      .filter((l) => l.salesOrderId === selectedSo.id && l.lineType === 'product' && l.productId)
      .sort((a, b) => a.lineOrder - b.lineOrder || a.id - b.id);
    if (persisted.length > 0) return persisted;
    return selectedSo.productId
      ? [
          {
            id: 0,
            salesOrderId: selectedSo.id,
            lineOrder: 1,
            lineType: 'product',
            productId: selectedSo.productId,
            bomId: selectedSo.bomId,
            description:
              productMap.get(selectedSo.productId)?.name ||
              t('sales.form.maklonProductFallback'),
            uom: productMap.get(selectedSo.productId)?.uom || 'Unit',
            qtyOrdered: Number(selectedSo.qtyOrdered || 0),
            qtyDelivered: Number(selectedSo.qtyDelivered || 0),
            qtyInvoiced: Number(selectedSo.qtyInvoiced || 0),
            unitPrice: Number(selectedSo.unitPrice || 0),
            taxRate: 0,
            subtotal: Number(selectedSo.totalAmount || 0),
            requiresManufacturing: true,
            scheduleTargetDate: selectedSo.commitmentDate || null,
            notes: null,
          },
        ]
      : [];
  }, [selectedSo, data.salesOrderLines, productMap]);

  const totalRemainingForMo = useMemo(() => {
    if (!selectedSo) return 0;
    return soProductLines.reduce((acc, line) => {
      const scheduled = linkedMos
        .filter((m) => (line.id > 0 ? m.salesOrderLineId === line.id : m.productId === line.productId))
        .reduce((s, m) => s + Number(m.qtyToProduce || 0), 0);
      return acc + Math.max(0, Number(line.qtyOrdered || 0) - scheduled);
    }, 0);
  }, [selectedSo, soProductLines, linkedMos]);

  const openMoPlannerModal = () => {
    if (!selectedSo) return;
    setMoPlannerError(null);
    const defaultDate = selectedSo.commitmentDate || addDaysIso(2);
    const rows = soProductLines
      .filter((l) => l.requiresManufacturing !== false && l.productId)
      .map((line, idx) => {
        const prod = line.productId ? productMap.get(line.productId) : undefined;
        const scheduledAlready = linkedMos
          .filter((m) => (line.id > 0 ? m.salesOrderLineId === line.id : m.productId === line.productId))
          .reduce((s, m) => s + Number(m.qtyToProduce || 0), 0);
        const remainingQty = Math.max(
          0,
          Number((Number(line.qtyOrdered || 0) - scheduledAlready).toFixed(2))
        );
        const preferredBom =
          (line.bomId && bomMap.get(line.bomId)) ||
          data.boms.find((b) => b.productId === line.productId && b.isActive !== false) ||
          data.boms.find((b) => b.productId === line.productId);

        return {
          salesOrderLineId: line.id > 0 ? line.id : null,
          productId: line.productId,
          productName: prod?.name || line.description,
          uom: line.uom || prod?.uom || 'Unit',
          orderedQty: Number(line.qtyOrdered || 0),
          scheduledAlready,
          remainingQty,
          bomId: preferredBom?.id ?? null,
          batches:
            remainingQty > 0
              ? [
                  {
                    key: `b-${idx}-0-${Date.now()}`,
                    qtyToProduce: remainingQty,
                    scheduledDate: line.scheduleTargetDate || defaultDate,
                    batchLotNumber: '',
                    notes: '',
                  },
                ]
              : [],
        };
      });
    setMoPlanLines(rows);
    setMoPlannerOpen(true);
  };

  const isSoLocked = Boolean(
    !isNew &&
      selectedSo &&
      (selectedSo.isLocked || ['locked', 'delivered', 'invoiced'].includes(selectedSo.state))
  );
  const linkedDis = selectedSo
    ? (data.deliveryInstructions || []).filter(
        (d) => d.salesOrderId === selectedSo.id && d.status !== 'cancelled'
      )
    : [];
  const linkedInternalDos = selectedSo
    ? (data.internalWarehouseDos || []).filter(
        (d) =>
          (d.salesOrderId === selectedSo.id || d.tradingSalesOrderId === selectedSo.id) &&
          d.status !== 'cancelled'
      )
    : [];
  const linkedCustomerDos = selectedSo
    ? (data.customerDeliveryOrders || []).filter(
        (c) => c.tradingSalesOrderId === selectedSo.id && c.trackingStatus !== 'cancelled'
      )
    : [];
  const hasValidatedStep6Do = linkedInternalDos.some((d) => d.status === 'done' && d.stockDeducted);
  const hasDeliveryOrder = Boolean(
    !isNew &&
      selectedSo &&
      selectedSo.state !== 'draft' &&
      selectedSo.state !== 'cancelled' &&
      (linkedMos.length > 0 ||
        linkedDis.length > 0 ||
        linkedInternalDos.length > 0 ||
        linkedCustomerDos.length > 0 ||
        Number(selectedSo.qtyDelivered || 0) > 0)
  );
  const lineDeliveredSum = soProductLines.reduce((s, l) => s + Number(l.qtyDelivered || 0), 0);
  const validatedDoQtySum = linkedInternalDos
    .filter((d) => d.status === 'done' && d.stockDeducted)
    .reduce((sum, d) => {
      const lines = (data.internalWarehouseDoLines || []).filter((l) => l.internalDoId === d.id);
      return (
        sum +
        lines.reduce(
          (ls, l) =>
            ls +
            (Number(l.qtyIssuedActual || 0) > 0
              ? Number(l.qtyIssuedActual)
              : Number(l.qtyPlanned || 0)),
          0
        )
      );
    }, 0);
  const soDeliveredQty =
    !isNew && selectedSo
      ? Math.max(
          Number(selectedSo.qtyDelivered || 0),
          lineDeliveredSum,
          validatedDoQtySum,
          ['delivered', 'delivered_unlocked', 'invoiced', 'invoiced_unlocked'].includes(
            selectedSo.state
          )
            ? Number(selectedSo.qtyOrdered)
            : 0
        )
      : 0;
  const lineInvoicedSum = soProductLines.reduce((s, l) => s + Number(l.qtyInvoiced || 0), 0);
  const postedInvLineQtySum = postedOutInvoices.reduce((sum, inv) => {
    const lines = (data.invoiceLines || []).filter((il) => il.invoiceId === inv.id);
    return sum + lines.reduce((ls, il) => ls + Number(il.qty || 0), 0);
  }, 0);
  const soInvoicedQty =
    !isNew && selectedSo
      ? Math.max(
          Number(selectedSo.qtyInvoiced || 0),
          lineInvoicedSum,
          postedInvLineQtySum,
          totalInvoicedAmount > 0 && selectedSo.unitPrice > 0
            ? Math.min(
                soDeliveredQty || Number(selectedSo.qtyOrdered),
                Math.round((totalInvoicedAmount / selectedSo.unitPrice) * 100) / 100
              )
            : 0
        )
      : 0;
  const canCreateInvoice = Boolean(
    !isNew &&
      selectedSo &&
      selectedSo.state !== 'draft' &&
      selectedSo.state !== 'cancelled' &&
      (soDeliveredQty > soInvoicedQty || hasValidatedStep6Do)
  );

  // Odoo Statusbar stages: Quotation | Quotation Sent | Sales Order | Locked
  const currentStageKey = (() => {
    if (isNew || !selectedSo) return 'draft';
    if (selectedSo.state === 'cancelled') return 'cancelled';
    if (selectedSo.state === 'draft') return quotationSent ? 'sent' : 'draft';
    if (isSoLocked) return 'locked';
    return 'order';
  })();

  const statusSteps = [
    { key: 'draft', label: t('sales.form.statusQuotation') },
    { key: 'sent', label: t('sales.form.statusQuotationSent') },
    { key: 'order', label: t('sales.form.statusSalesOrder') },
    { key: 'locked', label: t('sales.form.statusLocked') },
  ];

  const authorName =
    data.user.displayName || data.user.email.split('@')[0] || 'Sales Maklon';
  const userInitial = (authorName || 'A').charAt(0).toUpperCase();

  const systemEntries: ChatterEntry[] = useMemo(() => {
    if (isNew) {
      return [
        {
          id: 'new-record',
          author: authorName,
          time: t('sales.form.chatterJustNow'),
          body: t('sales.form.chatterNewRecord'),
          kind: 'system',
        },
      ];
    }
    const entries: ChatterEntry[] = [];
    if (selectedSo) {
      outInvoices.forEach((inv) => {
        entries.push({
          id: `inv-${inv.id}`,
          author: authorName,
          time: selectedSo.orderDate,
          body: t('sales.form.chatterInvCreated', {
            doc: inv.invoiceNumber,
            amount: formatIDR(inv.amount),
            status:
              inv.state === 'paid'
                ? t('sales.form.chatterPaid')
                : t('sales.form.chatterUnpaid'),
          }),
          kind: 'system',
        });
      });
      if (soDeliveredQty > 0) {
        entries.push({
          id: `do-validated-${selectedSo.id}`,
          author: authorName,
          time: selectedSo.commitmentDate || selectedSo.orderDate,
          body: t('sales.form.chatterDoValidated', {
            doc: selectedSo.orderNumber,
            qty: formatQty(soDeliveredQty),
            uom: activeProduct?.uom || 'Unit',
          }),
          kind: 'system',
        });
      }
      if (selectedSo.state !== 'draft' && selectedSo.state !== 'cancelled') {
        if (isSoLocked) {
          entries.push({
            id: `locked-${selectedSo.id}`,
            author: authorName,
            time: selectedSo.orderDate,
            body: t('sales.form.chatterLockedStatus'),
            kind: 'system',
          });
        }
        entries.push({
          id: `confirmed-${selectedSo.id}`,
          author: authorName,
          time: selectedSo.orderDate,
          body:
            linkedMos.length > 0
              ? t('sales.form.chatterConfirmedWithMo', {
                  n: linkedMos.length,
                  mos: linkedMos.map((m) => m.moNumber).join(', '),
                })
              : t('sales.form.chatterConfirmedNoMo'),
          kind: 'system',
        });
      }
      if (quotationSent) {
        entries.push({
          id: 'sent',
          author: authorName,
          time: t('sales.form.chatterJustNow'),
          body: t('sales.form.chatterSentMsg', {
            doc: selectedSo.orderNumber,
            client: activeClient?.name || t('sales.form.labelCustomer'),
          }),
          kind: 'system',
        });
      }
      entries.push({
        id: 'created',
        author: authorName,
        time: selectedSo.orderDate,
        body: t('sales.form.chatterCreatedMsg'),
        kind: 'system',
      });
    }
    return entries;
  }, [
    isNew,
    selectedSo,
    outInvoices,
    linkedMos,
    quotationSent,
    activeClient?.name,
    activeProduct?.uom,
    authorName,
    hasDeliveryOrder,
    isSoLocked,
    soDeliveredQty,
    t,
  ]);

  const visibleChatter = useMemo(() => {
    const all = [...customLogs, ...systemEntries];
    if (!chatterSearch.trim()) return all;
    const q = chatterSearch.toLowerCase();
    return all.filter(
      (e) => e.body.toLowerCase().includes(q) || e.author.toLowerCase().includes(q)
    );
  }, [customLogs, systemEntries, chatterSearch]);

  const columnToggleOptions: Array<{ key: keyof ColumnVisibility; label: string }> = [
    { key: 'product', label: t('sales.form.colProductSku') },
    { key: 'variant', label: t('sales.form.colVariant') },
    { key: 'route', label: t('sales.form.colRoute') },
    { key: 'delivered', label: t('sales.form.optDelivered') },
    { key: 'invoiced', label: t('sales.form.optInvoiced') },
    { key: 'unit', label: t('sales.form.optUnit') },
    { key: 'leadTime', label: t('sales.form.optLeadTime') },
    { key: 'tax', label: t('sales.form.colTax') },
    { key: 'unitCost', label: t('sales.form.colUnitCost') },
    { key: 'margin', label: t('sales.form.colMargin') },
    { key: 'marginPct', label: t('sales.form.colMarginPct') },
    { key: 'subtotalExcl', label: t('sales.form.taxExcl') },
    { key: 'subtotalIncl', label: t('sales.form.taxIncl') },
  ];

  const formatLineQtyDecimal = (val: number) =>
    formatNumber(val || 0, { minDecimals: 2, maxDecimals: 2 });

  return (
    <div className="w-full space-y-3">
      {/* Action Buttons & Odoo Statusbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {isEditable && (
            <>
              {(isNew || isDirty) && (
                <button
                  type="button"
                  disabled={busyId === 'save-so'}
                  onClick={handleSave}
                  className="px-3.5 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-wait active:scale-95 transition-transform whitespace-nowrap"
                  style={{ backgroundColor: accentColor }}
                >
                  {busyId === 'save-so' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{busyId === 'save-so' ? t('common.saving') : t('common.save')}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setQuotationSent(true)}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded whitespace-nowrap transition-colors ${
                  !isNew && !isDirty
                    ? 'text-white'
                    : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-50'
                }`}
                style={!isNew && !isDirty ? { backgroundColor: accentColor } : undefined}
              >
                {t('sales.form.btnSend')}
              </button>

              {!isNew && selectedSo && (
                <DocumentPdfActionGroup
                  docType="sales_order"
                  docId={selectedSo.id}
                  docNumber={selectedSo.orderNumber}
                  partnerId={selectedSo.clientId}
                  variant="toolbar"
                  accentColor={accentColor}
                />
              )}

              <button
                type="button"
                disabled={
                  busyId === 'save-so' ||
                  (selectedSo ? busyId === `confirm-so-${selectedSo.id}` : false)
                }
                onClick={handleConfirm}
                className="px-3.5 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-800 hover:border-[#2E7D32] hover:text-[#2E7D32] rounded inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-wait active:scale-95 transition-transform whitespace-nowrap"
              >
                {(busyId === 'save-so' || busyId?.startsWith('confirm-so')) && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                )}
                <span>
                  {busyId?.startsWith('confirm-so')
                    ? t('sales.form.btnConfirming')
                    : t('common.confirm')}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setPreviewOpen((p) => !p)}
                className="px-3.5 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded whitespace-nowrap"
              >
                {t('sales.form.btnPreview')}
              </button>

              {selectedSo && (
                <button
                  type="button"
                  disabled={busyId === `cancel-so-${selectedSo.id}`}
                  onClick={() => onCancelSo(selectedSo.id)}
                  className="px-3.5 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-300 rounded inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-wait active:scale-95 transition-transform whitespace-nowrap"
                >
                  {busyId === `cancel-so-${selectedSo.id}` && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  )}
                  <span>
                    {busyId === `cancel-so-${selectedSo.id}`
                      ? t('sales.form.btnCancelling')
                      : t('common.cancel')}
                  </span>
                </button>
              )}
            </>
          )}

          {!isNew && !isEditable && selectedSo && selectedSo.state !== 'cancelled' && (
            <>
              {isTradingRole && onCreateMaklonPoFromSo && (
                <button
                  type="button"
                  disabled={busyId === `maklon-po-${selectedSo.id}`}
                  onClick={async () => {
                    const poId = await onCreateMaklonPoFromSo(selectedSo.id, {
                      expectedDate: selectedSo.commitmentDate,
                      autoSend: true,
                    });
                    if (poId && onOpenPurchaseOrder) {
                      onOpenPurchaseOrder(poId);
                    }
                  }}
                  className="px-3.5 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-wait active:scale-95 transition-transform whitespace-nowrap"
                  style={{ backgroundColor: '#017E84' }}
                >
                  {busyId === `maklon-po-${selectedSo.id}` ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Factory className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {busyId === `maklon-po-${selectedSo.id}`
                      ? t('sales.form.btnIssuingPo')
                      : linkedMaklonPos.length > 0
                        ? t('sales.form.btnCreateMaklonPoAgain')
                        : t('sales.form.btnCreateMaklonPo')}
                  </span>
                </button>
              )}

              {!isTradingRole &&
                !isRepairSo &&
                onCreateMoFromSo &&
                ['confirmed', 'locked', 'in_production'].includes(selectedSo.state) &&
                totalRemainingForMo > 0.001 && (
                  <button
                    type="button"
                    disabled={busyId === `create-mo-so-${selectedSo.id}`}
                    onClick={openMoPlannerModal}
                    className="px-3.5 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-wait active:scale-95 transition-transform whitespace-nowrap"
                    style={{ backgroundColor: '#2E7D32' }}
                  >
                    {busyId === `create-mo-so-${selectedSo.id}` ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Factory className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {busyId === `create-mo-so-${selectedSo.id}`
                        ? t('sales.form.btnCreatingMo')
                        : linkedMos.length > 0
                          ? t('sales.form.btnCreateMoSplit')
                          : t('sales.form.btnCreateMoSchedule')}
                    </span>
                  </button>
                )}

              {!isTradingRole && !isRepairSo && onOpenDelivery && (
                <button
                  type="button"
                  onClick={onOpenDelivery}
                  className="px-3.5 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Truck className="w-3.5 h-3.5 text-[#2E7D32]" />
                  <span>{t('sales.form.btnDiInternalDo')}</span>
                </button>
              )}

              {isTradingRole && !isRepairSo && onOpenDelivery && hasValidatedStep6Do && (
                <button
                  type="button"
                  onClick={onOpenDelivery}
                  className="px-3.5 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Truck className="w-3.5 h-3.5 text-[#017E84]" />
                  <span>{t('sales.form.btnCustomerDo')}</span>
                </button>
              )}

              {canCreateInvoice &&
                (isTradingRole && hasValidatedStep6Do && onCreateTradingSalesInvoiceDraft ? (
                  <button
                    type="button"
                    disabled={busyId === `draft-trd-inv-${selectedSo.id}`}
                    onClick={async () => {
                      const createdId = await onCreateTradingSalesInvoiceDraft({
                        salesOrderId: selectedSo.id,
                      });
                      if (createdId) onJumpToApp('invoicing');
                    }}
                    className="px-3.5 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-wait active:scale-95 transition-transform whitespace-nowrap"
                    style={{ backgroundColor: accentColor }}
                  >
                    {busyId === `draft-trd-inv-${selectedSo.id}` && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    )}
                    <span>{t('sales.form.btnDraftCustInv')}</span>
                  </button>
                ) : !isTradingRole && hasValidatedStep6Do && onCreateShiServiceInvoiceDraft ? (
                  <button
                    type="button"
                    disabled={busyId === `draft-shi-inv-${selectedSo.id}`}
                    onClick={async () => {
                      const createdId = await onCreateShiServiceInvoiceDraft({
                        salesOrderId: selectedSo.id,
                      });
                      if (createdId) onJumpToApp('invoicing');
                    }}
                    className="px-3.5 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-wait active:scale-95 transition-transform whitespace-nowrap"
                    style={{ backgroundColor: accentColor }}
                  >
                    {busyId === `draft-shi-inv-${selectedSo.id}` && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    )}
                    <span>{t('sales.form.btnDraftMaklonInv')}</span>
                  </button>
                ) : onCreateInvoiceForSo ? (
                  <button
                    type="button"
                    disabled={busyId === 'bulk-inv-so' || busyId === `create-inv-${selectedSo.id}`}
                    onClick={() => onCreateInvoiceForSo(selectedSo.id)}
                    className="px-3.5 py-1.5 text-xs font-semibold text-white rounded inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-wait active:scale-95 transition-transform whitespace-nowrap"
                    style={{ backgroundColor: accentColor }}
                  >
                    {(busyId === 'bulk-inv-so' || busyId === `create-inv-${selectedSo.id}`) && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    )}
                    <span>
                      {busyId === 'bulk-inv-so' || busyId === `create-inv-${selectedSo.id}`
                        ? t('sales.form.btnCreatingInv')
                        : t('sales.form.btnCreateInv')}
                    </span>
                  </button>
                ) : null)}

              <button
                type="button"
                onClick={() => setQuotationSent(true)}
                className="px-3.5 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded whitespace-nowrap"
              >
                {t('sales.form.btnSend')}
              </button>

              {isSoLocked && onUnlockSo && (
                <button
                  type="button"
                  disabled={busyId === `unlock-so-${selectedSo.id}`}
                  onClick={() => onUnlockSo(selectedSo.id)}
                  className="px-3.5 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-wait active:scale-95 transition-transform whitespace-nowrap"
                >
                  {busyId === `unlock-so-${selectedSo.id}` ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Unlock className="w-3 h-3" />
                  )}
                  <span>
                    {busyId === `unlock-so-${selectedSo.id}`
                      ? t('sales.form.btnUnlocking')
                      : t('sales.form.btnUnlock')}
                  </span>
                </button>
              )}

              {!isSoLocked && onLockSo && (
                <button
                  type="button"
                  disabled={busyId === `lock-so-${selectedSo.id}`}
                  onClick={() => onLockSo(selectedSo.id)}
                  className="px-3.5 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-wait active:scale-95 transition-transform whitespace-nowrap"
                >
                  {busyId === `lock-so-${selectedSo.id}` ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Lock className="w-3 h-3" />
                  )}
                  <span>
                    {busyId === `lock-so-${selectedSo.id}`
                      ? t('sales.form.btnLocking')
                      : t('sales.form.btnLock')}
                  </span>
                </button>
              )}

              {!isNew && selectedSo && (
                <DocumentPdfActionGroup
                  docType="sales_order"
                  docId={selectedSo.id}
                  docNumber={selectedSo.orderNumber}
                  partnerId={selectedSo.clientId}
                  variant="toolbar"
                  accentColor={accentColor}
                />
              )}

              <button
                type="button"
                onClick={() => setPreviewOpen((p) => !p)}
                className="px-3.5 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded whitespace-nowrap"
              >
                {t('sales.form.btnPreview')}
              </button>

              {!isSoLocked && soDeliveredQty <= 0 && outInvoices.length === 0 && (
                <button
                  type="button"
                  disabled={busyId === `cancel-so-${selectedSo.id}`}
                  onClick={() => onCancelSo(selectedSo.id)}
                  className="px-3.5 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-300 rounded inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-wait active:scale-95 transition-transform whitespace-nowrap"
                >
                  {busyId === `cancel-so-${selectedSo.id}` && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  )}
                  <span>
                    {busyId === `cancel-so-${selectedSo.id}`
                      ? t('sales.form.btnCancelling')
                      : t('common.cancel')}
                  </span>
                </button>
              )}
            </>
          )}
        </div>

        {/* Odoo Statusbar */}
        <div className="flex items-center border border-slate-300 bg-white rounded overflow-hidden">
          {selectedSo?.state === 'cancelled' ? (
            <div className="px-3.5 py-1.5 text-[11px] font-semibold text-rose-700 bg-rose-50">
              {t('sales.form.statusCancelled')}
            </div>
          ) : (
            statusSteps.map((st, idx) => {
              const isCurrent = currentStageKey === st.key;
              return (
                <div
                  key={st.key}
                  className={`px-3 py-1.5 text-[11px] whitespace-nowrap ${
                    idx > 0 ? 'border-l border-slate-200' : ''
                  } ${
                    isCurrent
                      ? 'bg-[#E9F5EC] text-[#2E7D32] font-semibold'
                      : 'text-slate-500 bg-white font-medium'
                  }`}
                >
                  {st.label}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Inline Validation Banner */}
      {validationError && (
        <div className="bg-amber-50 border border-amber-300 text-amber-900 rounded px-4 py-2.5 text-xs flex items-center justify-between gap-3">
          <span>{validationError}</span>
          <button
            type="button"
            onClick={() => setValidationError(null)}
            className="text-amber-700 hover:text-amber-950"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Inline Client Quotation Preview Banner */}
      {previewOpen && (
        <div className="bg-[#E6F2F3] border border-[#017E84]/40 rounded p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div>
            <span className="font-semibold text-[#017E84]">
              {t('sales.form.previewPortalTitle')}
            </span>{' '}
            <span className="text-slate-800">
              {activeClient?.name || t('sales.form.previewNoClient')} —{' '}
              {activeProduct?.name || t('sales.form.previewNoProduct')} (
              {formatQty(primaryLine?.qty || 0)} {activeProduct?.uom || 'Unit'}) · Total{' '}
              {formatIDR(grandTotal)} · {t('sales.form.previewOnlineSig')}{' '}
              {onlineSignature ? t('sales.form.previewOn') : t('sales.form.previewOff')}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setPreviewOpen(false)}
            className="text-slate-500 hover:text-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Split Layout: Form Sheet Left + Chatter Right (matching Odoo Screenshots 3, 4, 5) */}
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_400px] 2xl:grid-cols-[1fr_460px] gap-4 items-start">
        {/* Main White Odoo Form Sheet */}
        <div className="bg-white border border-slate-300 rounded shadow-xs">
          {/* Smart Buttons Bar (Delivery, Customer Preview, Maklon PO, Manufacturing, and Invoices ONLY when created) */}
          {!isNew &&
            selectedSo &&
            (hasDeliveryOrder || linkedMos.length > 0 || outInvoices.length > 0 || linkedMaklonPos.length > 0) && (
            <div className="border-b border-slate-200 px-6 py-2 flex flex-wrap justify-end gap-2 bg-slate-50/50 rounded-t">
              {linkedMaklonPos.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    if (onOpenPurchaseOrder) {
                      onOpenPurchaseOrder(linkedMaklonPos[0].id);
                    } else {
                      onJumpToApp('purchase');
                    }
                  }}
                  className="px-3 py-1.5 border border-[#017E84]/40 bg-[#E6F2F3]/60 hover:bg-[#E6F2F3] rounded flex items-center gap-2 text-xs"
                >
                  <Factory className="w-4 h-4 text-[#017E84]" />
                  <div className="text-left">
                    <div className="font-mono font-semibold text-slate-900 leading-none">
                      {linkedMaklonPos.length}
                    </div>
                    <div className="text-[10px] text-slate-600 mt-0.5">
                      {t('sales.form.smartPoMaklon', { doc: linkedMaklonPos[0].poNumber })}
                    </div>
                  </div>
                </button>
              )}

              {hasDeliveryOrder && !isRepairSo && (
                <button
                  type="button"
                  onClick={() => (onOpenDelivery ? onOpenDelivery() : onJumpToApp('inventory'))}
                  className="px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 rounded flex items-center gap-2 text-xs"
                >
                  <Truck
                    className={`w-4 h-4 ${
                      soDeliveredQty > 0 ? 'text-emerald-600' : 'text-[#017E84]'
                    }`}
                  />
                  <div className="text-left">
                    <div className="font-mono font-semibold text-slate-900 leading-none">
                      {isTradingRole
                        ? linkedCustomerDos.length || linkedInternalDos.length || 1
                        : linkedInternalDos.length || linkedDis.length || 1}
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5">
                      {isTradingRole
                        ? linkedCustomerDos.length > 0
                          ? t('sales.form.smartSuratJalan', {
                              doc: linkedCustomerDos[0].suratJalanNumber,
                            })
                          : hasValidatedStep6Do
                            ? t('sales.form.smartReadyDo')
                            : t('sales.form.smartDelivery')
                        : linkedInternalDos.length > 0
                          ? `Internal DO (${linkedInternalDos[0].doNumber})`
                          : linkedDis.length > 0
                            ? `DI (${linkedDis[0].diNumber})`
                            : `${t('sales.form.smartDelivery')} ${soDeliveredQty > 0 ? t('sales.form.smartValidated') : ''}`}
                    </div>
                  </div>
                </button>
              )}

              {outInvoices.length > 0 && (
                <button
                  type="button"
                  onClick={() => onJumpToApp('invoicing')}
                  className="px-3 py-1.5 border border-[#017E84]/40 bg-[#E6F2F3]/50 hover:bg-[#E6F2F3] rounded flex items-center gap-2 text-xs"
                >
                  <Receipt className="w-4 h-4 text-[#017E84]" />
                  <div className="text-left">
                    <div className="font-mono font-semibold text-slate-900 leading-none">
                      {outInvoices.length}
                    </div>
                    <div className="text-[10px] text-slate-600 mt-0.5">
                      {t('sales.form.smartInvoices')}
                    </div>
                  </div>
                </button>
              )}

              <button
                type="button"
                onClick={() => setPreviewOpen((p) => !p)}
                className="px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 rounded flex items-center gap-2 text-xs"
              >
                <Globe className="w-4 h-4 text-slate-600" />
                <div className="text-left">
                  <div className="text-[11px] font-medium text-slate-700 leading-tight">
                    {t('sales.form.smartCustomer')}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {t('sales.form.smartPreview')}
                  </div>
                </div>
              </button>

              {linkedMos.length > 0 && (
                <button
                  type="button"
                  onClick={() => onJumpToMo(linkedMos[0].id)}
                  className="px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 rounded flex items-center gap-2 text-xs"
                >
                  <Factory className="w-4 h-4 text-[#2E7D32]" />
                  <div className="text-left">
                    <div className="font-mono font-semibold text-slate-900 leading-none">
                      {linkedMos.length}
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5">
                      {t('sales.form.smartMfg')}{' '}
                      {linkedMos.every((m) => m.stage === 'draft')
                        ? t('sales.form.smartDraftPpic')
                        : linkedMos.some((m) => m.stage === 'draft')
                          ? t('sales.form.smartDraftCount', {
                              n: linkedMos.filter((m) => m.stage === 'draft').length,
                            })
                          : linkedMos.length > 1
                            ? t('sales.form.smartBatchCount', { n: linkedMos.length })
                            : ''}
                    </div>
                  </div>
                </button>
              )}
            </div>
          )}

          <div className="p-6 sm:p-8">
            {/* Document Title + Scope Tag */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                {isNew ? t('sales.form.titleNew') : selectedSo?.orderNumber}
              </h2>
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                {isRepairSo && selectedSo?.sourceRepairOrderId ? (
                  <button
                    type="button"
                    onClick={() => onJumpToRepairOrder?.(selectedSo.sourceRepairOrderId!)}
                    className="px-2.5 py-0.5 rounded border border-indigo-200 bg-indigo-50 text-indigo-800 font-semibold hover:bg-indigo-100 transition-colors"
                  >
                    {t('sales.form.scopeRepairBadge', {
                      ref: selectedSo.customerOrderRef || `#${selectedSo.sourceRepairOrderId}`,
                    })}
                  </button>
                ) : (
                  <span
                    className={`px-2.5 py-0.5 rounded border font-semibold ${
                      isTradingRole
                        ? 'bg-teal-50 border-teal-200 text-teal-800'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    }`}
                  >
                    {isTradingRole
                      ? t('sales.form.scopeTrading')
                      : t('sales.form.scopeMaklon')}
                  </span>
                )}
                {!isNew &&
                  !isRepairSo &&
                  selectedSo?.planningStatus &&
                  selectedSo.planningStatus !== 'not_applicable' && (
                  <span
                    className={`px-2.5 py-0.5 rounded border font-medium ${
                      selectedSo.planningStatus === 'mo_created'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : selectedSo.planningStatus === 'partial_mo'
                          ? 'bg-sky-50 border-sky-200 text-sky-800'
                          : selectedSo.planningStatus === 'ready_for_mo'
                            ? 'bg-amber-50 border-amber-200 text-amber-800'
                            : 'bg-slate-100 border-slate-200 text-slate-600'
                    }`}
                  >
                    {selectedSo.planningStatus === 'mo_created'
                      ? t('sales.form.planMoComplete')
                      : selectedSo.planningStatus === 'partial_mo'
                        ? t('sales.form.planMoPartial')
                        : selectedSo.planningStatus === 'ready_for_mo'
                          ? t('sales.form.planReadyMo')
                          : t('sales.form.planDraft')}
                  </span>
                )}
              </div>
            </div>

            {/* Intercompany Traceability Banner on PT SHI Maklon SO */}
            {!isNew &&
              selectedSo &&
              (selectedSo.tradingCompanyId ||
                selectedSo.tradingPoRef ||
                selectedSo.finalCustomerId ||
                selectedSo.sourceIntercompanyPoId) && (
                <div className="mt-4 bg-[#E6F2F3]/70 border border-[#017E84]/30 rounded px-4 py-3 text-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-[#017E84]">
                      {t('sales.form.icTradingEntity')}
                    </div>
                    <div className="font-semibold text-slate-900 mt-0.5 inline-flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-[#017E84]" />
                      {selectedSo.tradingCompanyId
                        ? companyMap.get(selectedSo.tradingCompanyId)?.legalName ||
                          companyMap.get(selectedSo.tradingCompanyId)?.shortName ||
                          t('sales.form.companyFallback', { id: selectedSo.tradingCompanyId })
                        : '-'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-[#017E84]">
                      {t('sales.form.icTradingPo')}
                    </div>
                    <div className="font-mono font-semibold text-slate-900 mt-0.5">
                      {selectedSo.tradingPoRef || '-'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-[#017E84]">
                      {t('sales.form.icFinalCustomer')}
                    </div>
                    <div className="font-semibold text-slate-900 mt-0.5">
                      {selectedSo.finalCustomerId
                        ? partnerMap.get(selectedSo.finalCustomerId)?.name || '-'
                        : '-'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-[#017E84]">
                      {t('sales.form.icCustomerRef')}
                    </div>
                    <div className="font-mono text-slate-800 mt-0.5">
                      {selectedSo.customerOrderRef || '-'}
                    </div>
                  </div>
                </div>
              )}

            {/* 2-Column Main Header Fields (empty Pelanggan & Tanggal Pengiriman when Baru) */}
            <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-2.5 text-xs">
              {/* Left Column */}
              <div className="space-y-2.5">
                <div className="grid grid-cols-3 items-center gap-2">
                  <label className="font-semibold text-slate-800">
                    {t('sales.form.labelCustomer')}
                  </label>
                  <div className="col-span-2">
                    {isEditable ? (
                      <div className="space-y-1">
                        <OdooMany2One<LookupPartnerItem>
                          entity="partners"
                          source="sales"
                          value={clientId || null}
                          selectedItem={selectedClientItem}
                          selectedLabel={activeClient?.name || selectedClientItem?.name || ''}
                          allowClear
                          extraParams={SALES_CUSTOMER_PARAMS}
                          placeholder={t('sales.form.phSearchCustomer')}
                          onChange={(id, item) => {
                            setClientId(id ?? 0);
                            setSelectedClientItem(item);
                            setValidationError(null);
                          }}
                          getLabel={(p) => p.name}
                          getSublabel={(p) => p.city || p.email || undefined}
                          inputClassName="w-full py-1 border-b border-slate-300 focus:border-[#2E7D32] bg-transparent text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none font-medium"
                        />
                        <button
                          type="button"
                          onClick={onOpenNewPartner}
                          className="text-[11px] font-medium text-[#017E84] hover:underline"
                        >
                          {t('sales.form.addNewCustomer')}
                        </button>
                      </div>
                    ) : (
                      <span className="font-medium text-[#017E84]">
                        {activeClient?.name || selectedClientItem?.name || ''}
                      </span>
                    )}
                  </div>
                </div>

                {activeClient?.bpomRegPrefix && (
                  <div className="grid grid-cols-3 items-center gap-2">
                    <span className="font-semibold text-slate-600">
                      {t('sales.form.labelBpomPrefix')}
                    </span>
                    <span className="col-span-2 font-mono text-slate-700">
                      {activeClient.bpomRegPrefix}
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-3 items-center gap-2">
                  <label className="font-semibold text-slate-800">
                    {t('sales.form.icCustomerRef')}
                  </label>
                  <div className="col-span-2">
                    {isEditable ? (
                      <input
                        type="text"
                        value={clientRef}
                        onChange={(e) => setClientRef(e.target.value)}
                        placeholder={t('sales.form.phCustomerRef')}
                        className="w-full py-1 border-b border-transparent hover:border-slate-300 focus:border-[#2E7D32] focus:outline-none bg-transparent text-slate-800 placeholder:text-slate-400"
                      />
                    ) : (
                      <span className="font-mono text-slate-700">{clientRef || '-'}</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Right Column */}
              <div className="space-y-2.5">
                <div className="grid grid-cols-3 items-center gap-2">
                  <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                    {t('sales.form.labelExpiry')}
                    <HelpCircle className="w-3 h-3 text-[#017E84]" />
                  </label>
                  <div className="col-span-2">
                    {isEditable ? (
                      <input
                        type="date"
                        value={expiryDate}
                        onChange={(e) => setExpiryDate(e.target.value)}
                        className="py-1 border-b border-transparent hover:border-slate-300 focus:border-[#2E7D32] focus:outline-none font-mono text-slate-800 bg-transparent"
                      />
                    ) : (
                      <span className="font-mono text-slate-800">
                        {formatReadableDate(expiryDate)}
                      </span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-3 items-center gap-2">
                  <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                    {t('sales.form.labelQuotationDate')}
                    <HelpCircle className="w-3 h-3 text-[#017E84]" />
                  </label>
                  <div className="col-span-2">
                    {isEditable ? (
                      <input
                        type="date"
                        value={quotationDate}
                        onChange={(e) => setQuotationDate(e.target.value)}
                        className="py-1 border-b border-transparent hover:border-slate-300 focus:border-[#2E7D32] focus:outline-none font-mono text-slate-800 bg-transparent"
                      />
                    ) : (
                      <span className="font-mono text-slate-800">
                        {formatReadableDate(quotationDate)}
                      </span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-3 items-center gap-2">
                  <label className="font-semibold text-slate-800">
                    {t('sales.form.labelPaymentTerm')}
                  </label>
                  <div className="col-span-2">
                    {isEditable ? (
                      <select
                        value={paymentTerm}
                        onChange={(e) => setPaymentTerm(e.target.value)}
                        className={`w-full py-1 border-b border-transparent hover:border-slate-300 focus:border-[#2E7D32] focus:outline-none bg-transparent ${
                          paymentTerm ? 'text-slate-800' : 'text-slate-400'
                        }`}
                      >
                        <option value="">{t('sales.form.immediate')}</option>
                        <option value="DP 50% + Pelunasan">
                          {t('sales.form.defaultPaymentTerm')}
                        </option>
                        <option value="Net 14 Hari">{t('sales.form.net14')}</option>
                        <option value="Net 30 Hari">{t('sales.form.net30')}</option>
                      </select>
                    ) : (
                      <span className="text-slate-600">
                        {paymentTerm === 'DP 50% + Pelunasan'
                          ? t('sales.form.defaultPaymentTerm')
                          : paymentTerm === 'Net 14 Hari'
                            ? t('sales.form.net14')
                            : paymentTerm === 'Net 30 Hari'
                              ? t('sales.form.net30')
                              : paymentTerm || t('sales.form.immediate')}
                      </span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-3 items-center gap-2">
                  <label className="font-semibold text-slate-800 inline-flex items-center gap-1">
                    {t('sales.form.labelDeliveryDate')}
                    <HelpCircle className="w-3 h-3 text-[#017E84]" />
                  </label>
                  <div className="col-span-2">
                    {isEditable ? (
                      <input
                        type="date"
                        value={commitmentDate}
                        onChange={(e) => setCommitmentDate(e.target.value)}
                        className="py-1 border-b border-transparent hover:border-slate-300 focus:border-[#2E7D32] focus:outline-none font-mono text-slate-800 bg-transparent"
                      />
                    ) : (
                      <span className="font-mono text-slate-600">
                        {commitmentDate ? formatReadableDate(commitmentDate) : '-'}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Notebook Tabs + Tax Mode Switcher */}
            <div className="mt-7 flex flex-wrap items-end justify-between border-b border-slate-200 gap-2">
              <div className="flex items-center gap-1 text-xs">
                <button
                  type="button"
                  onClick={() => setActiveTab('order_lines')}
                  className={`px-4 py-2 rounded-t transition-colors ${
                    activeTab === 'order_lines'
                      ? 'bg-white border-t-2 border-t-[#2E7D32] border-x border-slate-200 -mb-px text-slate-900 font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t('sales.form.tabOrderLines')}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('other_info')}
                  className={`px-4 py-2 rounded-t transition-colors ${
                    activeTab === 'other_info'
                      ? 'bg-white border-t-2 border-t-[#2E7D32] border-x border-slate-200 -mb-px text-slate-900 font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t('sales.form.tabOtherInfo')}
                </button>
              </div>

              {activeTab === 'order_lines' && (
                <div className="flex items-center border border-slate-300 rounded overflow-hidden mb-1.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setTaxMode('excl')}
                    className={`px-2.5 py-1 transition-colors whitespace-nowrap ${
                      taxMode === 'excl'
                        ? 'bg-[#E6F2F3] text-[#017E84] font-semibold'
                        : 'bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {t('sales.form.taxExcl')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTaxMode('incl')}
                    className={`px-2.5 py-1 border-l border-slate-300 transition-colors whitespace-nowrap ${
                      taxMode === 'incl'
                        ? 'bg-[#E6F2F3] text-[#017E84] font-semibold'
                        : 'bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {t('sales.form.taxIncl')}
                  </button>
                </div>
              )}
            </div>

            {/* TAB 1: DETAIL ORDER */}
            {activeTab === 'order_lines' && (
              <div className="pt-2">
                <div className="overflow-x-auto relative">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-700 font-semibold">
                        <th className="py-2.5 w-6" />
                        {cols.product && (
                          <th className="py-2.5 pr-3 whitespace-nowrap">
                            {t('sales.form.colProductSku')}
                          </th>
                        )}
                        <th className="py-2.5 pr-3 whitespace-nowrap">
                          {t('sales.form.colProduct')}
                        </th>
                        {cols.variant && (
                          <th className="py-2.5 px-3 whitespace-nowrap">
                            {t('sales.form.colVariant')}
                          </th>
                        )}
                        {cols.route && (
                          <th className="py-2.5 px-3 whitespace-nowrap">
                            {t('sales.form.colRoute')}
                          </th>
                        )}
                        <th className="py-2.5 px-3 text-right whitespace-nowrap">
                          {t('sales.form.colQty')}
                        </th>
                        {cols.delivered && (
                          <th className="py-2.5 px-3 text-right whitespace-nowrap">
                            {t('sales.form.colDelivered')}
                          </th>
                        )}
                        {cols.invoiced && (
                          <th className="py-2.5 px-3 text-right whitespace-nowrap">
                            {t('sales.form.colInvoiced')}
                          </th>
                        )}
                        {cols.leadTime && (
                          <th className="py-2.5 px-3 text-right whitespace-nowrap">
                            {t('sales.form.colLeadTime')}
                          </th>
                        )}
                        {cols.unit && (
                          <th className="py-2.5 px-3 whitespace-nowrap">
                            {t('sales.form.colUnit')}
                          </th>
                        )}
                        <th className="py-2.5 px-3 text-right whitespace-nowrap">
                          {t('sales.form.colUnitPrice')}
                        </th>
                        {cols.unitCost && (
                          <th className="py-2.5 px-3 text-right whitespace-nowrap">
                            {t('sales.form.colUnitCost')}
                          </th>
                        )}
                        {cols.tax && (
                          <th className="py-2.5 px-3 whitespace-nowrap">
                            {t('sales.form.colTax')}
                          </th>
                        )}
                        {cols.margin && (
                          <th className="py-2.5 px-3 text-right whitespace-nowrap">
                            {t('sales.form.colMargin')}
                          </th>
                        )}
                        {cols.marginPct && (
                          <th className="py-2.5 px-3 text-right whitespace-nowrap">
                            {t('sales.form.colMarginPct')}
                          </th>
                        )}
                        {cols.subtotalExcl && (
                          <th className="py-2.5 px-3 text-right whitespace-nowrap">
                            {t('sales.form.taxExclShort')}
                          </th>
                        )}
                        {cols.subtotalIncl && (
                          <th className="py-2.5 px-3 text-right whitespace-nowrap">
                            {t('sales.form.taxIncl')}
                          </th>
                        )}
                        <th className="py-2.5 px-3 text-right whitespace-nowrap">
                          {t('sales.form.colSubtotal')}
                        </th>
                        <th className="py-2.5 pl-2 w-8 text-right">
                          <div ref={colMenuRef} className="relative inline-block">
                            <button
                              ref={colMenuBtnRef}
                              type="button"
                              onClick={() => {
                                if (!colMenuOpen) updateColMenuPosition();
                                setColMenuOpen((o) => !o);
                              }}
                              title={t('sales.form.colToggleTitle')}
                              className={`p-1 rounded border transition-colors ${
                                colMenuOpen
                                  ? 'border-[#017E84] bg-[#E6F2F3] text-[#017E84]'
                                  : 'border-transparent text-slate-600 hover:bg-slate-100'
                              }`}
                            >
                              <SlidersHorizontal className="w-3.5 h-3.5" />
                            </button>

                            {colMenuOpen &&
                              colMenuPos &&
                              createPortal(
                                <div
                                  ref={colMenuPopoverRef}
                                  style={{
                                    top: colMenuPos.top,
                                    right: colMenuPos.right,
                                    maxHeight: Math.max(240, window.innerHeight - colMenuPos.top - 16),
                                  }}
                                  className="fixed w-56 bg-white border border-slate-200 rounded-md shadow-xl py-2 z-[80] text-left font-normal overflow-y-auto"
                                >
                                  <div className="px-3 pb-1.5 mb-1 border-b border-slate-100 text-[11px] font-semibold text-slate-500">
                                    {t('sales.form.colToggleMenuHeader')}
                                  </div>
                                  {columnToggleOptions.map((opt) => {
                                    const checked = cols[opt.key];
                                    return (
                                      <button
                                        key={opt.key}
                                        type="button"
                                        onClick={() => toggleCol(opt.key)}
                                        className="w-full px-3 py-1.5 flex items-center gap-2.5 text-xs text-slate-700 hover:bg-slate-50"
                                      >
                                        <span
                                          className={`w-3.5 h-3.5 rounded-xs border flex items-center justify-center shrink-0 ${
                                            checked
                                              ? 'bg-[#017E84] border-[#017E84] text-white'
                                              : 'bg-white border-slate-300'
                                          }`}
                                        >
                                          {checked && (
                                            <Check className="w-2.5 h-2.5 stroke-[3]" />
                                          )}
                                        </span>
                                        <span>{opt.label}</span>
                                      </button>
                                    );
                                  })}
                                </div>,
                                document.body
                              )}
                          </div>
                        </th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-100">
                      {orderLines.map((line) => {
                        if (line.kind !== 'product') {
                          return (
                            <tr
                              key={line.id}
                              className={line.kind === 'section' ? 'bg-slate-50/90' : ''}
                            >
                              <td className="py-2 text-slate-300">
                                <GripVertical className="w-3.5 h-3.5" />
                              </td>
                              <td colSpan={16} className="py-2 pr-3">
                                <input
                                  type="text"
                                  disabled={!isEditable}
                                  value={line.label}
                                  onChange={(e) =>
                                    setOrderLines((prev) =>
                                      prev.map((x) =>
                                        x.id === line.id ? { ...x, label: e.target.value } : x
                                      )
                                    )
                                  }
                                  className={`w-full bg-transparent focus:outline-none ${
                                    line.kind === 'section'
                                      ? 'font-bold text-slate-900'
                                      : 'italic text-slate-600'
                                  }`}
                                />
                              </td>
                              <td className="py-2 pl-2 text-right">
                                {isEditable && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setOrderLines((prev) =>
                                        prev.filter((x) => x.id !== line.id)
                                      )
                                    }
                                    className="text-slate-400 hover:text-rose-600"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        }

                        const rowBom = line.bomId ? bomMap.get(line.bomId) : undefined;
                        const rowProd = line.productId
                          ? productMap.get(line.productId)
                          : rowBom
                            ? productMap.get(rowBom.productId)
                            : undefined;
                        const rowGross = Math.round(line.qty * line.unitPrice);
                        const rowUntaxed =
                          taxMode === 'incl' && line.taxRate > 0
                            ? Math.round(rowGross / (1 + line.taxRate / 100))
                            : rowGross;
                        const deliveredQty =
                          line.qtyDelivered !== undefined && line.qtyDelivered > 0
                            ? Math.min(line.qty, line.qtyDelivered)
                            : line.id === primaryLine?.id
                              ? Math.min(line.qty, soDeliveredQty)
                              : 0;
                        const invoicedQty =
                          line.qtyInvoiced !== undefined && line.qtyInvoiced > 0
                            ? Math.min(line.qty, line.qtyInvoiced)
                            : line.id === primaryLine?.id
                              ? Math.min(line.qty, soInvoicedQty)
                              : 0;

                        return (
                          <tr key={line.id} className="hover:bg-slate-50/70">
                            <td className="py-2.5 text-slate-300">
                              <GripVertical className="w-3.5 h-3.5" />
                            </td>

                            {cols.product && (
                              <td className="py-2.5 pr-3 font-mono text-slate-700 whitespace-nowrap">
                                {rowProd?.sku || '-'}
                              </td>
                            )}

                            <td className="py-2.5 pr-3 min-w-[220px]">
                              {isEditable ? (
                                isTradingRole ? (
                                  <OdooMany2One<LookupProductItem>
                                    entity="products"
                                    source="sales"
                                    value={line.productId || null}
                                    selectedLabel={
                                      rowProd
                                        ? `[${rowProd.sku}] ${rowProd.name}`
                                        : line.productId
                                          ? line.label
                                          : ''
                                    }
                                    extraParams={SALES_LINE_PRODUCT_PARAMS}
                                    placeholder={t('sales.form.phSelectFinishedGood')}
                                    modalTitle={t('sales.form.phSelectFinishedGood')}
                                    getLabel={(p) => `[${p.sku}] ${p.name}`}
                                    getSublabel={(p) =>
                                      p.uom
                                        ? `${p.uom} · ${formatIDR(p.salePrice || 0)}`
                                        : undefined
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
                                        key: 'price',
                                        label: t('many2one.colDetail'),
                                        align: 'right',
                                        render: (p) => (
                                          <span className="font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-400">
                                            {p.uom} · {formatIDR(p.salePrice || 0)}
                                          </span>
                                        ),
                                      },
                                    ]}
                                    onChange={(nextId, item) =>
                                      updateLineProduct(line.id, nextId || 0, item)
                                    }
                                  />
                                ) : (
                                  <OdooMany2One<LookupBomItem>
                                    entity="boms"
                                    source="sales"
                                    value={line.bomId || null}
                                    selectedLabel={
                                      rowBom
                                        ? `${rowProd?.name || line.label} (${rowBom.code})`
                                        : ''
                                    }
                                    extraParams={SALES_LINE_BOM_PARAMS}
                                    placeholder={
                                      line.productId && !line.bomId
                                        ? t('sales.form.phSelectBomExisting', {
                                            name: rowProd?.name || line.label,
                                          })
                                        : t('sales.form.phSelectBom')
                                    }
                                    modalTitle={t('sales.form.phSelectBom')}
                                    getLabel={(b) => `${b.productName} (${b.code})`}
                                    getSublabel={(b) =>
                                      `${b.version || 'v1.0'} · ${b.uom}`
                                    }
                                    modalColumns={[
                                      {
                                        key: 'code',
                                        label: t('many2one.colCode'),
                                        render: (b) => (
                                          <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
                                            {b.code}
                                          </span>
                                        ),
                                      },
                                      {
                                        key: 'name',
                                        label: t('many2one.colName'),
                                        render: (b) => (
                                          <div>
                                            <div className="font-medium text-slate-900 dark:text-slate-100">
                                              {b.productName}
                                            </div>
                                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                              {b.productSku} · {b.dosageForm}
                                            </div>
                                          </div>
                                        ),
                                      },
                                      {
                                        key: 'detail',
                                        label: t('many2one.colDetail'),
                                        align: 'right',
                                        render: (b) => (
                                          <span className="font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-400">
                                            {b.uom} · {formatIDR(b.salePrice || 0)}
                                          </span>
                                        ),
                                      },
                                    ]}
                                    onChange={(nextId, item) =>
                                      updateLineBom(line.id, nextId || 0, item)
                                    }
                                  />
                                )
                              ) : (
                                <div>
                                  <div className="font-medium text-slate-900">
                                    {rowProd?.name || line.label}
                                  </div>
                                  {rowBom && (
                                    <div className="text-[11px] font-mono text-slate-500">
                                      BoM {rowBom.code}
                                    </div>
                                  )}
                                </div>
                              )}
                            </td>

                            {cols.variant && (
                              <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                                {rowBom ? `${rowBom.dosageForm} · ${line.uom}` : line.uom || '-'}
                              </td>
                            )}

                            {cols.route && (
                              <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                                {isTradingRole
                                  ? t('sales.form.routeMaklonShi')
                                  : t('sales.form.routeManufacture')}
                              </td>
                            )}

                            <td className="py-2.5 px-3 text-right">
                              {isEditable ? (
                                <input
                                  type="number"
                                  min={1}
                                  value={line.qty}
                                  onChange={(e) =>
                                    setOrderLines((prev) =>
                                      prev.map((x) =>
                                        x.id === line.id
                                          ? { ...x, qty: Math.max(1, Number(e.target.value)) }
                                          : x
                                      )
                                    )
                                  }
                                  className="w-20 text-right py-0.5 px-1.5 border border-transparent hover:border-slate-300 focus:border-[#2E7D32] focus:outline-none rounded font-mono tabular-nums"
                                />
                              ) : (
                                <span className="font-mono tabular-nums">
                                  {formatLineQtyDecimal(line.qty)}
                                </span>
                              )}
                            </td>

                            {cols.delivered && (
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                                {formatLineQtyDecimal(deliveredQty)}
                              </td>
                            )}

                            {cols.invoiced && (
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                                {formatLineQtyDecimal(invoicedQty)}
                              </td>
                            )}

                            {cols.leadTime && (
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                                {data.appSettings?.defaultLeadDays ?? 14},00
                              </td>
                            )}

                            {cols.unit && (
                              <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                                {line.uom}
                              </td>
                            )}

                            <td className="py-2.5 px-3 text-right">
                              {isEditable ? (
                                <input
                                  type="number"
                                  min={0}
                                  value={line.unitPrice}
                                  onChange={(e) =>
                                    setOrderLines((prev) =>
                                      prev.map((x) =>
                                        x.id === line.id
                                          ? {
                                              ...x,
                                              unitPrice: Math.max(0, Number(e.target.value)),
                                            }
                                          : x
                                      )
                                    )
                                  }
                                  className="w-28 text-right py-0.5 px-1.5 border border-transparent hover:border-slate-300 focus:border-[#2E7D32] focus:outline-none rounded font-mono tabular-nums"
                                />
                              ) : (
                                <span className="font-mono tabular-nums">
                                  {formatIDR(line.unitPrice)}
                                </span>
                              )}
                            </td>

                            {cols.unitCost && (
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                                {formatIDR(rowProd?.unitCost || 0)}
                              </td>
                            )}

                            {cols.tax && (
                              <td className="py-2.5 px-3">
                                {isEditable ? (
                                  <select
                                    value={line.taxRate}
                                    onChange={(e) =>
                                      setOrderLines((prev) =>
                                        prev.map((x) =>
                                          x.id === line.id
                                            ? { ...x, taxRate: Number(e.target.value) }
                                            : x
                                        )
                                      )
                                    }
                                    className="px-2 py-0.5 text-[11px] bg-slate-100 border border-slate-200 rounded text-slate-700 focus:outline-none focus:border-[#017E84]"
                                  >
                                    <option value={0}>-</option>
                                    <option value={11}>{t('sales.form.taxPpn11')}</option>
                                    <option value={12}>{t('sales.form.taxNonLux12')}</option>
                                  </select>
                                ) : (
                                  <span className="text-[11px] text-slate-600">
                                    {line.taxRate > 0 ? `${line.taxRate}%` : '-'}
                                  </span>
                                )}
                              </td>
                            )}

                            {cols.margin && (
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-700">
                                {formatIDR(marginValue)}
                              </td>
                            )}

                            {cols.marginPct && (
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-700">
                                {marginPct}%
                              </td>
                            )}

                            {cols.subtotalExcl && (
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                                {formatIDR(rowUntaxed)}
                              </td>
                            )}

                            {cols.subtotalIncl && (
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                                {formatIDR(
                                  Math.round(rowUntaxed + (rowUntaxed * line.taxRate) / 100)
                                )}
                              </td>
                            )}

                            <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                              {formatIDR(rowUntaxed)}
                            </td>

                            <td className="py-2.5 pl-2 text-right">
                              {isEditable && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setOrderLines((prev) =>
                                      prev.filter((x) => x.id !== line.id)
                                    )
                                  }
                                  className="text-slate-400 hover:text-rose-600"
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

                {/* Action links row matching Screenshots 3 & 4 */}
                {isEditable && (
                  <div className="py-2.5 pl-6 border-b border-slate-200 flex flex-wrap items-center gap-4 text-xs text-[#017E84] font-medium">
                    <button
                      type="button"
                      onClick={() => addProductLine(0)}
                      className="hover:underline"
                    >
                      {t('sales.form.addLine')}
                    </button>
                    <button
                      type="button"
                      onClick={() => addTextRow('section')}
                      className="hover:underline"
                    >
                      {t('sales.form.addSection')}
                    </button>
                    <button
                      type="button"
                      onClick={() => addTextRow('note')}
                      className="hover:underline"
                    >
                      {t('sales.form.addNote')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCatalogOpen((c) => !c)}
                      className="hover:underline inline-flex items-center gap-1 ml-2"
                    >
                      <BookOpen className="w-3.5 h-3.5" /> {t('sales.form.catalog')}
                    </button>
                  </div>
                )}

                {/* Empty visual spacing rows like Odoo screenshot 4 when orderLines is empty */}
                {orderLines.length === 0 && (
                  <div className="divide-y divide-slate-100">
                    <div className="h-8" />
                    <div className="h-8" />
                  </div>
                )}

                {/* Quick Catalog Picker */}
                {catalogOpen && isEditable && (
                  <div className="mt-3 p-3 bg-slate-50 border border-slate-200 rounded">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-semibold text-slate-800">
                        {isTradingRole
                          ? t('sales.form.catalogTitleTrading')
                          : t('sales.form.catalogTitleMaklon')}
                      </span>
                      <button
                        type="button"
                        onClick={() => setCatalogOpen(false)}
                        className="text-slate-400 hover:text-slate-700"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {isTradingRole ? (
                      sellableProducts.length === 0 ? (
                        <div className="text-xs text-slate-500 py-2">
                          {t('sales.form.catalogEmptyTrading')}
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          {sellableProducts.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => {
                                addProductLine(0, p.id);
                                setCatalogOpen(false);
                              }}
                              className="p-2.5 text-left rounded border border-slate-200 bg-white hover:border-[#2E7D32] text-xs transition-colors"
                            >
                              <div className="font-semibold text-slate-900">{p.name}</div>
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                {p.sku} · {p.uom} · {formatIDR(p.salePrice || 0)}
                              </div>
                            </button>
                          ))}
                        </div>
                      )
                    ) : sellableBoms.length === 0 ? (
                      <div className="text-xs text-slate-500 py-2">
                        {t('sales.form.catalogEmptyMaklon')}
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {sellableBoms.map((b) => {
                          const prod = productMap.get(b.productId);
                          return (
                            <button
                              key={b.id}
                              type="button"
                              onClick={() => {
                                addProductLine(b.id);
                                setCatalogOpen(false);
                              }}
                              className="p-2.5 text-left rounded border border-slate-200 bg-white hover:border-[#2E7D32] text-xs transition-colors"
                            >
                              <div className="font-semibold text-slate-900">{prod?.name}</div>
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                {b.code} · {b.dosageForm} · {formatIDR(prod?.salePrice || 0)}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* Terms + Totals Summary Footer */}
                <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                  <div>
                    <textarea
                      rows={3}
                      disabled={!isEditable}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder={t('sales.form.phTerms')}
                      className="w-full text-xs text-slate-700 placeholder:text-slate-400 border-b border-slate-200 focus:border-[#2E7D32] focus:outline-none py-1.5 resize-none bg-transparent disabled:opacity-80"
                    />
                  </div>

                  <div className="flex justify-end">
                    <div className="w-72 space-y-1.5 text-xs">
                      <div className="flex justify-between text-slate-700">
                        <span>{t('sales.form.labelUntaxed')}</span>
                        <span className="font-mono tabular-nums font-medium">
                          {formatIDR(untaxedAmount)}
                        </span>
                      </div>
                      {taxAmount > 0 && (
                        <div className="flex justify-between text-slate-700">
                          <span>{t('sales.form.labelTaxAmount')}</span>
                          <span className="font-mono tabular-nums font-medium">
                            {formatIDR(taxAmount)}
                          </span>
                        </div>
                      )}
                      <div className="flex justify-between pt-2 border-t border-slate-200 text-sm font-bold text-slate-900">
                        <span>{t('sales.form.labelTotal')}</span>
                        <span className="font-mono tabular-nums">
                          {formatIDR(grandTotal)}
                        </span>
                      </div>
                      {orderLines.length > 0 && (
                        <div className="flex justify-between text-slate-500 pt-1">
                          <span>{t('sales.form.labelMarginPct', { pct: marginPct })}</span>
                          <span className="font-mono tabular-nums">
                            {formatIDR(marginValue)}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: INFO LAINNYA (matching image_fb126932.png) */}
            {activeTab === 'other_info' && (
              <div className="pt-6 grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-8 text-xs">
                {/* Left Column */}
                <div className="space-y-8">
                  <section>
                    <h3 className="text-[11px] font-bold tracking-wider uppercase text-slate-800 border-b border-slate-200 pb-1.5 mb-3">
                      {t('sales.form.secConfirmation')}
                    </h3>
                    <div className="space-y-3">
                      <div className="grid grid-cols-3 items-center gap-2">
                        <span className="font-semibold text-slate-800 inline-flex items-center gap-1">
                          {t('sales.form.labelOnlineSig')}
                          <HelpCircle className="w-3 h-3 text-[#017E84]" />
                        </span>
                        <div className="col-span-2">
                          <button
                            type="button"
                            onClick={() => setOnlineSignature((v) => !v)}
                            aria-pressed={onlineSignature}
                            className={`w-10 h-5 rounded-full transition-colors p-0.5 flex items-center ${
                              onlineSignature
                                ? 'bg-emerald-600 justify-end'
                                : 'bg-slate-300 justify-start'
                            }`}
                          >
                            <span className="w-4 h-4 bg-white rounded-full shadow-xs" />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 items-center gap-2">
                        <span className="font-semibold text-slate-800 inline-flex items-center gap-1">
                          {t('sales.form.labelDownPayment')}
                          <HelpCircle className="w-3 h-3 text-[#017E84]" />
                        </span>
                        <div className="col-span-2 flex items-center gap-2">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            disabled={!isEditable}
                            value={dpPercent}
                            onChange={(e) =>
                              setDpPercent(
                                Math.min(100, Math.max(0, Number(e.target.value)))
                              )
                            }
                            className="w-16 py-0.5 px-1.5 border-b border-slate-300 focus:border-[#2E7D32] focus:outline-none font-mono tabular-nums text-right bg-transparent"
                          />
                          <span className="text-slate-600">%</span>
                          <span className="font-mono tabular-nums text-slate-500 ml-1">
                            {formatIDR(dpNominal)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </section>

                  <section>
                    <h3 className="text-[11px] font-bold tracking-wider uppercase text-slate-800 border-b border-slate-200 pb-1.5 mb-3">
                      {t('sales.form.secInvoicing')}
                    </h3>
                    <div className="space-y-3">
                      <div className="grid grid-cols-3 items-center gap-2">
                        <span className="font-semibold text-slate-800 inline-flex items-center gap-1">
                          {t('sales.form.labelFiscalPos')}
                          <HelpCircle className="w-3 h-3 text-[#017E84]" />
                        </span>
                        <div className="col-span-2">
                          <select
                            value={fiscalPosition}
                            onChange={(e) => setFiscalPosition(e.target.value)}
                            className="w-full py-1 border-b border-transparent hover:border-slate-300 focus:border-[#2E7D32] focus:outline-none bg-transparent text-slate-800"
                          >
                            <option value="">-</option>
                            <option value="Reguler PKP (PPN 11%)">
                              {t('sales.form.fpRegularPkp')}
                            </option>
                            <option value="Bebas Pajak / Ekspor">
                              {t('sales.form.fpExportTaxFree')}
                            </option>
                            <option value="Non-PKP">{t('sales.form.fpNonPkp')}</option>
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 items-center gap-2">
                        <span className="font-semibold text-slate-800">
                          {t('sales.form.labelPaymentMethod')}
                        </span>
                        <div className="col-span-2">
                          <select
                            value={paymentMethod}
                            onChange={(e) => setPaymentMethod(e.target.value)}
                            className="w-full py-1 border-b border-transparent hover:border-slate-300 focus:border-[#2E7D32] focus:outline-none bg-transparent text-slate-800"
                          >
                            <option value="">-</option>
                            <option value="Transfer Bank / VA">
                              {t('sales.form.pmBankTransfer')}
                            </option>
                            <option value="Giro Perusahaan">{t('sales.form.pmGiro')}</option>
                            <option value="Tunai">{t('sales.form.pmCash')}</option>
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 items-center gap-2">
                        <span className="font-semibold text-slate-800 inline-flex items-center gap-1">
                          {t('sales.form.labelProject')}
                          <HelpCircle className="w-3 h-3 text-[#017E84]" />
                        </span>
                        <div className="col-span-2">
                          <input
                            type="text"
                            value={projectName}
                            onChange={(e) => setProjectName(e.target.value)}
                            className="w-full py-1 border-b border-transparent hover:border-slate-300 focus:border-[#2E7D32] focus:outline-none bg-transparent text-slate-800"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-3 items-center gap-2">
                        <span className="font-semibold text-slate-800 inline-flex items-center gap-1">
                          {t('sales.form.labelJournal')}
                          <HelpCircle className="w-3 h-3 text-[#017E84]" />
                        </span>
                        <div className="col-span-2">
                          <input
                            type="text"
                            value={journalName}
                            onChange={(e) => setJournalName(e.target.value)}
                            className="w-full py-1 border-b border-transparent hover:border-slate-300 focus:border-[#2E7D32] focus:outline-none bg-transparent text-slate-800"
                          />
                        </div>
                      </div>
                    </div>
                  </section>

                  <section>
                    <h3 className="text-[11px] font-bold tracking-wider uppercase text-slate-800 border-b border-slate-200 pb-1.5 mb-3">
                      {t('sales.form.secTracking')}
                    </h3>
                    <div className="space-y-3">
                      <div className="grid grid-cols-3 items-center gap-2">
                        <span className="font-semibold text-slate-800 inline-flex items-center gap-1">
                          {t('sales.form.labelSourceDoc')}
                          <HelpCircle className="w-3 h-3 text-[#017E84]" />
                        </span>
                        <div className="col-span-2">
                          <input
                            type="text"
                            value={sourceDoc}
                            onChange={(e) => setSourceDoc(e.target.value)}
                            className="w-full py-1 border-b border-transparent hover:border-slate-300 focus:border-[#2E7D32] focus:outline-none bg-transparent text-slate-800"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-3 items-center gap-2">
                        <span className="font-semibold text-slate-800 inline-flex items-center gap-1">
                          {t('sales.form.labelCampaign')}
                          <HelpCircle className="w-3 h-3 text-[#017E84]" />
                        </span>
                        <div className="col-span-2">
                          <input
                            type="text"
                            value={campaign}
                            onChange={(e) => setCampaign(e.target.value)}
                            className="w-full py-1 border-b border-transparent hover:border-slate-300 focus:border-[#2E7D32] focus:outline-none bg-transparent text-slate-800"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-3 items-center gap-2">
                        <span className="font-semibold text-slate-600 inline-flex items-center gap-1">
                          {t('sales.form.labelMedia')}
                          <HelpCircle className="w-3 h-3 text-[#017E84]" />
                        </span>
                        <div className="col-span-2">
                          <input
                            type="text"
                            value={media}
                            onChange={(e) => setMedia(e.target.value)}
                            className="w-full py-1 border-b border-transparent hover:border-slate-300 focus:border-[#2E7D32] focus:outline-none bg-transparent text-slate-800"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-3 items-center gap-2">
                        <span className="font-semibold text-slate-800 inline-flex items-center gap-1">
                          {t('sales.form.labelUtmSource')}
                          <HelpCircle className="w-3 h-3 text-[#017E84]" />
                        </span>
                        <div className="col-span-2">
                          <input
                            type="text"
                            value={utmSource}
                            onChange={(e) => setUtmSource(e.target.value)}
                            className="w-full py-1 border-b border-transparent hover:border-slate-300 focus:border-[#2E7D32] focus:outline-none bg-transparent text-slate-800"
                          />
                        </div>
                      </div>
                    </div>
                  </section>
                </div>

                {/* Right Column */}
                <div className="space-y-8">
                  <section>
                    <h3 className="text-[11px] font-bold tracking-wider uppercase text-slate-800 border-b border-slate-200 pb-1.5 mb-3">
                      {t('sales.form.secSales')}
                    </h3>
                    <div className="space-y-3">
                      <div className="grid grid-cols-3 items-center gap-2">
                        <span className="font-semibold text-slate-800">
                          {t('sales.form.labelSalesperson')}
                        </span>
                        <div className="col-span-2">
                          <input
                            type="text"
                            value={salesperson}
                            onChange={(e) => setSalesperson(e.target.value)}
                            placeholder={authorName}
                            className="w-full py-1 border-b border-transparent hover:border-slate-300 focus:border-[#2E7D32] focus:outline-none bg-transparent text-slate-800 placeholder:text-slate-300"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-3 items-center gap-2">
                        <span className="font-semibold text-slate-800">
                          {t('sales.form.labelSalesTeam')}
                        </span>
                        <div className="col-span-2">
                          <select
                            value={salesTeam}
                            onChange={(e) => setSalesTeam(e.target.value)}
                            className="w-full py-1 border-b border-transparent hover:border-slate-300 focus:border-[#2E7D32] focus:outline-none bg-transparent text-slate-800"
                          >
                            <option value="Penjualan">
                              {t('sales.form.defaultSalesTeam')}
                            </option>
                            <option value="Penjualan Maklon B2B">
                              {t('sales.form.teamMaklonB2b')}
                            </option>
                            <option value="Penjualan OEM Herbal">
                              {t('sales.form.teamOemHerbal')}
                            </option>
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 items-center gap-2">
                        <span className="font-semibold text-slate-800">
                          {t('sales.form.labelTemplate')}
                        </span>
                        <div className="col-span-2">
                          <OdooMany2One<LookupBomItem>
                            entity="boms"
                            source="sales"
                            value={templateBomId > 0 ? templateBomId : null}
                            selectedLabel={(() => {
                              const found = data.boms.find((b) => b.id === templateBomId);
                              return found ? `${found.code} — ${found.dosageForm}` : undefined;
                            })()}
                            disabled={!isEditable}
                            allowClear={isEditable}
                            placeholder="-"
                            getLabel={(b) => `${b.code} — ${b.dosageForm}`}
                            getSublabel={(b) => b.productName || undefined}
                            onChange={(id) => {
                              const nextId = id ?? 0;
                              setTemplateBomId(nextId);
                              if (nextId > 0 && orderLines.length === 0) {
                                addProductLine(nextId);
                              }
                            }}
                            inputClassName="w-full py-1 border-b border-transparent hover:border-slate-300 focus:border-[#2E7D32] focus:outline-none bg-transparent text-slate-800"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-3 items-center gap-2">
                        <span className="font-semibold text-slate-800">
                          {t('sales.form.labelClientRef')}
                        </span>
                        <div className="col-span-2">
                          <input
                            type="text"
                            value={clientRef}
                            onChange={(e) => setClientRef(e.target.value)}
                            className="w-full py-1 border-b border-transparent hover:border-slate-300 focus:border-[#2E7D32] focus:outline-none bg-transparent text-slate-800"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-3 items-center gap-2">
                        <span className="font-semibold text-slate-800">
                          {t('sales.form.labelTags')}
                        </span>
                        <div className="col-span-2">
                          <input
                            type="text"
                            value={tagsText}
                            onChange={(e) => setTagsText(e.target.value)}
                            className="w-full py-1 border-b border-transparent hover:border-slate-300 focus:border-[#2E7D32] focus:outline-none bg-transparent text-slate-800"
                          />
                        </div>
                      </div>
                    </div>
                  </section>

                  <section>
                    <h3 className="text-[11px] font-bold tracking-wider uppercase text-slate-800 border-b border-slate-200 pb-1.5 mb-3">
                      {t('sales.form.secShipping')}
                    </h3>
                    <div className="space-y-3">
                      <div className="grid grid-cols-3 items-center gap-2">
                        <span className="font-semibold text-slate-800 inline-flex items-center gap-1">
                          {t('sales.form.labelIncoterm')}
                          <HelpCircle className="w-3 h-3 text-[#017E84]" />
                        </span>
                        <div className="col-span-2">
                          <select
                            value={incoterm}
                            onChange={(e) => setIncoterm(e.target.value)}
                            className="w-full py-1 border-b border-transparent hover:border-slate-300 focus:border-[#2E7D32] focus:outline-none bg-transparent text-slate-800"
                          >
                            <option value="">-</option>
                            <option value="EXW">{t('sales.form.incotermExw')}</option>
                            <option value="DDP">{t('sales.form.incotermDdp')}</option>
                            <option value="FOB">FOB</option>
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 items-center gap-2">
                        <span className="font-semibold text-slate-800">
                          {t('sales.form.labelIncotermLoc')}
                        </span>
                        <div className="col-span-2">
                          <input
                            type="text"
                            value={incotermLoc}
                            onChange={(e) => setIncotermLoc(e.target.value)}
                            className="w-full py-1 border-b border-transparent hover:border-slate-300 focus:border-[#2E7D32] focus:outline-none bg-transparent text-slate-800"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-3 items-center gap-2">
                        <span className="font-semibold text-slate-800">
                          {t('sales.form.labelWarehouse')}
                        </span>
                        <div className="col-span-2 text-slate-700">
                          {data.user.companyName}
                        </div>
                      </div>

                      <div className="grid grid-cols-3 items-center gap-2">
                        <span className="font-semibold text-slate-800 inline-flex items-center gap-1">
                          {t('sales.form.labelShippingPolicy')}
                          <HelpCircle className="w-3 h-3 text-[#017E84]" />
                        </span>
                        <div className="col-span-2">
                          <select
                            value={shippingPolicy}
                            onChange={(e) => setShippingPolicy(e.target.value)}
                            className="w-full py-1 border-b border-slate-200 focus:border-[#2E7D32] focus:outline-none bg-transparent text-slate-800"
                          >
                            <option value="Secepatnya, dengan pesanan yang tertunda">
                              {t('sales.form.shipAsapBackorder')}
                            </option>
                            <option value="Ketika semua produk siap">
                              {t('sales.form.shipAllReady')}
                            </option>
                          </select>
                        </div>
                      </div>
                    </div>
                  </section>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Side Odoo Chatter Panel (matching Screenshots 3, 4, 5) */}
        <div className="bg-white/95 border border-slate-200 rounded p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs flex-wrap">
              <button
                type="button"
                onClick={() =>
                  setChatterMode((m) => (m === 'message' ? 'closed' : 'message'))
                }
                className="px-3 py-1.5 text-white font-semibold rounded transition-colors"
                style={{ backgroundColor: accentColor }}
              >
                {t('sales.form.chatterSendMessage')}
              </button>
              <button
                type="button"
                onClick={() => setChatterMode((m) => (m === 'note' ? 'closed' : 'note'))}
                className="px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-medium rounded transition-colors"
              >
                {t('sales.form.chatterLogNote')}
              </button>
              <button
                type="button"
                onClick={() => setChatterMode('note')}
                className="px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 font-medium rounded transition-colors inline-flex items-center gap-1"
              >
                <Calendar className="w-3.5 h-3.5 text-slate-500" />
                {t('sales.form.chatterActivities')}
              </button>
            </div>

            <div className="flex items-center gap-2 text-slate-500 shrink-0">
              <button
                type="button"
                onClick={() => setChatterSearchOpen((o) => !o)}
                title={t('sales.form.chatterSearchTitle')}
                className="hover:text-slate-900"
              >
                <Search className="w-3.5 h-3.5" />
              </button>
              <Paperclip className="w-3.5 h-3.5" />
              <span className="inline-flex items-center gap-1 text-xs">
                <Users className="w-3.5 h-3.5" />
                {isNew ? 0 : 1}
              </span>
            </div>
          </div>

          {chatterSearchOpen && (
            <input
              type="text"
              value={chatterSearch}
              onChange={(e) => setChatterSearch(e.target.value)}
              placeholder={t('sales.form.chatterSearchPh')}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded focus:outline-none focus:border-[#2E7D32]"
            />
          )}

          {chatterMode !== 'closed' && (
            <div
              className={`p-3 rounded border text-xs space-y-2 ${
                chatterMode === 'note'
                  ? 'bg-amber-50/70 border-amber-200'
                  : 'bg-white border-slate-300'
              }`}
            >
              <div className="flex items-center gap-1.5 font-semibold text-slate-700">
                {chatterMode === 'note' ? (
                  <>
                    <FileText className="w-3.5 h-3.5 text-amber-700" />{' '}
                    {t('sales.form.chatterInternalNote')}
                  </>
                ) : (
                  <>
                    <MessageSquare className="w-3.5 h-3.5 text-[#2E7D32]" />{' '}
                    {t('sales.form.chatterSendMsgTo', {
                      name: activeClient?.name || t('sales.form.labelCustomer'),
                    })}
                  </>
                )}
              </div>
              <textarea
                rows={2}
                value={chatterInput}
                onChange={(e) => setChatterInput(e.target.value)}
                placeholder={
                  chatterMode === 'note'
                    ? t('sales.form.chatterNotePh')
                    : t('sales.form.chatterMsgPh')
                }
                className="w-full p-2 bg-white border border-slate-300 rounded focus:outline-none focus:border-[#2E7D32]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setChatterMode('closed')}
                  className="px-3 py-1 text-slate-600 hover:text-slate-900"
                >
                  {t('common.close')}
                </button>
                <button
                  type="button"
                  onClick={submitChatter}
                  className="px-3 py-1 text-white font-semibold rounded inline-flex items-center gap-1"
                  style={{ backgroundColor: accentColor }}
                >
                  <Send className="w-3 h-3" /> {t('sales.form.btnSend')}
                </button>
              </div>
            </div>
          )}

          <div>
            <div className="flex items-center gap-3 my-2">
              <div className="flex-1 h-px bg-slate-200" />
              <span className="text-[11px] font-medium text-slate-400">
                {t('sales.form.chatterToday')}
              </span>
              <div className="flex-1 h-px bg-slate-200" />
            </div>

            <div className="space-y-3 mt-3">
              {visibleChatter.map((entry) => (
                <div key={entry.id} className="flex items-start gap-2.5 text-xs">
                  <div className="w-7 h-7 rounded bg-[#7A591C] text-white font-bold flex items-center justify-center text-xs shrink-0">
                    {userInitial}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900 uppercase text-[11px]">
                        {entry.author}
                      </span>
                      <span className="text-[11px] text-slate-400 font-mono">
                        {entry.time}
                      </span>
                    </div>
                    <p
                      className={`mt-0.5 text-slate-700 ${
                        entry.kind === 'note'
                          ? 'bg-amber-50 px-2 py-1 rounded border border-amber-100'
                          : ''
                      }`}
                    >
                      {entry.body}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Step 4: Modal Perencanaan MO Multi-Line & Split Batch dari SO SHI */}
      {moPlannerOpen && selectedSo && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => setMoPlannerOpen(false)}
        >
          <div
            className="bg-white rounded-md shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[90vh] flex flex-col text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Factory className="w-4 h-4 text-[#2E7D32]" />
                  {t('sales.form.moTitle', { doc: selectedSo.orderNumber })}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {t('sales.form.moSubtitle')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMoPlannerOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {moPlannerError && (
                <div className="p-2.5 rounded bg-rose-50 border border-rose-200 text-rose-800 text-[11px]">
                  {moPlannerError}
                </div>
              )}

              {linkedMos.length > 0 && (
                <div className="p-3 rounded bg-slate-50 border border-slate-200">
                  <div className="text-[11px] font-semibold text-slate-700 mb-1.5">
                    {t('sales.form.moPrevScheduled', { n: linkedMos.length })}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {linkedMos.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setMoPlannerOpen(false);
                          onJumpToMo(m.id);
                        }}
                        className="px-2 py-1 rounded bg-white border border-slate-300 hover:border-[#2E7D32] font-mono text-[11px] text-slate-800"
                      >
                        {m.moNumber} ({formatQty(m.qtyToProduce)}) · {m.stage}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {moPlanLines.map((line, lIdx) => {
                const productBoms = data.boms.filter((b) => b.productId === line.productId);
                const plannedSum = line.batches.reduce((s, b) => s + Number(b.qtyToProduce || 0), 0);
                return (
                  <div
                    key={`${line.salesOrderLineId || 'hdr'}-${lIdx}`}
                    className="border border-slate-200 rounded p-4 space-y-3 bg-white"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="font-semibold text-slate-900 text-sm">{line.productName}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {t('sales.form.moOrderLabel')} {formatQty(line.orderedQty)} {line.uom} ·{' '}
                          {t('sales.form.moScheduledLabel')} {formatQty(line.scheduledAlready)} ·{' '}
                          {t('sales.form.moRemainingLabel')}{' '}
                          <span className="font-semibold text-[#2E7D32]">
                            {formatQty(line.remainingQty)} {line.uom}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <label className="text-[11px] font-medium text-slate-600">
                          {t('sales.form.moActiveBomLabel')}
                        </label>
                        <div className="min-w-[220px]">
                          <OdooMany2One<LookupBomItem>
                            entity="boms"
                            source="sales"
                            value={line.bomId || null}
                            selectedLabel={(() => {
                              const found = productBoms.find((b) => b.id === line.bomId);
                              if (!found) return undefined;
                              return `${found.code} (${found.version || 'v1.0'}) ${
                                found.isActive !== false
                                  ? t('sales.form.moBomActiveBadge')
                                  : `(${found.versionStatus || t('sales.form.moBomArchiveFallback')})`
                              }`;
                            })()}
                            extraParams={{ productId: line.productId }}
                            allowClear
                            placeholder={t('sales.form.moSelectBom')}
                            getLabel={(b) =>
                              `${b.code} (${b.version || 'v1.0'}) ${
                                b.isActive !== false
                                  ? t('sales.form.moBomActiveBadge')
                                  : `(${b.versionStatus || t('sales.form.moBomArchiveFallback')})`
                              }`
                            }
                            getSublabel={(b) => b.dosageForm || undefined}
                            onChange={(id) => {
                              const val = id ?? null;
                              setMoPlanLines((prev) =>
                                prev.map((row, idx) =>
                                  idx === lIdx ? { ...row, bomId: val } : row
                                )
                              );
                            }}
                            inputClassName="px-2.5 py-1.5 border border-slate-300 rounded text-xs bg-white"
                          />
                        </div>
                      </div>
                    </div>

                    {line.remainingQty <= 0 ? (
                      <div className="text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-3 py-2">
                        {t('sales.form.moAllScheduled')}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="grid grid-cols-[120px_140px_150px_1fr_70px] gap-2 text-[11px] font-semibold text-slate-600 px-1">
                          <div>{t('sales.form.moColQtyBatch')}</div>
                          <div>{t('sales.form.moColTargetDate')}</div>
                          <div>{t('sales.form.moColLotOpt')}</div>
                          <div>{t('sales.form.moColBatchNote')}</div>
                          <div className="text-right">{t('sales.form.moColAction')}</div>
                        </div>
                        {line.batches.map((batch, bIdx) => (
                          <div
                            key={batch.key}
                            className="grid grid-cols-[120px_140px_150px_1fr_70px] gap-2 items-center"
                          >
                            <input
                              type="number"
                              min={0}
                              step="any"
                              value={batch.qtyToProduce}
                              onChange={(e) => {
                                const v = Number(e.target.value);
                                setMoPlanLines((prev) =>
                                  prev.map((row, idx) =>
                                    idx === lIdx
                                      ? {
                                          ...row,
                                          batches: row.batches.map((b, bi) =>
                                            bi === bIdx ? { ...b, qtyToProduce: v } : b
                                          ),
                                        }
                                      : row
                                  )
                                );
                              }}
                              className="px-2 py-1.5 border border-slate-300 rounded font-mono text-right"
                            />
                            <input
                              type="date"
                              value={batch.scheduledDate}
                              onChange={(e) => {
                                const v = e.target.value;
                                setMoPlanLines((prev) =>
                                  prev.map((row, idx) =>
                                    idx === lIdx
                                      ? {
                                          ...row,
                                          batches: row.batches.map((b, bi) =>
                                            bi === bIdx ? { ...b, scheduledDate: v } : b
                                          ),
                                        }
                                      : row
                                  )
                                );
                              }}
                              className="px-2 py-1.5 border border-slate-300 rounded font-mono"
                            />
                            <input
                              type="text"
                              placeholder={t('sales.form.moPhAuto')}
                              value={batch.batchLotNumber}
                              onChange={(e) => {
                                const v = e.target.value;
                                setMoPlanLines((prev) =>
                                  prev.map((row, idx) =>
                                    idx === lIdx
                                      ? {
                                          ...row,
                                          batches: row.batches.map((b, bi) =>
                                            bi === bIdx ? { ...b, batchLotNumber: v } : b
                                          ),
                                        }
                                      : row
                                  )
                                );
                              }}
                              className="px-2 py-1.5 border border-slate-300 rounded font-mono"
                            />
                            <input
                              type="text"
                              placeholder={t('sales.form.moPhBatchNote')}
                              value={batch.notes}
                              onChange={(e) => {
                                const v = e.target.value;
                                setMoPlanLines((prev) =>
                                  prev.map((row, idx) =>
                                    idx === lIdx
                                      ? {
                                          ...row,
                                          batches: row.batches.map((b, bi) =>
                                            bi === bIdx ? { ...b, notes: v } : b
                                          ),
                                        }
                                      : row
                                  )
                                );
                              }}
                              className="px-2 py-1.5 border border-slate-300 rounded"
                            />
                            <div className="text-right">
                              {line.batches.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setMoPlanLines((prev) =>
                                      prev.map((row, idx) =>
                                        idx === lIdx
                                          ? {
                                              ...row,
                                              batches: row.batches.filter((_, bi) => bi !== bIdx),
                                            }
                                          : row
                                      )
                                    )
                                  }
                                  className="px-2 py-1 text-rose-600 hover:bg-rose-50 rounded text-[11px]"
                                >
                                  {t('common.delete')}
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                        <div className="flex items-center justify-between pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              const rem = Math.max(0, Number((line.remainingQty - plannedSum).toFixed(2)));
                              setMoPlanLines((prev) =>
                                prev.map((row, idx) =>
                                  idx === lIdx
                                    ? {
                                        ...row,
                                        batches: [
                                          ...row.batches,
                                          {
                                            key: `b-${lIdx}-${Date.now()}`,
                                            qtyToProduce: rem > 0 ? rem : Math.round(line.remainingQty / 2),
                                            scheduledDate: selectedSo.commitmentDate || addDaysIso(3),
                                            batchLotNumber: '',
                                            notes: '',
                                          },
                                        ],
                                      }
                                    : row
                                )
                              );
                            }}
                            className="text-[#017E84] hover:underline font-medium text-[11px]"
                          >
                            {t('sales.form.moAddSplitBatch')}
                          </button>
                          <div
                            className={`text-[11px] font-mono ${
                              plannedSum > line.remainingQty + 0.001 ? 'text-rose-600 font-semibold' : 'text-slate-600'
                            }`}
                          >
                            {t('sales.form.moTotalPlanned', {
                              planned: formatQty(plannedSum),
                              rem: formatQty(line.remainingQty),
                              uom: line.uom,
                            })}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 flex items-center justify-end gap-2 bg-slate-50 rounded-b-md">
              <button
                type="button"
                onClick={() => setMoPlannerOpen(false)}
                className="px-3.5 py-1.5 border border-slate-300 rounded text-slate-700 hover:bg-white"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                disabled={busyId === `create-mo-so-${selectedSo.id}`}
                onClick={async () => {
                  if (!onCreateMoFromSo) return;
                  for (const line of moPlanLines) {
                    const activeBatches = line.batches.filter((b) => Number(b.qtyToProduce) > 0);
                    if (activeBatches.length > 0 && !line.bomId) {
                      setMoPlannerError(
                        t('sales.form.valMoBomMissing', { name: line.productName })
                      );
                      return;
                    }
                    const sum = activeBatches.reduce((s, b) => s + Number(b.qtyToProduce), 0);
                    if (sum > line.remainingQty + 0.001) {
                      setMoPlannerError(
                        t('sales.form.valMoExceedsRemaining', {
                          sum,
                          rem: line.remainingQty,
                          name: line.productName,
                        })
                      );
                      return;
                    }
                  }
                  const plans = moPlanLines
                    .map((line) => ({
                      salesOrderLineId: line.salesOrderLineId,
                      productId: line.productId,
                      bomId: line.bomId,
                      batches: line.batches
                        .filter((b) => Number(b.qtyToProduce) > 0)
                        .map((b) => ({
                          qtyToProduce: Number(b.qtyToProduce),
                          scheduledDate: b.scheduledDate,
                          batchLotNumber: b.batchLotNumber.trim() || undefined,
                          notes: b.notes.trim() || undefined,
                        })),
                    }))
                    .filter((p) => p.batches.length > 0);
                  if (plans.length === 0) {
                    setMoPlannerError(t('sales.form.valMoMinBatch'));
                    return;
                  }
                  const createdMoId = await onCreateMoFromSo(selectedSo.id, { plans });
                  if (createdMoId) {
                    setMoPlannerOpen(false);
                  }
                }}
                className="px-4 py-1.5 text-white font-semibold rounded inline-flex items-center gap-1.5 disabled:opacity-60"
                style={{ backgroundColor: '#2E7D32' }}
              >
                {busyId === `create-mo-so-${selectedSo.id}` && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                )}
                <span>{t('sales.form.moSubmitBtn')}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
