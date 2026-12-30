import { type NextFunction, type Response, Router } from 'express';
import { and, asc, desc, eq, ilike, inArray, ne, or } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  companySettings,
  customerDeliveryOrders,
  invoiceLines,
  invoices,
  partners,
  pricelists,
  products,
  qcInspections,
  rejectRecords,
  repairMessages,
  repairOrderLines,
  repairOrderOperations,
  repairOrders,
  salesOrderLines,
  salesOrders,
  stockLots,
  stockMoves,
  taxConfigurations,
  users,
  warehouseLocations,
  warehouses,
} from '../db/schema.ts';
import {
  bumpCompanySequenceAtLeastInTx,
  getNextCompanySequence,
  writeAuditLog,
} from '../db/companies.ts';
import {
  checkLotExpiryConsistency,
  checkLotProductUniqueness,
  validateBatchLotFormat,
  validateExpiryDate,
} from '../db/erp.ts';
import { syncSalesOrderDeliveryAndInvoiceStatuses } from '../db/step6.ts';
import type { DbTx } from '../db/step7.ts';
import {
  type AuthRequest,
  requireAuth,
  requireCompanyContext,
  requirePermission,
  withCompanyContext,
} from '../middleware/auth.ts';
import { AppError, appError, sendErrorResponse } from './errors.ts';

export const REPAIR_STATES = [
  'quotation',
  'confirmed',
  'under_repair',
  'to_be_invoiced',
  'done',
  'cancel',
] as const;
export type RepairState = (typeof REPAIR_STATES)[number];

export const REPAIR_LINE_TYPES = ['add', 'remove', 'recycle'] as const;
export type RepairLineType = (typeof REPAIR_LINE_TYPES)[number];

export const REPAIR_INVOICE_METHODS = ['none', 'before_repair', 'after_repair'] as const;
export type RepairInvoiceMethod = (typeof REPAIR_INVOICE_METHODS)[number];

export type RepairAction =
  | 'confirm'
  | 'start'
  | 'end'
  | 'invoice'
  | 'cancel'
  | 'set_to_quotation'
  | 'set_to_draft';

export function normalizeRepairStateInput(raw: string | null | undefined): string {
  const s = typeof raw === 'string' ? raw.trim() : '';
  if (s === 'draft') return 'quotation';
  return s;
}

export const REPAIR_STATE_TRANSITIONS: Record<
  RepairAction,
  { from: RepairState[]; to: RepairState }
> = {
  confirm: { from: ['quotation'], to: 'confirmed' },
  start: { from: ['confirmed'], to: 'under_repair' },
  end: { from: ['under_repair'], to: 'done' },
  invoice: { from: ['to_be_invoiced'], to: 'done' },
  cancel: { from: ['quotation', 'confirmed', 'under_repair', 'to_be_invoiced'], to: 'cancel' },
  set_to_quotation: { from: ['cancel'], to: 'quotation' },
  set_to_draft: { from: ['cancel'], to: 'quotation' },
};

export function canTransitionRepairState(
  from: string,
  action: RepairAction
): { ok: boolean; nextState?: RepairState } {
  const rule = REPAIR_STATE_TRANSITIONS[action];
  if (!rule) return { ok: false };
  const normalized = normalizeRepairStateInput(from);
  if (rule.from.includes(normalized as RepairState)) {
    return { ok: true, nextState: rule.to };
  }
  return { ok: false };
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function todayDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function isIsoDate(raw: unknown): raw is string {
  return typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.trim());
}

export function isRepairOrderUnderWarranty(input: {
  warrantyExpiryDate?: string | null;
  scheduledDate?: string | null;
  underWarranty?: boolean | null;
  today?: string;
}): boolean {
  const expiry =
    typeof input.warrantyExpiryDate === 'string' ? input.warrantyExpiryDate.trim() : '';
  if (expiry && /^\d{4}-\d{2}-\d{2}$/.test(expiry)) {
    const refDate =
      typeof input.scheduledDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input.scheduledDate.trim())
        ? input.scheduledDate.trim()
        : input.today || todayDate();
    return expiry >= refDate;
  }
  return Boolean(input.underWarranty);
}

export function computeRepairLinePrice(
  unitPrice: number | string | null | undefined,
  underWarranty: boolean
): number {
  if (underWarranty) return 0;
  const num = Number(unitPrice ?? 0);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.round(num);
}

export function computeRepairLineAmounts(params: {
  qty: number;
  unitPrice: number | string | null | undefined;
  taxRate?: number | string | null;
  priceInclude?: boolean | null;
  underWarranty: boolean;
}): {
  unitPrice: number;
  taxRate: number;
  priceInclude: boolean;
  priceSubtotal: number;
  priceTax: number;
  priceTotal: number;
} {
  const qty = Number.isFinite(params.qty) && params.qty > 0 ? params.qty : 0;
  const rawRate = Number(params.taxRate ?? 0);
  const taxRate = Number.isFinite(rawRate) && rawRate > 0 ? round2(rawRate) : 0;
  const priceInclude = Boolean(params.priceInclude);
  if (params.underWarranty) {
    return {
      unitPrice: 0,
      taxRate,
      priceInclude,
      priceSubtotal: 0,
      priceTax: 0,
      priceTotal: 0,
    };
  }
  const safePrice =
    Number.isFinite(Number(params.unitPrice ?? 0)) && Number(params.unitPrice ?? 0) >= 0
      ? round2(Number(params.unitPrice ?? 0))
      : 0;
  const grossOrNet = round2(qty * safePrice);
  if (taxRate <= 0) {
    return {
      unitPrice: safePrice,
      taxRate: 0,
      priceInclude,
      priceSubtotal: grossOrNet,
      priceTax: 0,
      priceTotal: grossOrNet,
    };
  }
  if (priceInclude) {
    const subtotal = round2(grossOrNet / (1 + taxRate / 100));
    const tax = round2(grossOrNet - subtotal);
    return {
      unitPrice: safePrice,
      taxRate,
      priceInclude: true,
      priceSubtotal: subtotal,
      priceTax: tax,
      priceTotal: grossOrNet,
    };
  }
  const tax = round2((grossOrNet * taxRate) / 100);
  const total = round2(grossOrNet + tax);
  return {
    unitPrice: safePrice,
    taxRate,
    priceInclude: false,
    priceSubtotal: grossOrNet,
    priceTax: tax,
    priceTotal: total,
  };
}

export interface RepairBillablePartInput {
  id: number;
  productId: number;
  description?: string | null;
  notes?: string | null;
  productName?: string | null;
  uom?: string | null;
  qtyDemand: number | string | null;
  unitPrice: number | string | null;
  taxRate?: number | string | null;
  taxPriceInclude?: boolean | null;
}

export interface RepairBillableOperationInput {
  id: number;
  productId: number;
  description?: string | null;
  productName?: string | null;
  uom?: string | null;
  qty: number | string | null;
  unitPrice: number | string | null;
  taxRate?: number | string | null;
  taxPriceInclude?: boolean | null;
}

export interface RepairQuotationLineDraft {
  productId: number;
  sourceRepairLineId: number | null;
  sourceRepairOperationId: number | null;
  description: string;
  uom: string;
  qty: number;
  unitPrice: number;
  taxRate: number;
  priceSubtotal: number;
  taxAmount: number;
  subtotal: number; // tax-inclusive total matching sales_order_lines convention in erp.ts
}

export function buildRepairQuotationLineDrafts(params: {
  addLines: RepairBillablePartInput[];
  opLines: RepairBillableOperationInput[];
  effectiveWarranty: boolean;
}): RepairQuotationLineDraft[] {
  const lineDrafts: RepairQuotationLineDraft[] = [];

  for (const l of params.addLines) {
    const qty = Number(l.qtyDemand || 1);
    const amt = computeRepairLineAmounts({
      qty,
      unitPrice: l.unitPrice,
      taxRate: l.taxRate,
      priceInclude: l.taxPriceInclude,
      underWarranty: params.effectiveWarranty,
    });
    lineDrafts.push({
      productId: l.productId,
      sourceRepairLineId: l.id,
      sourceRepairOperationId: null,
      description: l.description || l.notes || l.productName || 'Repair Part',
      uom: l.uom || 'Unit',
      qty,
      unitPrice: Math.round(amt.unitPrice),
      taxRate: amt.taxRate,
      priceSubtotal: Math.round(amt.priceSubtotal),
      taxAmount: Math.round(amt.priceTax),
      subtotal: Math.round(amt.priceTotal),
    });
  }

  for (const op of params.opLines) {
    const qty = Number(op.qty || 1);
    const amt = computeRepairLineAmounts({
      qty,
      unitPrice: op.unitPrice,
      taxRate: op.taxRate,
      priceInclude: op.taxPriceInclude,
      underWarranty: params.effectiveWarranty,
    });
    lineDrafts.push({
      productId: op.productId,
      sourceRepairLineId: null,
      sourceRepairOperationId: op.id,
      description: op.description || op.productName || 'Repair Operation',
      uom: op.uom || 'Unit',
      qty,
      unitPrice: Math.round(amt.unitPrice),
      taxRate: amt.taxRate,
      priceSubtotal: Math.round(amt.priceSubtotal),
      taxAmount: Math.round(amt.priceTax),
      subtotal: Math.round(amt.priceTotal),
    });
  }

  return lineDrafts;
}

export interface RepairInvoiceLineDraft {
  lineOrder: number;
  productId: number | null;
  soLineId: number;
  description: string;
  uom: string;
  qty: string;
  unitPrice: number;
  taxRate: string;
  taxAmount: number;
  subtotal: number; // pre-tax (DPP) matching invoice_lines convention in step6.ts
}

export function buildRepairInvoiceLineDrafts(params: {
  soLines: Array<{
    id: number;
    productId: number | null;
    sourceRepairLineId: number | null;
    sourceRepairOperationId: number | null;
    description: string;
    uom: string;
    qtyOrdered: number | string | null;
    unitPrice: number | string | null;
    taxRate: number | string | null;
  }>;
  partById: Map<number, { unitPrice: number | string | null; taxRate: number | string | null; taxPriceInclude: boolean | null }>;
  opById: Map<number, { unitPrice: number | string | null; taxRate: number | string | null; taxPriceInclude: boolean | null }>;
  effectiveWarranty: boolean;
}): {
  lines: RepairInvoiceLineDraft[];
  totalUntaxed: number;
  totalTax: number;
  totalAmount: number;
} {
  const lines: RepairInvoiceLineDraft[] = params.soLines.map((sl, idx) => {
    const srcPart = sl.sourceRepairLineId ? params.partById.get(sl.sourceRepairLineId) : undefined;
    const srcOp = sl.sourceRepairOperationId ? params.opById.get(sl.sourceRepairOperationId) : undefined;
    const amt = computeRepairLineAmounts({
      qty: Number(sl.qtyOrdered || 1),
      unitPrice: srcPart ? srcPart.unitPrice : srcOp ? srcOp.unitPrice : sl.unitPrice,
      taxRate: srcPart ? srcPart.taxRate : srcOp ? srcOp.taxRate : sl.taxRate,
      priceInclude: srcPart ? srcPart.taxPriceInclude : srcOp ? srcOp.taxPriceInclude : false,
      underWarranty: params.effectiveWarranty,
    });
    const lineUntaxed = Math.round(amt.priceSubtotal);
    const lineTax = Math.round(amt.priceTax);
    return {
      lineOrder: idx + 1,
      productId: sl.productId,
      soLineId: sl.id,
      description: sl.description,
      uom: sl.uom,
      qty: Number(sl.qtyOrdered || 1).toFixed(2),
      unitPrice: Math.round(amt.unitPrice),
      taxRate: amt.taxRate.toFixed(2),
      taxAmount: lineTax,
      subtotal: lineUntaxed,
    };
  });
  const totalUntaxed = lines.reduce((s, l) => s + l.subtotal, 0);
  const totalTax = lines.reduce((s, l) => s + l.taxAmount, 0);
  const totalAmount = totalUntaxed + totalTax;
  return { lines, totalUntaxed, totalTax, totalAmount };
}

export function isRepairOrderEmptyForEnd(
  lines: Array<{ lineType: string; qtyDemand: number | string | null }>,
  operations: Array<{ qty: number | string | null }>
): boolean {
  const hasAdd = lines.some((l) => l.lineType === 'add' && Number(l.qtyDemand || 0) > 0);
  const hasOp = operations.some((o) => Number(o.qty || 0) > 0);
  return !hasAdd && !hasOp;
}

export function summarizeRepairTotals(
  partLines: Array<{
    lineType: string;
    priceSubtotal: number | string | null;
    priceTax: number | string | null;
    priceTotal: number | string | null;
  }>,
  operationLines: Array<{
    priceSubtotal: number | string | null;
    priceTax: number | string | null;
    priceTotal: number | string | null;
  }>
): { amountUntaxed: number; amountTax: number; amountTotal: number } {
  let amountUntaxed = 0;
  let amountTax = 0;
  let amountTotal = 0;
  for (const p of partLines) {
    if (p.lineType !== 'add') continue;
    amountUntaxed += Number(p.priceSubtotal || 0);
    amountTax += Number(p.priceTax || 0);
    amountTotal += Number(p.priceTotal || 0);
  }
  for (const op of operationLines) {
    amountUntaxed += Number(op.priceSubtotal || 0);
    amountTax += Number(op.priceTax || 0);
    amountTotal += Number(op.priceTotal || 0);
  }
  return {
    amountUntaxed: round2(amountUntaxed),
    amountTax: round2(amountTax),
    amountTotal: round2(amountTotal),
  };
}

export function resolveRepairEndState(params: {
  invoiceMethod: RepairInvoiceMethod | string | null | undefined;
  underWarranty: boolean;
  amountTotal: number;
}): 'to_be_invoiced' | 'done' {
  if (params.underWarranty || Number(params.amountTotal || 0) <= 0.001) {
    return 'done';
  }
  if (params.invoiceMethod === 'after_repair') {
    return 'to_be_invoiced';
  }
  return 'done';
}

export function canConfirmBeforeRepair(params: {
  invoiceMethod: RepairInvoiceMethod | string | null | undefined;
  underWarranty: boolean;
  amountTotal: number;
  hasConfirmedQuotationOrInvoice: boolean;
}): { ok: boolean } {
  if (params.invoiceMethod !== 'before_repair') return { ok: true };
  if (params.underWarranty || Number(params.amountTotal || 0) <= 0.001) return { ok: true };
  return { ok: Boolean(params.hasConfirmedQuotationOrInvoice) };
}

export function parseRepairNumberSequence(
  repairNumber: string | null | undefined
): { year: number; seq: number } | null {
  if (!repairNumber) return null;
  const m = /^RO\/(\d{4})\/(\d+)$/.exec(repairNumber.trim());
  if (!m) return null;
  const year = Number(m[1]);
  const seq = Number(m[2]);
  if (!Number.isInteger(year) || !Number.isInteger(seq) || seq <= 0) return null;
  return { year, seq };
}

export const REPAIR_CONSUMPTION_LOCATION = 'Repair/Consumed';

export function resolveRepairLineDestination(
  lineType: RepairLineType,
  headerLocations: {
    productDestLocation: string;
    removedLocation: string;
    recycleLocation: string;
  }
): string {
  if (lineType === 'remove') return headerLocations.removedLocation;
  if (lineType === 'recycle') return headerLocations.recycleLocation;
  return REPAIR_CONSUMPTION_LOCATION;
}

export function isSellableRepairOutputStatus(lineType: RepairLineType): 'quarantine' | 'available' {
  if (lineType === 'remove' || lineType === 'recycle') return 'quarantine';
  return 'available';
}

export function isPhysicalRepairCompany(companyRole: string | null | undefined): boolean {
  return companyRole === 'manufacturer_maklon';
}

function parsePositiveInt(raw: unknown): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function parsePositiveDecimal(raw: unknown): number | null {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return todayDate();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function cleanOptionalText(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed ? trimmed : null;
}

function normalizeInvoiceMethod(raw: unknown): RepairInvoiceMethod {
  const v = typeof raw === 'string' ? raw.trim() : '';
  if (REPAIR_INVOICE_METHODS.includes(v as RepairInvoiceMethod)) {
    return v as RepairInvoiceMethod;
  }
  return 'none';
}

function requirePhysicalRepairCompany(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!isPhysicalRepairCompany(req.activeCompany?.companyRole)) {
    sendErrorResponse(
      res,
      appError(
        'err.repair.physicalActionOnlyShi',
        undefined,
        'Aksi gudang fisik Repair hanya tersedia untuk perusahaan manufaktur (SHI).',
        { status: 403 }
      ),
      403,
      'Aksi gudang fisik Repair hanya tersedia untuk perusahaan manufaktur (SHI).'
    );
    return;
  }
  next();
}

function handleRepairError(
  res: Response,
  error: unknown,
  fallbackMessage: string,
  fallbackCode:
    | 'err.repair.fetchFailed'
    | 'err.repair.saveFailed'
    | 'err.repair.quotationCreateFailed'
    | 'err.repair.settingsSaveFailed' = 'err.repair.saveFailed'
) {
  if (error instanceof AppError) {
    return sendErrorResponse(res, error, error.status ?? 400, error.message);
  }
  return sendErrorResponse(res, error, 500, fallbackMessage, fallbackCode);
}

interface NormalizedLineInput {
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
  taxRate: number;
  taxPriceInclude: boolean;
  priceSubtotal: number;
  priceTax: number;
  priceTotal: number;
  notes: string | null;
}

interface NormalizedOperationInput {
  productId: number;
  description: string | null;
  qty: number;
  uom: string;
  unitPrice: number;
  taxId: number | null;
  taxRate: number;
  taxPriceInclude: boolean;
  priceSubtotal: number;
  priceTax: number;
  priceTotal: number;
}

async function resolveCompanyRepairDefaults(
  tx: DbTx,
  companyId: number
): Promise<{
  whId: number | null;
  whPrefix: string;
  repairRequireQc: boolean;
  productSrcLocation: string;
  productDestLocation: string;
  partsSrcLocation: string;
  removedLocation: string;
  recycleLocation: string;
}> {
  const [settings] = await tx
    .select({
      repairRequireQc: companySettings.repairRequireQc,
      repairDefaultSrcLocation: companySettings.repairDefaultSrcLocation,
      repairDefaultDestLocation: companySettings.repairDefaultDestLocation,
      repairDefaultPartsLocation: companySettings.repairDefaultPartsLocation,
      repairDefaultRemovedLocation: companySettings.repairDefaultRemovedLocation,
      repairDefaultRecycleLocation: companySettings.repairDefaultRecycleLocation,
    })
    .from(companySettings)
    .where(eq(companySettings.companyId, companyId))
    .limit(1);

  const [wh] = await tx
    .select({ id: warehouses.id, code: warehouses.code })
    .from(warehouses)
    .where(and(eq(warehouses.companyId, companyId), eq(warehouses.isActive, true)))
    .orderBy(asc(warehouses.id))
    .limit(1);

  const whPrefix = wh?.code || 'WH-SHI';
  return {
    whId: wh?.id ?? null,
    whPrefix,
    repairRequireQc: Boolean(settings?.repairRequireQc),
    productSrcLocation: settings?.repairDefaultSrcLocation || `${whPrefix}/Quarantine`,
    productDestLocation: settings?.repairDefaultDestLocation || `${whPrefix}/FG`,
    partsSrcLocation: settings?.repairDefaultPartsLocation || `${whPrefix}/RM`,
    removedLocation: settings?.repairDefaultRemovedLocation || `${whPrefix}/Repair-Removed`,
    recycleLocation: settings?.repairDefaultRecycleLocation || `${whPrefix}/Repair-Recycle`,
  };
}

