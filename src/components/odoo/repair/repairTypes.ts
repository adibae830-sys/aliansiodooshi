import type { ErpWorkspace } from '../../../types/erp';

export type RepairSubMenu = 'orders';

export type RepairState =
  | 'quotation'
  | 'draft'
  | 'confirmed'
  | 'under_repair'
  | 'to_be_invoiced'
  | 'done'
  | 'cancel';

export type RepairInvoiceMethod = 'none' | 'before_repair' | 'after_repair';
export type RepairPriority = 'normal' | 'urgent';
export type RepairLineType = 'add' | 'remove' | 'recycle';
export type RepairPartsAvailability = 'none' | 'available' | 'partial' | 'not_available';

export const REPAIR_CONSUMPTION_LOCATION = 'Repair/Consumed';

export interface RepairPricelistRow {
  id: number;
  companyId?: number;
  name: string;
  currencyCode: string;
  isActive: boolean;
}

export interface RepairTaxRow {
  id: number;
  code: string;
  name: string;
  rate: string | number;
  priceInclude: boolean;
}

export interface RepairLinkedInvoiceRow {
  id: number;
  invoiceNumber: string;
  state: string;
  amount: string | number;
}

export interface RepairOrderRow {
  id: number;
  companyId: number;
  repairNumber: string;
  description?: string | null;
  state: RepairState;
  priority: RepairPriority;
  underWarranty: boolean;
  warrantyExpiryDate?: string | null;
  effectiveUnderWarranty?: boolean;
  invoiceMethod?: RepairInvoiceMethod;
  pricelistId?: number | null;
  partnerId: number | null;
  partnerName: string | null;
  productId: number;
  productName: string | null;
  productSku: string | null;
  lotId: number | null;
  lotNumber: string | null;
  expiryDate: string | null;
  qty: string | number;
  uom: string;
  scheduledDate: string | null;
  tags: string | null;
  sourceSoId: number | null;
  quotationSoId: number | null;
  sourceCustomerDoId: number | null;
  sourceRejectId: number | null;
  qcInspectionId: number | null;
  responsibleUserId: number | null;
  responsibleName: string | null;
  amountUntaxed?: string | number;
  amountTax?: string | number;
  amountTotal?: string | number;
  partsAvailability: RepairPartsAvailability;
  partsCount: number;
  totalPartsAmount: number;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface RepairOrderLineRow {
  id?: number;
  lineType: RepairLineType;
  productId: number;
  productName?: string | null;
  productSku?: string | null;
  description?: string | null;
  lotId: number | null;
  lotNumber: string | null;
  expiryDate: string | null;
  qtyDemand: string | number;
  qtyDone?: string | number;
  uom: string;
  srcLocation: string | null;
  destLocation: string | null;
  unitCost: number;
  unitPrice: number;
  taxId?: number | null;
  taxRate?: string | number;
  taxPriceInclude?: boolean;
  priceSubtotal?: string | number;
  priceTax?: string | number;
  priceTotal?: string | number;
  stockMoveId?: number | null;
  notes: string | null;
  availableQty?: number;
}

export interface RepairOrderOperationRow {
  id?: number;
  productId: number;
  productName?: string | null;
  productSku?: string | null;
  description: string | null;
  qty: string | number;
  uom: string;
  unitPrice: string | number;
  taxId: number | null;
  taxRate?: string | number;
  taxPriceInclude?: boolean;
  priceSubtotal?: string | number;
  priceTax?: string | number;
  priceTotal?: string | number;
}

export interface RepairShortageItem {
  lineId: number;
  productId: number;
  productName: string;
  neededQty: number;
  availableQty: number;
}

export interface RepairMessageRow {
  id: number;
  type: 'message' | 'note' | 'activity' | 'tracking' | 'attachment';
  body: string;
  trackingJson: string | null;
  userId: number | null;
  userName: string | null;
  createdAt: string | null;
}

export interface RepairStockMoveRow {
  id: number;
  productId: number;
  lotId: number | null;
  fromLocation: string;
  toLocation: string;
  qty: string | number;
  stockStatus: string;
  sourceDocType: string;
  sourceDocNumber: string | null;
  notes: string | null;
  createdAt: string | null;
}

export interface RepairOrderDetail {
  id: number;
  companyId: number;
  ownerCompanyId: number | null;
  repairNumber: string;
  description?: string | null;
  state: RepairState;
  priority: RepairPriority;
  underWarranty: boolean;
  warrantyExpiryDate?: string | null;
  effectiveUnderWarranty?: boolean;
  invoiceMethod?: RepairInvoiceMethod;
  pricelistId?: number | null;
  partnerId: number | null;
  deliveryAddress?: string | null;
  invoiceAddress?: string | null;
  productId: number;
  lotId: number | null;
  lotNumber: string | null;
  expiryDate: string | null;
  qty: string | number;
  uom: string;
  productSrcLocation: string;
  productDestLocation: string;
  partsSrcLocation: string;
  removedLocation: string;
  recycleLocation: string;
  sourceSoId: number | null;
  sourceSoLineId: number | null;
  quotationSoId: number | null;
  sourceCustomerDoId: number | null;
  sourceRejectId: number | null;
  responsibleUserId: number | null;
  scheduledDate: string | null;
  startedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  productStockMoveId: number | null;
  qcInspectionId: number | null;
  diagnosis: string | null;
  internalNotes: string | null;
  quotationNotes?: string | null;
  tags: string | null;
  amountUntaxed?: string | number;
  amountTax?: string | number;
  amountTotal?: string | number;
  updatedAt?: string | null;
  product: {
    id: number;
    sku: string;
    name: string;
    uom: string;
    requiresLot: boolean;
  } | null;
  partner: { id: number; name: string } | null;
  pricelist?: RepairPricelistRow | null;
  lines: RepairOrderLineRow[];
  operations?: RepairOrderOperationRow[];
  shortages: RepairShortageItem[];
  messages: RepairMessageRow[];
  stockMoves: RepairStockMoveRow[];
  sourceSo: { id: number; orderNumber: string; state: string } | null;
  quotationSo: { id: number; orderNumber: string; state: string } | null;
  invoices?: RepairLinkedInvoiceRow[];
  sourceCustomerDo: { id: number; suratJalanNumber: string } | null;
  sourceReject: { id: number; rejectNumber: string } | null;
  qcInspection: {
    id: number;
    inspectionNumber: string;
    decision: string;
    workflowStatus: string;
  } | null;
}

export interface RepairSettingsPayload {
  repairRequireQc: boolean;
  repairDefaultSrcLocation: string;
  repairDefaultDestLocation: string;
  repairDefaultPartsLocation: string;
  repairDefaultRemovedLocation: string;
  repairDefaultRecycleLocation: string;
  locations?: Array<{
    id: number;
    code: string;
    name: string;
    locationType: string;
  }>;
}

export interface RepairLookupsPayload {
  products: Array<{
    id: number;
    sku: string;
    name: string;
    uom: string;
    unitCost: number;
    salePrice: number;
    requiresLot: boolean;
    productType: string;
    defaultSalesTaxId?: number | null;
  }>;
  partners: Array<{
    id: number;
    name: string;
    partnerType: string;
    address?: string | null;
  }>;
  lots: Array<{
    id: number;
    productId: number;
    lotNumber: string;
    expiryDate: string | null;
    warehouseLocation: string;
    stockStatus: string;
    qtyOnHand: string | number;
    qtyReserved: string | number;
  }>;
  rejects: Array<{
    id: number;
    rejectNumber: string;
    productId: number;
    lotId: number | null;
    qtyRemaining: string | number;
    locationCode: string;
    reason: string | null;
    status: string;
  }>;
  customerDos: Array<{
    id: number;
    suratJalanNumber: string;
    customerId: number | null;
  }>;
  users: Array<{
    id: number;
    displayName: string;
    email: string;
  }>;
  taxes?: RepairTaxRow[];
  pricelists?: RepairPricelistRow[];
}

export interface RepairPermissions {
  isPhysicalCompany: boolean;
  canView: boolean;
  canCreate: boolean;
  canConfirm: boolean;
  canStart: boolean;
  canEnd: boolean;
  canCancel: boolean;
  canCreateQuotation: boolean;
  canConfigure: boolean;
}

export function getRepairPermissions(
  user: ErpWorkspace['user'] | null | undefined,
  activeCompany: ErpWorkspace['activeCompany'] | null | undefined
): RepairPermissions {
  const isPhysicalCompany = activeCompany?.companyRole === 'manufacturer_maklon';
  const isAdmin =
    Boolean(user && user.role === 'admin' && user.approvalStatus === 'approved') ||
    activeCompany?.role === 'admin';
  const allowedMods = activeCompany?.allowedModules ?? user?.allowedModules ?? [];
  const hasModule = isAdmin || allowedMods.includes('repair');
  const actions = activeCompany?.allowedActions?.repair ?? [];
  const hasAction = (act: string) => {
    if (!hasModule) return false;
    if (isAdmin) return true;
    return actions.includes(act);
  };

  return {
    isPhysicalCompany,
    canView: hasAction('view') || hasModule,
    canCreate: hasAction('create'),
    canConfirm: isPhysicalCompany && hasAction('confirm'),
    canStart: isPhysicalCompany && hasAction('start'),
    canEnd: isPhysicalCompany && hasAction('end'),
    canCancel: hasAction('cancel'),
    canCreateQuotation: hasAction('create_quotation'),
    canConfigure: hasAction('configure'),
  };
}

export function normalizeRepairUiState(state: RepairState | string | null | undefined): RepairState {
  if (!state || state === 'draft') return 'quotation';
  if (
    state === 'quotation' ||
    state === 'confirmed' ||
    state === 'under_repair' ||
    state === 'to_be_invoiced' ||
    state === 'done' ||
    state === 'cancel'
  ) {
    return state;
  }
  return 'quotation';
}

export function getRepairStateLabelKey(state: RepairState | string): string {
  switch (normalizeRepairUiState(state)) {
    case 'quotation':
      return 'repair.state.quotation';
    case 'confirmed':
      return 'repair.state.confirmed';
    case 'under_repair':
      return 'repair.state.under_repair';
    case 'to_be_invoiced':
      return 'repair.state.to_be_invoiced';
    case 'done':
      return 'repair.state.done';
    case 'cancel':
      return 'repair.state.cancel';
    default:
      return 'repair.state.quotation';
  }
}

export function getRepairStateBadgeClass(state: RepairState | string): string {
  switch (normalizeRepairUiState(state)) {
    case 'quotation':
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700';
    case 'confirmed':
      return 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-900/40 dark:text-sky-300 dark:border-sky-700/60';
    case 'under_repair':
      return 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-900/40 dark:text-amber-300 dark:border-amber-700/60';
    case 'to_be_invoiced':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-900/40 dark:text-indigo-300 dark:border-indigo-700/60';
    case 'done':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/40 dark:text-emerald-300 dark:border-emerald-700/60';
    case 'cancel':
      return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-900/40 dark:text-rose-300 dark:border-rose-700/60';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700';
  }
}

export function getRepairAvailabilityBadgeClass(avail: RepairPartsAvailability): string {
  switch (avail) {
    case 'available':
      return 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-900/30 border-emerald-200 dark:border-emerald-700/50';
    case 'partial':
      return 'text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-900/30 border-amber-200 dark:border-amber-700/50';
    case 'not_available':
      return 'text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-900/30 border-rose-200 dark:border-rose-700/50';
    default:
      return 'text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700';
  }
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

export function computeClientWarrantyActive(input: {
  warrantyExpiryDate?: string | null;
  scheduledDate?: string | null;
  underWarranty?: boolean;
}): boolean {
  const expiry = (input.warrantyExpiryDate || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(expiry)) {
    const sched = (input.scheduledDate || '').trim();
    const ref = /^\d{4}-\d{2}-\d{2}$/.test(sched) ? sched : new Date().toISOString().slice(0, 10);
    return expiry >= ref;
  }
  return Boolean(input.underWarranty);
}

export function computeClientLineAmounts(params: {
  qty: number;
  unitPrice: number;
  taxRate?: number;
  priceInclude?: boolean;
  underWarranty: boolean;
}): { subtotal: number; tax: number; total: number } {
  if (params.underWarranty) return { subtotal: 0, tax: 0, total: 0 };
  const qty = Number.isFinite(params.qty) && params.qty > 0 ? params.qty : 0;
  const price = Number.isFinite(params.unitPrice) && params.unitPrice > 0 ? params.unitPrice : 0;
  const grossOrNet = round2(qty * price);
  const rate = Number.isFinite(params.taxRate ?? 0) && (params.taxRate ?? 0) > 0 ? Number(params.taxRate) : 0;
  if (rate <= 0) return { subtotal: grossOrNet, tax: 0, total: grossOrNet };
  if (params.priceInclude) {
    const subtotal = round2(grossOrNet / (1 + rate / 100));
    const tax = round2(grossOrNet - subtotal);
    return { subtotal, tax, total: grossOrNet };
  }
  const tax = round2((grossOrNet * rate) / 100);
  return { subtotal: grossOrNet, tax, total: round2(grossOrNet + tax) };
}
