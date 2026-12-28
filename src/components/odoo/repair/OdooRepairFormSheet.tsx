import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRightLeft,
  CheckCircle2,
  ClipboardList,
  Loader2,
  Play,
  Plus,
  Printer,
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
  type RepairLineType,
  type RepairLookupsPayload,
  type RepairMessageRow,
  type RepairOrderDetail,
  type RepairOrderLineRow,
  type RepairPermissions,
  type RepairPriority,
  type RepairSettingsPayload,
  type RepairShortageItem,
  type RepairState,
  getRepairStateBadgeClass,
  getRepairStateLabelKey,
} from './repairTypes';

export interface RepairFormSavePayload {
  partnerId: number | null;
  productId: number;
  lotId: number | null;
  lotNumber: string | null;
  expiryDate: string | null;
  qty: number;
  uom: string;
  priority: RepairPriority;
  underWarranty: boolean;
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
  lines: Array<{
    lineType: RepairLineType;
    productId: number;
    lotId: number | null;
    lotNumber: string | null;
    expiryDate: string | null;
    qtyDemand: number;
    uom: string;
    unitCost: number;
    unitPrice: number;
    notes: string | null;
  }>;
}

interface OdooRepairFormSheetProps {
  detail: RepairOrderDetail | null;
  isNew: boolean;
  loading: boolean;
  busyAction: string | null;
  accentColor: string;
  currentAuthorName: string;
  currentUserId: number | null;
  permissions: RepairPermissions;
  lookups: RepairLookupsPayload;
  settings: RepairSettingsPayload | null;
  onBack: () => void;
  onSave: (payload: RepairFormSavePayload) => Promise<void>;
  onAction: (action: 'confirm' | 'start' | 'end' | 'cancel' | 'set_to_draft' | 'create_quotation') => Promise<void>;
  onPrintPdf: () => Promise<void>;
  onDelete: () => Promise<void>;
  onLoadMessages: (repairId: number) => Promise<RepairMessageRow[]>;
  onCreateMessage: (
    repairId: number,
    payload: { type: 'message' | 'note' | 'activity'; body: string }
  ) => Promise<RepairMessageRow | null>;
  onJumpToSalesOrder?: (soId: number) => void;
}

