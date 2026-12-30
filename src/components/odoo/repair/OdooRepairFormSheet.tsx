import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRightLeft,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  FileText,
  Loader2,
  MoreHorizontal,
  Play,
  Plus,
  Printer,
  Receipt,
  RotateCcw,
  Save,
  ShieldCheck,
  ShoppingCart,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { formatDate, formatIDR, formatQty } from '../../../lib/format';
import { useI18n } from '../../../lib/i18n';
import { OdooRepairChatter } from './OdooRepairChatter';
import {
  OdooMany2One,
  type LookupLotItem,
  type LookupPartnerItem,
  type LookupProductItem,
} from '../OdooMany2One';
import {
  type RepairInvoiceMethod,
  type RepairLineType,
  type RepairLookupsPayload,
  type RepairMessageRow,
  type RepairOrderDetail,
  type RepairOrderLineRow,
  type RepairOrderOperationRow,
  type RepairPermissions,
  type RepairPriority,
  type RepairSettingsPayload,
  type RepairShortageItem,
  type RepairState,
  REPAIR_CONSUMPTION_LOCATION,
  computeClientLineAmounts,
  computeClientWarrantyActive,
  getRepairStateBadgeClass,
  getRepairStateLabelKey,
  normalizeRepairUiState,
} from './repairTypes';

const REPAIR_PARTNER_PARAMS = { type: 'all' } as const;

export interface RepairFormSavePayload {
  description: string | null;
  partnerId: number | null;
  deliveryAddress: string | null;
  invoiceAddress: string | null;
  productId: number;
  lotId: number | null;
  lotNumber: string | null;
  expiryDate: string | null;
  qty: number;
  uom: string;
  priority: RepairPriority;
  underWarranty: boolean;
  warrantyExpiryDate: string | null;
  invoiceMethod: RepairInvoiceMethod;
  pricelistId: number | null;
  scheduledDate: string;
  tags: string | null;
  responsibleUserId: number | null;
  sourceCustomerDoId: number | null;
  sourceRejectId: number | null;
  productSrcLocation: string;
  productDestLocation: string;
  partsSrcLocation: string;
  removedLocation: string;
  recycleLocation: string;
  diagnosis: string | null;
  internalNotes: string | null;
  quotationNotes: string | null;
  lines: Array<{
    lineType: RepairLineType;
    productId: number;
    description: string | null;
    lotId: number | null;
    lotNumber: string | null;
    expiryDate: string | null;
    qtyDemand: number;
    uom: string;
    srcLocation: string | null;
    destLocation: string | null;
    unitCost: number;
    unitPrice: number;
    taxId: number | null;
    notes: string | null;
  }>;
  operations: Array<{
    productId: number;
    description: string | null;
    qty: number;
    uom: string;
    unitPrice: number;
    taxId: number | null;
  }>;
}

export type RepairWorkflowAction =
  | 'confirm'
  | 'start'
  | 'end'
  | 'cancel'
  | 'set_to_quotation'
  | 'create_quotation'
  | 'create_invoice';

interface OdooRepairFormSheetProps {
  detail: RepairOrderDetail | null;
  isNew: boolean;
  loading: boolean;
  busyAction: string | null;
  accentColor: string;
  companyName: string;
  currentAuthorName: string;
  currentUserId: number | null;
  permissions: RepairPermissions;
  lookups: RepairLookupsPayload;
  settings: RepairSettingsPayload | null;
  onBack: () => void;
  onSave: (payload: RepairFormSavePayload) => Promise<boolean | void>;
  onAction: (
    action: RepairWorkflowAction,
    options?: { confirmEmpty?: boolean }
  ) => Promise<{ ok: boolean; code?: string; message?: string; invoiceId?: number } | void>;
  onPrintPdf: () => Promise<void>;
  onDelete: () => Promise<void>;
  onLoadMessages: (repairId: number) => Promise<RepairMessageRow[]>;
  onCreateMessage: (
    repairId: number,
    payload: { type: 'message' | 'note' | 'activity'; body: string }
  ) => Promise<RepairMessageRow | null>;
  onJumpToSalesOrder?: (soId: number) => void;
  onJumpToInvoice?: (invoiceId: number) => void;
}

