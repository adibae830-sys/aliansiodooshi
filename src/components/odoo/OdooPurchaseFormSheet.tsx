import { useEffect, useState } from 'react';
import {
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
} from 'lucide-react';
import { ErpWorkspace, PurchaseOrder } from '../../types/erp';
import { formatIDR, formatQty, PO_STATE_LABEL } from '../../lib/format';
import { OdooAppKey } from './OdooAppSwitcher';
import { DocumentPdfActionGroup } from './DocumentPdfActionGroup';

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
  onJumpToApp: (app: OdooAppKey) => void;
}

const PO_STEPS = [
  { key: 'rfq', label: 'PPw' },
  { key: 'sent', label: 'PPw Dikirim' },
  { key: 'ordered', label: 'Order Pembelian' },
  { key: 'received', label: 'Diterima' },
];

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
  onJumpToApp,
}: OdooPurchaseFormSheetProps) {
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
  >((selectedPo?.poScope as 'trading_procurement' | 'intercompany_maklon' | 'shi_operational') || defaultScope);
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
  const [showRefMoCol, setShowRefMoCol] = useState(true);
  const [showTaxCol, setShowTaxCol] = useState(true);
  const [showUomCol, setShowUomCol] = useState(true);

  const [chatterMode, setChatterMode] = useState<'msg' | 'note' | null>(null);
  const [chatterInput, setChatterInput] = useState('');
  const [chatterLogs, setChatterLogs] = useState<Array<{ author: string; text: string }>>([]);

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
      setChatterLogs([]);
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
  }, [isNew, selectedPo?.id, data.purchaseOrderLines?.length, initialDraft]);

  const partnerMap = new Map(data.partners.map((p) => [p.id, p]));
  const productMap = new Map(data.products.map((p) => [p.id, p]));
  const moMap = new Map(data.manufacturingOrders.map((m) => [m.id, m]));
  const soMap = new Map(data.salesOrders.map((s) => [s.id, s]));

  const isIntercompanyMaklon = poScope === 'intercompany_maklon';
  const isReadOnlyIntercompanyAtShi = Boolean(
    !isNew && isShiCompany && selectedPo?.poScope === 'intercompany_maklon'
  );
  const isLocked =
    (!isNew && (selectedPo?.state === 'received' || selectedPo?.state === 'cancelled')) ||
    isReadOnlyIntercompanyAtShi;

  const existingShiSo = selectedPo
    ? data.salesOrders.find(
        (s) => s.sourceIntercompanyPoId === selectedPo.id && s.state !== 'cancelled'
      )
    : undefined;
  const existingVendorBill = selectedPo
    ? data.invoices.find(
        (inv) =>
          inv.purchaseOrderId === selectedPo.id &&
          inv.moveType === 'in_bill' &&
          inv.state !== 'cancelled'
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
  const buyerName = data.user.displayName || data.user.email || 'Pembeli';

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

  const handleLineProductChange = (key: string, newProdId: number) => {
    const prod = productMap.get(newProdId);
    setPoLines((prev) =>
      prev.map((row) =>
        row.key === key
          ? {
              ...row,
              productId: newProdId || null,
              description: prod?.name || row.description,
              uom: prod?.uom || row.uom,
              unitCost: prod?.unitCost ?? row.unitCost,
            }
          : row
      )
    );
  };

  const handleLineChange = (key: string, patch: Partial<PoLineRow>) => {
    setPoLines((prev) => prev.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  };

  const handleAddLine = () => {
    const defProd = rowProductChoices[0];
    setPoLines((prev) => [
      ...prev,
      {
        key: `line-${Date.now()}-${prev.length}`,
        productId: defProd?.id ?? null,
        sourceSoLineId: null,
        description: defProd?.name || 'Item PO',
        uom: defProd?.uom || 'Unit',
        qtyOrdered: 10,
        unitCost: defProd?.unitCost || 0,
        taxRate: isIntercompanyMaklon ? 0 : defaultTax,
      },
    ]);
  };

  const handleRemoveLine = (key: string) => {
    setPoLines((prev) => (prev.length > 1 ? prev.filter((r) => r.key !== key) : prev));
  };

  const validLines = poLines.filter(
    (l) => Number(l.qtyOrdered) > 0 && (Boolean(l.productId) || Boolean(l.description.trim()))
  );
  const canSubmitPo =
    (Boolean(supplierId) || isIntercompanyMaklon) && validLines.length > 0;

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
      deliveryLocationCode: isIntercompanyMaklon ? null : deliveryLocationCode.trim() || 'WH-SHI/RM',
      shippingAddress: isIntercompanyMaklon ? null : shippingAddress.trim() || defaultShiShippingAddress,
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

  return (
    <div className="max-w-6xl mx-auto space-y-3">
      {/* Action Bar + Status Pipeline */}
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
                {isIntercompanyMaklon ? 'Simpan Draft PO Maklon' : 'Simpan PPw'}
              </button>
              <button
                disabled={busyId === 'save-po' || !canSubmitPo}
                onClick={() => onSaveNewPo(buildPayload('sent'))}
                className="px-3.5 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <Mail className="w-3.5 h-3.5" />{' '}
                {isIntercompanyMaklon ? 'Kirim ke PT SHI' : 'Kirim via Email'}
              </button>
              <button
                disabled={busyId === 'save-po' || !canSubmitPo}
                onClick={() => onSaveNewPo(buildPayload('ordered'))}
                className="px-3.5 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-wait active:scale-95 transition-transform"
              >
                {busyId === 'save-po' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{busyId === 'save-po' ? 'Memproses...' : 'Konfirmasi Order'}</span>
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
                        <span>Buka SO Maklon SHI ({existingShiSo.orderNumber})</span>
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
                            ? 'Membuat SO SHI...'
                            : 'Buat SO Jasa Maklon SHI'}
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
                      className="px-3.5 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-wait active:scale-95 transition-transform"
                    >
                      {busyId === 'save-po' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>{busyId === 'save-po' ? 'Menyimpan...' : 'Simpan'}</span>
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
                              ? 'Memproses...'
                              : isIntercompanyMaklon
                                ? 'Kirim ke PT SHI'
                                : 'Kirim via Email'}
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
                            ? 'Mengonfirmasi...'
                            : 'Konfirmasi Order'}
                        </span>
                      </button>
                    </>
                  )}

                  {selectedPo.state === 'ordered' && !isIntercompanyMaklon && !isTradingCompany && (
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
                          ? 'Menerima ke Gudang...'
                          : 'Terima Produk ke Gudang'}
                      </span>
                    </button>
                  )}

                  {isTradingCompany &&
                    !isIntercompanyMaklon &&
                    (selectedPo.state === 'ordered' || selectedPo.state === 'received') &&
                    (existingVendorBill ? (
                      <>
                        <button
                          onClick={() =>
                            onOpenVendorBills ? onOpenVendorBills() : onJumpToApp('invoicing')
                          }
                          className="px-3.5 py-1.5 text-xs font-semibold bg-white border border-emerald-300 text-emerald-800 hover:bg-emerald-50 rounded inline-flex items-center gap-1.5"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Lihat Vendor Bill ({existingVendorBill.invoiceNumber})</span>
                        </button>
                        <DocumentPdfActionGroup
                          docType="invoice"
                          docId={existingVendorBill.id}
                          docNumber={existingVendorBill.invoiceNumber}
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
                              ? 'Membuat Vendor Bill...'
                              : 'Buat Vendor Bill (Trading)'}
                          </span>
                        </button>
                      )
                    ))}

                  {selectedPo.state !== 'received' && selectedPo.state !== 'cancelled' && (
                    <button
                      disabled={busyId === `order-po-${selectedPo.id}`}
                      onClick={() => onUpdatePoState(selectedPo.id, 'cancelled')}
                      className="px-3.5 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-rose-50 hover:text-rose-700 rounded inline-flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-wait active:scale-95 transition-transform"
                    >
                      {busyId === `order-po-${selectedPo.id}` ? 'Memproses...' : 'Batal'}
                    </button>
                  )}

                  {selectedPo.state === 'received' && !existingVendorBill && (
                    <button
                      onClick={() =>
                        onOpenVendorBills ? onOpenVendorBills() : onJumpToApp('invoicing')
                      }
                      className="px-3.5 py-1.5 text-xs font-medium bg-white border border-slate-300 text-[#017E84] hover:bg-slate-50 rounded inline-flex items-center gap-1.5"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> Lihat Tagihan Vendor
                    </button>
                  )}

                  <DocumentPdfActionGroup
                    docType="purchase_order"
                    docId={selectedPo.id}
                    docNumber={selectedPo.poNumber}
                    variant="toolbar"
                    accentColor={accentColor}
                  />
                </>
              )}
            </>
          ) : null}
        </div>

        {/* Status Pipeline */}
        <div className="flex items-center border border-slate-300 bg-white rounded overflow-hidden text-[11px]">
          {PO_STEPS.map((st, idx) => {
            const isActive = activeState === st.key;
            return (
              <div
                key={st.key}
                className={`px-3 py-1.5 ${idx > 0 ? 'border-l border-slate-200' : ''} ${
                  isActive
                    ? 'bg-[#714B67]/10 text-[#714B67] font-semibold'
                    : 'text-slate-500'
                }`}
              >
                {st.label}
              </div>
            );
          })}
        </div>
      </div>

      {/* Main White Form Sheet */}
      <div className="bg-white border border-slate-300 rounded shadow-xs p-5 sm:p-7 relative">
        {isReadOnlyIntercompanyAtShi && selectedPo && (
          <div className="mb-4 px-3.5 py-2.5 bg-amber-50 border border-amber-200 rounded text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-amber-700 shrink-0" />
              <div>
                <span className="font-semibold">
                  PO Jasa Maklon dari Trading ({buyerCompany?.shortName || buyerCompany?.code || 'Trading'})
                  — Hanya Baca di PT SHI
                </span>
                <span className="block text-[11px] text-amber-800">
                  Dokumen ini diterbitkan oleh{' '}
                  <strong>{buyerCompany?.legalName || 'Trading Company'}</strong>. PT SHI tidak dapat
                  mengubah atau membatalkan PO Trading; gunakan tombol &ldquo;Buat SO Jasa Maklon SHI&rdquo;
                  untuk membuat Sales Order operasional SHI.
                </span>
              </div>
            </div>
            <span className="px-2 py-0.5 rounded bg-white border border-amber-300 text-[11px] font-semibold font-mono text-amber-800">
              {PO_STATE_LABEL[selectedPo.state]?.label || selectedPo.state}
            </span>
          </div>
        )}

        {!isNew && !isShiCompany && isIntercompanyMaklon && selectedPo && (
          <div className="mb-4 px-3.5 py-2 bg-[#E6F2F3]/70 border border-[#017E84]/30 rounded text-xs text-[#015D61] flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Building2 className="w-4 h-4 text-[#017E84]" />
              PO Jasa Maklon Intercompany menuju{' '}
              <strong>{shiCompany?.legalName || 'PT Sentra Herbal Internasional'}</strong> (bukan
              penerimaan stok bahan baku gudang).
            </span>
            {selectedPo.sourceSalesOrderId && onOpenSalesOrder && (
              <button
                type="button"
                onClick={() => onOpenSalesOrder(selectedPo.sourceSalesOrderId!)}
                className="font-mono font-semibold text-[#017E84] hover:underline"
              >
                Lihat SO Customer →
              </button>
            )}
          </div>
        )}

        {!isNew && selectedPo?.state === 'received' && (
          <div className="mb-4 px-3 py-2 bg-emerald-50 border border-emerald-200 rounded text-xs text-emerald-800 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              Bahan sudah diterima ke WH/Stock/Factory &amp; Tagihan Vendor diterbitkan di Akuntansi.
            </span>
            <span className="font-mono font-semibold">1 Penerimaan</span>
          </div>
        )}

        {!isIntercompanyMaklon && poScope === 'trading_procurement' && (
          <div className="mb-4 px-3.5 py-2.5 bg-teal-50/70 border border-teal-200 rounded text-xs text-teal-900 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Truck className="w-4 h-4 text-[#017E84] shrink-0" />
              <div>
                <span className="font-semibold">
                  Pembeli Resmi (Legal Buyer):{' '}
                  {buyerCompany?.legalName || defaultTradingCompany?.legalName || 'Trading Company'}
                </span>
                <span className="block text-[11px] text-teal-800">
                  Ship-To Gudang Fisik: <strong>{shippingAddress || defaultShiShippingAddress}</strong> (
                  <span className="font-mono">{deliveryLocationCode || 'WH-SHI/RM'}</span>)
                  {sourcePrIds.length > 0 ? ` · Sumber PR Shortage: ${sourcePrIds.length} PR` : ''}
                </span>
              </div>
            </div>
            {existingVendorBill && (
              <span className="px-2 py-0.5 rounded bg-white border border-teal-300 font-mono text-[11px] font-semibold text-teal-800">
                Bill: {existingVendorBill.invoiceNumber}
              </span>
            )}
          </div>
        )}

        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-xs text-slate-500 font-medium flex items-center gap-2">
              <span>
                {isIntercompanyMaklon
                  ? 'PO Jasa Maklon Intercompany'
                  : activeState === 'ordered' || activeState === 'received'
                    ? 'Order Pembelian (SPB)'
                    : 'Permintaan Penawaran (PPw)'}
              </span>
              {buyerCompany && (
                <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-mono font-semibold text-slate-700">
                  Buyer: {buyerCompany.shortName || buyerCompany.code}
                </span>
              )}
            </div>
            <h2 className="text-2xl font-bold font-mono text-slate-900 mt-0.5">
              {isNew ? 'Baru' : selectedPo?.poNumber}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            {!isNew && existingShiSo && onOpenSalesOrder && (
              <button
                onClick={() => onOpenSalesOrder(existingShiSo.id)}
                className="px-3 py-1.5 border border-emerald-200 bg-emerald-50/70 rounded hover:bg-emerald-100/70 text-xs flex items-center gap-2 text-emerald-800"
              >
                <Factory className="w-4 h-4 text-emerald-700" />
                <div className="text-left leading-tight">
                  <div className="font-mono font-semibold">{existingShiSo.orderNumber}</div>
                  <div className="text-[11px] text-emerald-700">SO Jasa Maklon SHI</div>
                </div>
              </button>
            )}

            {!isNew && selectedPo?.sourceMoId && (
              <button
                onClick={() => onJumpToApp('manufacturing')}
                className="px-3 py-1.5 border border-slate-200 rounded hover:bg-slate-50 text-xs flex items-center gap-2 text-slate-700"
              >
                <ClipboardList className="w-4 h-4 text-[#017E84]" />
                <div className="text-left leading-tight">
                  <div className="font-mono font-semibold">
                    {moMap.get(selectedPo.sourceMoId)?.moNumber || `MO #${selectedPo.sourceMoId}`}
                  </div>
                  <div className="text-[11px] text-slate-500">Kebutuhan MTO</div>
                </div>
              </button>
            )}
          </div>
        </div>

        {/* Two-column Header Fields */}
        <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-3 text-xs">
          <div className="space-y-2.5">
            {(isTradingCompany || tradingCompanies.length > 0) && (
              <div className="grid grid-cols-3 items-center border-b border-slate-100 pb-1.5">
                <label className="font-semibold text-slate-700">Tipe PO</label>
                <div className="col-span-2">
                  {!isNew || isLocked ? (
                    <span className="font-medium text-slate-800">
                      {isIntercompanyMaklon
                        ? 'PO Jasa Maklon ke PT SHI'
                        : poScope === 'trading_procurement'
                          ? 'PO Pembelian Bahan (Legal Buyer Trading → Gudang SHI)'
                          : 'PO Operasional Internal PT SHI'}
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
                      className="w-full py-1 bg-transparent border-b border-slate-200 focus:border-[#017E84] focus:outline-none text-slate-900 font-medium"
                    >
                      <option value="trading_procurement">
                        PO Pembelian Supplier (Buyer Trading → Ship-To Gudang SHI)
                      </option>
                      {isTradingCompany && (
                        <option value="intercompany_maklon">PO Jasa Maklon ke PT SHI</option>
                      )}
                      {isShiCompany && (
                        <option value="shi_operational">PO Operasional Internal PT SHI</option>
                      )}
                    </select>
                  )}
                </div>
              </div>
            )}

            {poScope === 'trading_procurement' && tradingCompanies.length > 0 && (
              <div className="grid grid-cols-3 items-center border-b border-slate-100 pb-1.5">
                <label className="font-semibold text-slate-700">Pembeli Resmi</label>
                <div className="col-span-2">
                  {!isNew || isLocked || isTradingCompany ? (
                    <span className="font-medium text-[#017E84]">
                      {buyerCompany?.legalName || defaultTradingCompany?.legalName || 'Trading Company'}
                    </span>
                  ) : (
                    <select
                      value={buyerCompanyId ?? defaultTradingCompany?.id ?? ''}
                      onChange={(e) => setBuyerCompanyId(e.target.value ? Number(e.target.value) : null)}
                      className="w-full py-1 bg-transparent border-b border-slate-200 focus:border-[#017E84] focus:outline-none text-slate-900 font-medium"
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

            <div className="grid grid-cols-3 items-center border-b border-slate-100 pb-1.5">
              <label className="font-semibold text-slate-700">
                {isIntercompanyMaklon ? 'Pabrik Tujuan (Vendor)' : 'Vendor'}
              </label>
              <div className="col-span-2">
                {isLocked || (isIntercompanyMaklon && shiPartner && !isNew) ? (
                  <span className="font-medium text-[#017E84]">
                    {partnerMap.get(supplierId)?.name || shiCompany?.legalName || '-'}
                  </span>
                ) : (
                  <select
                    value={supplierId}
                    onChange={(e) => setSupplierId(Number(e.target.value))}
                    className="w-full py-1 bg-transparent border-b border-slate-200 focus:border-[#017E84] focus:outline-none text-slate-900 font-medium"
                  >
                    {supplierOptions.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            <div className="grid grid-cols-3 items-center border-b border-slate-100 pb-1.5">
              <label className="font-semibold text-slate-700">Referensi Vendor</label>
              <div className="col-span-2">
                <input
                  type="text"
                  disabled={isLocked}
                  value={vendorRef}
                  onChange={(e) => setVendorRef(e.target.value)}
                  placeholder={
                    isIntercompanyMaklon ? 'No. SO Customer / Referensi Maklon...' : 'No. penawaran supplier...'
                  }
                  className="w-full py-1 bg-transparent border-b border-slate-200 focus:border-[#017E84] focus:outline-none disabled:text-slate-600"
                />
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="grid grid-cols-3 items-center border-b border-slate-100 pb-1.5">
              <label className="font-semibold text-slate-700">Deadline Order</label>
              <div className="col-span-2">
                {isLocked ? (
                  <span className="font-mono text-slate-800">{expectedDate}</span>
                ) : (
                  <input
                    type="date"
                    value={expectedDate}
                    onChange={(e) => setExpectedDate(e.target.value)}
                    className="py-1 bg-transparent border-b border-slate-200 font-mono focus:border-[#017E84] focus:outline-none"
                  />
                )}
              </div>
            </div>

            {isIntercompanyMaklon ? (
              <div className="grid grid-cols-3 items-center border-b border-slate-100 pb-1.5">
                <label className="font-semibold text-slate-700">Ref. SO Customer</label>
                <div className="col-span-2">
                  {isLocked ? (
                    <span className="font-mono text-slate-700">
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
                      className="w-full py-1 bg-transparent border-b border-slate-200 focus:border-[#017E84] focus:outline-none"
                    >
                      <option value="">PO Maklon Stok / Tanpa SO Customer</option>
                      {tradingCustomerSos.map((so) => (
                        <option key={so.id} value={so.id}>
                          {so.orderNumber} — {partnerMap.get(so.clientId)?.name || 'Customer'}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-3 items-center border-b border-slate-100 pb-1.5">
                <label className="font-semibold text-slate-700">Terkait MO Maklon</label>
                <div className="col-span-2">
                  {isLocked ? (
                    <span className="font-mono text-slate-600">
                      {sourceMoId
                        ? moMap.get(sourceMoId)?.moNumber || '-'
                        : 'Pembelian Stok Reguler'}
                    </span>
                  ) : (
                    <select
                      value={sourceMoId || ''}
                      onChange={(e) =>
                        setSourceMoId(e.target.value ? Number(e.target.value) : null)
                      }
                      className="w-full py-1 bg-transparent border-b border-slate-200 focus:border-[#017E84] focus:outline-none"
                    >
                      <option value="">Stok Gudang Pabrik (Tanpa MO)</option>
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

        {/* Notebook Tabs */}
        <div className="mt-7 flex border-b border-slate-200 gap-1 text-xs">
          <button
            onClick={() => setTab('products')}
            className={`px-4 py-2 rounded-t ${
              tab === 'products'
                ? 'bg-white border-t-2 border-t-[#714B67] border-x border-slate-200 -mb-px font-semibold text-slate-900'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Produk ({poLines.length})
          </button>
          <button
            onClick={() => setTab('other')}
            className={`px-4 py-2 rounded-t ${
              tab === 'other'
                ? 'bg-white border-t-2 border-t-[#714B67] border-x border-slate-200 -mb-px font-semibold text-slate-900'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Info Lainnya
          </button>
        </div>

        {tab === 'products' ? (
          <div className="pt-3 relative">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-700 font-semibold">
                    <th className="py-2 pr-4">
                      {isIntercompanyMaklon ? 'Produk Jadi / Jasa Maklon' : 'Produk / Bahan Baku'}
                    </th>
                    {showRefMoCol && !isIntercompanyMaklon && (
                      <th className="py-2 px-3">Ref. MO</th>
                    )}
                    <th className="py-2 px-3 text-right">Kuantitas</th>
                    {showUomCol && <th className="py-2 px-3">Satuan</th>}
                    <th className="py-2 px-3 text-right">
                      {isIntercompanyMaklon ? 'Biaya Maklon / Unit' : 'Harga Satuan'}
                    </th>
                    {showTaxCol && <th className="py-2 px-3">Pajak</th>}
                    <th className="py-2 pl-3 text-right">Subtotal</th>
                    <th className="py-2 pl-2 text-right w-14 relative">
                      <button
                        onClick={() => setShowColMenu((p) => !p)}
                        className="p-1 text-slate-500 hover:text-slate-900 rounded hover:bg-slate-100"
                        title="Atur Kolom Produk"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                      </button>

                      {showColMenu && (
                        <div className="absolute right-0 top-full mt-1 w-44 bg-white border border-slate-200 rounded shadow-lg p-2 z-30 text-left font-normal">
                          {!isIntercompanyMaklon && (
                            <label className="flex items-center gap-2 px-2 py-1 hover:bg-slate-50 rounded cursor-pointer">
                              <input
                                type="checkbox"
                                checked={showRefMoCol}
                                onChange={(e) => setShowRefMoCol(e.target.checked)}
                              />
                              Ref. MO
                            </label>
                          )}
                          <label className="flex items-center gap-2 px-2 py-1 hover:bg-slate-50 rounded cursor-pointer">
                            <input
                              type="checkbox"
                              checked={showUomCol}
                              onChange={(e) => setShowUomCol(e.target.checked)}
                            />
                            Satuan
                          </label>
                          <label className="flex items-center gap-2 px-2 py-1 hover:bg-slate-50 rounded cursor-pointer">
                            <input
                              type="checkbox"
                              checked={showTaxCol}
                              onChange={(e) => setShowTaxCol(e.target.checked)}
                            />
                            Pajak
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

                    return (
                      <tr key={row.key} className="border-b border-slate-100">
                        <td className="py-2.5 pr-4 min-w-[220px]">
                          {isLocked ? (
                            <div>
                              <div className="font-medium text-slate-900">
                                {rowProd?.name || row.description || '-'}
                              </div>
                              {row.description && rowProd?.name && row.description !== rowProd.name && (
                                <div className="text-[11px] text-slate-500">{row.description}</div>
                              )}
                            </div>
                          ) : (
                            <div className="space-y-1">
                              <select
                                value={row.productId || ''}
                                onChange={(e) =>
                                  handleLineProductChange(row.key, Number(e.target.value))
                                }
                                className="w-full py-1 border-b border-slate-300 bg-transparent focus:outline-none focus:border-[#017E84]"
                              >
                                <option value="">-- Pilih Produk --</option>
                                {rowProductChoices.map((p) => (
                                  <option key={p.id} value={p.id}>
                                    [{p.sku}] {p.name}
                                  </option>
                                ))}
                              </select>
                              <input
                                type="text"
                                value={row.description}
                                onChange={(e) =>
                                  handleLineChange(row.key, { description: e.target.value })
                                }
                                placeholder="Deskripsi item / spesifikasi maklon..."
                                className="w-full py-0.5 text-[11px] text-slate-600 bg-transparent border-b border-slate-100 focus:outline-none focus:border-[#017E84]"
                              />
                            </div>
                          )}
                        </td>

                        {showRefMoCol && !isIntercompanyMaklon && (
                          <td className="py-2.5 px-3 font-mono text-slate-600">
                            {sourceMoId ? moMap.get(sourceMoId)?.moNumber || '-' : '-'}
                          </td>
                        )}

                        <td className="py-2.5 px-3 text-right">
                          {isLocked ? (
                            <span className="font-mono tabular-nums">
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
                              className="w-24 text-right border-b border-slate-300 py-1 font-mono tabular-nums focus:outline-none focus:border-[#017E84]"
                            />
                          )}
                        </td>

                        {showUomCol && (
                          <td className="py-2.5 px-3 text-slate-600">
                            {isLocked ? (
                              row.uom || rowProd?.uom || 'Unit'
                            ) : (
                              <input
                                type="text"
                                value={row.uom}
                                onChange={(e) =>
                                  handleLineChange(row.key, { uom: e.target.value })
                                }
                                className="w-20 border-b border-slate-200 py-1 bg-transparent focus:outline-none focus:border-[#017E84]"
                              />
                            )}
                          </td>
                        )}

                        <td className="py-2.5 px-3 text-right">
                          {isLocked ? (
                            <span className="font-mono tabular-nums">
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
                              className="w-32 text-right border-b border-slate-300 py-1 font-mono tabular-nums focus:outline-none focus:border-[#017E84]"
                            />
                          )}
                        </td>

                        {showTaxCol && (
                          <td className="py-2.5 px-3">
                            {isLocked ? (
                              <span className="inline-block px-2 py-0.5 text-[11px] bg-slate-100 border border-slate-200 rounded text-slate-700">
                                {row.taxRate > 0 ? `PPN ${row.taxRate}%` : 'Non-PPN'}
                              </span>
                            ) : (
                              <select
                                value={row.taxRate}
                                onChange={(e) =>
                                  handleLineChange(row.key, { taxRate: Number(e.target.value) })
                                }
                                className="px-1.5 py-1 text-[11px] bg-slate-50 border border-slate-200 rounded text-slate-700 focus:outline-none"
                              >
                                <option value={0}>0%</option>
                                <option value={11}>PPN 11%</option>
                                <option value={12}>PPN 12%</option>
                              </select>
                            )}
                          </td>
                        )}

                        <td className="py-2.5 pl-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                          {formatIDR(rowSub)}
                        </td>

                        <td className="py-2.5 pl-2 text-right">
                          {!isLocked && poLines.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveLine(row.key)}
                              className="p-1 text-slate-400 hover:text-rose-600 rounded"
                              title="Hapus baris"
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
                  className="text-xs font-medium text-[#017E84] hover:underline inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Tambahkan Baris Produk
                </button>
              </div>
            )}

            <div className="mt-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="text-[11px] text-slate-500 max-w-md space-y-1.5">
                {!isLocked ? (
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder={
                      isIntercompanyMaklon
                        ? 'Catatan PO Jasa Maklon untuk tim Marketing & Produksi PT SHI...'
                        : 'Catatan syarat & ketentuan pembelian bahan baku pabrik (Standar CPOBAB & COA wajib disertakan)...'
                    }
                    className="w-full p-2 border border-slate-200 rounded text-xs text-slate-700 focus:outline-none focus:border-[#017E84]"
                  />
                ) : (
                  <div>
                    {notes ||
                      'Catatan syarat & ketentuan pembelian bahan baku pabrik (Standar CPOBAB & COA wajib disertakan saat pengiriman).'}
                  </div>
                )}
              </div>

              <div className="w-full sm:w-72 space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Jumlah Sebelum Pajak:</span>
                  <span className="font-mono tabular-nums">{formatIDR(subtotalBeforeTax)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Total Pajak:</span>
                  <span className="font-mono tabular-nums">{formatIDR(taxAmount)}</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-slate-200 text-sm font-bold text-slate-900">
                  <span>Total:</span>
                  <span className="font-mono tabular-nums">{formatIDR(grandTotal)}</span>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="pt-4 grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
            <div className="space-y-3">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-100 pb-1">
                PENGIRIMAN &amp; LINGKUP
              </div>
              <div className="grid grid-cols-3 items-center">
                <span className="font-semibold text-slate-700">Lokasi Gudang Fisik</span>
                <div className="col-span-2">
                  {isIntercompanyMaklon ? (
                    <span className="font-mono text-slate-800 inline-flex items-center gap-1.5">
                      <Truck className="w-3.5 h-3.5 text-[#017E84]" /> Jasa Maklon (Konversi ke SO PT SHI)
                    </span>
                  ) : isLocked ? (
                    <span className="font-mono text-slate-800 inline-flex items-center gap-1.5">
                      <Truck className="w-3.5 h-3.5 text-[#017E84]" /> {deliveryLocationCode || 'WH-SHI/RM'}
                    </span>
                  ) : (
                    <input
                      type="text"
                      value={deliveryLocationCode}
                      onChange={(e) => setDeliveryLocationCode(e.target.value)}
                      placeholder="WH-SHI/RM"
                      className="w-full py-1 border-b border-slate-200 font-mono focus:outline-none focus:border-[#017E84]"
                    />
                  )}
                </div>
              </div>
              {!isIntercompanyMaklon && (
                <div className="grid grid-cols-3 items-center">
                  <span className="font-semibold text-slate-700">Alamat Ship-To</span>
                  <div className="col-span-2">
                    {isLocked ? (
                      <span className="text-slate-700">{shippingAddress || defaultShiShippingAddress}</span>
                    ) : (
                      <input
                        type="text"
                        value={shippingAddress}
                        onChange={(e) => setShippingAddress(e.target.value)}
                        placeholder={defaultShiShippingAddress}
                        className="w-full py-1 border-b border-slate-200 focus:outline-none focus:border-[#017E84]"
                      />
                    )}
                  </div>
                </div>
              )}
              <div className="grid grid-cols-3 items-center">
                <span className="font-semibold text-slate-700">Incoterm</span>
                <input
                  type="text"
                  disabled={isLocked}
                  value={incoterm}
                  onChange={(e) => setIncoterm(e.target.value)}
                  className="col-span-2 py-1 border-b border-slate-200 focus:outline-none disabled:text-slate-500"
                />
              </div>
            </div>

            <div className="space-y-3">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-100 pb-1">
                INFORMASI LAINNYA
              </div>
              <div className="grid grid-cols-3 items-center">
                <span className="font-semibold text-slate-700">Pembeli</span>
                <span className="col-span-2 text-slate-800 font-medium">
                  {buyerCompany ? `${buyerCompany.shortName} · ` : ''}
                  {buyerName}
                </span>
              </div>
              <div className="grid grid-cols-3 items-center">
                <span className="font-semibold text-slate-700">Syarat Pembayaran</span>
                <select
                  disabled={isLocked}
                  value={paymentTerm}
                  onChange={(e) => setPaymentTerm(e.target.value)}
                  className="col-span-2 py-1 border-b border-slate-200 bg-transparent focus:outline-none disabled:text-slate-500"
                >
                  <option value="Langsung">Langsung</option>
                  <option value="14 Hari">14 Hari</option>
                  <option value="30 Hari">30 Hari</option>
                </select>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Chatter Section matching Odoo */}
      <div className="pt-2 space-y-3">
        <div className="flex items-center gap-2 text-xs">
          <button
            onClick={() => setChatterMode(chatterMode === 'msg' ? null : 'msg')}
            className="px-3 py-1.5 font-semibold text-white rounded"
            style={{ backgroundColor: accentColor }}
          >
            Kirim pesan
          </button>
          <button
            onClick={() => setChatterMode(chatterMode === 'note' ? null : 'note')}
            className="px-3 py-1.5 font-medium bg-white border border-slate-300 text-slate-700 rounded hover:bg-slate-50"
          >
            Log catatan
          </button>
        </div>

        {chatterMode && (
          <div className="bg-white border border-slate-200 rounded p-3 space-y-2 text-xs">
            <textarea
              rows={2}
              value={chatterInput}
              onChange={(e) => setChatterInput(e.target.value)}
              placeholder={
                chatterMode === 'msg'
                  ? 'Tulis pesan untuk supplier...'
                  : 'Catat log internal tim pengadaan...'
              }
              className="w-full p-2 border border-slate-300 rounded focus:outline-none"
            />
            <button
              onClick={() => {
                if (!chatterInput.trim()) return;
                setChatterLogs((prev) => [{ author: buyerName, text: chatterInput.trim() }, ...prev]);
                setChatterInput('');
                setChatterMode(null);
              }}
              className="px-3 py-1 text-white font-semibold rounded"
              style={{ backgroundColor: accentColor }}
            >
              Posting
            </button>
          </div>
        )}

        <div className="space-y-2 text-xs text-slate-600">
          {chatterLogs.map((log, i) => (
            <div key={i} className="bg-white border border-slate-200 rounded px-4 py-2.5">
              <span className="font-semibold text-slate-900">{log.author}: </span>
              <span>{log.text}</span>
            </div>
          ))}
          <div className="px-1 text-[11px] text-slate-500">
            <span className="font-semibold text-slate-700">{buyerName}</span> ·{' '}
            {isNew
              ? 'Membuat Permintaan Penawaran baru'
              : `Dokumen ${selectedPo?.poNumber} (${selectedPo?.state})`}
          </div>
        </div>
      </div>
    </div>
  );
}