const STATUS_FLOW: RepairState[] = ['draft', 'confirmed', 'under_repair', 'done'];

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function OdooRepairFormSheet({
  detail,
  isNew,
  loading,
  busyAction,
  accentColor,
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
}: OdooRepairFormSheetProps) {
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState<'parts' | 'notes'>('parts');
  const [showMovesModal, setShowMovesModal] = useState(false);
  const [showShortageModal, setShowShortageModal] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [partnerId, setPartnerId] = useState<string>('');
  const [productId, setProductId] = useState<string>('');
  const [lotId, setLotId] = useState<string>('');
  const [lotNumber, setLotNumber] = useState<string>('');
  const [expiryDate, setExpiryDate] = useState<string>('');
  const [qty, setQty] = useState<string>('1');
  const [uom, setUom] = useState<string>('Unit');
  const [priority, setPriority] = useState<RepairPriority>('normal');
  const [underWarranty, setUnderWarranty] = useState<boolean>(false);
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
  const [lines, setLines] = useState<RepairOrderLineRow[]>([]);

  useEffect(() => {
    setFormError(null);
    if (isNew) {
      setPartnerId('');
      setProductId('');
      setLotId('');
      setLotNumber('');
      setExpiryDate('');
      setQty('1');
      setUom('Unit');
      setPriority('normal');
      setUnderWarranty(false);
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
      setLines([]);
      setActiveTab('parts');
      return;
    }
    if (detail) {
      setPartnerId(detail.partnerId ? String(detail.partnerId) : '');
      setProductId(String(detail.productId));
      setLotId(detail.lotId ? String(detail.lotId) : '');
      setLotNumber(detail.lotNumber || '');
      setExpiryDate(detail.expiryDate || '');
      setQty(String(Number(detail.qty || 1)));
      setUom(detail.uom || 'Unit');
      setPriority(detail.priority || 'normal');
      setUnderWarranty(Boolean(detail.underWarranty));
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
      setLines(detail.lines || []);
    }
  }, [isNew, detail, settings, currentUserId]);

  const currentState: RepairState = isNew ? 'draft' : (detail?.state ?? 'draft');
  const isEditable = (isNew || currentState === 'draft') && permissions.canCreate;

  const selectedProduct = useMemo(
    () => lookups.products.find((p) => String(p.id) === productId) ?? null,
    [lookups.products, productId]
  );

  const mainProductLots = useMemo(() => {
    if (!productId) return [];
    return lookups.lots.filter((l) => String(l.productId) === productId);
  }, [lookups.lots, productId]);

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

  const totalPartsEstimate = useMemo(() => {
    if (underWarranty) return 0;
    return lines
      .filter((l) => l.lineType === 'add')
      .reduce((sum, l) => sum + Math.round(Number(l.qtyDemand || 0) * Number(l.unitPrice || 0)), 0);
  }, [lines, underWarranty]);

  const handleToggleWarranty = (checked: boolean) => {
    setUnderWarranty(checked);
    if (checked) {
      setLines((prev) => prev.map((l) => ({ ...l, unitPrice: 0 })));
    } else {
      setLines((prev) =>
        prev.map((l) => {
          const prod = lookups.products.find((p) => p.id === l.productId);
          return { ...l, unitPrice: l.unitPrice > 0 ? l.unitPrice : (prod?.salePrice ?? 0) };
        })
      );
    }
  };

  const handleMainProductChange = (nextProdId: string) => {
    setProductId(nextProdId);
    setLotId('');
    setLotNumber('');
    setExpiryDate('');
    const prod = lookups.products.find((p) => String(p.id) === nextProdId);
    if (prod?.uom) setUom(prod.uom);
  };

  const handleMainLotChange = (nextLotId: string) => {
    setLotId(nextLotId);
    const lot = mainProductLots.find((l) => String(l.id) === nextLotId);
    if (lot) {
      setLotNumber(lot.lotNumber);
      setExpiryDate(lot.expiryDate || '');
    } else {
      setLotNumber('');
      setExpiryDate('');
    }
  };

  const handleAddPartLine = () => {
    const firstProd = lookups.products[0];
    setLines((prev) => [
      ...prev,
      {
        lineType: 'add',
        productId: firstProd?.id ?? 0,
        productName: firstProd?.name ?? null,
        productSku: firstProd?.sku ?? null,
        lotId: null,
        lotNumber: null,
        expiryDate: null,
        qtyDemand: 1,
        uom: firstProd?.uom || 'Unit',
        srcLocation: partsSrcLocation,
        destLocation: productDestLocation,
        unitCost: firstProd?.unitCost ?? 0,
        unitPrice: underWarranty ? 0 : (firstProd?.salePrice ?? 0),
        notes: null,
      },
    ]);
  };

  const handleUpdateLine = (index: number, patch: Partial<RepairOrderLineRow>) => {
    setLines((prev) =>
      prev.map((line, i) => {
        if (i !== index) return line;
        const next = { ...line, ...patch };
        if (underWarranty) next.unitPrice = 0;
        return next;
      })
    );
  };

  const handleRemoveLine = (index: number) => {
    setLines((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSaveClick = async () => {
    setFormError(null);
    const parsedProdId = Number(productId);
    if (!parsedProdId) {
      setFormError(t('repair.err.productRequired'));
      return;
    }
    const parsedQty = Number(qty);
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      setFormError(t('repair.err.qtyPositive'));
      return;
    }
    if (selectedProduct?.requiresLot && !lotId && !lotNumber.trim()) {
      setFormError(t('repair.err.lotRequiredForProduct'));
      return;
    }

    const validLines = lines
      .filter((l) => l.productId > 0)
      .map((l) => ({
        lineType: l.lineType,
        productId: l.productId,
        lotId: l.lotId || null,
        lotNumber: l.lotNumber || null,
        expiryDate: l.expiryDate || null,
        qtyDemand: Math.max(0.001, Number(l.qtyDemand || 1)),
        uom: l.uom || 'Unit',
        unitCost: Math.max(0, Math.round(Number(l.unitCost || 0))),
        unitPrice: underWarranty ? 0 : Math.max(0, Math.round(Number(l.unitPrice || 0))),
        notes: l.notes || null,
      }));

    await onSave({
      partnerId: partnerId ? Number(partnerId) : null,
      productId: parsedProdId,
      lotId: lotId ? Number(lotId) : null,
      lotNumber: lotNumber.trim() || null,
      expiryDate: expiryDate.trim() || null,
      qty: parsedQty,
      uom: uom.trim() || 'Unit',
      priority,
      underWarranty,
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
      lines: validLines,
    });
  };

  const handleConfirmClick = () => {
    if (clientShortages.length > 0) {
      setShowShortageModal(true);
      return;
    }
    void onAction('confirm');
  };

  const linkedSoId = detail?.quotationSoId ?? detail?.sourceSoId ?? null;
  const linkedSoCount = (detail?.sourceSoId ? 1 : 0) + (detail?.quotationSoId ? 1 : 0);

  if (loading && !isNew) {
    return (
      <div className="p-6 space-y-4 animate-pulse motion-reduce:animate-none" aria-busy="true">
        <div className="h-10 w-72 bg-slate-200 dark:bg-slate-800 rounded" />
        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_340px] gap-5">
          <div className="h-[520px] bg-slate-200/80 dark:bg-slate-800/80 rounded-md" />
          <div className="h-[420px] bg-slate-200/70 dark:bg-slate-800/70 rounded-md" />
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

          {!isNew && currentState === 'draft' && permissions.canConfirm && (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleConfirmClick}
              className="px-3 py-1.5 text-xs font-semibold rounded bg-sky-600 hover:bg-sky-700 text-white inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              {busyAction === 'confirm' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
              <span>{t('repair.action.confirm')}</span>
            </button>
          )}

          {!isNew && currentState === 'confirmed' && permissions.canStart && (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void onAction('start')}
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
              onClick={() => void onAction('end')}
              className="px-3 py-1.5 text-xs font-semibold rounded bg-emerald-600 hover:bg-emerald-700 text-white inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              {busyAction === 'end' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
              <span>{t('repair.action.end')}</span>
            </button>
          )}

          {!isNew && !detail?.quotationSoId && currentState !== 'cancel' && permissions.canCreateQuotation && (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void onAction('create_quotation')}
              className="px-3 py-1.5 text-xs font-medium rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              {busyAction === 'create_quotation' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShoppingCart className="w-3.5 h-3.5" />}
              <span>{t('repair.action.createQuotation')}</span>
            </button>
          )}

          {!isNew && (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void onPrintPdf()}
              className="px-3 py-1.5 text-xs font-medium rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              {busyAction === 'pdf' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Printer className="w-3.5 h-3.5" />}
              <span>{t('repair.action.printPdf')}</span>
            </button>
          )}

          {!isNew && ['draft', 'confirmed', 'under_repair'].includes(currentState) && permissions.canCancel && (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void onAction('cancel')}
              className="px-2.5 py-1.5 text-xs font-medium rounded border border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1 disabled:opacity-60"
            >
              <XCircle className="w-3.5 h-3.5" />
              <span>{t('repair.action.cancel')}</span>
            </button>
          )}

          {!isNew && currentState === 'cancel' && permissions.canCancel && (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void onAction('set_to_draft')}
              className="px-2.5 py-1.5 text-xs font-medium rounded border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 inline-flex items-center gap-1 disabled:opacity-60"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t('repair.action.setToDraft')}</span>
            </button>
          )}

          {!isNew && ['draft', 'cancel'].includes(currentState) && permissions.canCancel && (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void onDelete()}
              className="px-2.5 py-1.5 text-xs font-medium rounded border border-slate-300 dark:border-slate-600 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1 disabled:opacity-60"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{t('common.delete')}</span>
            </button>
          )}
        </div>

        {/* Odoo Status Pipeline */}
        <div className="flex items-center gap-1" aria-label={t('repair.col.status')}>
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
                    className={`px-2.5 py-1 text-[11px] font-semibold rounded border transition-colors ${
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

            {!permissions.isPhysicalCompany && (
              <div className="rounded border border-amber-200 dark:border-amber-700/60 bg-amber-50/80 dark:bg-amber-950/30 px-3 py-2 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{t('repair.notice.tradingReadOnlyPhysical')}</span>
              </div>
            )}

            {/* Header Title */}
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  {t('repair.form.subtitle')}
                </div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 font-mono">
                  {isNew ? t('repair.form.newNumber') : detail?.repairNumber}
                </h1>
              </div>
              {underWarranty && (
                <span className="px-2.5 py-1 rounded border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 text-xs font-semibold inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>{t('repair.field.warrantyBadge')}</span>
                </span>
              )}
            </div>

            {/* Form Fields */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4 text-xs">
              <div className="space-y-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    {t('repair.field.partner')}
                  </label>
                  <select
                    disabled={!isEditable}
                    value={partnerId}
                    onChange={(e) => setPartnerId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-70"
                  >
                    <option value="">{t('repair.ph.selectPartner')}</option>
                    {lookups.partners.map((p) => (
                      <option key={p.id} value={String(p.id)}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    {t('repair.field.product')} *
                  </label>
                  <select
                    disabled={!isEditable}
                    value={productId}
                    onChange={(e) => handleMainProductChange(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-70"
                  >
                    <option value="">{t('repair.ph.selectProduct')}</option>
                    {lookups.products.map((p) => (
                      <option key={p.id} value={String(p.id)}>
                        [{p.sku}] {p.name}
                      </option>
                    ))}
                  </select>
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
                  <select
                    disabled={!isEditable || !productId}
                    value={lotId}
                    onChange={(e) => handleMainLotChange(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono disabled:opacity-70"
                  >
                    <option value="">{t('repair.ph.selectLot')}</option>
                    {mainProductLots.map((l) => (
                      <option key={l.id} value={String(l.id)}>
                        {l.lotNumber} — {l.warehouseLocation} ({formatQty(getLotAvailable(l))})
                      </option>
                    ))}
                  </select>
                </div>

                <label className="flex items-center gap-2 pt-1 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    disabled={!isEditable}
                    checked={underWarranty}
                    onChange={(e) => handleToggleWarranty(e.target.checked)}
                    className="rounded border-slate-300 dark:border-slate-600 accent-emerald-600"
                  />
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {t('repair.field.underWarranty')}
                  </span>
                </label>
              </div>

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

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    {t('repair.field.sourceCustomerDo')}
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

                {detail?.sourceReject && (
                  <div className="text-[11px] text-slate-600 dark:text-slate-300">
                    <span className="font-semibold">{t('repair.field.sourceReject')}: </span>
                    <span className="font-mono">{detail.sourceReject.rejectNumber}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Auto-filled Locations */}
            <div className="border-t border-slate-200 dark:border-slate-700 pt-4">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-3">
                {t('repair.section.locations')}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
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
            </div>

            {/* Tabs */}
            <div className="border-t border-slate-200 dark:border-slate-700 pt-4">
              <div className="flex items-center gap-4 border-b border-slate-200 dark:border-slate-700 mb-4">
                <button
                  type="button"
                  onClick={() => setActiveTab('parts')}
                  className={`pb-2 text-xs font-semibold border-b-2 transition-colors ${
                    activeTab === 'parts'
                      ? 'text-slate-900 dark:text-slate-100'
                      : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                  }`}
                  style={activeTab === 'parts' ? { borderColor: accentColor } : undefined}
                >
                  {t('repair.tab.parts')} ({lines.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('notes')}
                  className={`pb-2 text-xs font-semibold border-b-2 transition-colors ${
                    activeTab === 'notes'
                      ? 'text-slate-900 dark:text-slate-100'
                      : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                  }`}
                  style={activeTab === 'notes' ? { borderColor: accentColor } : undefined}
                >
                  {t('repair.tab.notes')}
                </button>
              </div>

              {activeTab === 'parts' && (
                <div className="space-y-3">
                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded">
                    <table className="w-full text-xs text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                          <th className="py-2 px-2.5 w-28">{t('repair.parts.type')}</th>
                          <th className="py-2 px-2.5 min-w-[180px]">{t('repair.parts.product')}</th>
                          <th className="py-2 px-2.5 min-w-[160px]">{t('repair.parts.lot')}</th>
                          <th className="py-2 px-2.5 w-24 text-right">{t('repair.parts.qty')}</th>
                          <th className="py-2 px-2.5 w-28 text-center">{t('repair.parts.avail')}</th>
                          <th className="py-2 px-2.5 w-28 text-right">{t('repair.parts.price')}</th>
                          <th className="py-2 px-2.5 w-28 text-right">{t('repair.parts.subtotal')}</th>
                          {isEditable && <th className="py-2 px-2 w-10" />}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {lines.length === 0 && (
                          <tr>
                            <td
                              colSpan={isEditable ? 8 : 7}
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
                          const unitPrice =
                            line.lineType === 'add' ? (underWarranty ? 0 : Number(line.unitPrice || 0)) : 0;
                          return (
                            <tr key={line.id ?? `new-${idx}`} className="align-top">
                              <td className="py-2 px-2">
                                <select
                                  disabled={!isEditable}
                                  value={line.lineType}
                                  onChange={(e) =>
                                    handleUpdateLine(idx, { lineType: e.target.value as RepairLineType })
                                  }
                                  className="w-full px-2 py-1 border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                                >
                                  <option value="add">{t('repair.lineType.add')}</option>
                                  <option value="remove">{t('repair.lineType.remove')}</option>
                                  <option value="recycle">{t('repair.lineType.recycle')}</option>
                                </select>
                              </td>
                              <td className="py-2 px-2">
                                <select
                                  disabled={!isEditable}
                                  value={line.productId || ''}
                                  onChange={(e) => {
                                    const pid = Number(e.target.value);
                                    const prod = lookups.products.find((p) => p.id === pid);
                                    handleUpdateLine(idx, {
                                      productId: pid,
                                      productName: prod?.name ?? null,
                                      productSku: prod?.sku ?? null,
                                      uom: prod?.uom || 'Unit',
                                      lotId: null,
                                      lotNumber: null,
                                      unitCost: prod?.unitCost ?? 0,
                                      unitPrice: underWarranty ? 0 : (prod?.salePrice ?? 0),
                                    });
                                  }}
                                  className="w-full px-2 py-1 border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                                >
                                  <option value="">{t('repair.ph.selectProduct')}</option>
                                  {lookups.products.map((p) => (
                                    <option key={p.id} value={p.id}>
                                      [{p.sku}] {p.name}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="py-2 px-2">
                                <select
                                  disabled={!isEditable || !line.productId}
                                  value={line.lotId ?? ''}
                                  onChange={(e) => {
                                    const nextLotId = e.target.value ? Number(e.target.value) : null;
                                    const found = partLots.find((l) => l.id === nextLotId);
                                    handleUpdateLine(idx, {
                                      lotId: nextLotId,
                                      lotNumber: found?.lotNumber ?? null,
                                      expiryDate: found?.expiryDate ?? null,
                                    });
                                  }}
                                  className="w-full px-2 py-1 font-mono border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                                >
                                  <option value="">{t('repair.ph.autoOrManual')}</option>
                                  {partLots.map((l) => (
                                    <option key={l.id} value={l.id}>
                                      {l.lotNumber} ({formatQty(getLotAvailable(l))})
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="py-2 px-2">
                                <input
                                  type="number"
                                  min="0.001"
                                  step="0.001"
                                  disabled={!isEditable}
                                  value={line.qtyDemand}
                                  onChange={(e) => handleUpdateLine(idx, { qtyDemand: e.target.value })}
                                  className="w-full px-2 py-1 text-right font-mono border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                                />
                              </td>
                              <td className="py-2 px-2 text-center">
                                {line.lineType === 'add' ? (
                                  <span
                                    className={`inline-block px-1.5 py-0.5 text-[10px] font-semibold rounded border font-mono ${
                                      isShort
                                        ? 'text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-700'
                                        : 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-700'
                                    }`}
                                  >
                                    {formatQty(availQty)}
                                  </span>
                                ) : (
                                  <span className="text-[10px] text-slate-400">
                                    {t('repair.parts.nonSellableOut')}
                                  </span>
                                )}
                              </td>
                              <td className="py-2 px-2">
                                <input
                                  type="number"
                                  min="0"
                                  disabled={!isEditable || underWarranty || line.lineType !== 'add'}
                                  value={unitPrice}
                                  onChange={(e) =>
                                    handleUpdateLine(idx, { unitPrice: Math.max(0, Number(e.target.value || 0)) })
                                  }
                                  className="w-full px-2 py-1 text-right font-mono border border-slate-300 dark:border-slate-600 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-60"
                                />
                              </td>
                              <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-800 dark:text-slate-100">
                                {line.lineType === 'add' ? formatIDR(Math.round(needQty * unitPrice)) : '-'}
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

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {isEditable ? (
                      <button
                        type="button"
                        onClick={handleAddPartLine}
                        className="px-3 py-1.5 text-xs font-medium rounded border border-dashed border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{t('repair.parts.addLine')}</span>
                      </button>
                    ) : (
                      <div />
                    )}
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 font-mono tabular-nums">
                      {t('repair.parts.totalEstimate')}: {formatIDR(totalPartsEstimate)}
                    </div>
                  </div>
                </div>
              )}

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
                  void onAction('confirm');
                }}
                className="px-3 py-1.5 text-xs font-semibold rounded bg-amber-600 hover:bg-amber-700 text-white"
              >
                {t('repair.shortage.continue')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Stock Moves Smart Button Modal */}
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
    </div>
  );
}