const STATUS_FLOW: RepairState[] = [
  'quotation',
  'confirmed',
  'under_repair',
  'to_be_invoiced',
  'done',
];

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function OdooRepairFormSheet({
  detail,
  isNew,
  loading,
  busyAction,
  accentColor,
  companyName,
  currentAuthorName,
  currentUserId,
  permissions,
  lookups,
  settings,
  onBack,
  onSave,
  onAction,
  onPrintPdf,
  onDelete,
  onLoadMessages,
  onCreateMessage,
  onJumpToSalesOrder,
  onJumpToInvoice,
}: OdooRepairFormSheetProps) {
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState<'parts' | 'operations' | 'notes' | 'quotation_notes'>('parts');
  const [showMovesModal, setShowMovesModal] = useState(false);
  const [showInvoicesModal, setShowInvoicesModal] = useState(false);
  const [showShortageModal, setShowShortageModal] = useState(false);
  const [showEmptyEndModal, setShowEmptyEndModal] = useState(false);
  const [showPrintMenu, setShowPrintMenu] = useState(false);
  const [showActionMenu, setShowActionMenu] = useState(false);
  const [showExtraLocations, setShowExtraLocations] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [highlightMissingLot, setHighlightMissingLot] = useState<boolean>(false);
  const savedSnapshotRef = useRef<string>('');

  const printMenuRef = useRef<HTMLDivElement>(null);
  const actionMenuRef = useRef<HTMLDivElement>(null);

  const [description, setDescription] = useState<string>('');
  const [partnerId, setPartnerId] = useState<string>('');
  const [deliveryAddress, setDeliveryAddress] = useState<string>('');
  const [invoiceAddress, setInvoiceAddress] = useState<string>('');
  const [productId, setProductId] = useState<string>('');
  const [lotId, setLotId] = useState<string>('');
  const [lotNumber, setLotNumber] = useState<string>('');
  const [expiryDate, setExpiryDate] = useState<string>('');
  const [qty, setQty] = useState<string>('1');
  const [uom, setUom] = useState<string>('Unit');
  const [priority, setPriority] = useState<RepairPriority>('normal');
  const [underWarranty, setUnderWarranty] = useState<boolean>(false);
  const [warrantyExpiryDate, setWarrantyExpiryDate] = useState<string>('');
  const [invoiceMethod, setInvoiceMethod] = useState<RepairInvoiceMethod>('after_repair');
  const [pricelistId, setPricelistId] = useState<string>('');
  const [scheduledDate, setScheduledDate] = useState<string>(todayIso());
  const [tags, setTags] = useState<string>('');
  const [responsibleUserId, setResponsibleUserId] = useState<string>('');
  const [sourceCustomerDoId, setSourceCustomerDoId] = useState<string>('');
  const [productSrcLocation, setProductSrcLocation] = useState<string>('WH-SHI/Quarantine');
  const [productDestLocation, setProductDestLocation] = useState<string>('WH-SHI/FG');
  const [partsSrcLocation, setPartsSrcLocation] = useState<string>('WH-SHI/RM');
  const [removedLocation, setRemovedLocation] = useState<string>('WH-SHI/Repair-Removed');
  const [recycleLocation, setRecycleLocation] = useState<string>('WH-SHI/Repair-Recycle');
  const [diagnosis, setDiagnosis] = useState<string>('');
  const [internalNotes, setInternalNotes] = useState<string>('');
  const [quotationNotes, setQuotationNotes] = useState<string>('');
  const [lines, setLines] = useState<RepairOrderLineRow[]>([]);
  const [operations, setOperations] = useState<RepairOrderOperationRow[]>([]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (printMenuRef.current && !printMenuRef.current.contains(e.target as Node)) {
        setShowPrintMenu(false);
      }
      if (actionMenuRef.current && !actionMenuRef.current.contains(e.target as Node)) {
        setShowActionMenu(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  useEffect(() => {
    setFormError(null);
    setHighlightMissingLot(false);
    setShowPrintMenu(false);
    setShowActionMenu(false);
    if (isNew) {
      setDescription('');
      setPartnerId('');
      setDeliveryAddress('');
      setInvoiceAddress('');
      setProductId('');
      setLotId('');
      setLotNumber('');
      setExpiryDate('');
      setQty('1');
      setUom('Unit');
      setPriority('normal');
      setUnderWarranty(false);
      setWarrantyExpiryDate('');
      setInvoiceMethod('none');
      setPricelistId('');
      setScheduledDate(todayIso());
      setTags('');
      setResponsibleUserId(currentUserId ? String(currentUserId) : '');
      setSourceCustomerDoId('');
      setProductSrcLocation(settings?.repairDefaultSrcLocation || 'WH-SHI/Quarantine');
      setProductDestLocation(settings?.repairDefaultDestLocation || 'WH-SHI/FG');
      setPartsSrcLocation(settings?.repairDefaultPartsLocation || 'WH-SHI/RM');
      setRemovedLocation(settings?.repairDefaultRemovedLocation || 'WH-SHI/Repair-Removed');
      setRecycleLocation(settings?.repairDefaultRecycleLocation || 'WH-SHI/Repair-Recycle');
      setDiagnosis('');
      setInternalNotes('');
      setQuotationNotes('');
      setLines([]);
      setOperations([]);
      setActiveTab('parts');
      return;
    }
    if (detail) {
      setDescription(detail.description || '');
      setPartnerId(detail.partnerId ? String(detail.partnerId) : '');
      setDeliveryAddress(detail.deliveryAddress || '');
      setInvoiceAddress(detail.invoiceAddress || '');
      setProductId(String(detail.productId));
      setLotId(detail.lotId ? String(detail.lotId) : '');
      setLotNumber(detail.lotNumber || '');
      setExpiryDate(detail.expiryDate || '');
      setQty(String(Number(detail.qty || 1)));
      setUom(detail.uom || 'Unit');
      setPriority(detail.priority || 'normal');
      setUnderWarranty(Boolean(detail.underWarranty));
      setWarrantyExpiryDate(detail.warrantyExpiryDate || '');
      setInvoiceMethod((detail.invoiceMethod as RepairInvoiceMethod) || 'none');
      setPricelistId(detail.pricelistId ? String(detail.pricelistId) : '');
      setScheduledDate(detail.scheduledDate || todayIso());
      setTags(detail.tags || '');
      setResponsibleUserId(detail.responsibleUserId ? String(detail.responsibleUserId) : '');
      setSourceCustomerDoId(detail.sourceCustomerDoId ? String(detail.sourceCustomerDoId) : '');
      setProductSrcLocation(detail.productSrcLocation || 'WH-SHI/Quarantine');
      setProductDestLocation(detail.productDestLocation || 'WH-SHI/FG');
      setPartsSrcLocation(detail.partsSrcLocation || 'WH-SHI/RM');
      setRemovedLocation(detail.removedLocation || 'WH-SHI/Repair-Removed');
      setRecycleLocation(detail.recycleLocation || 'WH-SHI/Repair-Recycle');
      setDiagnosis(detail.diagnosis || '');
      setInternalNotes(detail.internalNotes || '');
      setQuotationNotes(detail.quotationNotes || '');
      setLines(detail.lines || []);
      setOperations(detail.operations || []);
      savedSnapshotRef.current = JSON.stringify({
        description: (detail.description || '').trim(),
        partnerId: detail.partnerId ? String(detail.partnerId) : '',
        deliveryAddress: (detail.deliveryAddress || '').trim(),
        invoiceAddress: (detail.invoiceAddress || '').trim(),
        productId: String(detail.productId),
        lotId: detail.lotId ? String(detail.lotId) : '',
        lotNumber: (detail.lotNumber || '').trim(),
        expiryDate: (detail.expiryDate || '').trim(),
        qty: Number(detail.qty || 1),
        uom: (detail.uom || 'Unit').trim(),
        priority: detail.priority || 'normal',
        underWarranty: Boolean(detail.underWarranty),
        warrantyExpiryDate: (detail.warrantyExpiryDate || '').trim(),
        invoiceMethod: (detail.invoiceMethod as RepairInvoiceMethod) || 'none',
        pricelistId: detail.pricelistId ? String(detail.pricelistId) : '',
        scheduledDate: detail.scheduledDate || todayIso(),
        tags: (detail.tags || '').trim(),
        responsibleUserId: detail.responsibleUserId ? String(detail.responsibleUserId) : '',
        sourceCustomerDoId: detail.sourceCustomerDoId ? String(detail.sourceCustomerDoId) : '',
        productSrcLocation: detail.productSrcLocation || 'WH-SHI/Quarantine',
        productDestLocation: detail.productDestLocation || 'WH-SHI/FG',
        partsSrcLocation: detail.partsSrcLocation || 'WH-SHI/RM',
        removedLocation: detail.removedLocation || 'WH-SHI/Repair-Removed',
        recycleLocation: detail.recycleLocation || 'WH-SHI/Repair-Recycle',
        diagnosis: (detail.diagnosis || '').trim(),
        internalNotes: (detail.internalNotes || '').trim(),
        quotationNotes: (detail.quotationNotes || '').trim(),
        lines: (detail.lines || []).map((l) => ({
          lineType: l.lineType,
          productId: l.productId,
          description: (l.description || '').trim(),
          lotId: l.lotId || null,
          lotNumber: (l.lotNumber || '').trim(),
          expiryDate: (l.expiryDate || '').trim(),
          qtyDemand: Number(l.qtyDemand || 1),
          uom: (l.uom || 'Unit').trim(),
          srcLocation: (l.srcLocation || '').trim(),
          destLocation: (l.destLocation || '').trim(),
          unitCost: Math.round(Number(l.unitCost || 0)),
          unitPrice: Number(l.unitPrice || 0),
          taxId: l.taxId || null,
          notes: (l.notes || '').trim(),
        })),
        operations: (detail.operations || []).map((op) => ({
          productId: op.productId,
          description: (op.description || '').trim(),
          qty: Number(op.qty || 1),
          uom: (op.uom || 'Unit').trim(),
          unitPrice: Number(op.unitPrice || 0),
          taxId: op.taxId || null,
        })),
      });
    }
  }, [isNew, detail, settings, currentUserId]);

  const currentState: RepairState = isNew ? 'quotation' : normalizeRepairUiState(detail?.state);
  const isEditable = (isNew || currentState === 'quotation') && permissions.canCreate;

  const taxes = lookups.taxes ?? [];
  const pricelists = lookups.pricelists ?? [];

  const effectiveWarranty = useMemo(
    () =>
      computeClientWarrantyActive({
        warrantyExpiryDate,
        scheduledDate,
        underWarranty,
      }),
    [warrantyExpiryDate, scheduledDate, underWarranty]
  );

  const selectedProduct = useMemo(
    () => lookups.products.find((p) => String(p.id) === productId) ?? null,
    [lookups.products, productId]
  );

  const mainProductLots = useMemo(() => {
    if (!productId) return [];
    return lookups.lots.filter((l) => String(l.productId) === productId);
  }, [lookups.lots, productId]);

  const getTaxInfo = (taxId: number | null | undefined) => {
    if (!taxId) return null;
    return taxes.find((tx) => tx.id === taxId) ?? null;
  };

  const getLotAvailable = (lot: RepairLookupsPayload['lots'][number]): number =>
    Math.max(0, Number(lot.qtyOnHand || 0) - Number(lot.qtyReserved || 0));

  const getLineAvailability = (line: RepairOrderLineRow): number => {
    if (line.lotId) {
      const lot = lookups.lots.find((l) => l.id === line.lotId);
      if (lot) {
        return lot.stockStatus === 'rejected' || lot.stockStatus === 'quarantine'
          ? 0
          : getLotAvailable(lot);
      }
      return Number(line.availableQty ?? 0);
    }
    const matching = lookups.lots.filter(
      (l) =>
        l.productId === line.productId &&
        l.stockStatus !== 'rejected' &&
        l.stockStatus !== 'quarantine'
    );
    if (matching.length === 0) return Number(line.availableQty ?? 0);
    return matching.reduce((sum, l) => sum + getLotAvailable(l), 0);
  };

  const clientShortages = useMemo<RepairShortageItem[]>(() => {
    const serverShortages = detail?.shortages ?? [];
    if (!isEditable && serverShortages.length > 0) return serverShortages;
    return lines
      .filter((l) => l.lineType === 'add' && l.productId > 0)
      .map((l, idx) => {
        const avail = getLineAvailability(l);
        const need = Number(l.qtyDemand || 0);
        const prod = lookups.products.find((p) => p.id === l.productId);
        return {
          lineId: l.id ?? idx + 1,
          productId: l.productId,
          productName: l.productName || prod?.name || `#${l.productId}`,
          neededQty: need,
          availableQty: avail,
        };
      })
      .filter((s) => s.neededQty > s.availableQty + 0.0001);
  }, [detail?.shortages, isEditable, lines, lookups.lots, lookups.products]);

  const totals = useMemo(() => {
    let untaxed = 0;
    let tax = 0;
    let total = 0;
    for (const l of lines) {
      if (l.lineType !== 'add') continue;
      const tx = getTaxInfo(l.taxId);
      const calc = computeClientLineAmounts({
        qty: Number(l.qtyDemand || 0),
        unitPrice: Number(l.unitPrice || 0),
        taxRate: tx ? Number(tx.rate) : Number(l.taxRate || 0),
        priceInclude: tx ? Boolean(tx.priceInclude) : Boolean(l.taxPriceInclude),
        underWarranty: effectiveWarranty,
      });
      untaxed += calc.subtotal;
      tax += calc.tax;
      total += calc.total;
    }
    for (const op of operations) {
      const tx = getTaxInfo(op.taxId);
      const calc = computeClientLineAmounts({
        qty: Number(op.qty || 0),
        unitPrice: Number(op.unitPrice || 0),
        taxRate: tx ? Number(tx.rate) : Number(op.taxRate || 0),
        priceInclude: tx ? Boolean(tx.priceInclude) : Boolean(op.taxPriceInclude),
        underWarranty: effectiveWarranty,
      });
      untaxed += calc.subtotal;
      tax += calc.tax;
      total += calc.total;
    }
    return {
      untaxed: Math.round(untaxed * 100) / 100,
      tax: Math.round(tax * 100) / 100,
      total: Math.round(total * 100) / 100,
    };
  }, [lines, operations, taxes, effectiveWarranty]);

  const linkedInvoices = detail?.invoices ?? [];
  const hasConfirmedQuotation = Boolean(
    detail?.quotationSo &&
      ['confirmed', 'locked', 'delivered', 'delivered_unlocked', 'invoiced', 'invoiced_unlocked'].includes(
        detail.quotationSo.state
      )
  );
  const hasActiveInvoice = linkedInvoices.some((inv) => inv.state !== 'cancelled');
  const isBeforeRepairBlocked = Boolean(
    !isNew &&
      currentState === 'quotation' &&
      invoiceMethod === 'before_repair' &&
      !effectiveWarranty &&
      totals.total > 0.001 &&
      !hasConfirmedQuotation &&
      !hasActiveInvoice
  );

  const canDelete = Boolean(
    !isNew &&
      currentState === 'quotation' &&
      permissions.canCancel &&
      !detail?.quotationSoId &&
      linkedInvoices.length === 0 &&
      !detail?.qcInspectionId &&
      (detail?.stockMoves?.length ?? 0) === 0
  );

  const handlePartnerChange = (
    nextPartnerId: string,
    lookupPartner?: LookupPartnerItem | null
  ) => {
    setPartnerId(nextPartnerId);
    const partner = lookups.partners.find((p) => String(p.id) === nextPartnerId);
    const addr = lookupPartner?.address ?? partner?.address;
    if (addr) {
      if (!deliveryAddress.trim()) setDeliveryAddress(addr);
      if (!invoiceAddress.trim()) setInvoiceAddress(addr);
    }
  };

  const handleMainProductChange = (
    nextProdId: string,
    lookupProd?: LookupProductItem | null
  ) => {
    setProductId(nextProdId);
    setLotId('');
    setLotNumber('');
    setExpiryDate('');
    const prod = lookups.products.find((p) => String(p.id) === nextProdId);
    const resolvedUom = lookupProd?.uom || prod?.uom;
    if (resolvedUom) setUom(resolvedUom);
  };

  const handleMainLotChange = (
    nextLotId: string,
    lookupLot?: LookupLotItem | null
  ) => {
    setLotId(nextLotId);
    const lot = mainProductLots.find((l) => String(l.id) === nextLotId);
    const resolvedLotNum = lookupLot?.lotNumber ?? lot?.lotNumber ?? '';
    const resolvedExp = lookupLot?.expiryDate ?? lot?.expiryDate ?? '';
    if (resolvedLotNum) {
      setLotNumber(resolvedLotNum);
      setExpiryDate(resolvedExp);
    } else {
      setLotNumber('');
      setExpiryDate('');
    }
  };

  const defaultDestForType = (lt: RepairLineType): string => {
    if (lt === 'remove') return removedLocation;
    if (lt === 'recycle') return recycleLocation;
    return REPAIR_CONSUMPTION_LOCATION;
  };

  const defaultSrcForType = (lt: RepairLineType): string => {
    if (lt === 'add') return partsSrcLocation;
    return productSrcLocation;
  };

  const handleAddPartLine = () => {
    setLines((prev) => [
      ...prev,
      {
        lineType: 'add',
        productId: 0,
        productName: null,
        productSku: null,
        description: null,
        lotId: null,
        lotNumber: null,
        expiryDate: null,
        qtyDemand: 1,
        uom: 'Unit',
        srcLocation: partsSrcLocation,
        destLocation: REPAIR_CONSUMPTION_LOCATION,
        unitCost: 0,
        unitPrice: 0,
        taxId: null,
        notes: null,
      },
    ]);
  };

  const handleUpdateLine = (index: number, patch: Partial<RepairOrderLineRow>) => {
    setLines((prev) =>
      prev.map((line, i) => {
        if (i !== index) return line;
        const next = { ...line, ...patch };
        if (patch.lineType && patch.lineType !== line.lineType) {
          next.srcLocation = defaultSrcForType(patch.lineType);
          next.destLocation = defaultDestForType(patch.lineType);
        }
        return next;
      })
    );
  };

  const handleRemoveLine = (index: number) => {
    setLines((prev) => prev.filter((_, i) => i !== index));
  };

  const handleAddOperation = () => {
    setOperations((prev) => [
      ...prev,
      {
        productId: 0,
        productName: null,
        productSku: null,
        description: null,
        qty: 1,
        uom: 'Unit',
        unitPrice: 0,
        taxId: null,
      },
    ]);
  };

  const handleUpdateOperation = (index: number, patch: Partial<RepairOrderOperationRow>) => {
    setOperations((prev) =>
      prev.map((op, i) => (i === index ? { ...op, ...patch } : op))
    );
  };

  const handleRemoveOperation = (index: number) => {
    setOperations((prev) => prev.filter((_, i) => i !== index));
  };

  const currentSnapshot = useMemo(
    () =>
      JSON.stringify({
        description: description.trim(),
        partnerId,
        deliveryAddress: deliveryAddress.trim(),
        invoiceAddress: invoiceAddress.trim(),
        productId,
        lotId,
        lotNumber: lotNumber.trim(),
        expiryDate: expiryDate.trim(),
        qty: Number(qty || 1),
        uom: (uom || 'Unit').trim(),
        priority,
        underWarranty,
        warrantyExpiryDate: warrantyExpiryDate.trim(),
        invoiceMethod,
        pricelistId,
        scheduledDate: scheduledDate || todayIso(),
        tags: tags.trim(),
        responsibleUserId,
        sourceCustomerDoId,
        productSrcLocation,
        productDestLocation,
        partsSrcLocation,
        removedLocation,
        recycleLocation,
        diagnosis: diagnosis.trim(),
        internalNotes: internalNotes.trim(),
        quotationNotes: quotationNotes.trim(),
        lines: lines.map((l) => ({
          lineType: l.lineType,
          productId: l.productId,
          description: (l.description || '').trim(),
          lotId: l.lotId || null,
          lotNumber: (l.lotNumber || '').trim(),
          expiryDate: (l.expiryDate || '').trim(),
          qtyDemand: Number(l.qtyDemand || 1),
          uom: (l.uom || 'Unit').trim(),
          srcLocation: (l.srcLocation || '').trim(),
          destLocation: (l.destLocation || '').trim(),
          unitCost: Math.round(Number(l.unitCost || 0)),
          unitPrice: Number(l.unitPrice || 0),
          taxId: l.taxId || null,
          notes: (l.notes || '').trim(),
        })),
        operations: operations.map((op) => ({
          productId: op.productId,
          description: (op.description || '').trim(),
          qty: Number(op.qty || 1),
          uom: (op.uom || 'Unit').trim(),
          unitPrice: Number(op.unitPrice || 0),
          taxId: op.taxId || null,
        })),
      }),
    [
      description,
      partnerId,
      deliveryAddress,
      invoiceAddress,
      productId,
      lotId,
      lotNumber,
      expiryDate,
      qty,
      uom,
      priority,
      underWarranty,
      warrantyExpiryDate,
      invoiceMethod,
      pricelistId,
      scheduledDate,
      tags,
      responsibleUserId,
      sourceCustomerDoId,
      productSrcLocation,
      productDestLocation,
      partsSrcLocation,
      removedLocation,
      recycleLocation,
      diagnosis,
      internalNotes,
      quotationNotes,
      lines,
      operations,
    ]
  );

  const isDirty = !isNew && isEditable && Boolean(savedSnapshotRef.current) && currentSnapshot !== savedSnapshotRef.current;

  const performSave = async (): Promise<boolean> => {
    setFormError(null);
    const parsedProdId = Number(productId);
    if (!parsedProdId) {
      setFormError(t('repair.err.productRequired'));
      return false;
    }
    const parsedQty = Number(qty);
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      setFormError(t('repair.err.qtyPositive'));
      return false;
    }
    if (selectedProduct?.requiresLot && !lotId && !lotNumber.trim()) {
      setFormError(t('repair.err.lotRequiredForProduct'));
      return false;
    }

    const validLines = lines
      .filter((l) => l.productId > 0)
      .map((l) => ({
        lineType: l.lineType,
        productId: l.productId,
        description: l.description?.trim() || null,
        lotId: l.lotId || null,
        lotNumber: l.lotNumber || null,
        expiryDate: l.expiryDate || null,
        qtyDemand: Math.max(0.001, Number(l.qtyDemand || 1)),
        uom: l.uom || 'Unit',
        srcLocation: l.srcLocation?.trim() || defaultSrcForType(l.lineType),
        destLocation:
          l.lineType === 'add'
            ? REPAIR_CONSUMPTION_LOCATION
            : l.destLocation?.trim() || defaultDestForType(l.lineType),
        unitCost: Math.max(0, Math.round(Number(l.unitCost || 0))),
        unitPrice: effectiveWarranty ? 0 : Math.max(0, Number(l.unitPrice || 0)),
        taxId: l.taxId || null,
        notes: l.notes?.trim() || null,
      }));

    const validOperations = operations
      .filter((op) => op.productId > 0)
      .map((op) => ({
        productId: op.productId,
        description: op.description?.trim() || null,
        qty: Math.max(0.001, Number(op.qty || 1)),
        uom: op.uom || 'Unit',
        unitPrice: effectiveWarranty ? 0 : Math.max(0, Number(op.unitPrice || 0)),
        taxId: op.taxId || null,
      }));

    const res = await onSave({
      description: description.trim() || null,
      partnerId: partnerId ? Number(partnerId) : null,
      deliveryAddress: deliveryAddress.trim() || null,
      invoiceAddress: invoiceAddress.trim() || null,
      productId: parsedProdId,
      lotId: lotId ? Number(lotId) : null,
      lotNumber: lotNumber.trim() || null,
      expiryDate: expiryDate.trim() || null,
      qty: parsedQty,
      uom: uom.trim() || 'Unit',
      priority,
      underWarranty: effectiveWarranty,
      warrantyExpiryDate: warrantyExpiryDate.trim() || null,
      invoiceMethod,
      pricelistId: pricelistId ? Number(pricelistId) : null,
      scheduledDate: scheduledDate || todayIso(),
      tags: tags.trim() || null,
      responsibleUserId: responsibleUserId ? Number(responsibleUserId) : null,
      sourceCustomerDoId: sourceCustomerDoId ? Number(sourceCustomerDoId) : null,
      sourceRejectId: detail?.sourceRejectId ?? null,
      productSrcLocation,
      productDestLocation,
      partsSrcLocation,
      removedLocation,
      recycleLocation,
      diagnosis: diagnosis.trim() || null,
      internalNotes: internalNotes.trim() || null,
      quotationNotes: quotationNotes.trim() || null,
      lines: validLines,
      operations: validOperations,
    });
    if (res === false) {
      return false;
    }
    savedSnapshotRef.current = currentSnapshot;
    return true;
  };

  const handleSaveClick = async () => {
    await performSave();
  };

  const runWithAutoSave = async (
    action: RepairWorkflowAction,
    options?: { confirmEmpty?: boolean }
  ): Promise<{ ok: boolean; code?: string; message?: string; invoiceId?: number }> => {
    if (isDirty) {
      const saved = await performSave();
      if (!saved) {
        return { ok: false };
      }
    }
    const res = await onAction(action, options);
    if (res && !res.ok && res.message) {
      setFormError(res.message);
    }
    return res ?? { ok: true };
  };

  const missingLotLineIndices = useMemo(() => {
    const set = new Set<number>();
    lines.forEach((l, idx) => {
      if (l.lineType === 'add' && Number(l.qtyDemand || 0) > 0 && !l.lotId) {
        set.add(idx);
      }
    });
    return set;
  }, [lines]);

  const handleConfirmClick = () => {
    if (isBeforeRepairBlocked) {
      setFormError(t('repair.notice.beforeRepairBlocked'));
      return;
    }
    if (clientShortages.length > 0) {
      setShowShortageModal(true);
      return;
    }
    void runWithAutoSave('confirm');
  };

  const handleEndClick = async (confirmEmpty = false) => {
    if (missingLotLineIndices.size > 0) {
      const names = Array.from(
        new Set(
          Array.from(missingLotLineIndices).map((idx) => {
            const l = lines[idx];
            const prod = lookups.products.find((p) => p.id === l.productId);
            return l.productName || prod?.name || l.description || `#${l.productId}`;
          })
        )
      );
      setHighlightMissingLot(true);
      setActiveTab('parts');
      setFormError(t('err.repair.lotRequired', { product: names.join(', ') }));
      return;
    }
    setHighlightMissingLot(false);
    const res = await runWithAutoSave('end', confirmEmpty ? { confirmEmpty: true } : undefined);
    if (res && !res.ok && res.code === 'err.repair.lotRequired') {
      setHighlightMissingLot(true);
      setActiveTab('parts');
      setFormError(res.message || t('err.repair.lotRequired', { product: '-' }));
    } else if (res && !res.ok && res.code === 'err.repair.emptyEndWarning') {
      setShowEmptyEndModal(true);
    }
  };

  const linkedSoId = detail?.quotationSoId ?? detail?.sourceSoId ?? null;
  const linkedSoCount = (detail?.sourceSoId ? 1 : 0) + (detail?.quotationSoId ? 1 : 0);

  if (loading && !isNew) {
    return (
      <div className="p-6 space-y-4 animate-pulse motion-reduce:animate-none" aria-busy="true">
        <div className="h-10 w-80 bg-slate-200 dark:bg-slate-800 rounded" />
        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_340px] gap-5">
          <div className="h-[560px] bg-slate-200/80 dark:bg-slate-800/80 rounded-md" />
          <div className="h-[440px] bg-slate-200/70 dark:bg-slate-800/70 rounded-md" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-48px)] w-full bg-transparent flex flex-col">
      {/* Top Action & Status Bar */}
      <div className="sticky top-12 z-20 px-4 py-2.5 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            className="px-2.5 py-1.5 text-xs font-medium rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 inline-flex items-center gap-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{t('repair.action.back')}</span>
          </button>

          {isEditable && (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleSaveClick()}
              className="px-3 py-1.5 text-xs font-semibold rounded text-white inline-flex items-center gap-1.5 disabled:opacity-60"
              style={{ backgroundColor: accentColor }}
            >
              {busyAction === 'save' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>{t('common.save')}</span>
            </button>
          )}

          {!isNew && currentState === 'quotation' && permissions.canConfirm && (
            <button
              type="button"
              disabled={busyAction !== null || isBeforeRepairBlocked}
              title={isBeforeRepairBlocked ? t('repair.notice.beforeRepairBlocked') : undefined}
              onClick={handleConfirmClick}
              className="px-3 py-1.5 text-xs font-semibold rounded bg-sky-600 hover:bg-sky-700 text-white inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              {busyAction === 'confirm' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
              <span>{t('repair.action.confirm')}</span>
            </button>
          )}

          {!isNew && currentState === 'confirmed' && permissions.canStart && (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void runWithAutoSave('start')}
              className="px-3 py-1.5 text-xs font-semibold rounded bg-amber-600 hover:bg-amber-700 text-white inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              {busyAction === 'start' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
              <span>{t('repair.action.start')}</span>
            </button>
          )}

          {!isNew && currentState === 'under_repair' && permissions.canEnd && (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleEndClick()}
              className="px-3 py-1.5 text-xs font-semibold rounded bg-emerald-600 hover:bg-emerald-700 text-white inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              {busyAction === 'end' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
              <span>{t('repair.action.end')}</span>
            </button>
          )}

          {/* Print Dropdown */}
          {!isNew && (
            <div className="relative" ref={printMenuRef}>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => setShowPrintMenu((v) => !v)}
                className="px-2.5 py-1.5 text-xs font-medium rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                {busyAction === 'pdf' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Printer className="w-3.5 h-3.5" />}
                <span>{t('repair.action.print')}</span>
                <ChevronDown className="w-3 h-3 opacity-70" />
              </button>
              {showPrintMenu && (
                <div className="absolute left-0 mt-1 w-48 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-lg py-1 z-30 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setShowPrintMenu(false);
                      void onPrintPdf();
                    }}
                    className="w-full text-left px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 inline-flex items-center gap-2"
                  >
                    <FileText className="w-3.5 h-3.5 text-slate-500" />
                    <span>{t('repair.action.printPdf')}</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Action Dropdown */}
          {!isNew && (
            <div className="relative" ref={actionMenuRef}>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => setShowActionMenu((v) => !v)}
                className="px-2.5 py-1.5 text-xs font-medium rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                <MoreHorizontal className="w-3.5 h-3.5" />
                <span>{t('repair.action.menu')}</span>
                <ChevronDown className="w-3 h-3 opacity-70" />
              </button>
              {showActionMenu && (
                <div className="absolute left-0 mt-1 w-52 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-lg py-1 z-30 text-xs">
                  {!detail?.quotationSoId && currentState !== 'cancel' && permissions.canCreateQuotation && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowActionMenu(false);
                        void runWithAutoSave('create_quotation');
                      }}
                      className="w-full text-left px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 inline-flex items-center gap-2"
                    >
                      <ShoppingCart className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>{t('repair.action.createQuotation')}</span>
                    </button>
                  )}
                  {currentState !== 'cancel' && permissions.canCreateQuotation && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowActionMenu(false);
                        void runWithAutoSave('create_invoice');
                      }}
                      className="w-full text-left px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 inline-flex items-center gap-2"
                    >
                      <Receipt className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                      <span>{t('repair.action.createInvoice')}</span>
                    </button>
                  )}
                  {currentState === 'cancel' && permissions.canCancel && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowActionMenu(false);
                        void runWithAutoSave('set_to_quotation');
                      }}
                      className="w-full text-left px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 inline-flex items-center gap-2"
                    >
                      <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
                      <span>{t('repair.action.setToQuotation')}</span>
                    </button>
                  )}
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowActionMenu(false);
                        void onDelete();
                      }}
                      className="w-full text-left px-3 py-2 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400 inline-flex items-center gap-2 border-t border-slate-100 dark:border-slate-700 mt-1 pt-2"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{t('common.delete')}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {!isNew &&
            ['quotation', 'confirmed', 'under_repair', 'to_be_invoiced'].includes(currentState) &&
            permissions.canCancel && (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void runWithAutoSave('cancel')}
                className="px-2.5 py-1.5 text-xs font-medium rounded border border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1 disabled:opacity-60"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>{t('repair.action.cancel')}</span>
              </button>
            )}
        </div>

        {/* Odoo Status Pipeline */}
        <div className="flex flex-wrap items-center gap-1" aria-label={t('repair.col.status')}>
          {currentState === 'cancel' ? (
            <span className={`px-2.5 py-1 text-[11px] font-semibold rounded border ${getRepairStateBadgeClass('cancel')}`}>
              {t('repair.state.cancel')}
            </span>
          ) : (
            STATUS_FLOW.map((st, idx) => {
              const active = st === currentState;
              const passed = STATUS_FLOW.indexOf(currentState) > idx;
              return (
                <div key={st} className="flex items-center gap-1">
                  <span
                    className={`px-2.5 py-1 text-[11px] font-semibold rounded border transition-colors whitespace-nowrap ${
                      active
                        ? 'text-white border-transparent shadow-xs'
                        : passed
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-700/50'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border-slate-200 dark:border-slate-700'
                    }`}
                    style={active ? { backgroundColor: accentColor } : undefined}
                  >
                    {t(getRepairStateLabelKey(st))}
                  </span>
                  {idx < STATUS_FLOW.length - 1 && (
                    <span className="text-slate-300 dark:text-slate-600 text-[10px]">›</span>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Main Content + Chatter */}
      <div className="flex-1 w-full p-4 sm:p-5 grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_340px] gap-5 items-start">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md shadow-sm overflow-hidden">
          {/* Smart Buttons Row */}
          {!isNew && detail && (
            <div className="px-5 py-2.5 border-b border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 flex flex-wrap items-center justify-end gap-2">
              {linkedSoCount > 0 && (
                <button
                  type="button"
                  onClick={() => linkedSoId && onJumpToSalesOrder?.(linkedSoId)}
                  className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs inline-flex items-center gap-2 text-slate-800 dark:text-slate-100"
                >
                  <ShoppingCart className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span className="font-semibold tabular-nums">{linkedSoCount}</span>
                  <span>{t('repair.smart.saleOrder')}</span>
                </button>
              )}
              {linkedInvoices.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    if (linkedInvoices.length === 1 && onJumpToInvoice) {
                      onJumpToInvoice(linkedInvoices[0].id);
                    } else {
                      setShowInvoicesModal(true);
                    }
                  }}
                  className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs inline-flex items-center gap-2 text-slate-800 dark:text-slate-100"
                >
                  <Receipt className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                  <span className="font-semibold tabular-nums">{linkedInvoices.length}</span>
                  <span>
                    {linkedInvoices.length === 1
                      ? `${t('repair.smart.invoiceSingle')} (${linkedInvoices[0].invoiceNumber})`
                      : t('repair.smart.invoices')}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowMovesModal(true)}
                className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs inline-flex items-center gap-2 text-slate-800 dark:text-slate-100"
              >
                <ArrowRightLeft className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                <span className="font-semibold tabular-nums">{detail.stockMoves?.length ?? 0}</span>
                <span>{t('repair.smart.stockMoves')}</span>
              </button>
              {detail.qcInspection && (
                <span className="px-3 py-1.5 rounded border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 text-xs inline-flex items-center gap-1.5 text-amber-800 dark:text-amber-300">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span className="font-mono font-semibold">{detail.qcInspection.inspectionNumber}</span>
                </span>
              )}
            </div>
          )}

          <div className="p-5 sm:p-6 space-y-6">
            {formError && (
              <div className="rounded border border-rose-200 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
                <span>{formError}</span>
                <button type="button" onClick={() => setFormError(null)} aria-label={t('common.close')}>
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {isBeforeRepairBlocked && (
              <div className="rounded border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 px-3 py-2.5 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{t('repair.notice.beforeRepairBlocked')}</span>
              </div>
            )}

            {!permissions.isPhysicalCompany && (
              <div className="rounded border border-amber-200 dark:border-amber-700/60 bg-amber-50/80 dark:bg-amber-950/30 px-3 py-2 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{t('repair.notice.tradingReadOnlyPhysical')}</span>
              </div>
            )}

            {/* Header Title */}
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  {t('repair.form.subtitle')}
                </div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 font-mono">
                  {isNew ? t('repair.form.newNumber') : detail?.repairNumber}
                </h1>
              </div>
              {effectiveWarranty && (
                <span className="px-2.5 py-1 rounded border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 text-xs font-semibold inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>{t('repair.field.warrantyBadge')}</span>
                </span>
              )}
            </div>

            {/* Repair Description */}
            <div className="text-xs">
              <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                {t('repair.field.description')}
              </label>
              <input
                type="text"
                disabled={!isEditable}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={t('repair.ph.description')}
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-70"
              />
            </div>

            {/* Two-Column Odoo Form Header */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4 text-xs">
              {/* Left Column */}
              <div className="space-y-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    {t('repair.field.product')} *
                  </label>
                  <div className="px-3 py-1 border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800">
                    <OdooMany2One<LookupProductItem>
                      entity="products"
                      source="repair"
                      disabled={!isEditable}
                      value={productId ? Number(productId) : null}
                      selectedLabel={
                        selectedProduct
                          ? `[${selectedProduct.sku}] ${selectedProduct.name}`
                          : detail?.product?.name
                            ? `${detail.product.sku ? `[${detail.product.sku}] ` : ''}${detail.product.name}`
                            : ''
                      }
                      placeholder={t('repair.ph.selectProduct')}
                      modalTitle={t('repair.field.product')}
                      getLabel={(p) => `[${p.sku}] ${p.name}`}
                      getSublabel={(p) => p.uom || undefined}
                      onChange={(nextId, item) =>
                        handleMainProductChange(nextId ? String(nextId) : '', item)
                      }
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                      {t('repair.field.qty')} *
                    </label>
                    <input
                      type="number"
                      min="0.001"
                      step="0.001"
                      disabled={!isEditable}
                      value={qty}
                      onChange={(e) => setQty(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono disabled:opacity-70"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                      {t('repair.field.uom')}
                    </label>
                    <input
                      type="text"
                      disabled={!isEditable}
                      value={uom}
                      onChange={(e) => setUom(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-70"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    {t('repair.field.lot')}
                    {selectedProduct?.requiresLot ? ' *' : ''}
                  </label>
                  <div className="px-3 py-1 border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800">
                    <OdooMany2One<LookupLotItem>
                      entity="lots"
                      source="repair"
                      allowClear
                      disabled={!isEditable || !productId}
                      value={lotId ? Number(lotId) : null}
                      selectedLabel={
                        lotNumber ||
                        mainProductLots.find((l) => String(l.id) === lotId)?.lotNumber ||
                        ''
                      }
                      extraParams={productId ? { productId: Number(productId) } : undefined}
                      placeholder={t('repair.ph.selectLot')}
                      modalTitle={t('repair.field.lot')}
                      getLabel={(l) => `${l.lotNumber} — ${l.warehouseLocation}`}
                      getSublabel={(l) =>
                        `${formatQty(Math.max(0, Number(l.qtyOnHand) - Number(l.qtyReserved || 0)))}`
                      }
                      onChange={(nextId, item) =>
                        handleMainLotChange(nextId ? String(nextId) : '', item)
                      }
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    {t('repair.field.partner')}
                  </label>
                  <div className="px-3 py-1 border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800">
                    <OdooMany2One<LookupPartnerItem>
                      entity="partners"
                      source="repair"
                      allowClear
                      disabled={!isEditable}
                      value={partnerId ? Number(partnerId) : null}
                      selectedLabel={
                        lookups.partners.find((p) => String(p.id) === partnerId)?.name ||
                        detail?.partner?.name ||
                        ''
                      }
                      extraParams={REPAIR_PARTNER_PARAMS}
                      placeholder={t('repair.ph.selectPartner')}
                      modalTitle={t('repair.field.partner')}
                      getLabel={(p) => p.name}
                      getSublabel={(p) => p.city || p.email || undefined}
                      onChange={(nextId, item) =>
                        handlePartnerChange(nextId ? String(nextId) : '', item)
                      }
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    {t('repair.field.deliveryAddress')}
                  </label>
                  <textarea
                    rows={2}
                    disabled={!isEditable}
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    placeholder={t('repair.ph.address')}
                    className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-70 resize-y"
                  />
                </div>

                {/* Sale Order & Return links */}
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                      {t('repair.field.saleOrder')}
                    </label>
                    {detail?.quotationSo || detail?.sourceSo ? (
                      <button
                        type="button"
                        onClick={() => linkedSoId && onJumpToSalesOrder?.(linkedSoId)}
                        className="w-full text-left px-3 py-2 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 font-mono text-emerald-700 dark:text-emerald-400 hover:underline truncate"
                      >
                        {detail.quotationSo?.orderNumber || detail.sourceSo?.orderNumber}
                      </button>
                    ) : (
                      <div className="px-3 py-2 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 text-slate-400">
                        -
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                      {t('repair.field.return')}
                    </label>
                    <select
                      disabled={!isEditable}
                      value={sourceCustomerDoId}
                      onChange={(e) => setSourceCustomerDoId(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono disabled:opacity-70"
                    >
                      <option value="">{t('repair.ph.none')}</option>
                      {lookups.customerDos.map((d) => (
                        <option key={d.id} value={String(d.id)}>
                          {d.suratJalanNumber}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {detail?.sourceReject && (
                  <div className="text-[11px] text-slate-600 dark:text-slate-300">
                    <span className="font-semibold">{t('repair.field.sourceReject')}: </span>
                    <span className="font-mono">{detail.sourceReject.rejectNumber}</span>
                  </div>
                )}
              </div>

              {/* Right Column */}
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                      {t('repair.field.scheduledDate')}
                    </label>
                    <input
                      type="date"
                      disabled={!isEditable}
                      value={scheduledDate}
                      onChange={(e) => setScheduledDate(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono disabled:opacity-70"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                      {t('repair.field.priority')}
                    </label>
                    <select
                      disabled={!isEditable}
                      value={priority}
                      onChange={(e) => setPriority(e.target.value as RepairPriority)}
                      className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-70"
                    >
                      <option value="normal">{t('repair.priority.normal')}</option>
                      <option value="urgent">{t('repair.priority.urgent')}</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    {t('repair.field.responsible')}
                  </label>
                  <select
                    disabled={!isEditable}
                    value={responsibleUserId}
                    onChange={(e) => setResponsibleUserId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-70"
                  >
                    <option value="">{t('repair.ph.selectResponsible')}</option>
                    {lookups.users.map((u) => (
                      <option key={u.id} value={String(u.id)}>
                        {u.displayName || u.email}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                      {t('repair.field.location')}
                    </label>
                    <input
                      type="text"
                      disabled={!isEditable}
                      value={productDestLocation}
                      onChange={(e) => setProductDestLocation(e.target.value)}
                      className="w-full px-3 py-2 font-mono border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-70"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                      {t('repair.field.company')}
                    </label>
                    <div className="px-3 py-2 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 text-slate-700 dark:text-slate-300 truncate">
                      {companyName || '-'}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                      {t('repair.field.warrantyExpiration')}
                    </label>
                    <input
                      type="date"
                      disabled={!isEditable}
                      value={warrantyExpiryDate}
                      onChange={(e) => setWarrantyExpiryDate(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono disabled:opacity-70"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                      {t('repair.field.invoiceMethod')}
                    </label>
                    <select
                      disabled={!isEditable}
                      value={invoiceMethod}
                      onChange={(e) => setInvoiceMethod(e.target.value as RepairInvoiceMethod)}
                      className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-70"
                    >
                      <option value="none">{t('repair.invoiceMethod.none')}</option>
                      <option value="before_repair">{t('repair.invoiceMethod.before_repair')}</option>
                      <option value="after_repair">{t('repair.invoiceMethod.after_repair')}</option>
                    </select>
                  </div>
                </div>

                {!warrantyExpiryDate && (
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      disabled={!isEditable}
                      checked={underWarranty}
                      onChange={(e) => setUnderWarranty(e.target.checked)}
                      className="rounded border-slate-300 dark:border-slate-600 accent-emerald-600"
                    />
                    <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
                      {t('repair.field.underWarranty')}
                    </span>
                  </label>
                )}

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    {t('repair.field.invoiceAddress')}
                  </label>
                  <textarea
                    rows={2}
                    disabled={!isEditable}
                    value={invoiceAddress}
                    onChange={(e) => setInvoiceAddress(e.target.value)}
                    placeholder={t('repair.ph.address')}
                    className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-70 resize-y"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                      {t('repair.field.pricelist')}
                    </label>
                    <select
                      disabled={!isEditable}
                      value={pricelistId}
                      onChange={(e) => setPricelistId(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-70"
                    >
                      <option value="">{t('repair.ph.none')}</option>
                      {pricelists.map((pl) => (
                        <option key={pl.id} value={String(pl.id)}>
                          {pl.name} ({pl.currencyCode})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                      {t('repair.field.tags')}
                    </label>
                    <input
                      type="text"
                      disabled={!isEditable}
                      value={tags}
                      onChange={(e) => setTags(e.target.value)}
                      placeholder={t('repair.ph.tags')}
                      className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-70"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Collapsible Warehouse Locations */}
            <div className="border-t border-slate-200 dark:border-slate-700 pt-3">
              <button
                type="button"
                onClick={() => setShowExtraLocations((v) => !v)}
                className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 inline-flex items-center gap-1"
              >
                <span>{t('repair.section.locations')}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${showExtraLocations ? 'rotate-180' : ''}`}
                />
              </button>
              {showExtraLocations && (
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
                  {[
                    { label: t('repair.loc.parts'), val: partsSrcLocation, set: setPartsSrcLocation },
                    { label: t('repair.loc.src'), val: productSrcLocation, set: setProductSrcLocation },
                    { label: t('repair.loc.dest'), val: productDestLocation, set: setProductDestLocation },
                    { label: t('repair.loc.removed'), val: removedLocation, set: setRemovedLocation },
                    { label: t('repair.loc.recycle'), val: recycleLocation, set: setRecycleLocation },
                  ].map((item) => (
                    <div key={item.label}>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                        {item.label}
                      </label>
                      <input
                        type="text"
                        disabled={!isEditable}
                        value={item.val}
                        onChange={(e) => item.set(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-[11px] font-mono border border-slate-300 dark:border-slate-600 rounded bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-75"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Tabs */}
            <div className="border-t border-slate-200 dark:border-slate-700 pt-4">
              <div className="flex flex-wrap items-center gap-4 border-b border-slate-200 dark:border-slate-700 mb-4">
                {(
                  [
                    { key: 'parts', label: `${t('repair.tab.parts')} (${lines.length})` },
                    { key: 'operations', label: `${t('repair.tab.operations')} (${operations.length})` },
                    { key: 'notes', label: t('repair.tab.notes') },
                    { key: 'quotation_notes', label: t('repair.tab.quotationNotes') },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveTab(tab.key)}
                    className={`pb-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap ${
                      activeTab === tab.key
                        ? 'text-slate-900 dark:text-slate-100'
                        : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                    }`}
                    style={activeTab === tab.key ? { borderColor: accentColor } : undefined}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Tab: Parts */}
              {activeTab === 'parts' && (
                <div className="space-y-3">
                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded">
                    <table className="w-full text-xs text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                          <th className="py-2 px-2 w-24">{t('repair.parts.type')}</th>
                          <th className="py-2 px-2 min-w-[160px]">{t('repair.parts.product')}</th>
                          <th className="py-2 px-2 min-w-[140px]">{t('repair.parts.description')}</th>
                          <th className="py-2 px-2 min-w-[130px]">{t('repair.parts.lot')}</th>
                          <th className="py-2 px-2 min-w-[115px]">{t('repair.parts.srcLocation')}</th>
                          <th className="py-2 px-2 min-w-[115px]">{t('repair.parts.destLocation')}</th>
                          <th className="py-2 px-2 w-20 text-right">{t('repair.parts.qty')}</th>
                          <th className="py-2 px-2 w-16">{t('repair.field.uom')}</th>
                          <th className="py-2 px-2 w-24 text-right">{t('repair.parts.price')}</th>
                          <th className="py-2 px-2 min-w-[100px]">{t('repair.parts.taxes')}</th>
                          <th className="py-2 px-2 w-24 text-right">{t('repair.parts.subtotal')}</th>
                          {isEditable && <th className="py-2 px-1.5 w-8" />}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {lines.length === 0 && (
                          <tr>
                            <td
                              colSpan={isEditable ? 12 : 11}
                              className="py-6 text-center text-slate-500 dark:text-slate-400"
                            >
                              {t('repair.parts.empty')}
                            </td>
                          </tr>
                        )}
                        {lines.map((line, idx) => {
                          const partLots = lookups.lots.filter((l) => l.productId === line.productId);
                          const availQty = getLineAvailability(line);
                          const needQty = Number(line.qtyDemand || 0);
                          const isShort = line.lineType === 'add' && needQty > availQty + 0.0001;
                          const tx = getTaxInfo(line.taxId);
                          const calc = computeClientLineAmounts({
                            qty: needQty,
                            unitPrice: Number(line.unitPrice || 0),
                            taxRate: tx ? Number(tx.rate) : Number(line.taxRate || 0),
                            priceInclude: tx ? Boolean(tx.priceInclude) : Boolean(line.taxPriceInclude),
                            underWarranty: effectiveWarranty,
                          });
                          const isMissingLotHighlight =
                            highlightMissingLot && missingLotLineIndices.has(idx);
                          return (
                            <tr
                              key={line.id ?? `new-${idx}`}
                              data-missing-lot={isMissingLotHighlight ? 'true' : undefined}
                              className={`align-top ${
                                isMissingLotHighlight
                                  ? 'bg-rose-50/70 dark:bg-rose-950/30 ring-1 ring-inset ring-rose-500'
                                  : ''
                              }`}
                            >
                              <td className="py-2 px-1.5">
                                <select
                                  disabled={!isEditable}
                                  value={line.lineType}
                                  onChange={(e) =>
                                    handleUpdateLine(idx, { lineType: e.target.value as RepairLineType })
                                  }
                                  className="w-full px-1.5 py-1 border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                                >
                                  <option value="add">{t('repair.lineType.add')}</option>
                                  <option value="remove">{t('repair.lineType.remove')}</option>
                                  <option value="recycle">{t('repair.lineType.recycle')}</option>
                                </select>
                              </td>
                              <td className="py-2 px-1.5 space-y-1">
                                <div className="px-1.5 py-0.5 border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800">
                                  <OdooMany2One<LookupProductItem>
                                    entity="products"
                                    source="repair"
                                    disabled={!isEditable}
                                    value={line.productId || null}
                                    selectedLabel={
                                      line.productName
                                        ? `${line.productSku ? `[${line.productSku}] ` : ''}${line.productName}`
                                        : ''
                                    }
                                    placeholder={t('repair.ph.selectProduct')}
                                    modalTitle={t('repair.field.product')}
                                    getLabel={(p) => `[${p.sku}] ${p.name}`}
                                    getSublabel={(p) =>
                                      p.uom
                                        ? `${p.uom} · ${formatIDR(p.salePrice || 0)}`
                                        : undefined
                                    }
                                    onChange={(nextId, item) => {
                                      const pid = nextId || 0;
                                      const prod =
                                        item || lookups.products.find((p) => p.id === pid);
                                      handleUpdateLine(idx, {
                                        productId: pid,
                                        productName: prod?.name ?? null,
                                        productSku: prod?.sku ?? null,
                                        description: prod?.name ?? null,
                                        uom: prod?.uom || 'Unit',
                                        lotId: null,
                                        lotNumber: null,
                                        unitCost: prod?.unitCost ?? 0,
                                        unitPrice: effectiveWarranty
                                          ? 0
                                          : (prod?.salePrice ?? 0),
                                        taxId: prod?.defaultSalesTaxId ?? null,
                                      });
                                    }}
                                  />
                                </div>
                                {line.lineType === 'add' ? (
                                  <span
                                    className={`inline-block px-1.5 py-0.5 text-[10px] font-semibold rounded border font-mono ${
                                      isShort
                                        ? 'text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-700'
                                        : 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-700'
                                    }`}
                                  >
                                    {t('repair.parts.avail')}: {formatQty(availQty)}
                                  </span>
                                ) : (
                                  <span className="inline-block text-[10px] text-slate-400">
                                    {t('repair.parts.nonSellableOut')}
                                  </span>
                                )}
                              </td>
                              <td className="py-2 px-1.5">
                                <input
                                  type="text"
                                  disabled={!isEditable}
                                  value={line.description ?? ''}
                                  onChange={(e) => handleUpdateLine(idx, { description: e.target.value })}
                                  className="w-full px-1.5 py-1 border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                                />
                              </td>
                              <td className="py-2 px-1.5">
                                <div
                                  className={`px-1.5 py-0.5 border rounded bg-white dark:bg-slate-800 ${
                                    isMissingLotHighlight
                                      ? 'border-rose-500 dark:border-rose-500 ring-1 ring-rose-500'
                                      : 'border-slate-300 dark:border-slate-600'
                                  }`}
                                >
                                  <OdooMany2One<LookupLotItem>
                                    entity="lots"
                                    source="repair"
                                    allowClear
                                    disabled={!isEditable || !line.productId}
                                    value={line.lotId ?? null}
                                    selectedLabel={
                                      line.lotNumber ||
                                      partLots.find((l) => l.id === line.lotId)?.lotNumber ||
                                      ''
                                    }
                                    extraParams={
                                      line.productId
                                        ? { productId: line.productId }
                                        : undefined
                                    }
                                    placeholder={t('repair.ph.autoOrManual')}
                                    modalTitle={t('repair.field.lot')}
                                    getLabel={(l) =>
                                      `${l.lotNumber} (${formatQty(Math.max(0, Number(l.qtyOnHand) - Number(l.qtyReserved || 0)))})`
                                    }
                                    getSublabel={(l) => l.warehouseLocation}
                                    onChange={(nextLotId, item) => {
                                      const found =
                                        item ||
                                        partLots.find((l) => l.id === nextLotId);
                                      handleUpdateLine(idx, {
                                        lotId: nextLotId ?? null,
                                        lotNumber: found?.lotNumber ?? null,
                                        expiryDate: found?.expiryDate ?? null,
                                      });
                                    }}
                                  />
                                </div>
                              </td>
                              <td className="py-2 px-1.5">
                                <input
                                  type="text"
                                  disabled={!isEditable}
                                  value={line.srcLocation ?? defaultSrcForType(line.lineType)}
                                  onChange={(e) => handleUpdateLine(idx, { srcLocation: e.target.value })}
                                  className="w-full px-1.5 py-1 font-mono text-[11px] border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                                />
                              </td>
                              <td className="py-2 px-1.5">
                                {line.lineType === 'add' ? (
                                  <input
                                    type="text"
                                    readOnly
                                    disabled
                                    value={REPAIR_CONSUMPTION_LOCATION}
                                    title={t('inventory.view.colConsumed')}
                                    className="w-full px-1.5 py-1 font-mono text-[11px] border border-slate-200 dark:border-slate-700 rounded bg-slate-100 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 cursor-not-allowed"
                                  />
                                ) : (
                                  <input
                                    type="text"
                                    disabled={!isEditable}
                                    value={line.destLocation ?? defaultDestForType(line.lineType)}
                                    onChange={(e) => handleUpdateLine(idx, { destLocation: e.target.value })}
                                    className="w-full px-1.5 py-1 font-mono text-[11px] border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                                  />
                                )}
                              </td>
                              <td className="py-2 px-1.5">
                                <input
                                  type="number"
                                  min="0.001"
                                  step="0.001"
                                  disabled={!isEditable}
                                  value={line.qtyDemand}
                                  onChange={(e) => handleUpdateLine(idx, { qtyDemand: e.target.value })}
                                  className="w-full px-1.5 py-1 text-right font-mono border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                                />
                              </td>
                              <td className="py-2 px-1.5">
                                <input
                                  type="text"
                                  disabled={!isEditable}
                                  value={line.uom}
                                  onChange={(e) => handleUpdateLine(idx, { uom: e.target.value })}
                                  className="w-full px-1.5 py-1 border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                                />
                              </td>
                              <td className="py-2 px-1.5">
                                <input
                                  type="number"
                                  min="0"
                                  disabled={!isEditable || effectiveWarranty || line.lineType !== 'add'}
                                  value={
                                    line.lineType === 'add'
                                      ? effectiveWarranty
                                        ? 0
                                        : Number(line.unitPrice || 0)
                                      : 0
                                  }
                                  onChange={(e) =>
                                    handleUpdateLine(idx, {
                                      unitPrice: Math.max(0, Number(e.target.value || 0)),
                                    })
                                  }
                                  className="w-full px-1.5 py-1 text-right font-mono border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-60"
                                />
                              </td>
                              <td className="py-2 px-1.5">
                                <select
                                  disabled={!isEditable || line.lineType !== 'add'}
                                  value={line.taxId ?? ''}
                                  onChange={(e) =>
                                    handleUpdateLine(idx, {
                                      taxId: e.target.value ? Number(e.target.value) : null,
                                    })
                                  }
                                  className="w-full px-1.5 py-1 border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-60"
                                >
                                  <option value="">{t('repair.ph.noTax')}</option>
                                  {taxes.map((taxItem) => (
                                    <option key={taxItem.id} value={taxItem.id}>
                                      {taxItem.name}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-800 dark:text-slate-100 whitespace-nowrap">
                                {line.lineType === 'add' ? formatIDR(calc.subtotal) : '-'}
                              </td>
                              {isEditable && (
                                <td className="py-2 px-1 text-center">
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveLine(idx)}
                                    className="p-1 text-slate-400 hover:text-rose-600"
                                    aria-label={t('common.delete')}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  {isEditable && (
                    <button
                      type="button"
                      onClick={handleAddPartLine}
                      className="px-3 py-1.5 text-xs font-medium rounded border border-dashed border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{t('repair.parts.addLine')}</span>
                    </button>
                  )}
                </div>
              )}

              {/* Tab: Operations */}
              {activeTab === 'operations' && (
                <div className="space-y-3">
                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded">
                    <table className="w-full text-xs text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                          <th className="py-2 px-2 min-w-[190px]">{t('repair.parts.product')}</th>
                          <th className="py-2 px-2 min-w-[180px]">{t('repair.parts.description')}</th>
                          <th className="py-2 px-2 w-24 text-right">{t('repair.parts.qty')}</th>
                          <th className="py-2 px-2 w-20">{t('repair.field.uom')}</th>
                          <th className="py-2 px-2 w-28 text-right">{t('repair.parts.price')}</th>
                          <th className="py-2 px-2 min-w-[120px]">{t('repair.parts.taxes')}</th>
                          <th className="py-2 px-2 w-28 text-right">{t('repair.parts.subtotal')}</th>
                          {isEditable && <th className="py-2 px-1.5 w-8" />}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {operations.length === 0 && (
                          <tr>
                            <td
                              colSpan={isEditable ? 8 : 7}
                              className="py-6 text-center text-slate-500 dark:text-slate-400"
                            >
                              {t('repair.ops.empty')}
                            </td>
                          </tr>
                        )}
                        {operations.map((op, idx) => {
                          const tx = getTaxInfo(op.taxId);
                          const calc = computeClientLineAmounts({
                            qty: Number(op.qty || 0),
                            unitPrice: Number(op.unitPrice || 0),
                            taxRate: tx ? Number(tx.rate) : Number(op.taxRate || 0),
                            priceInclude: tx ? Boolean(tx.priceInclude) : Boolean(op.taxPriceInclude),
                            underWarranty: effectiveWarranty,
                          });
                          return (
                            <tr key={op.id ?? `op-${idx}`} className="align-top">
                              <td className="py-2 px-1.5">
                                <div className="px-1.5 py-0.5 border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800">
                                  <OdooMany2One<LookupProductItem>
                                    entity="products"
                                    source="repair"
                                    disabled={!isEditable}
                                    value={op.productId || null}
                                    selectedLabel={
                                      op.productName
                                        ? `${op.productSku ? `[${op.productSku}] ` : ''}${op.productName}`
                                        : ''
                                    }
                                    placeholder={t('repair.ph.selectProduct')}
                                    modalTitle={t('repair.field.product')}
                                    getLabel={(p) => `[${p.sku}] ${p.name}`}
                                    getSublabel={(p) =>
                                      p.uom
                                        ? `${p.uom} · ${formatIDR(p.salePrice || 0)}`
                                        : undefined
                                    }
                                    onChange={(nextId, item) => {
                                      const pid = nextId || 0;
                                      const prod =
                                        item || lookups.products.find((p) => p.id === pid);
                                      handleUpdateOperation(idx, {
                                        productId: pid,
                                        productName: prod?.name ?? null,
                                        productSku: prod?.sku ?? null,
                                        description: prod?.name ?? null,
                                        uom: prod?.uom || 'Unit',
                                        unitPrice: effectiveWarranty
                                          ? 0
                                          : (prod?.salePrice ?? 0),
                                        taxId: prod?.defaultSalesTaxId ?? null,
                                      });
                                    }}
                                  />
                                </div>
                              </td>
                              <td className="py-2 px-1.5">
                                <input
                                  type="text"
                                  disabled={!isEditable}
                                  value={op.description ?? ''}
                                  onChange={(e) => handleUpdateOperation(idx, { description: e.target.value })}
                                  className="w-full px-1.5 py-1 border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                                />
                              </td>
                              <td className="py-2 px-1.5">
                                <input
                                  type="number"
                                  min="0.001"
                                  step="0.001"
                                  disabled={!isEditable}
                                  value={op.qty}
                                  onChange={(e) => handleUpdateOperation(idx, { qty: e.target.value })}
                                  className="w-full px-1.5 py-1 text-right font-mono border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                                />
                              </td>
                              <td className="py-2 px-1.5">
                                <input
                                  type="text"
                                  disabled={!isEditable}
                                  value={op.uom}
                                  onChange={(e) => handleUpdateOperation(idx, { uom: e.target.value })}
                                  className="w-full px-1.5 py-1 border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                                />
                              </td>
                              <td className="py-2 px-1.5">
                                <input
                                  type="number"
                                  min="0"
                                  disabled={!isEditable || effectiveWarranty}
                                  value={effectiveWarranty ? 0 : Number(op.unitPrice || 0)}
                                  onChange={(e) =>
                                    handleUpdateOperation(idx, {
                                      unitPrice: Math.max(0, Number(e.target.value || 0)),
                                    })
                                  }
                                  className="w-full px-1.5 py-1 text-right font-mono border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-60"
                                />
                              </td>
                              <td className="py-2 px-1.5">
                                <select
                                  disabled={!isEditable}
                                  value={op.taxId ?? ''}
                                  onChange={(e) =>
                                    handleUpdateOperation(idx, {
                                      taxId: e.target.value ? Number(e.target.value) : null,
                                    })
                                  }
                                  className="w-full px-1.5 py-1 border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                                >
                                  <option value="">{t('repair.ph.noTax')}</option>
                                  {taxes.map((taxItem) => (
                                    <option key={taxItem.id} value={taxItem.id}>
                                      {taxItem.name}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-800 dark:text-slate-100 whitespace-nowrap">
                                {formatIDR(calc.subtotal)}
                              </td>
                              {isEditable && (
                                <td className="py-2 px-1 text-center">
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveOperation(idx)}
                                    className="p-1 text-slate-400 hover:text-rose-600"
                                    aria-label={t('common.delete')}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  {isEditable && (
                    <button
                      type="button"
                      onClick={handleAddOperation}
                      className="px-3 py-1.5 text-xs font-medium rounded border border-dashed border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{t('repair.ops.addLine')}</span>
                    </button>
                  )}
                </div>
              )}

              {/* Tab: Repair Notes */}
              {activeTab === 'notes' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                      {t('repair.field.diagnosis')}
                    </label>
                    <textarea
                      rows={5}
                      disabled={!isEditable}
                      value={diagnosis}
                      onChange={(e) => setDiagnosis(e.target.value)}
                      placeholder={t('repair.ph.diagnosis')}
                      className="w-full p-2.5 border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-70"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                      {t('repair.field.internalNotes')}
                    </label>
                    <textarea
                      rows={5}
                      disabled={!isEditable}
                      value={internalNotes}
                      onChange={(e) => setInternalNotes(e.target.value)}
                      placeholder={t('repair.ph.internalNotes')}
                      className="w-full p-2.5 border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-70"
                    />
                  </div>
                </div>
              )}

              {/* Tab: Quotation Notes */}
              {activeTab === 'quotation_notes' && (
                <div className="text-xs">
                  <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    {t('repair.field.quotationNotes')}
                  </label>
                  <textarea
                    rows={5}
                    disabled={!isEditable}
                    value={quotationNotes}
                    onChange={(e) => setQuotationNotes(e.target.value)}
                    placeholder={t('repair.ph.quotationNotes')}
                    className="w-full p-2.5 border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-70"
                  />
                </div>
              )}

              {/* Footer Totals: Untaxed / Taxes / Total */}
              <div className="mt-5 flex justify-end">
                <div className="w-full max-w-xs border border-slate-200 dark:border-slate-700 rounded-md bg-slate-50/70 dark:bg-slate-800/40 p-3 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                    <span>{t('repair.total.untaxed')}</span>
                    <span className="font-mono tabular-nums">{formatIDR(totals.untaxed)}</span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                    <span>{t('repair.total.taxes')}</span>
                    <span className="font-mono tabular-nums">{formatIDR(totals.tax)}</span>
                  </div>
                  <div className="flex items-center justify-between pt-1.5 border-t border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-slate-100">
                    <span>{t('repair.total.total')}</span>
                    <span className="font-mono tabular-nums">{formatIDR(totals.total)}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Chatter Sidebar */}
        <OdooRepairChatter
          repairId={detail?.id ?? null}
          repairNumber={detail?.repairNumber ?? null}
          stateKey={detail ? `${detail.state}-${detail.updatedAt || ''}` : null}
          isNew={isNew}
          accentColor={accentColor}
          currentAuthorName={currentAuthorName}
          onLoadMessages={onLoadMessages}
          onCreateMessage={onCreateMessage}
        />
      </div>

      {/* Confirm Shortage Warning Modal */}
      {showShortageModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setShowShortageModal(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md shadow-xl w-full max-w-md overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-700 flex items-center gap-2 text-amber-700 dark:text-amber-300">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <h2 className="text-sm font-bold">{t('repair.shortage.title')}</h2>
            </div>
            <div className="p-4 space-y-3 text-xs text-slate-700 dark:text-slate-200">
              <p>{t('repair.shortage.desc')}</p>
              <ul className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-700 rounded">
                {clientShortages.map((s) => (
                  <li key={s.lineId} className="px-3 py-2 flex items-center justify-between gap-2">
                    <span className="font-medium truncate">{s.productName}</span>
                    <span className="font-mono text-rose-600 dark:text-rose-400 shrink-0">
                      {formatQty(s.availableQty)} / {formatQty(s.neededQty)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-700 flex items-center justify-end gap-2 bg-slate-50 dark:bg-slate-800/60">
              <button
                type="button"
                onClick={() => setShowShortageModal(false)}
                className="px-3 py-1.5 text-xs font-medium rounded border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowShortageModal(false);
                  void runWithAutoSave('confirm');
                }}
                className="px-3 py-1.5 text-xs font-semibold rounded bg-amber-600 hover:bg-amber-700 text-white"
              >
                {t('repair.shortage.continue')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Stock Moves Modal */}
      {showMovesModal && detail && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setShowMovesModal(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md shadow-xl w-full max-w-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
                <ClipboardList className="w-4 h-4 text-sky-600" />
                <span>
                  {t('repair.smart.stockMoves')} — {detail.repairNumber}
                </span>
              </div>
              <button type="button" onClick={() => setShowMovesModal(false)} aria-label={t('common.close')}>
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <div className="p-4 max-h-[60vh] overflow-y-auto">
              {(detail.stockMoves?.length ?? 0) === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-6">
                  {t('repair.moves.empty')}
                </p>
              ) : (
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 text-left">
                      <th className="py-1.5 px-2">{t('repair.moves.from')}</th>
                      <th className="py-1.5 px-2">{t('repair.moves.to')}</th>
                      <th className="py-1.5 px-2 text-right">{t('repair.parts.qty')}</th>
                      <th className="py-1.5 px-2">{t('repair.col.status')}</th>
                      <th className="py-1.5 px-2">{t('repair.col.scheduledDate')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {detail.stockMoves.map((m) => (
                      <tr key={m.id}>
                        <td className="py-1.5 px-2 font-mono">{m.fromLocation}</td>
                        <td className="py-1.5 px-2 font-mono">{m.toLocation}</td>
                        <td className="py-1.5 px-2 text-right font-mono">{formatQty(Number(m.qty))}</td>
                        <td className="py-1.5 px-2">{m.stockStatus}</td>
                        <td className="py-1.5 px-2 font-mono">
                          {m.createdAt ? formatDate(m.createdAt) : '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Linked Invoices Modal */}
      {showInvoicesModal && detail && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setShowInvoicesModal(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md shadow-xl w-full max-w-lg overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
                <Receipt className="w-4 h-4 text-indigo-600" />
                <span>
                  {t('repair.smart.invoices')} — {detail.repairNumber}
                </span>
              </div>
              <button type="button" onClick={() => setShowInvoicesModal(false)} aria-label={t('common.close')}>
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <div className="p-4 max-h-[60vh] overflow-y-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 text-left">
                    <th className="py-1.5 px-2">{t('repair.col.ref')}</th>
                    <th className="py-1.5 px-2">{t('repair.col.status')}</th>
                    <th className="py-1.5 px-2 text-right">{t('repair.col.total')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {linkedInvoices.map((inv) => (
                    <tr key={inv.id}>
                      <td className="py-1.5 px-2 font-mono font-semibold">
                        {onJumpToInvoice ? (
                          <button
                            type="button"
                            onClick={() => {
                              setShowInvoicesModal(false);
                              onJumpToInvoice(inv.id);
                            }}
                            className="text-indigo-700 dark:text-indigo-300 hover:underline"
                          >
                            {inv.invoiceNumber}
                          </button>
                        ) : (
                          inv.invoiceNumber
                        )}
                      </td>
                      <td className="py-1.5 px-2 uppercase text-[10px]">{inv.state}</td>
                      <td className="py-1.5 px-2 text-right font-mono tabular-nums">
                        {formatIDR(Number(inv.amount || 0))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Empty End Repair Confirmation Modal */}
      {showEmptyEndModal && detail && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setShowEmptyEndModal(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md shadow-xl w-full max-w-md overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-amber-700 dark:text-amber-400">
                <AlertTriangle className="w-4 h-4" />
                <span>{t('repair.emptyEnd.title')}</span>
              </div>
              <button
                type="button"
                onClick={() => setShowEmptyEndModal(false)}
                aria-label={t('common.close')}
              >
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <div className="p-4 space-y-4 text-xs text-slate-700 dark:text-slate-200">
              <p>{t('repair.emptyEnd.body')}</p>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowEmptyEndModal(false);
                    setActiveTab('parts');
                  }}
                  className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 font-medium"
                >
                  {t('repair.emptyEnd.back')}
                </button>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => {
                    setShowEmptyEndModal(false);
                    void handleEndClick(true);
                  }}
                  className="px-3 py-1.5 rounded bg-amber-600 hover:bg-amber-700 text-white font-semibold disabled:opacity-60"
                >
                  {t('repair.emptyEnd.proceed')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