async function resolveLocationId(
  tx: DbTx,
  companyId: number,
  locationCode: string
): Promise<{ id: number; warehouseId: number } | null> {
  const [loc] = await tx
    .select({
      id: warehouseLocations.id,
      warehouseId: warehouseLocations.warehouseId,
    })
    .from(warehouseLocations)
    .where(
      and(
        eq(warehouseLocations.companyId, companyId),
        eq(warehouseLocations.code, locationCode)
      )
    )
    .limit(1);
  return loc ?? null;
}

async function loadSalesTaxMap(
  tx: DbTx,
  companyId: number,
  taxIds: number[]
): Promise<Map<number, { id: number; rate: number; priceInclude: boolean }>> {
  const uniqueIds = Array.from(new Set(taxIds.filter((id) => Number.isInteger(id) && id > 0)));
  if (uniqueIds.length === 0) return new Map();
  const rows = await tx
    .select({
      id: taxConfigurations.id,
      rate: taxConfigurations.rate,
      priceInclude: taxConfigurations.priceInclude,
    })
    .from(taxConfigurations)
    .where(
      and(
        eq(taxConfigurations.companyId, companyId),
        eq(taxConfigurations.taxScope, 'sales'),
        inArray(taxConfigurations.id, uniqueIds)
      )
    );
  return new Map(
    rows.map((r) => [
      r.id,
      { id: r.id, rate: Number(r.rate || 0), priceInclude: Boolean(r.priceInclude) },
    ])
  );
}

async function validatePricelistInCompany(
  tx: DbTx,
  companyId: number,
  rawPricelistId: unknown
): Promise<number | null> {
  if (rawPricelistId === null || rawPricelistId === undefined || rawPricelistId === '') {
    return null;
  }
  const parsed = parsePositiveInt(rawPricelistId);
  if (!parsed) {
    throw appError('err.repair.pricelistNotFound', undefined, 'Pricelist tidak ditemukan pada perusahaan aktif.', { status: 400 });
  }
  const [pl] = await tx
    .select({ id: pricelists.id })
    .from(pricelists)
    .where(and(eq(pricelists.id, parsed), eq(pricelists.companyId, companyId)))
    .limit(1);
  if (!pl) {
    throw appError('err.repair.pricelistNotFound', undefined, 'Pricelist tidak ditemukan pada perusahaan aktif.', { status: 400 });
  }
  return pl.id;
}

async function validateAndNormalizeLines(
  tx: DbTx,
  companyId: number,
  rawLines: unknown,
  effectiveWarranty: boolean,
  headerLocations: {
    productDestLocation: string;
    partsSrcLocation: string;
    removedLocation: string;
    recycleLocation: string;
  }
): Promise<NormalizedLineInput[]> {
  if (!Array.isArray(rawLines) || rawLines.length === 0) return [];
  const productIds = Array.from(
    new Set(
      rawLines
        .map((l) => parsePositiveInt((l as Record<string, unknown>)?.productId))
        .filter((id): id is number => id !== null)
    )
  );
  if (productIds.length === 0) {
    throw appError('err.repair.productNotFound', undefined, 'Produk pada baris perbaikan tidak ditemukan.', { status: 400 });
  }
  const prodRows = await tx
    .select({
      id: products.id,
      name: products.name,
      uom: products.uom,
      unitCost: products.unitCost,
      salePrice: products.salePrice,
      defaultSalesTaxId: products.defaultSalesTaxId,
    })
    .from(products)
    .where(inArray(products.id, productIds));
  const prodMap = new Map(prodRows.map((p) => [p.id, p]));

  const requestedTaxIds: number[] = [];
  for (const raw of rawLines) {
    const obj = (raw ?? {}) as Record<string, unknown>;
    const explicitTaxId = parsePositiveInt(obj.taxId);
    const prod = prodMap.get(parsePositiveInt(obj.productId) ?? -1);
    const candidateTaxId = obj.taxId === undefined ? prod?.defaultSalesTaxId ?? null : explicitTaxId;
    if (candidateTaxId) requestedTaxIds.push(candidateTaxId);
  }
  const taxMap = await loadSalesTaxMap(tx, companyId, requestedTaxIds);

  const normalized: NormalizedLineInput[] = [];
  for (const raw of rawLines) {
    const obj = (raw ?? {}) as Record<string, unknown>;
    const lineType = String(obj.lineType || 'add').trim() as RepairLineType;
    if (!REPAIR_LINE_TYPES.includes(lineType)) {
      throw appError('err.repair.invalidLineType', { lineType }, `Tipe baris perbaikan tidak valid: ${lineType}.`, { status: 400 });
    }
    const productId = parsePositiveInt(obj.productId);
    const prod = productId ? prodMap.get(productId) : undefined;
    if (!productId || !prod) {
      throw appError('err.repair.productNotFound', undefined, 'Produk pada baris perbaikan tidak ditemukan.', { status: 400 });
    }
    const qtyDemand = parsePositiveDecimal(obj.qtyDemand ?? obj.qty);
    if (qtyDemand === null) {
      throw appError('err.repair.invalidQty', undefined, 'Jumlah harus lebih besar dari 0.', { status: 400 });
    }
    const lotId = obj.lotId ? parsePositiveInt(obj.lotId) : null;
    if (obj.lotId && !lotId) {
      throw appError('err.repair.lotNotFound', undefined, 'Lot stok tidak ditemukan.', { status: 400 });
    }
    if (lotId) {
      const [lot] = await tx
        .select({ id: stockLots.id, productId: stockLots.productId, companyId: stockLots.companyId })
        .from(stockLots)
        .where(and(eq(stockLots.id, lotId), eq(stockLots.companyId, companyId)))
        .limit(1);
      if (!lot || lot.productId !== productId) {
        throw appError('err.repair.lotNotFound', undefined, 'Lot stok tidak ditemukan atau tidak sesuai produk.', { status: 400 });
      }
    }

    let taxId: number | null = null;
    let taxRate = 0;
    let taxPriceInclude = false;
    if (obj.taxId !== null && obj.taxId !== '') {
      const resolvedTaxId =
        obj.taxId === undefined ? prod.defaultSalesTaxId ?? null : parsePositiveInt(obj.taxId);
      if (obj.taxId !== undefined && !resolvedTaxId) {
        throw appError('err.repair.taxNotFound', undefined, 'Konfigurasi pajak penjualan tidak ditemukan.', { status: 400 });
      }
      if (resolvedTaxId) {
        const foundTax = taxMap.get(resolvedTaxId);
        if (!foundTax && obj.taxId !== undefined) {
          throw appError('err.repair.taxNotFound', undefined, 'Konfigurasi pajak penjualan tidak ditemukan.', { status: 400 });
        }
        if (foundTax) {
          taxId = foundTax.id;
          taxRate = foundTax.rate;
          taxPriceInclude = foundTax.priceInclude;
        }
      }
    }

    const srcLocation =
      typeof obj.srcLocation === 'string' && obj.srcLocation.trim()
        ? obj.srcLocation.trim()
        : headerLocations.partsSrcLocation;
    const destLocation =
      lineType === 'add'
        ? REPAIR_CONSUMPTION_LOCATION
        : typeof obj.destLocation === 'string' && obj.destLocation.trim()
          ? obj.destLocation.trim()
          : resolveRepairLineDestination(lineType, headerLocations);

    const rawLotNo = typeof obj.lotNumber === 'string' ? obj.lotNumber.trim() : '';
    const lotNumber = rawLotNo ? validateBatchLotFormat(rawLotNo, { required: false, label: 'Nomor Lot' }) : null;
    const rawExpiry = typeof obj.expiryDate === 'string' ? obj.expiryDate.trim() : '';

    const rawPrice = obj.unitPrice !== undefined ? Number(obj.unitPrice) : Number(prod.salePrice ?? 0);
    const amounts =
      lineType === 'add'
        ? computeRepairLineAmounts({
            qty: qtyDemand,
            unitPrice: rawPrice,
            taxRate,
            priceInclude: taxPriceInclude,
            underWarranty: effectiveWarranty,
          })
        : {
            unitPrice: 0,
            taxRate: 0,
            priceInclude: false,
            priceSubtotal: 0,
            priceTax: 0,
            priceTotal: 0,
          };

    normalized.push({
      lineType,
      productId,
      description: cleanOptionalText(obj.description) ?? prod.name ?? null,
      lotId,
      lotNumber,
      expiryDate: rawExpiry || null,
      qtyDemand,
      uom: typeof obj.uom === 'string' && obj.uom.trim() ? obj.uom.trim() : prod.uom || 'Unit',
      srcLocation,
      destLocation,
      unitCost: Math.max(0, Math.round(Number(obj.unitCost ?? prod.unitCost ?? 0))),
      unitPrice: Math.round(amounts.unitPrice),
      taxId: lineType === 'add' ? taxId : null,
      taxRate: amounts.taxRate,
      taxPriceInclude: amounts.priceInclude,
      priceSubtotal: amounts.priceSubtotal,
      priceTax: amounts.priceTax,
      priceTotal: amounts.priceTotal,
      notes: cleanOptionalText(obj.notes),
    });
  }
  return normalized;
}

async function validateAndNormalizeOperations(
  tx: DbTx,
  companyId: number,
  rawOps: unknown,
  effectiveWarranty: boolean
): Promise<NormalizedOperationInput[]> {
  if (!Array.isArray(rawOps) || rawOps.length === 0) return [];
  const productIds = Array.from(
    new Set(
      rawOps
        .map((o) => parsePositiveInt((o as Record<string, unknown>)?.productId))
        .filter((id): id is number => id !== null)
    )
  );
  if (productIds.length === 0) {
    throw appError('err.repair.productNotFound', undefined, 'Produk jasa pada tab Operations tidak ditemukan.', { status: 400 });
  }
  const prodRows = await tx
    .select({
      id: products.id,
      name: products.name,
      uom: products.uom,
      salePrice: products.salePrice,
      defaultSalesTaxId: products.defaultSalesTaxId,
    })
    .from(products)
    .where(inArray(products.id, productIds));
  const prodMap = new Map(prodRows.map((p) => [p.id, p]));

  const requestedTaxIds: number[] = [];
  for (const raw of rawOps) {
    const obj = (raw ?? {}) as Record<string, unknown>;
    const explicitTaxId = parsePositiveInt(obj.taxId);
    const prod = prodMap.get(parsePositiveInt(obj.productId) ?? -1);
    const candidateTaxId = obj.taxId === undefined ? prod?.defaultSalesTaxId ?? null : explicitTaxId;
    if (candidateTaxId) requestedTaxIds.push(candidateTaxId);
  }
  const taxMap = await loadSalesTaxMap(tx, companyId, requestedTaxIds);

  const normalized: NormalizedOperationInput[] = [];
  for (const raw of rawOps) {
    const obj = (raw ?? {}) as Record<string, unknown>;
    const productId = parsePositiveInt(obj.productId);
    const prod = productId ? prodMap.get(productId) : undefined;
    if (!productId || !prod) {
      throw appError('err.repair.productNotFound', undefined, 'Produk jasa pada tab Operations tidak ditemukan.', { status: 400 });
    }
    const qty = parsePositiveDecimal(obj.qty ?? 1);
    if (qty === null) {
      throw appError('err.repair.invalidQty', undefined, 'Jumlah harus lebih besar dari 0.', { status: 400 });
    }

    let taxId: number | null = null;
    let taxRate = 0;
    let taxPriceInclude = false;
    if (obj.taxId !== null && obj.taxId !== '') {
      const resolvedTaxId =
        obj.taxId === undefined ? prod.defaultSalesTaxId ?? null : parsePositiveInt(obj.taxId);
      if (obj.taxId !== undefined && !resolvedTaxId) {
        throw appError('err.repair.taxNotFound', undefined, 'Konfigurasi pajak penjualan tidak ditemukan.', { status: 400 });
      }
      if (resolvedTaxId) {
        const foundTax = taxMap.get(resolvedTaxId);
        if (!foundTax && obj.taxId !== undefined) {
          throw appError('err.repair.taxNotFound', undefined, 'Konfigurasi pajak penjualan tidak ditemukan.', { status: 400 });
        }
        if (foundTax) {
          taxId = foundTax.id;
          taxRate = foundTax.rate;
          taxPriceInclude = foundTax.priceInclude;
        }
      }
    }

    const rawPrice = obj.unitPrice !== undefined ? Number(obj.unitPrice) : Number(prod.salePrice ?? 0);
    const amounts = computeRepairLineAmounts({
      qty,
      unitPrice: rawPrice,
      taxRate,
      priceInclude: taxPriceInclude,
      underWarranty: effectiveWarranty,
    });

    normalized.push({
      productId,
      description: cleanOptionalText(obj.description) ?? prod.name ?? null,
      qty,
      uom: typeof obj.uom === 'string' && obj.uom.trim() ? obj.uom.trim() : prod.uom || 'Unit',
      unitPrice: amounts.unitPrice,
      taxId,
      taxRate: amounts.taxRate,
      taxPriceInclude: amounts.priceInclude,
      priceSubtotal: amounts.priceSubtotal,
      priceTax: amounts.priceTax,
      priceTotal: amounts.priceTotal,
    });
  }
  return normalized;
}

async function recalculateAndPersistRepairTotals(tx: DbTx, repairOrderId: number) {
  const partLines = await tx
    .select({
      lineType: repairOrderLines.lineType,
      priceSubtotal: repairOrderLines.priceSubtotal,
      priceTax: repairOrderLines.priceTax,
      priceTotal: repairOrderLines.priceTotal,
    })
    .from(repairOrderLines)
    .where(eq(repairOrderLines.repairOrderId, repairOrderId));
  const opLines = await tx
    .select({
      priceSubtotal: repairOrderOperations.priceSubtotal,
      priceTax: repairOrderOperations.priceTax,
      priceTotal: repairOrderOperations.priceTotal,
    })
    .from(repairOrderOperations)
    .where(eq(repairOrderOperations.repairOrderId, repairOrderId));

  const totals = summarizeRepairTotals(partLines, opLines);
  await tx
    .update(repairOrders)
    .set({
      amountUntaxed: totals.amountUntaxed.toFixed(2),
      amountTax: totals.amountTax.toFixed(2),
      amountTotal: totals.amountTotal.toFixed(2),
      updatedAt: new Date(),
    })
    .where(eq(repairOrders.id, repairOrderId));
  return totals;
}

async function zeroOutRepairPricesForWarranty(tx: DbTx, repairOrderId: number): Promise<void> {
  await tx
    .update(repairOrderLines)
    .set({
      unitPrice: 0,
      priceSubtotal: '0.00',
      priceTax: '0.00',
      priceTotal: '0.00',
    })
    .where(eq(repairOrderLines.repairOrderId, repairOrderId));

  await tx
    .update(repairOrderOperations)
    .set({
      unitPrice: '0.00',
      priceSubtotal: '0.00',
      priceTax: '0.00',
      priceTotal: '0.00',
    })
    .where(eq(repairOrderOperations.repairOrderId, repairOrderId));
}

async function createQuotationFromRepairInTx(
  tx: DbTx,
  ro: typeof repairOrders.$inferSelect,
  companyId: number,
  companyRole: string | null | undefined,
  actorUserId: number
) {
  if (ro.quotationSoId) {
    throw appError('err.repair.quotationAlreadyExists', undefined, 'Quotation untuk Repair Order ini sudah pernah dibuat.', { status: 409 });
  }
  if (!ro.partnerId) {
    throw appError('err.repair.partnerNotFound', undefined, 'Pelanggan wajib diisi sebelum membuat Quotation.', { status: 400 });
  }

  const effectiveWarranty = isRepairOrderUnderWarranty({
    warrantyExpiryDate: ro.warrantyExpiryDate,
    scheduledDate: ro.scheduledDate,
    underWarranty: ro.underWarranty,
  });

  const addLines = await tx
    .select({
      id: repairOrderLines.id,
      productId: repairOrderLines.productId,
      description: repairOrderLines.description,
      qtyDemand: repairOrderLines.qtyDemand,
      uom: repairOrderLines.uom,
      unitPrice: repairOrderLines.unitPrice,
      taxRate: repairOrderLines.taxRate,
      taxPriceInclude: repairOrderLines.taxPriceInclude,
      notes: repairOrderLines.notes,
      productName: products.name,
    })
    .from(repairOrderLines)
    .leftJoin(products, eq(repairOrderLines.productId, products.id))
    .where(and(eq(repairOrderLines.repairOrderId, ro.id), eq(repairOrderLines.lineType, 'add')))
    .orderBy(asc(repairOrderLines.id));

  const opLines = await tx
    .select({
      id: repairOrderOperations.id,
      productId: repairOrderOperations.productId,
      description: repairOrderOperations.description,
      qty: repairOrderOperations.qty,
      uom: repairOrderOperations.uom,
      unitPrice: repairOrderOperations.unitPrice,
      taxRate: repairOrderOperations.taxRate,
      taxPriceInclude: repairOrderOperations.taxPriceInclude,
      productName: products.name,
    })
    .from(repairOrderOperations)
    .leftJoin(products, eq(repairOrderOperations.productId, products.id))
    .where(eq(repairOrderOperations.repairOrderId, ro.id))
    .orderBy(asc(repairOrderOperations.id));

  const orderDate = todayDate();
  const fiscalYear = Number(orderDate.slice(0, 4)) || new Date().getFullYear();
  const orderNumber = await getNextCompanySequence(tx, companyId, 'SO', fiscalYear);
  const soScope = companyRole === 'trading' ? 'trading_customer_so' : 'shi_maklon_service';

  const mainQty = Number(ro.qty || 1);
  const lineDrafts = buildRepairQuotationLineDrafts({
    addLines,
    opLines,
    effectiveWarranty,
  });

  if (lineDrafts.length === 0) {
    throw appError(
      'err.repair.noBillableLines',
      undefined,
      'Tidak ada baris yang dapat ditagih. Tambahkan minimal 1 baris Part (Add) atau Operations terlebih dahulu.',
      { status: 400 }
    );
  }

  const totalAmount = lineDrafts.reduce((sum, l) => sum + l.subtotal, 0);
  const firstLine = lineDrafts[0];

  const [so] = await tx
    .insert(salesOrders)
    .values({
      userId: actorUserId,
      companyId,
      orderNumber,
      clientId: ro.partnerId,
      sourceRepairOrderId: ro.id,
      soScope,
      planningStatus: 'not_applicable',
      productId: firstLine?.productId ?? ro.productId,
      qtyOrdered: (firstLine?.qty ?? mainQty).toFixed(2),
      unitPrice: firstLine?.unitPrice ?? 0,
      dpPercent: 0,
      dpPaid: false,
      totalAmount,
      state: 'draft',
      deliveryStatus: 'nothing',
      invoiceStatus: ro.invoiceMethod === 'before_repair' && !effectiveWarranty && totalAmount > 0 ? 'to_invoice' : 'no',
      orderDate,
      commitmentDate: addDays(orderDate, 7),
      customerOrderRef: ro.repairNumber,
      notes: ro.quotationNotes || ro.description || null,
      salespersonUserId: actorUserId,
    })
    .returning();

  const insertedSoLines =
    lineDrafts.length > 0
      ? await tx
          .insert(salesOrderLines)
          .values(
            lineDrafts.map((l, idx) => ({
              userId: actorUserId,
              companyId,
              salesOrderId: so.id,
              lineOrder: idx + 1,
              lineType: 'product',
              productId: l.productId,
              sourceRepairOrderId: ro.id,
              sourceRepairLineId: l.sourceRepairLineId,
              sourceRepairOperationId: l.sourceRepairOperationId,
              requiresManufacturing: false,
              description: l.description,
              uom: l.uom,
              qtyOrdered: l.qty.toFixed(2),
              qtyInstructed: '0.00',
              qtyDelivered: '0.00',
              qtyInvoiced: '0.00',
              unitPrice: l.unitPrice,
              taxRate: l.taxRate.toFixed(2),
              subtotal: l.subtotal,
            }))
          )
          .returning()
      : [];

  await syncSalesOrderDeliveryAndInvoiceStatuses(tx, so.id);

  const [updatedRo] = await tx
    .update(repairOrders)
    .set({ quotationSoId: so.id, updatedAt: new Date() })
    .where(eq(repairOrders.id, ro.id))
    .returning();

  await tx.insert(repairMessages).values({
    companyId,
    repairOrderId: ro.id,
    userId: actorUserId,
    type: 'tracking',
    body: '',
    trackingJson: JSON.stringify({ code: 'rep.msg.quotationCreated', ref: so.orderNumber }),
  });

  return { repairOrder: updatedRo, quotation: so, soLines: insertedSoLines, lineDrafts };
}

async function addOrCreateNonSellableLot(
  tx: DbTx,
  params: {
    actorUserId: number;
    companyId: number;
    ownerCompanyId: number | null;
    ownershipType: string;
    ownerPartnerId: number | null;
    productId: number;
    lotNumber: string;
    expiryDate: string | null;
    targetLocation: string;
    qty: number;
    stockStatus: 'quarantine' | 'available';
    qcStatus: string;
  }
): Promise<number> {
  const loc = await resolveLocationId(tx, params.companyId, params.targetLocation);
  const [existing] = await tx
    .select()
    .from(stockLots)
    .where(
      and(
        eq(stockLots.companyId, params.companyId),
        eq(stockLots.productId, params.productId),
        eq(stockLots.lotNumber, params.lotNumber),
        eq(stockLots.warehouseLocation, params.targetLocation),
        eq(stockLots.stockStatus, params.stockStatus)
      )
    )
    .for('update')
    .limit(1);

  if (existing) {
    const nextQty = Number(existing.qtyOnHand || 0) + params.qty;
    await tx
      .update(stockLots)
      .set({ qtyOnHand: nextQty.toFixed(2) })
      .where(eq(stockLots.id, existing.id));
    return existing.id;
  }

  const [created] = await tx
    .insert(stockLots)
    .values({
      userId: params.actorUserId,
      companyId: params.companyId,
      physicalCompanyId: params.companyId,
      ownerCompanyId: params.ownerCompanyId,
      ownershipType: params.ownershipType,
      ownerPartnerId: params.ownerPartnerId,
      warehouseId: loc?.warehouseId ?? null,
      locationId: loc?.id ?? null,
      stockStatus: params.stockStatus,
      productId: params.productId,
      lotNumber: params.lotNumber,
      warehouseLocation: params.targetLocation,
      qtyOnHand: params.qty.toFixed(2),
      qtyReserved: '0.00',
      expiryDate: params.expiryDate,
      qcStatus: params.qcStatus,
    })
    .returning({ id: stockLots.id });
  return created.id;
}

// ============================================================================
// HISTORICAL ODOO IMPORT HELPER (mirrors importExpenseReportHistoricalInTx)
// - Idempotent via (companyId, externalSource, externalId)
// - Preserves original repairNumber (e.g. RO/2026/00017) & historical dates
// - NEVER deducts stock_lots / creates stock_moves (cutover stock already loaded)
// - Bumps company_sequences ('RO', year) to max(importedSeq) + 1
// ============================================================================

export interface HistoricalRepairOrderImportInput {
  companyId: number;
  actorUserId?: number | null;
  externalSource: string;
  externalId: string;
  repairNumber: string;
  description?: string | null;
  state: string;
  priority?: 'normal' | 'urgent';
  underWarranty?: boolean;
  warrantyExpiryDate?: string | null;
  invoiceMethod?: RepairInvoiceMethod;
  pricelistId?: number | null;
  partnerId?: number | null;
  deliveryAddress?: string | null;
  invoiceAddress?: string | null;
  productId: number;
  lotId?: number | null;
  lotNumber?: string | null;
  expiryDate?: string | null;
  qty: number;
  uom?: string;
  scheduledDate?: string | null;
  responsibleUserId?: number | null;
  diagnosis?: string | null;
  internalNotes?: string | null;
  quotationNotes?: string | null;
  tags?: string | null;
  createdAt?: Date | string | null;
  startedAt?: Date | string | null;
  completedAt?: Date | string | null;
  cancelledAt?: Date | string | null;
  lines?: Array<{
    externalId: string;
    lineType: RepairLineType;
    productId: number;
    description?: string | null;
    lotNumber?: string | null;
    expiryDate?: string | null;
    qtyDemand: number;
    qtyDone?: number;
    uom?: string;
    srcLocation?: string | null;
    destLocation?: string | null;
    unitCost?: number;
    unitPrice?: number;
    taxId?: number | null;
    taxRate?: number;
    taxPriceInclude?: boolean;
    notes?: string | null;
  }>;
  operations?: Array<{
    externalId: string;
    productId: number;
    description?: string | null;
    qty: number;
    uom?: string;
    unitPrice?: number;
    taxId?: number | null;
    taxRate?: number;
    taxPriceInclude?: boolean;
  }>;
}

export async function importRepairOrderHistoricalInTx(
  tx: DbTx,
  input: HistoricalRepairOrderImportInput
) {
  const externalSource = String(input.externalSource || '').trim();
  const externalId = String(input.externalId || '').trim();
  if (!externalSource || !externalId) {
    throw appError('err.repair.invalidId', undefined, 'externalSource dan externalId wajib diisi.', { status: 400 });
  }

  const normalizedState = normalizeRepairStateInput(input.state);
  if (!REPAIR_STATES.includes(normalizedState as RepairState)) {
    throw appError(
      'err.repair.importInvalidState',
      { state: input.state },
      `Status impor Repair Order "${input.state}" tidak valid.`,
      { status: 400 }
    );
  }

  const [existing] = await tx
    .select()
    .from(repairOrders)
    .where(
      and(
        eq(repairOrders.companyId, input.companyId),
        eq(repairOrders.externalSource, externalSource),
        eq(repairOrders.externalId, externalId)
      )
    )
    .limit(1);
  if (existing) {
    return { skipped: true, repairOrder: existing };
  }

  const repairNumber = String(input.repairNumber || '').trim();
  if (!repairNumber) {
    throw appError('err.repair.invalidId', undefined, 'repairNumber wajib diisi saat impor historis.', { status: 400 });
  }

  const [numClash] = await tx
    .select({ id: repairOrders.id })
    .from(repairOrders)
    .where(
      and(eq(repairOrders.companyId, input.companyId), eq(repairOrders.repairNumber, repairNumber))
    )
    .limit(1);
  if (numClash) {
    throw appError(
      'err.repair.importNumberDuplicate',
      { number: repairNumber },
      `Nomor Repair Order "${repairNumber}" sudah digunakan pada perusahaan ini.`,
      { status: 409 }
    );
  }

  const defaults = await resolveCompanyRepairDefaults(tx, input.companyId);
  const scheduledDate = isIsoDate(input.scheduledDate) ? input.scheduledDate.trim() : null;
  const effectiveWarranty = isRepairOrderUnderWarranty({
    warrantyExpiryDate: input.warrantyExpiryDate,
    scheduledDate,
    underWarranty: input.underWarranty,
  });

  const toDate = (v: Date | string | null | undefined): Date | null => {
    if (!v) return null;
    const d = v instanceof Date ? v : new Date(v);
    return Number.isNaN(d.getTime()) ? null : d;
  };

  const partRows = (input.lines ?? []).map((l) => {
    const qtyDemand = Math.max(0.001, Number(l.qtyDemand || 1));
    const amounts =
      l.lineType === 'add'
        ? computeRepairLineAmounts({
            qty: qtyDemand,
            unitPrice: l.unitPrice ?? 0,
            taxRate: l.taxRate ?? 0,
            priceInclude: l.taxPriceInclude ?? false,
            underWarranty: effectiveWarranty,
          })
        : {
            unitPrice: 0,
            taxRate: 0,
            priceInclude: false,
            priceSubtotal: 0,
            priceTax: 0,
            priceTotal: 0,
          };
    return {
      lineType: l.lineType,
      productId: l.productId,
      description: cleanOptionalText(l.description),
      lotNumber: cleanOptionalText(l.lotNumber),
      expiryDate: cleanOptionalText(l.expiryDate),
      qtyDemand: qtyDemand.toFixed(3),
      qtyDone: Math.max(0, Number(l.qtyDone ?? (normalizedState === 'done' || normalizedState === 'to_be_invoiced' ? qtyDemand : 0))).toFixed(3),
      uom: l.uom?.trim() || 'Unit',
      srcLocation: l.srcLocation?.trim() || defaults.partsSrcLocation,
      destLocation:
        l.lineType === 'add'
          ? REPAIR_CONSUMPTION_LOCATION
          : l.destLocation?.trim() ||
            resolveRepairLineDestination(l.lineType, {
              productDestLocation: defaults.productDestLocation,
              removedLocation: defaults.removedLocation,
              recycleLocation: defaults.recycleLocation,
            }),
      unitCost: Math.max(0, Math.round(Number(l.unitCost ?? 0))),
      unitPrice: Math.round(amounts.unitPrice),
      taxId: l.lineType === 'add' ? l.taxId ?? null : null,
      taxRate: amounts.taxRate.toFixed(2),
      taxPriceInclude: amounts.priceInclude,
      priceSubtotal: amounts.priceSubtotal.toFixed(2),
      priceTax: amounts.priceTax.toFixed(2),
      priceTotal: amounts.priceTotal.toFixed(2),
      notes: cleanOptionalText(l.notes),
      externalSource,
      externalId: String(l.externalId).trim(),
    };
  });

  const opRows = (input.operations ?? []).map((o) => {
    const qty = Math.max(0.001, Number(o.qty || 1));
    const amounts = computeRepairLineAmounts({
      qty,
      unitPrice: o.unitPrice ?? 0,
      taxRate: o.taxRate ?? 0,
      priceInclude: o.taxPriceInclude ?? false,
      underWarranty: effectiveWarranty,
    });
    return {
      productId: o.productId,
      description: cleanOptionalText(o.description),
      qty: qty.toFixed(3),
      uom: o.uom?.trim() || 'Unit',
      unitPrice: amounts.unitPrice.toFixed(2),
      taxId: o.taxId ?? null,
      taxRate: amounts.taxRate.toFixed(2),
      taxPriceInclude: amounts.priceInclude,
      priceSubtotal: amounts.priceSubtotal.toFixed(2),
      priceTax: amounts.priceTax.toFixed(2),
      priceTotal: amounts.priceTotal.toFixed(2),
      externalSource,
      externalId: String(o.externalId).trim(),
    };
  });

  const totals = summarizeRepairTotals(partRows, opRows);

  const [createdRo] = await tx
    .insert(repairOrders)
    .values({
      companyId: input.companyId,
      ownerCompanyId: input.companyId,
      repairNumber,
      description: cleanOptionalText(input.description),
      state: normalizedState,
      priority: input.priority === 'urgent' ? 'urgent' : 'normal',
      underWarranty: effectiveWarranty,
      warrantyExpiryDate: isIsoDate(input.warrantyExpiryDate) ? input.warrantyExpiryDate.trim() : null,
      invoiceMethod: normalizeInvoiceMethod(input.invoiceMethod),
      pricelistId: input.pricelistId ?? null,
      partnerId: input.partnerId ?? null,
      deliveryAddress: cleanOptionalText(input.deliveryAddress),
      invoiceAddress: cleanOptionalText(input.invoiceAddress),
      productId: input.productId,
      lotId: input.lotId ?? null,
      lotNumber: cleanOptionalText(input.lotNumber),
      expiryDate: cleanOptionalText(input.expiryDate),
      qty: Math.max(0.001, Number(input.qty || 1)).toFixed(3),
      uom: input.uom?.trim() || 'Unit',
      productSrcLocation: defaults.productSrcLocation,
      productDestLocation: defaults.productDestLocation,
      partsSrcLocation: defaults.partsSrcLocation,
      removedLocation: defaults.removedLocation,
      recycleLocation: defaults.recycleLocation,
      responsibleUserId: input.responsibleUserId ?? null,
      scheduledDate,
      startedAt: toDate(input.startedAt),
      completedAt: toDate(input.completedAt),
      cancelledAt: toDate(input.cancelledAt),
      diagnosis: cleanOptionalText(input.diagnosis),
      internalNotes: cleanOptionalText(input.internalNotes),
      quotationNotes: cleanOptionalText(input.quotationNotes),
      tags: cleanOptionalText(input.tags),
      amountUntaxed: totals.amountUntaxed.toFixed(2),
      amountTax: totals.amountTax.toFixed(2),
      amountTotal: totals.amountTotal.toFixed(2),
      externalSource,
      externalId,
      createdByUserId: input.actorUserId ?? null,
      createdAt: toDate(input.createdAt) ?? new Date(),
      updatedAt: new Date(),
    })
    .returning();

  if (partRows.length > 0) {
    await tx.insert(repairOrderLines).values(
      partRows.map((p) => ({
        companyId: input.companyId,
        repairOrderId: createdRo.id,
        ...p,
      }))
    );
  }
  if (opRows.length > 0) {
    await tx.insert(repairOrderOperations).values(
      opRows.map((o) => ({
        companyId: input.companyId,
        repairOrderId: createdRo.id,
        ...o,
      }))
    );
  }

  // Keep RO/YYYY/NNNNN sequence ahead of imported historical numbers so future ROs never collide
  const parsedSeq = parseRepairNumberSequence(repairNumber);
  if (parsedSeq) {
    await bumpCompanySequenceAtLeastInTx(
      tx,
      input.companyId,
      'RO',
      parsedSeq.year,
      parsedSeq.seq + 1
    );
  }

  await tx.insert(repairMessages).values({
    companyId: input.companyId,
    repairOrderId: createdRo.id,
    userId: input.actorUserId ?? null,
    type: 'tracking',
    body: '',
    trackingJson: JSON.stringify({ code: 'rep.msg.created', ref: repairNumber }),
  });

  return { skipped: false, repairOrder: createdRo };
}

export function createRepairRouter(): Router {
  const router = Router();

  // ---- Minimal Pricelists Master CRUD (Option B — no discount engine) ----
  router.get(
    '/pricelists',
    requireAuth,
    requireCompanyContext(),
    requirePermission('repair', 'view'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const companyId = req.activeCompanyId!;
        const rows = await db
          .select()
          .from(pricelists)
          .where(eq(pricelists.companyId, companyId))
          .orderBy(asc(pricelists.name));
        return res.json(rows);
      } catch (error) {
        return handleRepairError(res, error, 'Gagal memuat daftar pricelist.', 'err.repair.fetchFailed');
      }
    })
  );

  router.post(
    '/pricelists',
    requireAuth,
    requireCompanyContext(),
    requirePermission('repair', 'configure'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const companyId = req.activeCompanyId!;
        const body = (req.body ?? {}) as Record<string, unknown>;
        const name = typeof body.name === 'string' ? body.name.trim() : '';
        if (!name) {
          throw appError('err.repair.pricelistNameRequired', undefined, 'Nama pricelist wajib diisi.', { status: 400 });
        }
        const currencyCode =
          typeof body.currencyCode === 'string' && body.currencyCode.trim()
            ? body.currencyCode.trim().toUpperCase().slice(0, 8)
            : 'IDR';
        const isActive = body.isActive !== undefined ? Boolean(body.isActive) : true;

        const [dup] = await db
          .select({ id: pricelists.id })
          .from(pricelists)
          .where(and(eq(pricelists.companyId, companyId), ilike(pricelists.name, name)))
          .limit(1);
        if (dup) {
          throw appError('err.repair.pricelistDuplicate', undefined, 'Nama pricelist sudah digunakan pada perusahaan ini.', { status: 409 });
        }

        const [created] = await db
          .insert(pricelists)
          .values({
            companyId,
            name,
            currencyCode,
            isActive,
          })
          .returning();
        return res.status(201).json(created);
      } catch (error) {
        return handleRepairError(res, error, 'Gagal membuat pricelist.');
      }
    })
  );

  router.patch(
    '/pricelists/:pricelistId',
    requireAuth,
    requireCompanyContext(),
    requirePermission('repair', 'configure'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const companyId = req.activeCompanyId!;
        const pricelistId = parsePositiveInt(req.params.pricelistId);
        if (!pricelistId) {
          throw appError('err.repair.pricelistNotFound', undefined, 'Pricelist tidak ditemukan.', { status: 400 });
        }
        const body = (req.body ?? {}) as Record<string, unknown>;
        const [existing] = await db
          .select()
          .from(pricelists)
          .where(and(eq(pricelists.id, pricelistId), eq(pricelists.companyId, companyId)))
          .limit(1);
        if (!existing) {
          throw appError('err.repair.pricelistNotFound', undefined, 'Pricelist tidak ditemukan.', { status: 404 });
        }

        const nextName =
          body.name !== undefined
            ? typeof body.name === 'string'
              ? body.name.trim()
              : ''
            : existing.name;
        if (!nextName) {
          throw appError('err.repair.pricelistNameRequired', undefined, 'Nama pricelist wajib diisi.', { status: 400 });
        }
        if (nextName.toLowerCase() !== existing.name.toLowerCase()) {
          const [dup] = await db
            .select({ id: pricelists.id })
            .from(pricelists)
            .where(
              and(
                eq(pricelists.companyId, companyId),
                ilike(pricelists.name, nextName),
                ne(pricelists.id, existing.id)
              )
            )
            .limit(1);
          if (dup) {
            throw appError('err.repair.pricelistDuplicate', undefined, 'Nama pricelist sudah digunakan pada perusahaan ini.', { status: 409 });
          }
        }

        const [updated] = await db
          .update(pricelists)
          .set({
            name: nextName,
            currencyCode:
              typeof body.currencyCode === 'string' && body.currencyCode.trim()
                ? body.currencyCode.trim().toUpperCase().slice(0, 8)
                : existing.currencyCode,
            isActive: body.isActive !== undefined ? Boolean(body.isActive) : existing.isActive,
            updatedAt: new Date(),
          })
          .where(eq(pricelists.id, existing.id))
          .returning();
        return res.json(updated);
      } catch (error) {
        return handleRepairError(res, error, 'Gagal memperbarui pricelist.');
      }
    })
  );

  // ---- Repair Settings ----
  router.get(
    '/settings',
    requireAuth,
    requireCompanyContext(),
    requirePermission('repair', 'view'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const companyId = req.activeCompanyId!;
        const defaults = await db.transaction((tx) => resolveCompanyRepairDefaults(tx, companyId));
        const locations = await db
          .select({
            id: warehouseLocations.id,
            code: warehouseLocations.code,
            name: warehouseLocations.name,
            locationType: warehouseLocations.locationType,
          })
          .from(warehouseLocations)
          .where(and(eq(warehouseLocations.companyId, companyId), eq(warehouseLocations.isActive, true)))
          .orderBy(asc(warehouseLocations.code));
        return res.json({
          repairRequireQc: defaults.repairRequireQc,
          repairDefaultSrcLocation: defaults.productSrcLocation,
          repairDefaultDestLocation: defaults.productDestLocation,
          repairDefaultPartsLocation: defaults.partsSrcLocation,
          repairDefaultRemovedLocation: defaults.removedLocation,
          repairDefaultRecycleLocation: defaults.recycleLocation,
          locations,
        });
      } catch (error) {
        return handleRepairError(res, error, 'Gagal memuat pengaturan Repair.', 'err.repair.fetchFailed');
      }
    })
  );

  router.put(
    '/settings',
    requireAuth,
    requireCompanyContext(),
    requirePermission('repair', 'configure'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const companyId = req.activeCompanyId!;
        const body = (req.body ?? {}) as Record<string, unknown>;
        const repairRequireQc = Boolean(body.repairRequireQc);
        const cleanLoc = (val: unknown): string | null =>
          typeof val === 'string' && val.trim() ? val.trim().slice(0, 120) : null;

        const [existing] = await db
          .select({ id: companySettings.id })
          .from(companySettings)
          .where(eq(companySettings.companyId, companyId))
          .limit(1);

        const patch = {
          repairRequireQc,
          repairDefaultSrcLocation: cleanLoc(body.repairDefaultSrcLocation),
          repairDefaultDestLocation: cleanLoc(body.repairDefaultDestLocation),
          repairDefaultPartsLocation: cleanLoc(body.repairDefaultPartsLocation),
          repairDefaultRemovedLocation: cleanLoc(body.repairDefaultRemovedLocation),
          repairDefaultRecycleLocation: cleanLoc(body.repairDefaultRecycleLocation),
          updatedAt: new Date(),
        };

        if (existing) {
          await db
            .update(companySettings)
            .set(patch)
            .where(eq(companySettings.companyId, companyId));
        } else {
          await db.insert(companySettings).values({ companyId, ...patch });
        }

        await writeAuditLog(db, {
          companyId,
          userId: req.dbUser!.id,
          action: 'repair_settings_updated',
          entityType: 'company_settings',
          entityId: companyId,
          summary: `Pengaturan Repair diperbarui (requireQC=${repairRequireQc}).`,
          afterJson: JSON.stringify(patch),
        });

        const updated = await db.transaction((tx) => resolveCompanyRepairDefaults(tx, companyId));
        return res.json({
          repairRequireQc: updated.repairRequireQc,
          repairDefaultSrcLocation: updated.productSrcLocation,
          repairDefaultDestLocation: updated.productDestLocation,
          repairDefaultPartsLocation: updated.partsSrcLocation,
          repairDefaultRemovedLocation: updated.removedLocation,
          repairDefaultRecycleLocation: updated.recycleLocation,
        });
      } catch (error) {
        return handleRepairError(res, error, 'Gagal menyimpan pengaturan Repair.', 'err.repair.settingsSaveFailed');
      }
    })
  );

  // ---- List ----
  router.get(
    '/',
    requireAuth,
    requireCompanyContext(),
    requirePermission('repair', 'view'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const scopeIds =
          req.selectedCompanyIds && req.selectedCompanyIds.length > 0
            ? req.selectedCompanyIds
            : [req.activeCompanyId!];

        const conditions = [inArray(repairOrders.companyId, scopeIds)];
        const stateFilter = normalizeRepairStateInput(
          typeof req.query.state === 'string' ? req.query.state : ''
        );
        if (stateFilter && REPAIR_STATES.includes(stateFilter as RepairState)) {
          conditions.push(eq(repairOrders.state, stateFilter));
        }
        if (req.query.underWarranty === 'true' || req.query.underWarranty === '1') {
          conditions.push(eq(repairOrders.underWarranty, true));
        } else if (req.query.underWarranty === 'false' || req.query.underWarranty === '0') {
          conditions.push(eq(repairOrders.underWarranty, false));
        }
        const partnerId = parsePositiveInt(req.query.partnerId);
        if (partnerId) {
          conditions.push(eq(repairOrders.partnerId, partnerId));
        }
        const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
        if (search) {
          const pattern = `%${search}%`;
          conditions.push(
            or(
              ilike(repairOrders.repairNumber, pattern),
              ilike(repairOrders.description, pattern),
              ilike(repairOrders.lotNumber, pattern),
              ilike(repairOrders.diagnosis, pattern)
            )!
          );
        }

        const rows = await db
          .select({
            id: repairOrders.id,
            companyId: repairOrders.companyId,
            repairNumber: repairOrders.repairNumber,
            description: repairOrders.description,
            state: repairOrders.state,
            priority: repairOrders.priority,
            underWarranty: repairOrders.underWarranty,
            warrantyExpiryDate: repairOrders.warrantyExpiryDate,
            invoiceMethod: repairOrders.invoiceMethod,
            pricelistId: repairOrders.pricelistId,
            partnerId: repairOrders.partnerId,
            partnerName: partners.name,
            productId: repairOrders.productId,
            productName: products.name,
            productSku: products.sku,
            lotId: repairOrders.lotId,
            lotNumber: repairOrders.lotNumber,
            expiryDate: repairOrders.expiryDate,
            qty: repairOrders.qty,
            uom: repairOrders.uom,
            scheduledDate: repairOrders.scheduledDate,
            tags: repairOrders.tags,
            sourceSoId: repairOrders.sourceSoId,
            quotationSoId: repairOrders.quotationSoId,
            sourceCustomerDoId: repairOrders.sourceCustomerDoId,
            sourceRejectId: repairOrders.sourceRejectId,
            qcInspectionId: repairOrders.qcInspectionId,
            responsibleUserId: repairOrders.responsibleUserId,
            responsibleName: users.displayName,
            amountUntaxed: repairOrders.amountUntaxed,
            amountTax: repairOrders.amountTax,
            amountTotal: repairOrders.amountTotal,
            createdAt: repairOrders.createdAt,
            updatedAt: repairOrders.updatedAt,
          })
          .from(repairOrders)
          .leftJoin(partners, eq(repairOrders.partnerId, partners.id))
          .leftJoin(products, eq(repairOrders.productId, products.id))
          .leftJoin(users, eq(repairOrders.responsibleUserId, users.id))
          .where(and(...conditions))
          .orderBy(desc(repairOrders.id));

        const roIds = rows.map((r) => r.id);
        const addLines =
          roIds.length > 0
            ? await db
                .select({
                  repairOrderId: repairOrderLines.repairOrderId,
                  productId: repairOrderLines.productId,
                  lotId: repairOrderLines.lotId,
                  qtyDemand: repairOrderLines.qtyDemand,
                  unitPrice: repairOrderLines.unitPrice,
                })
                .from(repairOrderLines)
                .where(
                  and(
                    inArray(repairOrderLines.repairOrderId, roIds),
                    eq(repairOrderLines.lineType, 'add')
                  )
                )
            : [];

        const addProdIds = Array.from(new Set(addLines.map((l) => l.productId)));
        const availLots =
          addProdIds.length > 0
            ? await db
                .select({
                  id: stockLots.id,
                  companyId: stockLots.companyId,
                  productId: stockLots.productId,
                  qtyOnHand: stockLots.qtyOnHand,
                  qtyReserved: stockLots.qtyReserved,
                  stockStatus: stockLots.stockStatus,
                })
                .from(stockLots)
                .where(
                  and(
                    inArray(stockLots.companyId, scopeIds),
                    inArray(stockLots.productId, addProdIds)
                  )
                )
            : [];

        const lotAvailById = new Map<number, number>();
        const lotAvailByProd = new Map<string, number>();
        for (const lot of availLots) {
          if (lot.stockStatus === 'rejected' || lot.stockStatus === 'quarantine') continue;
          const avail = Math.max(0, Number(lot.qtyOnHand || 0) - Number(lot.qtyReserved || 0));
          lotAvailById.set(lot.id, avail);
          const pk = `${lot.companyId}:${lot.productId}`;
          lotAvailByProd.set(pk, (lotAvailByProd.get(pk) ?? 0) + avail);
        }

        const linesByRo = new Map<number, typeof addLines>();
        for (const l of addLines) {
          const arr = linesByRo.get(l.repairOrderId) ?? [];
          arr.push(l);
          linesByRo.set(l.repairOrderId, arr);
        }

        const enriched = rows.map((r) => {
          const rLines = linesByRo.get(r.id) ?? [];
          let partsAvailability: 'none' | 'available' | 'partial' | 'not_available' = 'none';
          if (r.state === 'done' || r.state === 'to_be_invoiced') {
            partsAvailability = rLines.length > 0 ? 'available' : 'none';
          } else if (rLines.length > 0) {
            let okCount = 0;
            for (const l of rLines) {
              const need = Number(l.qtyDemand || 0);
              const avail = l.lotId
                ? (lotAvailById.get(l.lotId) ?? 0)
                : (lotAvailByProd.get(`${r.companyId}:${l.productId}`) ?? 0);
              if (avail >= need - 0.0001) okCount += 1;
            }
            partsAvailability =
              okCount === rLines.length
                ? 'available'
                : okCount > 0
                  ? 'partial'
                  : 'not_available';
          }
          const effectiveUnderWarranty = isRepairOrderUnderWarranty({
            warrantyExpiryDate: r.warrantyExpiryDate,
            scheduledDate: r.scheduledDate,
            underWarranty: r.underWarranty,
          });
          const totalPartsAmount = rLines.reduce((sum, l) => {
            const price = effectiveUnderWarranty ? 0 : Math.round(Number(l.unitPrice || 0));
            return sum + Math.round(Number(l.qtyDemand || 0) * price);
          }, 0);
          return {
            ...r,
            effectiveUnderWarranty,
            partsAvailability,
            partsCount: rLines.length,
            totalPartsAmount,
          };
        });

        return res.json(enriched);
      } catch (error) {
        return handleRepairError(res, error, 'Gagal memuat daftar Repair Order.', 'err.repair.fetchFailed');
      }
    })
  );

  // ---- Lookups ----
  router.get(
    '/lookups',
    requireAuth,
    requireCompanyContext(),
    requirePermission('repair', 'view'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const workspaceUserId = req.workspaceUserId!;
        const companyId = req.activeCompanyId!;
        const scopeIds =
          req.selectedCompanyIds && req.selectedCompanyIds.length > 0
            ? req.selectedCompanyIds
            : [companyId];

        const [productRows, partnerRows, lotRows, rejectRows, doRows, userRows, taxRows, pricelistRows] =
          await Promise.all([
            db
              .select({
                id: products.id,
                sku: products.sku,
                name: products.name,
                uom: products.uom,
                unitCost: products.unitCost,
                salePrice: products.salePrice,
                requiresLot: products.requiresLot,
                productType: products.productType,
                defaultSalesTaxId: products.defaultSalesTaxId,
              })
              .from(products)
              .where(
                and(
                  eq(products.userId, workspaceUserId),
                  or(inArray(products.companyId, scopeIds), eq(products.isShared, true))
                )
              )
              .orderBy(asc(products.name)),
            db
              .select({
                id: partners.id,
                name: partners.name,
                partnerType: partners.partnerType,
                address: partners.address,
              })
              .from(partners)
              .where(
                and(
                  eq(partners.userId, workspaceUserId),
                  or(inArray(partners.companyId, scopeIds), eq(partners.isShared, true))
                )
              )
              .orderBy(asc(partners.name)),
            db
              .select({
                id: stockLots.id,
                productId: stockLots.productId,
                lotNumber: stockLots.lotNumber,
                expiryDate: stockLots.expiryDate,
                warehouseLocation: stockLots.warehouseLocation,
                stockStatus: stockLots.stockStatus,
                qtyOnHand: stockLots.qtyOnHand,
                qtyReserved: stockLots.qtyReserved,
              })
              .from(stockLots)
              .where(
                and(
                  eq(stockLots.userId, workspaceUserId),
                  eq(stockLots.companyId, companyId)
                )
              )
              .orderBy(asc(stockLots.lotNumber)),
            db
              .select({
                id: rejectRecords.id,
                rejectNumber: rejectRecords.rejectNumber,
                productId: rejectRecords.productId,
                lotId: rejectRecords.lotId,
                qtyRemaining: rejectRecords.qtyRemaining,
                locationCode: rejectRecords.locationCode,
                reason: rejectRecords.reason,
                status: rejectRecords.status,
              })
              .from(rejectRecords)
              .where(eq(rejectRecords.companyId, companyId))
              .orderBy(desc(rejectRecords.id))
              .limit(100),
            db
              .select({
                id: customerDeliveryOrders.id,
                suratJalanNumber: customerDeliveryOrders.suratJalanNumber,
                customerId: customerDeliveryOrders.customerId,
              })
              .from(customerDeliveryOrders)
              .where(inArray(customerDeliveryOrders.companyId, scopeIds))
              .orderBy(desc(customerDeliveryOrders.id))
              .limit(100),
            db
              .select({
                id: users.id,
                displayName: users.displayName,
                email: users.email,
              })
              .from(users)
              .orderBy(asc(users.displayName)),
            db
              .select({
                id: taxConfigurations.id,
                code: taxConfigurations.code,
                name: taxConfigurations.name,
                rate: taxConfigurations.rate,
                priceInclude: taxConfigurations.priceInclude,
              })
              .from(taxConfigurations)
              .where(
                and(
                  eq(taxConfigurations.companyId, companyId),
                  eq(taxConfigurations.taxScope, 'sales'),
                  eq(taxConfigurations.isActive, true)
                )
              )
              .orderBy(asc(taxConfigurations.name)),
            db
              .select({
                id: pricelists.id,
                name: pricelists.name,
                currencyCode: pricelists.currencyCode,
                isActive: pricelists.isActive,
              })
              .from(pricelists)
              .where(and(eq(pricelists.companyId, companyId), eq(pricelists.isActive, true)))
              .orderBy(asc(pricelists.name)),
          ]);

        return res.json({
          products: productRows,
          partners: partnerRows,
          lots: lotRows,
          rejects: rejectRows,
          customerDos: doRows,
          users: userRows,
          taxes: taxRows,
          pricelists: pricelistRows,
        });
      } catch (error) {
        return handleRepairError(res, error, 'Gagal memuat referensi Repair.', 'err.repair.fetchFailed');
      }
    })
  );

  // ---- Detail ----
  router.get(
    '/:id',
    requireAuth,
    requireCompanyContext(),
    requirePermission('repair', 'view'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const id = parsePositiveInt(req.params.id);
        if (!id) {
          throw appError('err.repair.invalidId', undefined, 'ID Repair Order tidak valid.', { status: 400 });
        }
        const scopeIds =
          req.selectedCompanyIds && req.selectedCompanyIds.length > 0
            ? req.selectedCompanyIds
            : [req.activeCompanyId!];

        const [header] = await db
          .select()
          .from(repairOrders)
          .where(and(eq(repairOrders.id, id), inArray(repairOrders.companyId, scopeIds)))
          .limit(1);
        if (!header) {
          throw appError('err.repair.notFound', undefined, 'Repair Order tidak ditemukan.', { status: 404 });
        }

        const [product] = await db
          .select({
            id: products.id,
            sku: products.sku,
            name: products.name,
            uom: products.uom,
            requiresLot: products.requiresLot,
          })
          .from(products)
          .where(eq(products.id, header.productId))
          .limit(1);

        const [partner] = header.partnerId
          ? await db
              .select({ id: partners.id, name: partners.name, address: partners.address })
              .from(partners)
              .where(eq(partners.id, header.partnerId))
              .limit(1)
          : [null];

        const [pricelist] = header.pricelistId
          ? await db
              .select({ id: pricelists.id, name: pricelists.name, currencyCode: pricelists.currencyCode })
              .from(pricelists)
              .where(eq(pricelists.id, header.pricelistId))
              .limit(1)
          : [null];

        const lines = await db
          .select({
            id: repairOrderLines.id,
            lineType: repairOrderLines.lineType,
            productId: repairOrderLines.productId,
            productName: products.name,
            productSku: products.sku,
            description: repairOrderLines.description,
            lotId: repairOrderLines.lotId,
            lotNumber: repairOrderLines.lotNumber,
            expiryDate: repairOrderLines.expiryDate,
            qtyDemand: repairOrderLines.qtyDemand,
            qtyDone: repairOrderLines.qtyDone,
            uom: repairOrderLines.uom,
            srcLocation: repairOrderLines.srcLocation,
            destLocation: repairOrderLines.destLocation,
            unitCost: repairOrderLines.unitCost,
            unitPrice: repairOrderLines.unitPrice,
            taxId: repairOrderLines.taxId,
            taxRate: repairOrderLines.taxRate,
            taxPriceInclude: repairOrderLines.taxPriceInclude,
            priceSubtotal: repairOrderLines.priceSubtotal,
            priceTax: repairOrderLines.priceTax,
            priceTotal: repairOrderLines.priceTotal,
            stockMoveId: repairOrderLines.stockMoveId,
            notes: repairOrderLines.notes,
          })
          .from(repairOrderLines)
          .leftJoin(products, eq(repairOrderLines.productId, products.id))
          .where(eq(repairOrderLines.repairOrderId, header.id))
          .orderBy(asc(repairOrderLines.id));

        const operations = await db
          .select({
            id: repairOrderOperations.id,
            productId: repairOrderOperations.productId,
            productName: products.name,
            productSku: products.sku,
            description: repairOrderOperations.description,
            qty: repairOrderOperations.qty,
            uom: repairOrderOperations.uom,
            unitPrice: repairOrderOperations.unitPrice,
            taxId: repairOrderOperations.taxId,
            taxRate: repairOrderOperations.taxRate,
            taxPriceInclude: repairOrderOperations.taxPriceInclude,
            priceSubtotal: repairOrderOperations.priceSubtotal,
            priceTax: repairOrderOperations.priceTax,
            priceTotal: repairOrderOperations.priceTotal,
          })
          .from(repairOrderOperations)
          .leftJoin(products, eq(repairOrderOperations.productId, products.id))
          .where(eq(repairOrderOperations.repairOrderId, header.id))
          .orderBy(asc(repairOrderOperations.id));

        const lineProdIds = Array.from(new Set(lines.map((l) => l.productId)));
        const availLots =
          lineProdIds.length > 0
            ? await db
                .select({
                  id: stockLots.id,
                  productId: stockLots.productId,
                  qtyOnHand: stockLots.qtyOnHand,
                  qtyReserved: stockLots.qtyReserved,
                  stockStatus: stockLots.stockStatus,
                })
                .from(stockLots)
                .where(
                  and(
                    eq(stockLots.companyId, header.companyId),
                    inArray(stockLots.productId, lineProdIds)
                  )
                )
            : [];
        const lotAvailById = new Map<number, number>();
        const lotAvailByProd = new Map<number, number>();
        for (const lot of availLots) {
          if (lot.stockStatus === 'rejected' || lot.stockStatus === 'quarantine') continue;
          const avail = Math.max(0, Number(lot.qtyOnHand || 0) - Number(lot.qtyReserved || 0));
          lotAvailById.set(lot.id, avail);
          lotAvailByProd.set(lot.productId, (lotAvailByProd.get(lot.productId) ?? 0) + avail);
        }

        const enrichedLines = lines.map((l) => {
          const availableQty = l.lotId
            ? (lotAvailById.get(l.lotId) ?? 0)
            : (lotAvailByProd.get(l.productId) ?? 0);
          return { ...l, availableQty };
        });
        const shortages = enrichedLines
          .filter((l) => l.lineType === 'add' && l.availableQty < Number(l.qtyDemand || 0) - 0.0001)
          .map((l) => ({
            lineId: l.id,
            productId: l.productId,
            productName: l.productName || `#${l.productId}`,
            neededQty: Number(l.qtyDemand || 0),
            availableQty: l.availableQty,
          }));

        const messages = await db
          .select({
            id: repairMessages.id,
            type: repairMessages.type,
            body: repairMessages.body,
            trackingJson: repairMessages.trackingJson,
            userId: repairMessages.userId,
            userName: users.displayName,
            createdAt: repairMessages.createdAt,
          })
          .from(repairMessages)
          .leftJoin(users, eq(repairMessages.userId, users.id))
          .where(eq(repairMessages.repairOrderId, header.id))
          .orderBy(desc(repairMessages.id));

        const moves = await db
          .select()
          .from(stockMoves)
          .where(
            and(
              eq(stockMoves.companyId, header.companyId),
              eq(stockMoves.sourceDocType, 'repair_order'),
              eq(stockMoves.sourceDocId, header.id)
            )
          )
          .orderBy(asc(stockMoves.id));

        const [sourceSo] = header.sourceSoId
          ? await db
              .select({ id: salesOrders.id, orderNumber: salesOrders.orderNumber, state: salesOrders.state })
              .from(salesOrders)
              .where(eq(salesOrders.id, header.sourceSoId))
              .limit(1)
          : [null];

        const [quotationSo] = header.quotationSoId
          ? await db
              .select({ id: salesOrders.id, orderNumber: salesOrders.orderNumber, state: salesOrders.state })
              .from(salesOrders)
              .where(eq(salesOrders.id, header.quotationSoId))
              .limit(1)
          : [null];

        const linkedInvoices = header.quotationSoId
          ? await db
              .select({
                id: invoices.id,
                invoiceNumber: invoices.invoiceNumber,
                state: invoices.state,
                amount: invoices.amount,
              })
              .from(invoices)
              .where(eq(invoices.salesOrderId, header.quotationSoId))
              .orderBy(desc(invoices.id))
          : [];

        const [sourceCustomerDo] = header.sourceCustomerDoId
          ? await db
              .select({
                id: customerDeliveryOrders.id,
                suratJalanNumber: customerDeliveryOrders.suratJalanNumber,
              })
              .from(customerDeliveryOrders)
              .where(eq(customerDeliveryOrders.id, header.sourceCustomerDoId))
              .limit(1)
          : [null];

        const [sourceReject] = header.sourceRejectId
          ? await db
              .select({ id: rejectRecords.id, rejectNumber: rejectRecords.rejectNumber })
              .from(rejectRecords)
              .where(eq(rejectRecords.id, header.sourceRejectId))
              .limit(1)
          : [null];

        const [qcInspection] = header.qcInspectionId
          ? await db
              .select({
                id: qcInspections.id,
                inspectionNumber: qcInspections.inspectionNumber,
                decision: qcInspections.decision,
                workflowStatus: qcInspections.workflowStatus,
              })
              .from(qcInspections)
              .where(eq(qcInspections.id, header.qcInspectionId))
              .limit(1)
          : [null];

        const effectiveUnderWarranty = isRepairOrderUnderWarranty({
          warrantyExpiryDate: header.warrantyExpiryDate,
          scheduledDate: header.scheduledDate,
          underWarranty: header.underWarranty,
        });

        return res.json({
          ...header,
          effectiveUnderWarranty,
          product,
          partner,
          pricelist,
          lines: enrichedLines,
          operations,
          shortages,
          messages,
          stockMoves: moves,
          sourceSo,
          quotationSo,
          invoices: linkedInvoices,
          sourceCustomerDo,
          sourceReject,
          qcInspection,
        });
      } catch (error) {
        return handleRepairError(res, error, 'Gagal memuat detail Repair Order.', 'err.repair.fetchFailed');
      }
    })
  );

  // ---- Create ----
  router.post(
    '/',
    requireAuth,
    requireCompanyContext(),
    requirePermission('repair', 'create'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const companyId = req.activeCompanyId!;
        const actorUserId = req.dbUser!.id;
        const body = (req.body ?? {}) as Record<string, unknown>;

        const productId = parsePositiveInt(body.productId);
        if (!productId) {
          throw appError('err.repair.productNotFound', undefined, 'Produk yang diperbaiki wajib dipilih.', { status: 400 });
        }
        const qty = parsePositiveDecimal(body.qty ?? 1);
        if (qty === null) {
          throw appError('err.repair.invalidQty', undefined, 'Jumlah harus lebih besar dari 0.', { status: 400 });
        }
        const partnerId = body.partnerId ? parsePositiveInt(body.partnerId) : null;
        if (body.partnerId && !partnerId) {
          throw appError('err.repair.partnerNotFound', undefined, 'Pelanggan tidak valid.', { status: 400 });
        }
        const priority = body.priority === 'urgent' ? 'urgent' : 'normal';
        const scheduledDate = isIsoDate(body.scheduledDate) ? body.scheduledDate.trim() : todayDate();
        const warrantyExpiryDate = isIsoDate(body.warrantyExpiryDate)
          ? body.warrantyExpiryDate.trim()
          : null;
        const underWarrantyFlag = body.underWarranty !== undefined ? Boolean(body.underWarranty) : false;
        const effectiveWarranty = isRepairOrderUnderWarranty({
          warrantyExpiryDate,
          scheduledDate,
          underWarranty: underWarrantyFlag,
        });
        const invoiceMethod = normalizeInvoiceMethod(body.invoiceMethod);

        const created = await db.transaction(async (tx) => {
          const [prod] = await tx
            .select({ id: products.id, uom: products.uom })
            .from(products)
            .where(eq(products.id, productId))
            .limit(1);
          if (!prod) {
            throw appError('err.repair.productNotFound', undefined, 'Produk yang diperbaiki tidak ditemukan.', { status: 400 });
          }

          let partnerAddress: string | null = null;
          if (partnerId) {
            const [partner] = await tx
              .select({ id: partners.id, address: partners.address })
              .from(partners)
              .where(eq(partners.id, partnerId))
              .limit(1);
            if (!partner) {
              throw appError('err.repair.partnerNotFound', undefined, 'Pelanggan tidak ditemukan.', { status: 400 });
            }
            partnerAddress = partner.address ?? null;
          }

          const pricelistId = await validatePricelistInCompany(tx, companyId, body.pricelistId);

          let lotId: number | null = null;
          let lotNumber: string | null = null;
          let expiryDate: string | null = null;
          if (body.lotId) {
            const parsedLotId = parsePositiveInt(body.lotId);
            const [lot] = parsedLotId
              ? await tx
                  .select()
                  .from(stockLots)
                  .where(and(eq(stockLots.id, parsedLotId), eq(stockLots.companyId, companyId)))
                  .limit(1)
              : [];
            if (!lot || lot.productId !== productId) {
              throw appError('err.repair.lotNotFound', undefined, 'Lot stok tidak ditemukan atau tidak sesuai produk.', { status: 400 });
            }
            lotId = lot.id;
            lotNumber = lot.lotNumber;
            expiryDate = lot.expiryDate;
          } else if (typeof body.lotNumber === 'string' && body.lotNumber.trim()) {
            lotNumber = validateBatchLotFormat(body.lotNumber, { required: false, label: 'Nomor Lot' });
            expiryDate = typeof body.expiryDate === 'string' && body.expiryDate.trim() ? body.expiryDate.trim() : null;
          }

          let sourceCustomerDoId: number | null = null;
          if (body.sourceCustomerDoId) {
            const parsedDoId = parsePositiveInt(body.sourceCustomerDoId);
            if (parsedDoId) {
              const [cdo] = await tx
                .select({ id: customerDeliveryOrders.id })
                .from(customerDeliveryOrders)
                .where(eq(customerDeliveryOrders.id, parsedDoId))
                .limit(1);
              if (cdo) sourceCustomerDoId = cdo.id;
            }
          }

          let sourceRejectId: number | null = null;
          if (body.sourceRejectId) {
            const parsedRejId = parsePositiveInt(body.sourceRejectId);
            const [rej] = parsedRejId
              ? await tx
                  .select({ id: rejectRecords.id })
                  .from(rejectRecords)
                  .where(and(eq(rejectRecords.id, parsedRejId), eq(rejectRecords.companyId, companyId)))
                  .limit(1)
              : [];
            if (!rej) {
              throw appError('err.repair.rejectNotFound', undefined, 'Catatan reject tidak ditemukan.', { status: 400 });
            }
            sourceRejectId = rej.id;
          }

          const defaults = await resolveCompanyRepairDefaults(tx, companyId);
          const headerLocations = {
            productSrcLocation:
              typeof body.productSrcLocation === 'string' && body.productSrcLocation.trim()
                ? body.productSrcLocation.trim()
                : defaults.productSrcLocation,
            productDestLocation:
              typeof body.productDestLocation === 'string' && body.productDestLocation.trim()
                ? body.productDestLocation.trim()
                : defaults.productDestLocation,
            partsSrcLocation:
              typeof body.partsSrcLocation === 'string' && body.partsSrcLocation.trim()
                ? body.partsSrcLocation.trim()
                : defaults.partsSrcLocation,
            removedLocation:
              typeof body.removedLocation === 'string' && body.removedLocation.trim()
                ? body.removedLocation.trim()
                : defaults.removedLocation,
            recycleLocation:
              typeof body.recycleLocation === 'string' && body.recycleLocation.trim()
                ? body.recycleLocation.trim()
                : defaults.recycleLocation,
          };

          const lines = await validateAndNormalizeLines(
            tx,
            companyId,
            body.lines,
            effectiveWarranty,
            headerLocations
          );
          const operations = await validateAndNormalizeOperations(
            tx,
            companyId,
            body.operations,
            effectiveWarranty
          );
          const totals = summarizeRepairTotals(lines, operations);

          const fiscalYear = Number(scheduledDate.slice(0, 4)) || new Date().getFullYear();
          const repairNumber = await getNextCompanySequence(tx, companyId, 'RO', fiscalYear);

          const [ro] = await tx
            .insert(repairOrders)
            .values({
              companyId,
              ownerCompanyId: companyId,
              repairNumber,
              description: cleanOptionalText(body.description),
              state: 'quotation',
              priority,
              underWarranty: effectiveWarranty,
              warrantyExpiryDate,
              invoiceMethod,
              pricelistId,
              partnerId,
              deliveryAddress: cleanOptionalText(body.deliveryAddress) ?? partnerAddress,
              invoiceAddress: cleanOptionalText(body.invoiceAddress) ?? partnerAddress,
              productId,
              lotId,
              lotNumber,
              expiryDate,
              qty: qty.toFixed(3),
              uom: typeof body.uom === 'string' && body.uom.trim() ? body.uom.trim() : prod.uom || 'Unit',
              ...headerLocations,
              sourceCustomerDoId,
              sourceRejectId,
              responsibleUserId: body.responsibleUserId ? parsePositiveInt(body.responsibleUserId) : actorUserId,
              scheduledDate,
              diagnosis: cleanOptionalText(body.diagnosis),
              internalNotes: cleanOptionalText(body.internalNotes),
              quotationNotes: cleanOptionalText(body.quotationNotes),
              tags: cleanOptionalText(body.tags),
              amountUntaxed: totals.amountUntaxed.toFixed(2),
              amountTax: totals.amountTax.toFixed(2),
              amountTotal: totals.amountTotal.toFixed(2),
              createdByUserId: actorUserId,
            })
            .returning();

          if (lines.length > 0) {
            await tx.insert(repairOrderLines).values(
              lines.map((l) => ({
                companyId,
                repairOrderId: ro.id,
                lineType: l.lineType,
                productId: l.productId,
                description: l.description,
                lotId: l.lotId,
                lotNumber: l.lotNumber,
                expiryDate: l.expiryDate,
                qtyDemand: l.qtyDemand.toFixed(3),
                qtyDone: '0.000',
                uom: l.uom,
                srcLocation: l.srcLocation,
                destLocation: l.destLocation,
                unitCost: l.unitCost,
                unitPrice: l.unitPrice,
                taxId: l.taxId,
                taxRate: l.taxRate.toFixed(2),
                taxPriceInclude: l.taxPriceInclude,
                priceSubtotal: l.priceSubtotal.toFixed(2),
                priceTax: l.priceTax.toFixed(2),
                priceTotal: l.priceTotal.toFixed(2),
                notes: l.notes,
              }))
            );
          }

          if (operations.length > 0) {
            await tx.insert(repairOrderOperations).values(
              operations.map((op) => ({
                companyId,
                repairOrderId: ro.id,
                productId: op.productId,
                description: op.description,
                qty: op.qty.toFixed(3),
                uom: op.uom,
                unitPrice: op.unitPrice.toFixed(2),
                taxId: op.taxId,
                taxRate: op.taxRate.toFixed(2),
                taxPriceInclude: op.taxPriceInclude,
                priceSubtotal: op.priceSubtotal.toFixed(2),
                priceTax: op.priceTax.toFixed(2),
                priceTotal: op.priceTotal.toFixed(2),
              }))
            );
          }

          await tx.insert(repairMessages).values({
            companyId,
            repairOrderId: ro.id,
            userId: actorUserId,
            type: 'tracking',
            body: '',
            trackingJson: JSON.stringify({ code: 'rep.msg.created', ref: repairNumber }),
          });

          await writeAuditLog(tx, {
            companyId,
            userId: actorUserId,
            action: 'repair_created',
            entityType: 'repair_order',
            entityId: ro.id,
            summary: `Repair Order ${repairNumber} dibuat (quotation).`,
          });

          return ro;
        });

        return res.status(201).json(created);
      } catch (error) {
        return handleRepairError(res, error, 'Gagal membuat Repair Order.');
      }
    })
  );

  // ---- Create from Reject ----
  router.post(
    '/from-reject/:rejectId',
    requireAuth,
    requireCompanyContext(),
    requirePermission('repair', 'create'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const companyId = req.activeCompanyId!;
        const actorUserId = req.dbUser!.id;
        const rejectId = parsePositiveInt(req.params.rejectId);
        if (!rejectId) {
          throw appError('err.repair.rejectNotFound', undefined, 'Catatan reject tidak ditemukan.', { status: 400 });
        }

        const created = await db.transaction(async (tx) => {
          const [rej] = await tx
            .select()
            .from(rejectRecords)
            .where(and(eq(rejectRecords.id, rejectId), eq(rejectRecords.companyId, companyId)))
            .limit(1);
          if (!rej) {
            throw appError('err.repair.rejectNotFound', undefined, 'Catatan reject tidak ditemukan.', { status: 404 });
          }

          const [prod] = await tx
            .select({ id: products.id, uom: products.uom })
            .from(products)
            .where(eq(products.id, rej.productId))
            .limit(1);
          if (!prod) {
            throw appError('err.repair.productNotFound', undefined, 'Produk pada catatan reject tidak ditemukan.', { status: 400 });
          }

          const [lot] = rej.lotId
            ? await tx
                .select({ id: stockLots.id, lotNumber: stockLots.lotNumber, expiryDate: stockLots.expiryDate })
                .from(stockLots)
                .where(eq(stockLots.id, rej.lotId))
                .limit(1)
            : [null];

          const defaults = await resolveCompanyRepairDefaults(tx, companyId);
          const scheduledDate = todayDate();
          const fiscalYear = Number(scheduledDate.slice(0, 4)) || new Date().getFullYear();
          const repairNumber = await getNextCompanySequence(tx, companyId, 'RO', fiscalYear);
          const qtyVal = Math.max(0.001, Number(rej.qtyRemaining || rej.qtyRejected || 1));

          const [ro] = await tx
            .insert(repairOrders)
            .values({
              companyId,
              ownerCompanyId: rej.ownerCompanyId ?? companyId,
              repairNumber,
              description: rej.reason || null,
              state: 'quotation',
              priority: 'normal',
              underWarranty: false,
              invoiceMethod: 'none',
              partnerId: rej.supplierId ?? null,
              productId: rej.productId,
              lotId: lot?.id ?? null,
              lotNumber: lot?.lotNumber ?? null,
              expiryDate: lot?.expiryDate ?? null,
              qty: qtyVal.toFixed(3),
              uom: prod.uom || 'Unit',
              productSrcLocation: rej.locationCode || `${defaults.whPrefix}/Reject`,
              productDestLocation: defaults.productDestLocation,
              partsSrcLocation: defaults.partsSrcLocation,
              removedLocation: defaults.removedLocation,
              recycleLocation: defaults.recycleLocation,
              sourceRejectId: rej.id,
              responsibleUserId: actorUserId,
              scheduledDate,
              diagnosis: rej.reason || null,
              createdByUserId: actorUserId,
            })
            .returning();

          await tx.insert(repairMessages).values({
            companyId,
            repairOrderId: ro.id,
            userId: actorUserId,
            type: 'tracking',
            body: '',
            trackingJson: JSON.stringify({ code: 'rep.msg.createdFromReject', ref: rej.rejectNumber }),
          });

          return ro;
        });

        return res.status(201).json(created);
      } catch (error) {
        return handleRepairError(res, error, 'Gagal membuat Repair Order dari reject.');
      }
    })
  );

  // ---- Update (only quotation / alias draft) ----
  router.patch(
    '/:id',
    requireAuth,
    requireCompanyContext(),
    requirePermission('repair', 'create'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const companyId = req.activeCompanyId!;
        const actorUserId = req.dbUser!.id;
        const id = parsePositiveInt(req.params.id);
        if (!id) {
          throw appError('err.repair.invalidId', undefined, 'ID Repair Order tidak valid.', { status: 400 });
        }
        const body = (req.body ?? {}) as Record<string, unknown>;

        const updated = await db.transaction(async (tx) => {
          const [existing] = await tx
            .select()
            .from(repairOrders)
            .where(and(eq(repairOrders.id, id), eq(repairOrders.companyId, companyId)))
            .for('update')
            .limit(1);
          if (!existing) {
            throw appError('err.repair.notFound', undefined, 'Repair Order tidak ditemukan.', { status: 404 });
          }
          if (normalizeRepairStateInput(existing.state) !== 'quotation') {
            throw appError('err.repair.onlyDraftEditable', undefined, 'Hanya Repair Order berstatus quotation yang dapat diubah.', { status: 400 });
          }

          const scheduledDate = isIsoDate(body.scheduledDate)
            ? body.scheduledDate.trim()
            : existing.scheduledDate;
          const warrantyExpiryDate =
            body.warrantyExpiryDate === null || body.warrantyExpiryDate === ''
              ? null
              : isIsoDate(body.warrantyExpiryDate)
                ? body.warrantyExpiryDate.trim()
                : existing.warrantyExpiryDate;
          const rawWarrantyBool =
            body.underWarranty !== undefined ? Boolean(body.underWarranty) : existing.underWarranty;
          const effectiveWarranty = isRepairOrderUnderWarranty({
            warrantyExpiryDate,
            scheduledDate,
            underWarranty: rawWarrantyBool,
          });
          const prevWarranty = isRepairOrderUnderWarranty({
            warrantyExpiryDate: existing.warrantyExpiryDate,
            scheduledDate: existing.scheduledDate,
            underWarranty: existing.underWarranty,
          });

          const productId = body.productId !== undefined ? parsePositiveInt(body.productId) : existing.productId;
          if (!productId) {
            throw appError('err.repair.productNotFound', undefined, 'Produk yang diperbaiki wajib dipilih.', { status: 400 });
          }
          const qty = body.qty !== undefined ? parsePositiveDecimal(body.qty) : Number(existing.qty);
          if (qty === null || qty <= 0) {
            throw appError('err.repair.invalidQty', undefined, 'Jumlah harus lebih besar dari 0.', { status: 400 });
          }

          // Changing pricelistId NEVER alters already-existing line/operation prices (Decision #3)
          const pricelistId =
            body.pricelistId !== undefined
              ? await validatePricelistInCompany(tx, companyId, body.pricelistId)
              : existing.pricelistId;

          const invoiceMethod =
            body.invoiceMethod !== undefined
              ? normalizeInvoiceMethod(body.invoiceMethod)
              : normalizeInvoiceMethod(existing.invoiceMethod);

          const headerLocations = {
            productSrcLocation:
              typeof body.productSrcLocation === 'string' && body.productSrcLocation.trim()
                ? body.productSrcLocation.trim()
                : existing.productSrcLocation,
            productDestLocation:
              typeof body.productDestLocation === 'string' && body.productDestLocation.trim()
                ? body.productDestLocation.trim()
                : existing.productDestLocation,
            partsSrcLocation:
              typeof body.partsSrcLocation === 'string' && body.partsSrcLocation.trim()
                ? body.partsSrcLocation.trim()
                : existing.partsSrcLocation,
            removedLocation:
              typeof body.removedLocation === 'string' && body.removedLocation.trim()
                ? body.removedLocation.trim()
                : existing.removedLocation,
            recycleLocation:
              typeof body.recycleLocation === 'string' && body.recycleLocation.trim()
                ? body.recycleLocation.trim()
                : existing.recycleLocation,
          };

          await tx
            .update(repairOrders)
            .set({
              description:
                body.description !== undefined ? cleanOptionalText(body.description) : existing.description,
              priority:
                body.priority === 'urgent'
                  ? 'urgent'
                  : body.priority === 'normal'
                    ? 'normal'
                    : existing.priority,
              underWarranty: effectiveWarranty,
              warrantyExpiryDate,
              invoiceMethod,
              pricelistId,
              partnerId:
                body.partnerId === null
                  ? null
                  : body.partnerId !== undefined
                    ? parsePositiveInt(body.partnerId)
                    : existing.partnerId,
              deliveryAddress:
                body.deliveryAddress !== undefined
                  ? cleanOptionalText(body.deliveryAddress)
                  : existing.deliveryAddress,
              invoiceAddress:
                body.invoiceAddress !== undefined
                  ? cleanOptionalText(body.invoiceAddress)
                  : existing.invoiceAddress,
              productId,
              qty: qty.toFixed(3),
              lotId:
                body.lotId === null
                  ? null
                  : body.lotId !== undefined
                    ? parsePositiveInt(body.lotId)
                    : existing.lotId,
              lotNumber:
                body.lotNumber !== undefined
                  ? typeof body.lotNumber === 'string' && body.lotNumber.trim()
                    ? validateBatchLotFormat(body.lotNumber, { required: false, label: 'Nomor Lot' })
                    : null
                  : existing.lotNumber,
              expiryDate:
                body.expiryDate !== undefined
                  ? cleanOptionalText(body.expiryDate)
                  : existing.expiryDate,
              ...headerLocations,
              scheduledDate,
              diagnosis: body.diagnosis !== undefined ? cleanOptionalText(body.diagnosis) : existing.diagnosis,
              internalNotes:
                body.internalNotes !== undefined
                  ? cleanOptionalText(body.internalNotes)
                  : existing.internalNotes,
              quotationNotes:
                body.quotationNotes !== undefined
                  ? cleanOptionalText(body.quotationNotes)
                  : existing.quotationNotes,
              tags: body.tags !== undefined ? cleanOptionalText(body.tags) : existing.tags,
              responsibleUserId:
                body.responsibleUserId !== undefined
                  ? parsePositiveInt(body.responsibleUserId)
                  : existing.responsibleUserId,
              sourceCustomerDoId:
                body.sourceCustomerDoId !== undefined
                  ? parsePositiveInt(body.sourceCustomerDoId)
                  : existing.sourceCustomerDoId,
              updatedAt: new Date(),
            })
            .where(eq(repairOrders.id, existing.id));

          if (Array.isArray(body.lines)) {
            const lines = await validateAndNormalizeLines(
              tx,
              companyId,
              body.lines,
              effectiveWarranty,
              headerLocations
            );
            await tx.delete(repairOrderLines).where(eq(repairOrderLines.repairOrderId, existing.id));
            if (lines.length > 0) {
              await tx.insert(repairOrderLines).values(
                lines.map((l) => ({
                  companyId,
                  repairOrderId: existing.id,
                  lineType: l.lineType,
                  productId: l.productId,
                  description: l.description,
                  lotId: l.lotId,
                  lotNumber: l.lotNumber,
                  expiryDate: l.expiryDate,
                  qtyDemand: l.qtyDemand.toFixed(3),
                  qtyDone: '0.000',
                  uom: l.uom,
                  srcLocation: l.srcLocation,
                  destLocation: l.destLocation,
                  unitCost: l.unitCost,
                  unitPrice: l.unitPrice,
                  taxId: l.taxId,
                  taxRate: l.taxRate.toFixed(2),
                  taxPriceInclude: l.taxPriceInclude,
                  priceSubtotal: l.priceSubtotal.toFixed(2),
                  priceTax: l.priceTax.toFixed(2),
                  priceTotal: l.priceTotal.toFixed(2),
                  notes: l.notes,
                }))
              );
            }
          }

          if (Array.isArray(body.operations)) {
            const operations = await validateAndNormalizeOperations(
              tx,
              companyId,
              body.operations,
              effectiveWarranty
            );
            await tx
              .delete(repairOrderOperations)
              .where(eq(repairOrderOperations.repairOrderId, existing.id));
            if (operations.length > 0) {
              await tx.insert(repairOrderOperations).values(
                operations.map((op) => ({
                  companyId,
                  repairOrderId: existing.id,
                  productId: op.productId,
                  description: op.description,
                  qty: op.qty.toFixed(3),
                  uom: op.uom,
                  unitPrice: op.unitPrice.toFixed(2),
                  taxId: op.taxId,
                  taxRate: op.taxRate.toFixed(2),
                  taxPriceInclude: op.taxPriceInclude,
                  priceSubtotal: op.priceSubtotal.toFixed(2),
                  priceTax: op.priceTax.toFixed(2),
                  priceTotal: op.priceTotal.toFixed(2),
                }))
              );
            }
          }

          if (!prevWarranty && effectiveWarranty) {
            await zeroOutRepairPricesForWarranty(tx, existing.id);
          }

          await recalculateAndPersistRepairTotals(tx, existing.id);

          const [saved] = await tx
            .select()
            .from(repairOrders)
            .where(eq(repairOrders.id, existing.id))
            .limit(1);

          await tx.insert(repairMessages).values({
            companyId,
            repairOrderId: existing.id,
            userId: actorUserId,
            type: 'tracking',
            body: '',
            trackingJson: JSON.stringify({ code: 'rep.msg.updated', ref: existing.repairNumber }),
          });

          return saved;
        });

        return res.json(updated);
      } catch (error) {
        return handleRepairError(res, error, 'Gagal memperbarui Repair Order.');
      }
    })
  );

  // ---- Operations CRUD ----
  router.get(
    '/:id/operations',
    requireAuth,
    requireCompanyContext(),
    requirePermission('repair', 'view'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const companyId = req.activeCompanyId!;
        const id = parsePositiveInt(req.params.id);
        if (!id) {
          throw appError('err.repair.invalidId', undefined, 'ID Repair Order tidak valid.', { status: 400 });
        }
        const [ro] = await db
          .select({ id: repairOrders.id })
          .from(repairOrders)
          .where(and(eq(repairOrders.id, id), eq(repairOrders.companyId, companyId)))
          .limit(1);
        if (!ro) {
          throw appError('err.repair.notFound', undefined, 'Repair Order tidak ditemukan.', { status: 404 });
        }
        const ops = await db
          .select({
            id: repairOrderOperations.id,
            productId: repairOrderOperations.productId,
            productName: products.name,
            productSku: products.sku,
            description: repairOrderOperations.description,
            qty: repairOrderOperations.qty,
            uom: repairOrderOperations.uom,
            unitPrice: repairOrderOperations.unitPrice,
            taxId: repairOrderOperations.taxId,
            taxRate: repairOrderOperations.taxRate,
            taxPriceInclude: repairOrderOperations.taxPriceInclude,
            priceSubtotal: repairOrderOperations.priceSubtotal,
            priceTax: repairOrderOperations.priceTax,
            priceTotal: repairOrderOperations.priceTotal,
          })
          .from(repairOrderOperations)
          .leftJoin(products, eq(repairOrderOperations.productId, products.id))
          .where(eq(repairOrderOperations.repairOrderId, ro.id))
          .orderBy(asc(repairOrderOperations.id));
        return res.json(ops);
      } catch (error) {
        return handleRepairError(res, error, 'Gagal memuat baris operasi perbaikan.', 'err.repair.fetchFailed');
      }
    })
  );

  router.post(
    '/:id/operations',
    requireAuth,
    requireCompanyContext(),
    requirePermission('repair', 'create'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const companyId = req.activeCompanyId!;
        const id = parsePositiveInt(req.params.id);
        if (!id) {
          throw appError('err.repair.invalidId', undefined, 'ID Repair Order tidak valid.', { status: 400 });
        }

        const result = await db.transaction(async (tx) => {
          const [ro] = await tx
            .select()
            .from(repairOrders)
            .where(and(eq(repairOrders.id, id), eq(repairOrders.companyId, companyId)))
            .for('update')
            .limit(1);
          if (!ro) {
            throw appError('err.repair.notFound', undefined, 'Repair Order tidak ditemukan.', { status: 404 });
          }
          if (normalizeRepairStateInput(ro.state) !== 'quotation') {
            throw appError('err.repair.onlyDraftEditable', undefined, 'Hanya Repair Order berstatus quotation yang dapat diubah.', { status: 400 });
          }
          const effectiveWarranty = isRepairOrderUnderWarranty({
            warrantyExpiryDate: ro.warrantyExpiryDate,
            scheduledDate: ro.scheduledDate,
            underWarranty: ro.underWarranty,
          });
          const [normalized] = await validateAndNormalizeOperations(
            tx,
            companyId,
            [req.body ?? {}],
            effectiveWarranty
          );
          const [created] = await tx
            .insert(repairOrderOperations)
            .values({
              companyId,
              repairOrderId: ro.id,
              productId: normalized.productId,
              description: normalized.description,
              qty: normalized.qty.toFixed(3),
              uom: normalized.uom,
              unitPrice: normalized.unitPrice.toFixed(2),
              taxId: normalized.taxId,
              taxRate: normalized.taxRate.toFixed(2),
              taxPriceInclude: normalized.taxPriceInclude,
              priceSubtotal: normalized.priceSubtotal.toFixed(2),
              priceTax: normalized.priceTax.toFixed(2),
              priceTotal: normalized.priceTotal.toFixed(2),
            })
            .returning();
          const totals = await recalculateAndPersistRepairTotals(tx, ro.id);
          return { operation: created, totals };
        });

        return res.status(201).json(result);
      } catch (error) {
        return handleRepairError(res, error, 'Gagal menambah baris operasi perbaikan.');
      }
    })
  );

  router.patch(
    '/:id/operations/:opId',
    requireAuth,
    requireCompanyContext(),
    requirePermission('repair', 'create'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const companyId = req.activeCompanyId!;
        const id = parsePositiveInt(req.params.id);
        const opId = parsePositiveInt(req.params.opId);
        if (!id || !opId) {
          throw appError('err.repair.invalidId', undefined, 'ID tidak valid.', { status: 400 });
        }
        const body = (req.body ?? {}) as Record<string, unknown>;

        const result = await db.transaction(async (tx) => {
          const [ro] = await tx
            .select()
            .from(repairOrders)
            .where(and(eq(repairOrders.id, id), eq(repairOrders.companyId, companyId)))
            .for('update')
            .limit(1);
          if (!ro) {
            throw appError('err.repair.notFound', undefined, 'Repair Order tidak ditemukan.', { status: 404 });
          }
          if (normalizeRepairStateInput(ro.state) !== 'quotation') {
            throw appError('err.repair.onlyDraftEditable', undefined, 'Hanya Repair Order berstatus quotation yang dapat diubah.', { status: 400 });
          }
          const [existing] = await tx
            .select()
            .from(repairOrderOperations)
            .where(
              and(
                eq(repairOrderOperations.id, opId),
                eq(repairOrderOperations.repairOrderId, ro.id),
                eq(repairOrderOperations.companyId, companyId)
              )
            )
            .limit(1);
          if (!existing) {
            throw appError('err.repair.operationNotFound', undefined, 'Baris operasi perbaikan tidak ditemukan.', { status: 404 });
          }

          const effectiveWarranty = isRepairOrderUnderWarranty({
            warrantyExpiryDate: ro.warrantyExpiryDate,
            scheduledDate: ro.scheduledDate,
            underWarranty: ro.underWarranty,
          });
          const mergedInput = {
            productId: body.productId ?? existing.productId,
            description: body.description !== undefined ? body.description : existing.description,
            qty: body.qty ?? existing.qty,
            uom: body.uom ?? existing.uom,
            unitPrice: body.unitPrice !== undefined ? body.unitPrice : existing.unitPrice,
            taxId: body.taxId !== undefined ? body.taxId : existing.taxId,
          };
          const [normalized] = await validateAndNormalizeOperations(
            tx,
            companyId,
            [mergedInput],
            effectiveWarranty
          );
          const [updated] = await tx
            .update(repairOrderOperations)
            .set({
              productId: normalized.productId,
              description: normalized.description,
              qty: normalized.qty.toFixed(3),
              uom: normalized.uom,
              unitPrice: normalized.unitPrice.toFixed(2),
              taxId: normalized.taxId,
              taxRate: normalized.taxRate.toFixed(2),
              taxPriceInclude: normalized.taxPriceInclude,
              priceSubtotal: normalized.priceSubtotal.toFixed(2),
              priceTax: normalized.priceTax.toFixed(2),
              priceTotal: normalized.priceTotal.toFixed(2),
            })
            .where(eq(repairOrderOperations.id, existing.id))
            .returning();
          const totals = await recalculateAndPersistRepairTotals(tx, ro.id);
          return { operation: updated, totals };
        });

        return res.json(result);
      } catch (error) {
        return handleRepairError(res, error, 'Gagal memperbarui baris operasi perbaikan.');
      }
    })
  );

  router.delete(
    '/:id/operations/:opId',
    requireAuth,
    requireCompanyContext(),
    requirePermission('repair', 'create'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const companyId = req.activeCompanyId!;
        const id = parsePositiveInt(req.params.id);
        const opId = parsePositiveInt(req.params.opId);
        if (!id || !opId) {
          throw appError('err.repair.invalidId', undefined, 'ID tidak valid.', { status: 400 });
        }

        const result = await db.transaction(async (tx) => {
          const [ro] = await tx
            .select()
            .from(repairOrders)
            .where(and(eq(repairOrders.id, id), eq(repairOrders.companyId, companyId)))
            .for('update')
            .limit(1);
          if (!ro) {
            throw appError('err.repair.notFound', undefined, 'Repair Order tidak ditemukan.', { status: 404 });
          }
          if (normalizeRepairStateInput(ro.state) !== 'quotation') {
            throw appError('err.repair.onlyDraftEditable', undefined, 'Hanya Repair Order berstatus quotation yang dapat diubah.', { status: 400 });
          }
          const [existing] = await tx
            .select({ id: repairOrderOperations.id })
            .from(repairOrderOperations)
            .where(
              and(
                eq(repairOrderOperations.id, opId),
                eq(repairOrderOperations.repairOrderId, ro.id),
                eq(repairOrderOperations.companyId, companyId)
              )
            )
            .limit(1);
          if (!existing) {
            throw appError('err.repair.operationNotFound', undefined, 'Baris operasi perbaikan tidak ditemukan.', { status: 404 });
          }
          await tx.delete(repairOrderOperations).where(eq(repairOrderOperations.id, existing.id));
          const totals = await recalculateAndPersistRepairTotals(tx, ro.id);
          return { ok: true, id: existing.id, totals };
        });

        return res.json(result);
      } catch (error) {
        return handleRepairError(res, error, 'Gagal menghapus baris operasi perbaikan.');
      }
    })
  );

  // ---- Delete (Decision #8: ONLY quotation without derived documents) ----
  router.delete(
    '/:id',
    requireAuth,
    requireCompanyContext(),
    requirePermission('repair', 'cancel'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const companyId = req.activeCompanyId!;
        const id = parsePositiveInt(req.params.id);
        if (!id) {
          throw appError('err.repair.invalidId', undefined, 'ID Repair Order tidak valid.', { status: 400 });
        }

        const deleted = await db.transaction(async (tx) => {
          const [existing] = await tx
            .select()
            .from(repairOrders)
            .where(and(eq(repairOrders.id, id), eq(repairOrders.companyId, companyId)))
            .for('update')
            .limit(1);
          if (!existing) {
            throw appError('err.repair.notFound', undefined, 'Repair Order tidak ditemukan.', { status: 404 });
          }
          if (normalizeRepairStateInput(existing.state) !== 'quotation') {
            throw appError(
              'err.repair.onlyQuotationDeletable',
              undefined,
              'Hanya Repair Order berstatus Quotation yang dapat dihapus.',
              { status: 400 }
            );
          }
          const [anyMove] = await tx
            .select({ id: stockMoves.id })
            .from(stockMoves)
            .where(
              and(
                eq(stockMoves.companyId, companyId),
                eq(stockMoves.sourceDocType, 'repair_order'),
                eq(stockMoves.sourceDocId, existing.id)
              )
            )
            .limit(1);
          if (
            existing.quotationSoId ||
            existing.qcInspectionId ||
            existing.productStockMoveId ||
            anyMove
          ) {
            throw appError(
              'err.repair.cannotDeleteWithDocs',
              undefined,
              'Repair Order tidak dapat dihapus karena sudah memiliki dokumen turunan (SO/Invoice/QC/Stock Move).',
              { status: 400 }
            );
          }
          await tx.delete(repairOrders).where(eq(repairOrders.id, existing.id));
          return { ok: true, id: existing.id };
        });

        return res.json(deleted);
      } catch (error) {
        return handleRepairError(res, error, 'Gagal menghapus Repair Order.');
      }
    })
  );

  // ---- Confirm: quotation -> confirmed (ZERO stock mutation; enforces Before Repair gate) ----
  router.post(
    '/:id/confirm',
    requireAuth,
    requireCompanyContext(),
    requirePhysicalRepairCompany,
    requirePermission('repair', 'confirm'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const companyId = req.activeCompanyId!;
        const actorUserId = req.dbUser!.id;
        const id = parsePositiveInt(req.params.id);
        if (!id) {
          throw appError('err.repair.invalidId', undefined, 'ID Repair Order tidak valid.', { status: 400 });
        }

        const updated = await db.transaction(async (tx) => {
          const [ro] = await tx
            .select()
            .from(repairOrders)
            .where(and(eq(repairOrders.id, id), eq(repairOrders.companyId, companyId)))
            .for('update')
            .limit(1);
          if (!ro) {
            throw appError('err.repair.notFound', undefined, 'Repair Order tidak ditemukan.', { status: 404 });
          }
          const transition = canTransitionRepairState(ro.state, 'confirm');
          if (!transition.ok) {
            throw appError('err.repair.cannotConfirmState', { state: ro.state }, `Repair Order pada status ${ro.state} tidak dapat dikonfirmasi.`, { status: 400 });
          }

          const effectiveWarranty = isRepairOrderUnderWarranty({
            warrantyExpiryDate: ro.warrantyExpiryDate,
            scheduledDate: ro.scheduledDate,
            underWarranty: ro.underWarranty,
          });
          let hasConfirmedQuotationOrInvoice = false;
          if (ro.quotationSoId) {
            const [qso] = await tx
              .select({ id: salesOrders.id, state: salesOrders.state })
              .from(salesOrders)
              .where(eq(salesOrders.id, ro.quotationSoId))
              .limit(1);
            if (qso && qso.state !== 'draft' && qso.state !== 'cancelled') {
              hasConfirmedQuotationOrInvoice = true;
            }
            if (!hasConfirmedQuotationOrInvoice) {
              const [inv] = await tx
                .select({ id: invoices.id })
                .from(invoices)
                .where(
                  and(eq(invoices.salesOrderId, ro.quotationSoId), ne(invoices.state, 'cancelled'))
                )
                .limit(1);
              if (inv) hasConfirmedQuotationOrInvoice = true;
            }
          }

          const beforeCheck = canConfirmBeforeRepair({
            invoiceMethod: ro.invoiceMethod,
            underWarranty: effectiveWarranty,
            amountTotal: Number(ro.amountTotal || 0),
            hasConfirmedQuotationOrInvoice,
          });
          if (!beforeCheck.ok) {
            throw appError(
              'err.repair.beforeRepairRequiresInvoice',
              undefined,
              'Metode penagihan Before Repair mewajibkan Quotation terkonfirmasi atau Invoice sebelum Confirm Repair.',
              { status: 400 }
            );
          }

          const [saved] = await tx
            .update(repairOrders)
            .set({ state: 'confirmed', updatedAt: new Date() })
            .where(eq(repairOrders.id, ro.id))
            .returning();

          await tx.insert(repairMessages).values({
            companyId,
            repairOrderId: ro.id,
            userId: actorUserId,
            type: 'tracking',
            body: '',
            trackingJson: JSON.stringify({
              code: 'rep.msg.stateChanged',
              from: normalizeRepairStateInput(ro.state),
              to: 'confirmed',
              ref: ro.repairNumber,
            }),
          });

          return saved;
        });

        return res.json(updated);
      } catch (error) {
        return handleRepairError(res, error, 'Gagal mengonfirmasi Repair Order.');
      }
    })
  );

  // ---- Start: confirmed -> under_repair (ZERO stock mutation!) ----
  router.post(
    '/:id/start',
    requireAuth,
    requireCompanyContext(),
    requirePhysicalRepairCompany,
    requirePermission('repair', 'start'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const companyId = req.activeCompanyId!;
        const actorUserId = req.dbUser!.id;
        const id = parsePositiveInt(req.params.id);
        if (!id) {
          throw appError('err.repair.invalidId', undefined, 'ID Repair Order tidak valid.', { status: 400 });
        }

        const updated = await db.transaction(async (tx) => {
          const [ro] = await tx
            .select()
            .from(repairOrders)
            .where(and(eq(repairOrders.id, id), eq(repairOrders.companyId, companyId)))
            .for('update')
            .limit(1);
          if (!ro) {
            throw appError('err.repair.notFound', undefined, 'Repair Order tidak ditemukan.', { status: 404 });
          }
          const transition = canTransitionRepairState(ro.state, 'start');
          if (!transition.ok) {
            throw appError('err.repair.cannotStartState', { state: ro.state }, `Repair Order pada status ${ro.state} tidak dapat dimulai.`, { status: 400 });
          }

          const [saved] = await tx
            .update(repairOrders)
            .set({
              state: 'under_repair',
              startedAt: new Date(),
              responsibleUserId: ro.responsibleUserId ?? actorUserId,
              updatedAt: new Date(),
            })
            .where(eq(repairOrders.id, ro.id))
            .returning();

          await tx.insert(repairMessages).values({
            companyId,
            repairOrderId: ro.id,
            userId: actorUserId,
            type: 'tracking',
            body: '',
            trackingJson: JSON.stringify({
              code: 'rep.msg.stateChanged',
              from: ro.state,
              to: 'under_repair',
              ref: ro.repairNumber,
            }),
          });

          return saved;
        });

        return res.json(updated);
      } catch (error) {
        return handleRepairError(res, error, 'Gagal memulai Repair Order.');
      }
    })
  );

  // ---- End: under_repair -> to_be_invoiced (After Repair non-warranty) | done ----
  // SINGLE atomic stock transaction; NO journal entries!
  router.post(
    '/:id/end',
    requireAuth,
    requireCompanyContext(),
    requirePhysicalRepairCompany,
    requirePermission('repair', 'end'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const companyId = req.activeCompanyId!;
        const actorUserId = req.dbUser!.id;
        const id = parsePositiveInt(req.params.id);
        if (!id) {
          throw appError('err.repair.invalidId', undefined, 'ID Repair Order tidak valid.', { status: 400 });
        }

        const result = await db.transaction(async (tx) => {
          const [ro] = await tx
            .select()
            .from(repairOrders)
            .where(and(eq(repairOrders.id, id), eq(repairOrders.companyId, companyId)))
            .for('update')
            .limit(1);
          if (!ro) {
            throw appError('err.repair.notFound', undefined, 'Repair Order tidak ditemukan.', { status: 404 });
          }
          const transition = canTransitionRepairState(ro.state, 'end');
          if (!transition.ok) {
            throw appError('err.repair.cannotEndState', { state: ro.state }, `Repair Order pada status ${ro.state} tidak dapat diselesaikan.`, { status: 400 });
          }

          const defaults = await resolveCompanyRepairDefaults(tx, companyId);
          const lines = await tx
            .select()
            .from(repairOrderLines)
            .where(eq(repairOrderLines.repairOrderId, ro.id))
            .orderBy(asc(repairOrderLines.id));
          const operations = await tx
            .select({ id: repairOrderOperations.id, qty: repairOrderOperations.qty })
            .from(repairOrderOperations)
            .where(eq(repairOrderOperations.repairOrderId, ro.id));

          const confirmEmpty = Boolean((req.body as { confirmEmpty?: boolean } | undefined)?.confirmEmpty);
          if (!confirmEmpty && isRepairOrderEmptyForEnd(lines, operations)) {
            throw appError(
              'err.repair.emptyEndWarning',
              undefined,
              'Repair Order ini belum memiliki baris Parts (Add) maupun Operations. Tambahkan baris yang dipakai terlebih dahulu, atau konfirmasi jika memang selesai tanpa pemakaian bahan/jasa.',
              { status: 400 }
            );
          }

          const allLineProdIds = Array.from(new Set(lines.map((l) => l.productId)));
          const existingLotsForCheck =
            allLineProdIds.length > 0
              ? await tx
                  .select({
                    id: stockLots.id,
                    productId: stockLots.productId,
                    lotNumber: stockLots.lotNumber,
                    expiryDate: stockLots.expiryDate,
                  })
                  .from(stockLots)
                  .where(and(eq(stockLots.companyId, companyId), inArray(stockLots.productId, allLineProdIds)))
              : [];

          const missingLotLines = lines.filter(
            (l) => (l.lineType as RepairLineType) === 'add' && Number(l.qtyDemand || 0) > 0 && !l.lotId
          );
          if (missingLotLines.length > 0) {
            const missingProdIds = Array.from(new Set(missingLotLines.map((l) => l.productId)));
            const prodRows = await tx
              .select({ id: products.id, name: products.name })
              .from(products)
              .where(inArray(products.id, missingProdIds));
            const nameById = new Map(prodRows.map((p) => [p.id, p.name]));
            const missingNames = Array.from(
              new Set(
                missingLotLines.map(
                  (l) => nameById.get(l.productId) || l.description || `#${l.productId}`
                )
              )
            );
            throw appError(
              'err.repair.lotRequired',
              { product: missingNames.join(', ') },
              `Lot stok komponen wajib dipilih untuk: ${missingNames.join(', ')}.`,
              { status: 400 }
            );
          }

          let createdMoveCount = 0;

          for (const line of lines) {
            const qty = Number(line.qtyDemand || 0);
            if (qty <= 0) continue;

            const lineType = line.lineType as RepairLineType;
            if (lineType === 'add') {
              if (!line.lotId) {
                throw appError(
                  'err.repair.lotRequired',
                  { product: line.description || `#${line.productId}` },
                  `Lot stok komponen wajib dipilih untuk: ${line.description || `#${line.productId}`}.`,
                  { status: 400 }
                );
              }
              const [srcLot] = await tx
                .select()
                .from(stockLots)
                .where(and(eq(stockLots.id, line.lotId), eq(stockLots.companyId, companyId)))
                .for('update')
                .limit(1);
              if (!srcLot || srcLot.productId !== line.productId) {
                throw appError('err.repair.lotNotFound', undefined, 'Lot stok komponen tidak ditemukan.', { status: 400 });
              }
              const available = Number(srcLot.qtyOnHand || 0) - Number(srcLot.qtyReserved || 0);
              if (available < qty - 0.0001) {
                throw appError(
                  'err.repair.insufficientStock',
                  { lot: srcLot.lotNumber, available: available.toFixed(2), needed: qty.toFixed(2) },
                  `Stok lot ${srcLot.lotNumber} tidak mencukupi (tersedia ${available.toFixed(2)}, butuh ${qty.toFixed(2)}).`,
                  { status: 400 }
                );
              }
              const nextQty = Math.max(0, Number(srcLot.qtyOnHand || 0) - qty);
              await tx
                .update(stockLots)
                .set({ qtyOnHand: nextQty.toFixed(2) })
                .where(eq(stockLots.id, srcLot.id));

              const [move] = await tx
                .insert(stockMoves)
                .values({
                  companyId,
                  physicalCompanyId: companyId,
                  ownerCompanyId: srcLot.ownerCompanyId ?? ro.ownerCompanyId ?? companyId,
                  productId: line.productId,
                  lotId: srcLot.id,
                  fromLocation: line.srcLocation || srcLot.warehouseLocation,
                  toLocation: REPAIR_CONSUMPTION_LOCATION,
                  qty: qty.toFixed(3),
                  stockStatus: 'consumed',
                  sourceDocType: 'repair_order',
                  sourceDocId: ro.id,
                  sourceDocNumber: ro.repairNumber,
                  actorUserId,
                  notes: `Repair Add / Konsumsi (${ro.repairNumber})`,
                })
                .returning({ id: stockMoves.id });
              createdMoveCount += 1;

              await tx
                .update(repairOrderLines)
                .set({
                  qtyDone: qty.toFixed(3),
                  lotNumber: srcLot.lotNumber,
                  expiryDate: srcLot.expiryDate,
                  destLocation: REPAIR_CONSUMPTION_LOCATION,
                  stockMoveId: move.id,
                })
                .where(eq(repairOrderLines.id, line.id));
            } else {
              const targetLocation = resolveRepairLineDestination(lineType, {
                productDestLocation: ro.productDestLocation,
                removedLocation: ro.removedLocation,
                recycleLocation: ro.recycleLocation,
              });
              const outStockStatus = isSellableRepairOutputStatus(lineType);

              let lotNumber = line.lotNumber
                ? validateBatchLotFormat(line.lotNumber, { required: false, label: 'Nomor Lot' })
                : `${ro.repairNumber}-${lineType === 'remove' ? 'REM' : 'REC'}-${line.id}`;
              let expiryDate: string | null = line.expiryDate || null;
              let ownerCompanyId: number | null = ro.ownerCompanyId ?? companyId;
              let ownershipType = 'shi_owned';
              let ownerPartnerId: number | null = ro.partnerId ?? null;

              if (line.lotId) {
                const [srcLot] = await tx
                  .select()
                  .from(stockLots)
                  .where(and(eq(stockLots.id, line.lotId), eq(stockLots.companyId, companyId)))
                  .for('update')
                  .limit(1);
                if (!srcLot || srcLot.productId !== line.productId) {
                  throw appError('err.repair.lotNotFound', undefined, 'Lot stok tidak ditemukan.', { status: 400 });
                }
                const available = Number(srcLot.qtyOnHand || 0);
                if (available < qty - 0.0001) {
                  throw appError(
                    'err.repair.insufficientStock',
                    { lot: srcLot.lotNumber, available: available.toFixed(2), needed: qty.toFixed(2) },
                    `Stok lot ${srcLot.lotNumber} tidak mencukupi.`,
                    { status: 400 }
                  );
                }
                await tx
                  .update(stockLots)
                  .set({ qtyOnHand: Math.max(0, available - qty).toFixed(2) })
                  .where(eq(stockLots.id, srcLot.id));
                lotNumber = srcLot.lotNumber;
                expiryDate = srcLot.expiryDate;
                ownerCompanyId = srcLot.ownerCompanyId ?? ownerCompanyId;
                ownershipType = srcLot.ownershipType;
                ownerPartnerId = srcLot.ownerPartnerId ?? ownerPartnerId;
              } else {
                const uniqCheck = checkLotProductUniqueness(
                  existingLotsForCheck.map((el) => ({
                    id: el.id,
                    moNumber: '',
                    productId: el.productId,
                    batchLotNumber: el.lotNumber,
                  })),
                  { productId: line.productId, batchLotNumber: lotNumber }
                );
                if (!uniqCheck.ok) {
                  throw appError(
                    'err.repair.lotInvalid',
                    { lot: lotNumber },
                    `Nomor lot ${lotNumber} sudah digunakan untuk produk lain.`,
                    { status: 400 }
                  );
                }
                if (expiryDate) {
                  const validatedExpiry = validateExpiryDate(expiryDate, lotNumber);
                  const expCheck = checkLotExpiryConsistency(
                    existingLotsForCheck.map((el) => ({
                      source: 'stock_lots',
                      productId: el.productId,
                      lotNumber: el.lotNumber,
                      expiryDate: el.expiryDate,
                    })),
                    { productId: line.productId, lotNumber, expiryDate: validatedExpiry }
                  );
                  if (!expCheck.ok) {
                    throw appError(
                      'err.repair.lotExpiryConflict',
                      { lot: lotNumber },
                      `Tanggal kedaluwarsa lot ${lotNumber} bertentangan dengan data stok yang sudah ada.`,
                      { status: 400 }
                    );
                  }
                  expiryDate = validatedExpiry;
                }
              }

              const destLotId = await addOrCreateNonSellableLot(tx, {
                actorUserId,
                companyId,
                ownerCompanyId,
                ownershipType,
                ownerPartnerId,
                productId: line.productId,
                lotNumber,
                expiryDate,
                targetLocation,
                qty,
                stockStatus: outStockStatus,
                qcStatus: 'quarantine',
              });

              const [move] = await tx
                .insert(stockMoves)
                .values({
                  companyId,
                  physicalCompanyId: companyId,
                  ownerCompanyId,
                  productId: line.productId,
                  lotId: destLotId,
                  fromLocation: line.srcLocation || ro.productSrcLocation,
                  toLocation: targetLocation,
                  qty: qty.toFixed(3),
                  stockStatus: outStockStatus,
                  sourceDocType: 'repair_order',
                  sourceDocId: ro.id,
                  sourceDocNumber: ro.repairNumber,
                  actorUserId,
                  notes: `Repair ${lineType === 'remove' ? 'Removed' : 'Recycle'} (${ro.repairNumber})`,
                })
                .returning({ id: stockMoves.id });
              createdMoveCount += 1;

              await tx
                .update(repairOrderLines)
                .set({
                  qtyDone: qty.toFixed(3),
                  lotId: destLotId,
                  lotNumber,
                  expiryDate,
                  destLocation: targetLocation,
                  stockMoveId: move.id,
                })
                .where(eq(repairOrderLines.id, line.id));
            }
          }

          let productStockMoveId: number | null = ro.productStockMoveId;
          let qcInspectionId: number | null = ro.qcInspectionId;
          const mainQty = Number(ro.qty || 1);
          const requireQc = defaults.repairRequireQc;
          const finalDestLocation = requireQc ? `${defaults.whPrefix}/Quarantine` : ro.productDestLocation;
          const finalStockStatus: 'quarantine' | 'available' = requireQc ? 'quarantine' : 'available';

          if (ro.lotId) {
            const [mainLot] = await tx
              .select()
              .from(stockLots)
              .where(and(eq(stockLots.id, ro.lotId), eq(stockLots.companyId, companyId)))
              .for('update')
              .limit(1);
            if (!mainLot || mainLot.productId !== ro.productId) {
              throw appError('err.repair.lotNotFound', undefined, 'Lot unit yang diperbaiki tidak ditemukan.', { status: 400 });
            }
            const mainLoc = await resolveLocationId(tx, companyId, finalDestLocation);
            await tx
              .update(stockLots)
              .set({
                warehouseLocation: finalDestLocation,
                warehouseId: mainLoc?.warehouseId ?? mainLot.warehouseId,
                locationId: mainLoc?.id ?? mainLot.locationId,
                stockStatus: finalStockStatus,
                qcStatus: requireQc ? 'pending' : 'passed',
              })
              .where(eq(stockLots.id, mainLot.id));

            const [mainMove] = await tx
              .insert(stockMoves)
              .values({
                companyId,
                physicalCompanyId: companyId,
                ownerCompanyId: mainLot.ownerCompanyId ?? ro.ownerCompanyId ?? companyId,
                productId: ro.productId,
                lotId: mainLot.id,
                fromLocation: ro.productSrcLocation,
                toLocation: finalDestLocation,
                qty: mainQty.toFixed(3),
                stockStatus: finalStockStatus,
                sourceDocType: 'repair_order',
                sourceDocId: ro.id,
                sourceDocNumber: ro.repairNumber,
                actorUserId,
                notes: requireQc
                  ? `Repair done -> Quarantine QC (${ro.repairNumber})`
                  : `Repair done (${ro.repairNumber})`,
              })
              .returning({ id: stockMoves.id });
            productStockMoveId = mainMove.id;
            createdMoveCount += 1;
          }

          if (createdMoveCount > 0) {
            await tx.insert(repairMessages).values({
              companyId,
              repairOrderId: ro.id,
              userId: actorUserId,
              type: 'tracking',
              body: '',
              trackingJson: JSON.stringify({
                code: 'rep.msg.inventoryMove',
                ref: ro.repairNumber,
                count: createdMoveCount,
              }),
            });
          }

          if (requireQc) {
            const fiscalYear = new Date().getFullYear();
            const qcNumber = await getNextCompanySequence(tx, companyId, 'QC', fiscalYear);
            const [qc] = await tx
              .insert(qcInspections)
              .values({
                companyId,
                ownerCompanyId: ro.ownerCompanyId ?? companyId,
                inspectionNumber: qcNumber,
                qcStage: 'repair_final',
                productId: ro.productId,
                lotId: ro.lotId,
                repairOrderId: ro.id,
                decision: 'pending',
                workflowStatus: 'pending',
                qtyInspected: mainQty.toFixed(2),
                notes: `QC pasca-perbaikan dari ${ro.repairNumber}`,
              })
              .returning({ id: qcInspections.id, inspectionNumber: qcInspections.inspectionNumber });
            qcInspectionId = qc.id;

            await tx.insert(repairMessages).values({
              companyId,
              repairOrderId: ro.id,
              userId: actorUserId,
              type: 'tracking',
              body: '',
              trackingJson: JSON.stringify({ code: 'rep.msg.qcCreated', ref: qc.inspectionNumber }),
            });
          }

          // Update linked source SO Repair service line qty_delivered & sync SO statuses
          if (ro.sourceSoId && ro.sourceSoLineId) {
            const [soLine] = await tx
              .select({
                id: salesOrderLines.id,
                qtyOrdered: salesOrderLines.qtyOrdered,
                qtyDelivered: salesOrderLines.qtyDelivered,
              })
              .from(salesOrderLines)
              .where(
                and(
                  eq(salesOrderLines.id, ro.sourceSoLineId),
                  eq(salesOrderLines.salesOrderId, ro.sourceSoId)
                )
              )
              .limit(1);
            if (soLine) {
              const ordered = Number(soLine.qtyOrdered || 0);
              const nextDelivered = Math.min(ordered, Number(soLine.qtyDelivered || 0) + mainQty);
              await tx
                .update(salesOrderLines)
                .set({ qtyDelivered: nextDelivered.toFixed(2) })
                .where(eq(salesOrderLines.id, soLine.id));
              await syncSalesOrderDeliveryAndInvoiceStatuses(tx, ro.sourceSoId);
            }
          }

          // After Repair: auto-fill qtyDelivered = qtyOrdered on linked quotation SO lines (NO warehouse DO!)
          if (ro.quotationSoId && ro.invoiceMethod === 'after_repair') {
            const qLines = await tx
              .select({ id: salesOrderLines.id, qtyOrdered: salesOrderLines.qtyOrdered })
              .from(salesOrderLines)
              .where(
                and(
                  eq(salesOrderLines.salesOrderId, ro.quotationSoId),
                  eq(salesOrderLines.lineType, 'product')
                )
              );
            for (const ql of qLines) {
              await tx
                .update(salesOrderLines)
                .set({ qtyDelivered: Number(ql.qtyOrdered || 0).toFixed(2) })
                .where(eq(salesOrderLines.id, ql.id));
            }
            await syncSalesOrderDeliveryAndInvoiceStatuses(tx, ro.quotationSoId);
          }

          const effectiveWarranty = isRepairOrderUnderWarranty({
            warrantyExpiryDate: ro.warrantyExpiryDate,
            scheduledDate: ro.scheduledDate,
            underWarranty: ro.underWarranty,
          });
          const nextState = resolveRepairEndState({
            invoiceMethod: ro.invoiceMethod,
            underWarranty: effectiveWarranty,
            amountTotal: Number(ro.amountTotal || 0),
          });

          const [saved] = await tx
            .update(repairOrders)
            .set({
              state: nextState,
              completedAt: new Date(),
              productStockMoveId,
              qcInspectionId,
              updatedAt: new Date(),
            })
            .where(eq(repairOrders.id, ro.id))
            .returning();

          await tx.insert(repairMessages).values({
            companyId,
            repairOrderId: ro.id,
            userId: actorUserId,
            type: 'tracking',
            body: '',
            trackingJson: JSON.stringify({
              code: 'rep.msg.stateChanged',
              from: ro.state,
              to: nextState,
              ref: ro.repairNumber,
            }),
          });

          await writeAuditLog(tx, {
            companyId,
            userId: actorUserId,
            action: 'repair_completed',
            entityType: 'repair_order',
            entityId: ro.id,
            summary: `Repair Order ${ro.repairNumber} selesai fisik -> ${nextState} (moves=${createdMoveCount}, requireQC=${requireQc}).`,
          });

          return saved;
        });

        return res.json(result);
      } catch (error) {
        return handleRepairError(res, error, 'Gagal menyelesaikan Repair Order.');
      }
    })
  );

  // ---- Cancel ----
  router.post(
    '/:id/cancel',
    requireAuth,
    requireCompanyContext(),
    requirePermission('repair', 'cancel'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const companyId = req.activeCompanyId!;
        const actorUserId = req.dbUser!.id;
        const id = parsePositiveInt(req.params.id);
        if (!id) {
          throw appError('err.repair.invalidId', undefined, 'ID Repair Order tidak valid.', { status: 400 });
        }

        const updated = await db.transaction(async (tx) => {
          const [ro] = await tx
            .select()
            .from(repairOrders)
            .where(and(eq(repairOrders.id, id), eq(repairOrders.companyId, companyId)))
            .for('update')
            .limit(1);
          if (!ro) {
            throw appError('err.repair.notFound', undefined, 'Repair Order tidak ditemukan.', { status: 404 });
          }
          const transition = canTransitionRepairState(ro.state, 'cancel');
          if (!transition.ok) {
            throw appError('err.repair.cannotCancelState', { state: ro.state }, `Repair Order pada status ${ro.state} tidak dapat dibatalkan.`, { status: 400 });
          }
          if (ro.state === 'to_be_invoiced' && ro.quotationSoId) {
            const [postedInv] = await tx
              .select({ id: invoices.id })
              .from(invoices)
              .where(
                and(eq(invoices.salesOrderId, ro.quotationSoId), eq(invoices.state, 'posted'))
              )
              .limit(1);
            if (postedInv) {
              throw appError(
                'err.repair.cannotCancelState',
                { state: ro.state },
                'Repair Order yang sudah memiliki invoice terposting tidak dapat dibatalkan.',
                { status: 400 }
              );
            }
          }

          const [saved] = await tx
            .update(repairOrders)
            .set({ state: 'cancel', cancelledAt: new Date(), updatedAt: new Date() })
            .where(eq(repairOrders.id, ro.id))
            .returning();

          await tx.insert(repairMessages).values({
            companyId,
            repairOrderId: ro.id,
            userId: actorUserId,
            type: 'tracking',
            body: '',
            trackingJson: JSON.stringify({
              code: 'rep.msg.stateChanged',
              from: normalizeRepairStateInput(ro.state),
              to: 'cancel',
              ref: ro.repairNumber,
            }),
          });

          return saved;
        });

        return res.json(updated);
      } catch (error) {
        return handleRepairError(res, error, 'Gagal membatalkan Repair Order.');
      }
    })
  );

  // ---- Set to Quotation (with /set-to-draft temporary alias) ----
  const handleSetToQuotation = withCompanyContext(async (req: AuthRequest, res: Response) => {
    try {
      const companyId = req.activeCompanyId!;
      const actorUserId = req.dbUser!.id;
      const id = parsePositiveInt(req.params.id);
      if (!id) {
        throw appError('err.repair.invalidId', undefined, 'ID Repair Order tidak valid.', { status: 400 });
      }

      const updated = await db.transaction(async (tx) => {
        const [ro] = await tx
          .select()
          .from(repairOrders)
          .where(and(eq(repairOrders.id, id), eq(repairOrders.companyId, companyId)))
          .for('update')
          .limit(1);
        if (!ro) {
          throw appError('err.repair.notFound', undefined, 'Repair Order tidak ditemukan.', { status: 404 });
        }
        const transition = canTransitionRepairState(ro.state, 'set_to_quotation');
        if (!transition.ok) {
          throw appError('err.repair.invalidState', { state: ro.state }, `Repair Order pada status ${ro.state} tidak dapat dikembalikan ke quotation.`, { status: 400 });
        }

        const [saved] = await tx
          .update(repairOrders)
          .set({ state: 'quotation', cancelledAt: null, updatedAt: new Date() })
          .where(eq(repairOrders.id, ro.id))
          .returning();

        await tx.insert(repairMessages).values({
          companyId,
          repairOrderId: ro.id,
          userId: actorUserId,
          type: 'tracking',
          body: '',
          trackingJson: JSON.stringify({
            code: 'rep.msg.stateChanged',
            from: ro.state,
            to: 'quotation',
            ref: ro.repairNumber,
          }),
        });

        return saved;
      });

      return res.json(updated);
    } catch (error) {
      return handleRepairError(res, error, 'Gagal mengembalikan Repair Order ke quotation.');
    }
  });

  router.post(
    '/:id/set-to-quotation',
    requireAuth,
    requireCompanyContext(),
    requirePermission('repair', 'cancel'),
    handleSetToQuotation
  );

  router.post(
    '/:id/set-to-draft',
    requireAuth,
    requireCompanyContext(),
    requirePermission('repair', 'cancel'),
    handleSetToQuotation
  );

  // ---- Create Quotation (Parts add + Operations + Taxes + Quotation Notes) ----
  router.post(
    '/:id/create-quotation',
    requireAuth,
    requireCompanyContext(),
    requirePermission('repair', 'create_quotation'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const companyId = req.activeCompanyId!;
        const actorUserId = req.dbUser!.id;
        const id = parsePositiveInt(req.params.id);
        if (!id) {
          throw appError('err.repair.invalidId', undefined, 'ID Repair Order tidak valid.', { status: 400 });
        }

        const result = await db.transaction(async (tx) => {
          const [ro] = await tx
            .select()
            .from(repairOrders)
            .where(and(eq(repairOrders.id, id), eq(repairOrders.companyId, companyId)))
            .for('update')
            .limit(1);
          if (!ro) {
            throw appError('err.repair.notFound', undefined, 'Repair Order tidak ditemukan.', { status: 404 });
          }
          const created = await createQuotationFromRepairInTx(
            tx,
            ro,
            companyId,
            req.activeCompany?.companyRole,
            actorUserId
          );
          return { repairOrder: created.repairOrder, quotation: created.quotation };
        });

        return res.status(201).json(result);
      } catch (error) {
        return handleRepairError(res, error, 'Gagal membuat Quotation dari Repair Order.', 'err.repair.quotationCreateFailed');
      }
    })
  );

  // ---- Create Draft Invoice (reuses existing SO -> Invoice tables; NO new billing system!) ----
  router.post(
    '/:id/create-invoice',
    requireAuth,
    requireCompanyContext(),
    requirePermission('repair', 'create_quotation'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const companyId = req.activeCompanyId!;
        const actorUserId = req.dbUser!.id;
        const id = parsePositiveInt(req.params.id);
        if (!id) {
          throw appError('err.repair.invalidId', undefined, 'ID Repair Order tidak valid.', { status: 400 });
        }

        const result = await db.transaction(async (tx) => {
          const [ro] = await tx
            .select()
            .from(repairOrders)
            .where(and(eq(repairOrders.id, id), eq(repairOrders.companyId, companyId)))
            .for('update')
            .limit(1);
          if (!ro) {
            throw appError('err.repair.notFound', undefined, 'Repair Order tidak ditemukan.', { status: 404 });
          }
          if (!ro.partnerId) {
            throw appError('err.repair.partnerNotFound', undefined, 'Pelanggan wajib diisi sebelum membuat Invoice.', { status: 400 });
          }

          let activeRo = ro;
          let soId = ro.quotationSoId;
          let soNumber = '';
          let soState = 'draft';
          if (!soId) {
            const qRes = await createQuotationFromRepairInTx(
              tx,
              ro,
              companyId,
              req.activeCompany?.companyRole,
              actorUserId
            );
            activeRo = qRes.repairOrder;
            soId = qRes.quotation.id;
            soNumber = qRes.quotation.orderNumber;
            soState = qRes.quotation.state;
          } else {
            const [existingInv] = await tx
              .select({ id: invoices.id })
              .from(invoices)
              .where(and(eq(invoices.salesOrderId, soId), ne(invoices.state, 'cancelled')))
              .limit(1);
            if (existingInv) {
              throw appError('err.repair.invoiceAlreadyExists', undefined, 'Invoice untuk Repair Order ini sudah pernah dibuat.', { status: 409 });
            }
            const [foundSo] = await tx
              .select({ orderNumber: salesOrders.orderNumber, state: salesOrders.state })
              .from(salesOrders)
              .where(eq(salesOrders.id, soId))
              .limit(1);
            soNumber = foundSo?.orderNumber ?? '';
            soState = foundSo?.state ?? 'draft';
          }

          // Opsi A: auto-confirm Repair SO internally without triggering ready_for_mo or MO drafting
          if (soState === 'draft') {
            await tx
              .update(salesOrders)
              .set({
                state: 'confirmed',
                planningStatus: 'not_applicable',
              })
              .where(eq(salesOrders.id, soId));
          }

          const effectiveWarranty = isRepairOrderUnderWarranty({
            warrantyExpiryDate: activeRo.warrantyExpiryDate,
            scheduledDate: activeRo.scheduledDate,
            underWarranty: activeRo.underWarranty,
          });

          const soLines = await tx
            .select()
            .from(salesOrderLines)
            .where(and(eq(salesOrderLines.salesOrderId, soId), eq(salesOrderLines.lineType, 'product')))
            .orderBy(asc(salesOrderLines.lineOrder));

          const partRows = await tx
            .select()
            .from(repairOrderLines)
            .where(and(eq(repairOrderLines.repairOrderId, activeRo.id), eq(repairOrderLines.lineType, 'add')));
          const opRows = await tx
            .select()
            .from(repairOrderOperations)
            .where(eq(repairOrderOperations.repairOrderId, activeRo.id));
          const partById = new Map(partRows.map((p) => [p.id, p]));
          const opById = new Map(opRows.map((o) => [o.id, o]));

          const { lines: invLinesDraft, totalTax, totalAmount } = buildRepairInvoiceLineDrafts({
            soLines,
            partById,
            opById,
            effectiveWarranty,
          });
          const dueDate = addDays(todayDate(), 30);
          const fiscalYear = Number(todayDate().slice(0, 4)) || new Date().getFullYear();
          const invoiceNumber = await getNextCompanySequence(tx, companyId, 'INV', fiscalYear);
          const invoiceScope =
            req.activeCompany?.companyRole === 'trading'
              ? 'trading_customer_sales'
              : 'shi_maklon_service';

          const [inv] = await tx
            .insert(invoices)
            .values({
              userId: actorUserId,
              companyId,
              buyerCompanyId: companyId,
              physicalCompanyId: companyId,
              shippingAddress: activeRo.deliveryAddress,
              invoiceScope,
              invoiceNumber,
              moveType: 'out_invoice',
              partnerId: activeRo.partnerId!,
              salesOrderId: soId,
              description: activeRo.description || `Repair ${activeRo.repairNumber}${soNumber ? ` (${soNumber})` : ''}`,
              amount: totalAmount,
              taxAmount: totalTax,
              amountPaid: 0,
              residualAmount: totalAmount,
              state: 'draft',
              dueDate,
              createdByUserId: actorUserId,
            })
            .returning();

          if (invLinesDraft.length > 0) {
            await tx.insert(invoiceLines).values(
              invLinesDraft.map((l) => ({
                companyId,
                invoiceId: inv.id,
                ...l,
              }))
            );
          }

          await tx.insert(repairMessages).values({
            companyId,
            repairOrderId: activeRo.id,
            userId: actorUserId,
            type: 'tracking',
            body: '',
            trackingJson: JSON.stringify({ code: 'rep.msg.invoiceCreated', ref: inv.invoiceNumber }),
          });

          return { repairOrder: activeRo, invoice: inv };
        });

        return res.status(201).json(result);
      } catch (error) {
        return handleRepairError(res, error, 'Gagal membuat Draft Invoice dari Repair Order.', 'err.repair.quotationCreateFailed');
      }
    })
  );

  // ---- Chatter Messages ----
  router.post(
    '/:id/messages',
    requireAuth,
    requireCompanyContext(),
    requirePermission('repair', 'view'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const companyId = req.activeCompanyId!;
        const actorUserId = req.dbUser!.id;
        const id = parsePositiveInt(req.params.id);
        if (!id) {
          throw appError('err.repair.invalidId', undefined, 'ID Repair Order tidak valid.', { status: 400 });
        }
        const type = String(req.body?.type || 'note').trim();
        if (!['message', 'note', 'activity'].includes(type)) {
          throw appError('err.repair.invalidMessageType', undefined, 'Tipe pesan tidak valid.', { status: 400 });
        }
        const bodyText = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
        if (!bodyText) {
          throw appError('err.repair.messageBodyRequired', undefined, 'Isi pesan wajib diisi.', { status: 400 });
        }

        const [ro] = await db
          .select({ id: repairOrders.id })
          .from(repairOrders)
          .where(and(eq(repairOrders.id, id), eq(repairOrders.companyId, companyId)))
          .limit(1);
        if (!ro) {
          throw appError('err.repair.notFound', undefined, 'Repair Order tidak ditemukan.', { status: 404 });
        }

        const [msg] = await db
          .insert(repairMessages)
          .values({
            companyId,
            repairOrderId: ro.id,
            userId: actorUserId,
            type,
            body: bodyText,
          })
          .returning();

        return res.status(201).json(msg);
      } catch (error) {
        return handleRepairError(res, error, 'Gagal mengirim pesan Repair Order.');
      }
    })
  );

  return router;
}
