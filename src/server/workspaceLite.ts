import express, { Response, NextFunction } from 'express';
import { and, asc, desc, eq, ilike, inArray, ne, notInArray, or, sql, type SQL } from 'drizzle-orm';
import { db, runDbTasks } from '../db/index.ts';
import { writeAuditLog } from '../db/companies.ts';
import {
  auditLogs,
  bomByproducts,
  bomChangeLog,
  bomChatterItems,
  bomLines,
  bomOperations,
  boms,
  clientMaterialReceipts,
  companies,
  componentPickingLines,
  customerDeliveryOrderLines,
  deliveryInstructionLines,
  fgReceiptTransfers,
  goodsReceiptLines,
  internalWarehouseDoLines,
  invoiceLines,
  invoices,
  manufacturingOrders,
  materialReturnLines,
  moMaterialMoves,
  moUnbuilds,
  partners,
  products,
  purchaseOrderLines,
  purchaseOrders,
  purchaseRequests,
  qcInspections,
  qcSortingRecords,
  rejectRecords,
  reorderRules,
  repairOrderLines,
  repairOrderOperations,
  repairOrders,
  salesOrderLines,
  salesOrders,
  stockLots,
  stockMoves,
  stockScraps,
  users,
  vendorReturnLines,
} from '../db/schema.ts';
import {
  AuthRequest,
  hasCompanyPermission,
  requireAuth,
  requireCompanyContext,
  requirePermission,
  withCompanyContext,
} from '../middleware/auth.ts';
import {
  escapeLikePattern,
  resolveLookupPermissionRequirement,
  type LookupCompanyScope,
  type LookupEntity,
  type LookupSource,
} from './lookup.ts';
import {
  BOM_BPOM_STATUS_OPTIONS,
  BOM_DOSAGE_FORM_OPTIONS,
  BOM_TEMPLATE_HEADERS,
} from './import/normalize.ts';
import {
  MAX_BOM_ATTACHMENT_BYTES,
  StorageUploadError,
  createBomAttachmentSignedUrl,
  deleteBomAttachmentFromSupabase,
  sanitizeAttachmentFileName,
  uploadBomAttachmentToSupabase,
} from '../lib/supabaseStorage.ts';

// ============================================================================
// CONSTANTS & FEATURE FLAG (Default: OFF until staging verified)
// ============================================================================

export const WORKSPACE_PAGE_SIZE_DEFAULT = 30;
export const WORKSPACE_PAGE_SIZE_OPTIONS = [30, 50, 100] as const;
export const WORKSPACE_MAX_PAGE_SIZE = 100;
export const PRODUCT_LIST_PAGE_SIZE = 80;
export const PRODUCT_BULK_MAX_IDS = 5_000;
export const BOM_LIST_PAGE_SIZE = 80;
export const BOM_BULK_MAX_IDS = 5_000;
export const WORKSPACE_MAX_OFFSET = 500_000;
export const WORKSPACE_MAX_QUERY_LEN = 100;

/**
 * Small master/configuration tables retained in GET /api/workspace?mode=shell.
 * Heavy transactional/catalog tables are loaded via paginated endpoints instead.
 */
export const WORKSPACE_SHELL_TABLES = [
  'allCompanies',
  'appSettings',
  'warehouses',
  'warehouseLocations',
  'workcenters',
  'accounts',
  'journals',
  'taxConfigurations',
  'fiscalPeriods',
  'bankAccounts',
  'accountingConfig',
  'registeredUsers',
  'workspaceMembers',
  'externalIntegrations',
] as const;

export interface WorkspaceShellCounts {
  products: number;
  partners: number;
  boms: number;
  stockLots: number;
  stockLotsInStock: number;
  salesOrdersOpen: number;
  purchaseOrdersOpen: number;
  manufacturingOrdersActive: number;
  invoicesUnpaid: number;
  qcPending: number;
  repairOpen: number;
}

/**
 * Env flag `WORKSPACE_LITE_MODE` (default OFF).
 * When OFF, `GET /api/workspace?mode=shell` behaves identically to the legacy endpoint.
 * Can be toggled in Vercel/Cloud Run env without redeploying code.
 */
export function isWorkspaceLiteModeEnabled(
  env: Record<string, string | undefined> = process.env
): boolean {
  const raw = String(env.WORKSPACE_LITE_MODE ?? '').trim().toLowerCase();
  return raw === 'on' || raw === 'true' || raw === '1';
}

export function shouldUseWorkspaceShell(
  queryMode: unknown,
  env: Record<string, string | undefined> = process.env
): boolean {
  const mode = typeof queryMode === 'string' ? queryMode.trim().toLowerCase() : '';
  return mode === 'shell' && isWorkspaceLiteModeEnabled(env);
}

// ============================================================================
// PURE PAGINATION & FILTER HELPERS (exported for unit tests without live DB)
// ============================================================================

export interface ParsedPaginationParams {
  q: string;
  limit: number;
  offset: number;
  includeZero: boolean;
  activeOnly: boolean;
  category: string;
  categories: string[];
  ownership: string;
  ownerships: string[];
  tracking: '' | 'lot' | 'none';
  canSell: boolean | null;
  canPurchase: boolean | null;
  archivedMode: 'active' | 'archived' | 'all';
  partnerType: string;
  productId: number | null;
  location: string;
  stockStatus: string;
  qcStatus: string;
  sort: 'default' | 'fefo' | 'name';
}

const VALID_PRODUCT_CATEGORIES = new Set(['finished_good', 'raw_material', 'packaging']);
const VALID_PRODUCT_OWNERSHIPS = new Set(['factory', 'client_consigned', 'trading_owned']);
const VALID_PARTNER_TYPES = new Set(['client', 'customer', 'supplier', 'both', 'trading_company']);
const VALID_STOCK_STATUSES = new Set([
  'quarantine',
  'available',
  'reserved',
  'conditional_sort',
  'rejected',
]);
const VALID_QC_STATUSES = new Set(['pending', 'passed', 'failed', 'conditional', 'quarantine']);

function parseBoolParam(raw: unknown): boolean {
  if (typeof raw === 'boolean') return raw;
  if (typeof raw !== 'string') return false;
  const v = raw.trim().toLowerCase();
  return v === '1' || v === 'true';
}

function parseOptionalBoolParam(raw: unknown): boolean | null {
  if (raw === undefined || raw === null || raw === '') return null;
  if (typeof raw === 'boolean') return raw;
  if (typeof raw !== 'string') return null;
  const v = raw.trim().toLowerCase();
  if (v === '1' || v === 'true') return true;
  if (v === '0' || v === 'false') return false;
  return null;
}

function parseCsvEnumParam(raw: unknown, allowed: Set<string>): string[] {
  if (typeof raw !== 'string' || !raw.trim()) return [];
  const seen = new Set<string>();
  for (const part of raw.split(',')) {
    const val = part.trim().toLowerCase();
    if (allowed.has(val)) seen.add(val);
  }
  return Array.from(seen);
}

export function normalizePageLimit(raw: unknown): number {
  if (raw === undefined || raw === null || raw === '') return WORKSPACE_PAGE_SIZE_DEFAULT;
  const num = Number(raw);
  if (!Number.isFinite(num)) return WORKSPACE_PAGE_SIZE_DEFAULT;
  const truncated = Math.trunc(num);
  if (truncated < 1) return WORKSPACE_PAGE_SIZE_DEFAULT;
  return Math.min(WORKSPACE_MAX_PAGE_SIZE, truncated);
}

export function buildProductPaginationLabel(
  offset: number,
  rowCount: number,
  total: number
): string {
  const safeTotal = Math.max(0, Math.trunc(Number(total) || 0));
  const safeCount = Math.max(0, Math.trunc(Number(rowCount) || 0));
  if (safeTotal === 0 || safeCount === 0) return `0 / ${safeTotal}`;
  const start = Math.max(0, Math.trunc(Number(offset) || 0)) + 1;
  const end = Math.min(safeTotal, start + safeCount - 1);
  return `${start}-${end} / ${safeTotal}`;
}

export function parseListPaginationParams(
  query: Record<string, unknown>
): ParsedPaginationParams {
  const q =
    typeof query.q === 'string' ? query.q.trim().slice(0, WORKSPACE_MAX_QUERY_LEN) : '';
  const limit = normalizePageLimit(query.limit);
  const rawOffset = Number(query.offset);
  const offset =
    Number.isFinite(rawOffset) && rawOffset >= 0
      ? Math.min(WORKSPACE_MAX_OFFSET, Math.trunc(rawOffset))
      : 0;

  // Owner decision #4: stockLots hides qtyOnHand = 0 by default; toggle shows empty lots
  const includeZero = parseBoolParam(query.includeZero) || parseBoolParam(query.showZero);
  const activeOnly = parseBoolParam(query.activeOnly);

  const categories = parseCsvEnumParam(query.category, VALID_PRODUCT_CATEGORIES);
  const category = categories[0] ?? '';

  const ownerships = parseCsvEnumParam(query.ownership, VALID_PRODUCT_OWNERSHIPS);
  const ownership = ownerships[0] ?? '';

  const rawTracking =
    typeof query.tracking === 'string' ? query.tracking.trim().toLowerCase() : '';
  const tracking: '' | 'lot' | 'none' =
    rawTracking === 'lot' || rawTracking === 'tracked'
      ? 'lot'
      : rawTracking === 'none' || rawTracking === 'untracked'
        ? 'none'
        : '';

  const canSell = parseOptionalBoolParam(query.canSell);
  const canPurchase = parseOptionalBoolParam(query.canPurchase);

  let archivedMode: 'active' | 'archived' | 'all' = 'active';
  const rawArchived =
    typeof query.archived === 'string'
      ? query.archived.trim().toLowerCase()
      : typeof query.archived === 'boolean'
        ? String(query.archived)
        : '';
  if (rawArchived === 'all' || parseBoolParam(query.includeArchived)) {
    archivedMode = 'all';
  } else if (rawArchived === '1' || rawArchived === 'true' || rawArchived === 'only') {
    archivedMode = 'archived';
  }

  const rawType = typeof query.type === 'string' ? query.type.trim().toLowerCase() : '';
  const partnerType = VALID_PARTNER_TYPES.has(rawType) ? rawType : '';

  const rawProdId = Number(query.productId);
  const productId = Number.isInteger(rawProdId) && rawProdId > 0 ? rawProdId : null;

  const location =
    typeof query.location === 'string' ? query.location.trim().slice(0, 100) : '';

  const rawStockStatus =
    typeof query.stockStatus === 'string' ? query.stockStatus.trim().toLowerCase() : '';
  const stockStatus = VALID_STOCK_STATUSES.has(rawStockStatus) ? rawStockStatus : '';

  const rawQcStatus = typeof query.qcStatus === 'string' ? query.qcStatus.trim().toLowerCase() : '';
  const qcStatus = VALID_QC_STATUSES.has(rawQcStatus) ? rawQcStatus : '';

  const rawSort = typeof query.sort === 'string' ? query.sort.trim().toLowerCase() : '';
  const sort: 'default' | 'fefo' | 'name' =
    rawSort === 'fefo' ? 'fefo' : rawSort === 'name' ? 'name' : 'default';

  return {
    q,
    limit,
    offset,
    includeZero,
    activeOnly,
    category,
    categories,
    ownership,
    ownerships,
    tracking,
    canSell,
    canPurchase,
    archivedMode,
    partnerType,
    productId,
    location,
    stockStatus,
    qcStatus,
    sort,
  };
}

// All schema FK references to products.id grouped under readable document labels.
// NOTE: `expenses` has no product_id column in the current schema.
export const PRODUCT_REFERENCE_SOURCES = [
  { key: 'boms', label: 'BoM' },
  { key: 'bom_lines', label: 'BoM' },
  { key: 'bom_byproducts', label: 'BoM' },
  { key: 'stock_lots', label: 'Stok Lot' },
  { key: 'stock_moves', label: 'Pergerakan Stok' },
  { key: 'stock_scraps', label: 'Scrap' },
  { key: 'mo_unbuilds', label: 'Unbuild' },
  { key: 'reorder_rules', label: 'Reorder Rule' },
  { key: 'sales_orders', label: 'Sales Order' },
  { key: 'sales_order_lines', label: 'Sales Order' },
  { key: 'delivery_instruction_lines', label: 'Delivery Instruction' },
  { key: 'internal_warehouse_do_lines', label: 'Internal DO' },
  { key: 'customer_delivery_order_lines', label: 'Delivery Order' },
  { key: 'manufacturing_orders', label: 'Manufacturing Order' },
  { key: 'mo_material_moves', label: 'Manufacturing Order' },
  { key: 'component_picking_lines', label: 'Component Picking' },
  { key: 'fg_receipt_transfers', label: 'FG Receipt' },
  { key: 'material_return_lines', label: 'Material Return' },
  { key: 'purchase_requests', label: 'Purchase Request' },
  { key: 'purchase_orders', label: 'Purchase Order' },
  { key: 'purchase_order_lines', label: 'Purchase Order' },
  { key: 'client_material_receipts', label: 'Client Material Receipt' },
  { key: 'goods_receipt_lines', label: 'Goods Receipt' },
  { key: 'qc_inspections', label: 'QC Inspection' },
  { key: 'qc_sorting_records', label: 'QC Sorting' },
  { key: 'reject_records', label: 'Reject Record' },
  { key: 'vendor_return_lines', label: 'Vendor Return' },
  { key: 'invoice_lines', label: 'Invoice' },
  { key: 'repair_orders', label: 'Repair Order' },
  { key: 'repair_order_lines', label: 'Repair Order' },
  { key: 'repair_order_operations', label: 'Repair Order' },
] as const;

export interface ProductDeleteBlockedItem {
  productId: number;
  sku: string;
  name: string;
  usedBy: string[];
}

export function evaluateProductDeleteBlockedItems(
  targetProducts: Array<{ id: number; sku: string; name: string }>,
  referenceHits: Array<{ productId: number; docLabel: string }>
): ProductDeleteBlockedItem[] {
  const refsByProduct = new Map<number, Set<string>>();
  for (const hit of referenceHits) {
    if (!Number.isInteger(hit.productId) || hit.productId <= 0 || !hit.docLabel) continue;
    let set = refsByProduct.get(hit.productId);
    if (!set) {
      set = new Set<string>();
      refsByProduct.set(hit.productId, set);
    }
    set.add(hit.docLabel);
  }
  const blocked: ProductDeleteBlockedItem[] = [];
  for (const p of targetProducts) {
    const used = refsByProduct.get(p.id);
    if (used && used.size > 0) {
      blocked.push({
        productId: p.id,
        sku: p.sku,
        name: p.name,
        usedBy: Array.from(used),
      });
    }
  }
  return blocked;
}

export function formatProductDeleteBlockedMessage(
  blocked: ProductDeleteBlockedItem[]
): string {
  if (blocked.length === 0) return '';
  if (blocked.length === 1) {
    const item = blocked[0];
    return `Produk [${item.sku}] ${item.name} tidak dapat dihapus karena masih digunakan di: ${item.usedBy.join(', ')}. Gunakan fitur Arsipkan sebagai gantinya.`;
  }
  const preview = blocked
    .slice(0, 5)
    .map((item) => `[${item.sku}] ${item.name} (${item.usedBy.join(', ')})`)
    .join('; ');
  const extra = blocked.length > 5 ? ` dan ${blocked.length - 5} produk lainnya` : '';
  return `${blocked.length} produk tidak dapat dihapus karena masih digunakan di transaksi/dokumen: ${preview}${extra}. Gunakan fitur Arsipkan sebagai gantinya.`;
}

// ============================================================================
// BOM LIST PARAMS, DELETE GUARDS & ROUND-TRIP CSV EXPORT (pure helpers)
// ============================================================================

export type BomStatusFilter = 'active' | 'draft' | 'archived';
export type BomTypeFilter = 'manufacture' | 'kit' | 'subcontract';
export type BomGroupByKey = '' | 'product_category' | 'bom_type' | 'dosage_form' | 'bpom_status';

export interface ParsedBomListParams {
  search: string;
  page: number;
  pageSize: number;
  limit: number;
  offset: number;
  statuses: BomStatusFilter[];
  bomTypes: BomTypeFilter[];
  dosageForms: string[];
  bpomStatuses: string[];
  groupBy: BomGroupByKey;
  activeOnly: boolean;
  productId: number | null;
}

const VALID_BOM_STATUS_FILTERS = new Set<BomStatusFilter>(['active', 'draft', 'archived']);
const VALID_BOM_TYPE_FILTERS = new Set<BomTypeFilter>(['manufacture', 'kit', 'subcontract']);
const VALID_BOM_GROUP_BY = new Set<BomGroupByKey>([
  'product_category',
  'bom_type',
  'dosage_form',
  'bpom_status',
]);

function canonicalOptionMap(options: readonly string[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const opt of options) map.set(opt.toLowerCase(), opt);
  return map;
}

const BOM_DOSAGE_CANONICAL = canonicalOptionMap(BOM_DOSAGE_FORM_OPTIONS);
const BOM_BPOM_CANONICAL = canonicalOptionMap(BOM_BPOM_STATUS_OPTIONS);

function pushCanonicalCsv(raw: string, map: Map<string, string>, target: Set<string>): void {
  for (const part of raw.split(',')) {
    const key = part.trim().replace(/\s+/g, ' ').toLowerCase();
    const match = map.get(key);
    if (match) target.add(match);
  }
}

export function parseBomListParams(query: Record<string, unknown>): ParsedBomListParams {
  const rawSearch =
    typeof query.search === 'string' && query.search.trim()
      ? query.search
      : typeof query.q === 'string'
        ? query.q
        : '';
  const search = rawSearch.trim().slice(0, WORKSPACE_MAX_QUERY_LEN);

  const rawPageSize = query.pageSize !== undefined && query.pageSize !== '' ? query.pageSize : query.limit;
  let pageSize = BOM_LIST_PAGE_SIZE;
  if (rawPageSize !== undefined && rawPageSize !== null && rawPageSize !== '') {
    const num = Number(rawPageSize);
    if (Number.isFinite(num) && Math.trunc(num) >= 1) {
      pageSize = Math.min(WORKSPACE_MAX_PAGE_SIZE, Math.trunc(num));
    }
  }

  let page = 1;
  let offset = 0;
  if (query.page !== undefined && query.page !== null && query.page !== '') {
    const rawPage = Number(query.page);
    if (Number.isFinite(rawPage) && Math.trunc(rawPage) >= 1) {
      page = Math.trunc(rawPage);
      offset = Math.min(WORKSPACE_MAX_OFFSET, (page - 1) * pageSize);
    }
  } else if (query.offset !== undefined && query.offset !== null && query.offset !== '') {
    const rawOffset = Number(query.offset);
    if (Number.isFinite(rawOffset) && rawOffset >= 0) {
      offset = Math.min(WORKSPACE_MAX_OFFSET, Math.trunc(rawOffset));
      page = Math.floor(offset / pageSize) + 1;
    }
  }

  const statuses = new Set<BomStatusFilter>();
  const bomTypes = new Set<BomTypeFilter>();
  const dosageForms = new Set<string>();
  const bpomStatuses = new Set<string>();

  if (typeof query.filter === 'string' && query.filter.trim()) {
    for (const tokenRaw of query.filter.split(',')) {
      const token = tokenRaw.trim();
      const lower = token.toLowerCase();
      if (VALID_BOM_STATUS_FILTERS.has(lower as BomStatusFilter)) {
        statuses.add(lower as BomStatusFilter);
      } else if (lower.startsWith('type_')) {
        const tVal = lower.slice(5) as BomTypeFilter;
        if (VALID_BOM_TYPE_FILTERS.has(tVal)) bomTypes.add(tVal);
      } else if (lower.startsWith('dosage_')) {
        const dMatch = BOM_DOSAGE_CANONICAL.get(token.slice(7).trim().replace(/\s+/g, ' ').toLowerCase());
        if (dMatch) dosageForms.add(dMatch);
      } else if (lower.startsWith('bpom_')) {
        const bMatch = BOM_BPOM_CANONICAL.get(token.slice(5).trim().replace(/\s+/g, ' ').toLowerCase());
        if (bMatch) bpomStatuses.add(bMatch);
      }
    }
  }

  if (typeof query.status === 'string' && query.status.trim()) {
    for (const part of query.status.split(',')) {
      const v = part.trim().toLowerCase() as BomStatusFilter;
      if (VALID_BOM_STATUS_FILTERS.has(v)) statuses.add(v);
    }
  }
  if (typeof query.bomType === 'string' && query.bomType.trim()) {
    for (const part of query.bomType.split(',')) {
      const v = part.trim().toLowerCase() as BomTypeFilter;
      if (VALID_BOM_TYPE_FILTERS.has(v)) bomTypes.add(v);
    }
  }
  if (typeof query.dosageForm === 'string' && query.dosageForm.trim()) {
    pushCanonicalCsv(query.dosageForm, BOM_DOSAGE_CANONICAL, dosageForms);
  }
  if (typeof query.bpomStatus === 'string' && query.bpomStatus.trim()) {
    pushCanonicalCsv(query.bpomStatus, BOM_BPOM_CANONICAL, bpomStatuses);
  }

  const rawGroupBy = typeof query.groupBy === 'string' ? query.groupBy.trim().toLowerCase() : '';
  const groupBy: BomGroupByKey = VALID_BOM_GROUP_BY.has(rawGroupBy as BomGroupByKey)
    ? (rawGroupBy as BomGroupByKey)
    : '';

  const activeOnly = parseBoolParam(query.activeOnly);
  const rawProdId = Number(query.productId);
  const productId = Number.isInteger(rawProdId) && rawProdId > 0 ? rawProdId : null;

  return {
    search,
    page,
    pageSize,
    limit: pageSize,
    offset,
    statuses: Array.from(statuses),
    bomTypes: Array.from(bomTypes),
    dosageForms: Array.from(dosageForms),
    bpomStatuses: Array.from(bpomStatuses),
    groupBy,
    activeOnly,
    productId,
  };
}

// All business-document FK references to boms.id that MUST block deletion with HTTP 409.
// Child tables owned by the BoM (bom_lines, bom_byproducts, bom_change_log, bom_operations)
// are deleted along with the BoM.
export const BOM_REFERENCE_SOURCES = [
  { key: 'manufacturing_orders', label: 'Manufacturing Order' },
  { key: 'sales_orders', label: 'Sales Order' },
  { key: 'sales_order_lines', label: 'Sales Order' },
  { key: 'mo_unbuilds', label: 'Unbuild' },
] as const;

export interface BomDeleteBlockedItem {
  bomId: number;
  code: string;
  productName: string;
  usedBy: string[];
}

export function evaluateBomDeleteBlockedItems(
  targetBoms: Array<{ id: number; code: string; productName: string }>,
  referenceHits: Array<{ bomId: number; docLabel: string }>
): BomDeleteBlockedItem[] {
  const refsByBom = new Map<number, Set<string>>();
  for (const hit of referenceHits) {
    if (!Number.isInteger(hit.bomId) || hit.bomId <= 0 || !hit.docLabel) continue;
    let set = refsByBom.get(hit.bomId);
    if (!set) {
      set = new Set<string>();
      refsByBom.set(hit.bomId, set);
    }
    set.add(hit.docLabel);
  }
  const blocked: BomDeleteBlockedItem[] = [];
  for (const b of targetBoms) {
    const used = refsByBom.get(b.id);
    if (used && used.size > 0) {
      blocked.push({
        bomId: b.id,
        code: b.code,
        productName: b.productName,
        usedBy: Array.from(used),
      });
    }
  }
  return blocked;
}

export function formatBomDeleteBlockedMessage(blocked: BomDeleteBlockedItem[]): string {
  if (blocked.length === 0) return '';
  if (blocked.length === 1) {
    const item = blocked[0];
    return `BoM ${item.code} (${item.productName}) tidak dapat dihapus karena masih digunakan di: ${item.usedBy.join(', ')}. Gunakan fitur Arsipkan sebagai gantinya.`;
  }
  const preview = blocked
    .slice(0, 5)
    .map((item) => `${item.code} (${item.usedBy.join(', ')})`)
    .join('; ');
  const extra = blocked.length > 5 ? ` dan ${blocked.length - 5} BoM lainnya` : '';
  return `${blocked.length} BoM tidak dapat dihapus karena masih digunakan di transaksi/dokumen: ${preview}${extra}. Gunakan fitur Arsipkan sebagai gantinya.`;
}

export interface BomExportRecord {
  id: number;
  externalId?: string | null;
  code: string;
  productSku: string;
  productName: string;
  batchSize: string | number;
  uom: string;
  bomType: string;
  dosageForm: string;
  bpomStatus: string;
  lines: Array<{
    componentSku: string;
    componentName: string;
    qtyPerBatch: string | number;
    componentUom: string;
  }>;
}

function csvEscapeCell(val: unknown): string {
  const s = val === null || val === undefined ? '' : String(val);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function formatBomTypeForOdooExport(bomType: string): string {
  const lower = String(bomType || 'manufacture').trim().toLowerCase();
  if (lower === 'kit' || lower === 'phantom') return 'Kit';
  if (lower === 'subcontract' || lower === 'subcontracting') return 'Subcontracting';
  return 'Manufacture this product';
}

export function allocateDuplicateBomCode(
  baseCode: string,
  existingCodesLower: Set<string>
): string {
  const cleaned = String(baseCode || 'BOM').trim() || 'BOM';
  const stem = cleaned.replace(/-COPY(?:-\d+)?$/i, '') || cleaned;
  const firstCandidate = `${stem}-COPY`;
  if (!existingCodesLower.has(firstCandidate.toLowerCase())) {
    return firstCandidate;
  }
  let suffix = 2;
  while (existingCodesLower.has(`${stem}-COPY-${suffix}`.toLowerCase())) {
    suffix += 1;
  }
  return `${stem}-COPY-${suffix}`;
}

export type BomSupplySourceValue = 'factory_stock' | 'client_provided' | 'trading_owned';
export type BomConsumptionValue = 'flexible' | 'warning' | 'strict';
export type BomTypeValue = 'manufacture' | 'kit' | 'subcontract';

export interface BomEditProductInfo {
  id: number;
  sku: string;
  name: string;
  uom: string;
}

export interface BomEditPartnerInfo {
  id: number;
  name: string;
}

export interface BomEditLineInput {
  id?: number | null;
  componentId: number;
  qtyPerBatch: number;
  allowancePct: number;
  supplySource: BomSupplySourceValue;
  alternativeGroup: string | null;
  notes: string | null;
  uom?: string | null;
}

export interface ValidatedBomEditPayload {
  batchSize?: number;
  bomType?: BomTypeValue;
  clientId?: number | null;
  dosageForm?: string;
  bpomStatus?: string;
  consumption?: BomConsumptionValue;
  lines?: BomEditLineInput[];
}

export interface BomEditValidationResult {
  ok: true;
  data: ValidatedBomEditPayload;
}

export interface BomEditValidationError {
  ok: false;
  status: number;
  code: string;
  messageKey: string;
  error: string;
}

export interface BomEditChangeItem {
  fieldName: string;
  oldValue: string;
  newValue: string;
  summary: string;
}

export interface BomEditSnapshot {
  batchSize: number;
  bomType: string;
  clientId: number | null;
  dosageForm: string;
  bpomStatus: string;
  consumption: string;
  lines: Array<{
    id?: number | null;
    componentId: number;
    qtyPerBatch: number;
    allowancePct: number;
    supplySource: string;
    alternativeGroup: string | null;
    notes: string | null;
  }>;
}

const VALID_BOM_SUPPLY_SOURCES = new Set<string>([
  'factory_stock',
  'client_provided',
  'trading_owned',
]);
const VALID_BOM_CONSUMPTIONS = new Set<string>(['flexible', 'warning', 'strict']);

export function isBomReadOnlyForEdit(versionStatus?: string | null): boolean {
  return String(versionStatus || '').trim().toLowerCase() === 'archived';
}

function formatBomProdLabel(
  productId: number,
  productsById: Map<number, BomEditProductInfo>
): string {
  const p = productsById.get(productId);
  if (!p) return `Komponen #${productId}`;
  const sku = String(p.sku || '').trim();
  return sku ? `[${sku}] ${p.name}` : p.name;
}

function formatBomConsumptionLabel(mode: string): string {
  const m = String(mode || 'flexible').toLowerCase();
  if (m === 'warning') return 'Allowed with warning';
  if (m === 'strict') return 'Blocked';
  return 'Allowed';
}

function formatBomSupplySourceLabel(src: string): string {
  const s = String(src || 'factory_stock').toLowerCase();
  if (s === 'client_provided') return 'Client Provided';
  if (s === 'trading_owned') return 'Trading Owned';
  return 'Factory Stock';
}

function formatBomQtyNum(val: number): string {
  if (!Number.isFinite(val)) return '0';
  return Number(val.toFixed(3)).toString();
}

export function validateBomEditPayload(
  ctx: {
    finishedProductId: number;
    currentVersionStatus?: string | null;
    currentBomType?: string | null;
    currentDosageForm?: string | null;
    currentBpomStatus?: string | null;
    productsById: Map<number, BomEditProductInfo>;
  },
  rawBody: Record<string, unknown>
): BomEditValidationResult | BomEditValidationError {
  if (isBomReadOnlyForEdit(ctx.currentVersionStatus)) {
    return {
      ok: false,
      status: 409,
      code: 'BOM_ARCHIVED_READONLY',
      messageKey: 'err.bom.archivedReadOnly',
      error: 'BoM yang berstatus Archived bersifat hanya-baca dan tidak dapat diubah.',
    };
  }

  const out: ValidatedBomEditPayload = {};

  if (Object.prototype.hasOwnProperty.call(rawBody, 'batchSize')) {
    const qty = Number(rawBody.batchSize);
    if (!Number.isFinite(qty) || qty <= 0) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_BATCH_SIZE',
        messageKey: 'err.bom.invalidBatchSize',
        error: 'Quantity (batch basis) harus lebih besar dari 0.',
      };
    }
    out.batchSize = Number(qty.toFixed(2));
  }

  if (Object.prototype.hasOwnProperty.call(rawBody, 'bomType')) {
    const nextType = String(rawBody.bomType || '').trim().toLowerCase();
    const curType = String(ctx.currentBomType || 'manufacture').trim().toLowerCase();
    const allowed =
      nextType === 'manufacture' ||
      nextType === 'kit' ||
      (nextType === 'subcontract' && curType === 'subcontract');
    if (!allowed) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_BOM_TYPE',
        messageKey: 'err.bom.invalidBomType',
        error: 'BoM Type harus manufacture atau kit.',
      };
    }
    out.bomType = nextType as BomTypeValue;
  }

  if (Object.prototype.hasOwnProperty.call(rawBody, 'clientId')) {
    if (rawBody.clientId === null || rawBody.clientId === '' || rawBody.clientId === undefined) {
      out.clientId = null;
    } else {
      const cid = Number(rawBody.clientId);
      if (!Number.isInteger(cid) || cid <= 0) {
        return {
          ok: false,
          status: 400,
          code: 'INVALID_CLIENT_ID',
          messageKey: 'err.bom.invalidClient',
          error: 'Client owner tidak valid.',
        };
      }
      out.clientId = cid;
    }
  }

  if (Object.prototype.hasOwnProperty.call(rawBody, 'dosageForm')) {
    const rawDosage = String(rawBody.dosageForm || '').trim();
    const curDosage = String(ctx.currentDosageForm || '').trim();
    const matched = BOM_DOSAGE_FORM_OPTIONS.find(
      (opt) => opt.toLowerCase() === rawDosage.toLowerCase()
    );
    if (matched) {
      out.dosageForm = matched;
    } else if (rawDosage && rawDosage.toLowerCase() === curDosage.toLowerCase()) {
      out.dosageForm = curDosage;
    } else {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_DOSAGE_FORM',
        messageKey: 'err.bom.invalidDosageForm',
        error: `Dosage form "${rawDosage}" tidak valid. Pilihan sah: ${BOM_DOSAGE_FORM_OPTIONS.join(', ')}.`,
      };
    }
  }

  if (Object.prototype.hasOwnProperty.call(rawBody, 'bpomStatus')) {
    const rawBpom = String(rawBody.bpomStatus || '').trim();
    const curBpom = String(ctx.currentBpomStatus || '').trim();
    const matched = BOM_BPOM_STATUS_OPTIONS.find(
      (opt) => opt.toLowerCase() === rawBpom.toLowerCase()
    );
    if (matched) {
      out.bpomStatus = matched;
    } else if (rawBpom && rawBpom.toLowerCase() === curBpom.toLowerCase()) {
      out.bpomStatus = curBpom;
    } else {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_BPOM_STATUS',
        messageKey: 'err.bom.invalidBpomStatus',
        error: `Status BPOM "${rawBpom}" tidak valid. Pilihan sah: ${BOM_BPOM_STATUS_OPTIONS.join(', ')}.`,
      };
    }
  }

  if (Object.prototype.hasOwnProperty.call(rawBody, 'consumption')) {
    const cons = String(rawBody.consumption || '').trim().toLowerCase();
    if (!VALID_BOM_CONSUMPTIONS.has(cons)) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_CONSUMPTION',
        messageKey: 'err.bom.invalidConsumption',
        error: 'Consumption control harus salah satu dari: flexible, warning, strict.',
      };
    }
    out.consumption = cons as BomConsumptionValue;
  }

  if (Object.prototype.hasOwnProperty.call(rawBody, 'lines')) {
    if (!Array.isArray(rawBody.lines) || rawBody.lines.length === 0) {
      return {
        ok: false,
        status: 400,
        code: 'EMPTY_LINES',
        messageKey: 'err.bom.emptyLines',
        error: 'BoM harus memiliki minimal 1 baris komponen.',
      };
    }

    const parsedLines: BomEditLineInput[] = [];
    const seenByComp = new Map<number, Array<{ rowNum: number; altGroup: string | null }>>();

    for (let i = 0; i < rawBody.lines.length; i += 1) {
      const rowNum = i + 1;
      const rawLine =
        rawBody.lines[i] && typeof rawBody.lines[i] === 'object'
          ? (rawBody.lines[i] as Record<string, unknown>)
          : {};
      const componentId = Number(rawLine.componentId);
      if (!Number.isInteger(componentId) || componentId <= 0) {
        return {
          ok: false,
          status: 400,
          code: 'COMPONENT_NOT_FOUND',
          messageKey: 'err.bom.componentNotFound',
          error: `Baris ${rowNum}: komponen belum dipilih atau tidak valid.`,
        };
      }
      const product = ctx.productsById.get(componentId);
      if (!product) {
        return {
          ok: false,
          status: 400,
          code: 'COMPONENT_NOT_FOUND',
          messageKey: 'err.bom.componentNotFound',
          error: `Baris ${rowNum}: produk komponen tidak ditemukan atau tidak dapat diakses perusahaan aktif.`,
        };
      }
      if (componentId === ctx.finishedProductId) {
        return {
          ok: false,
          status: 400,
          code: 'SELF_COMPONENT',
          messageKey: 'err.bom.selfComponent',
          error: `Baris ${rowNum}: produk jadi ${formatBomProdLabel(componentId, ctx.productsById)} tidak boleh menjadi komponennya sendiri.`,
        };
      }

      const qtyPerBatch = Number(rawLine.qtyPerBatch);
      if (!Number.isFinite(qtyPerBatch) || qtyPerBatch <= 0) {
        return {
          ok: false,
          status: 400,
          code: 'INVALID_LINE_QTY',
          messageKey: 'err.bom.lineQtyPositive',
          error: `Baris ${rowNum} (${formatBomProdLabel(componentId, ctx.productsById)}): jumlah komponen harus lebih besar dari 0.`,
        };
      }

      const rawAllow =
        rawLine.allowancePct === undefined || rawLine.allowancePct === null || rawLine.allowancePct === ''
          ? 0
          : Number(rawLine.allowancePct);
      if (!Number.isFinite(rawAllow) || rawAllow < 0 || rawAllow > 100) {
        return {
          ok: false,
          status: 400,
          code: 'INVALID_ALLOWANCE',
          messageKey: 'err.bom.invalidAllowance',
          error: `Baris ${rowNum} (${formatBomProdLabel(componentId, ctx.productsById)}): allowance harus di antara 0 dan 100%.`,
        };
      }

      const supplySource = String(rawLine.supplySource || 'factory_stock').trim().toLowerCase();
      if (!VALID_BOM_SUPPLY_SOURCES.has(supplySource)) {
        return {
          ok: false,
          status: 400,
          code: 'INVALID_SUPPLY_SOURCE',
          messageKey: 'err.bom.invalidSupplySource',
          error: `Baris ${rowNum}: supply source tidak valid.`,
        };
      }

      const providedUom = rawLine.uom !== undefined && rawLine.uom !== null ? String(rawLine.uom).trim() : '';
      if (providedUom) {
        const expectedUom = String(product.uom || '').trim();
        if (providedUom.toLowerCase() !== expectedUom.toLowerCase()) {
          return {
            ok: false,
            status: 400,
            code: 'UOM_MISMATCH',
            messageKey: 'err.bom.uomMismatch',
            error: `Baris ${rowNum} (${formatBomProdLabel(componentId, ctx.productsById)}): satuan "${providedUom}" harus sama dengan satuan produk (${expectedUom}). Tidak ada konversi satuan otomatis.`,
          };
        }
      }

      const altRaw =
        rawLine.alternativeGroup === undefined || rawLine.alternativeGroup === null
          ? ''
          : String(rawLine.alternativeGroup).trim();
      const alternativeGroup = altRaw.length > 0 ? altRaw : null;
      const notesRaw =
        rawLine.notes === undefined || rawLine.notes === null ? '' : String(rawLine.notes).trim();
      const notes = notesRaw.length > 0 ? notesRaw : null;
      const lineIdRaw = Number(rawLine.id);
      const id = Number.isInteger(lineIdRaw) && lineIdRaw > 0 ? lineIdRaw : null;

      const list = seenByComp.get(componentId) || [];
      list.push({ rowNum, altGroup: alternativeGroup });
      seenByComp.set(componentId, list);

      parsedLines.push({
        id,
        componentId,
        qtyPerBatch: Number(qtyPerBatch.toFixed(3)),
        allowancePct: Number(rawAllow.toFixed(2)),
        supplySource: supplySource as BomSupplySourceValue,
        alternativeGroup,
        notes,
        uom: product.uom,
      });
    }

    // Duplicate component rule: allowed ONLY if all occurrences share the same non-empty alternative_group
    for (const [compId, occurrences] of seenByComp.entries()) {
      if (occurrences.length <= 1) continue;
      const groups = new Set(occurrences.map((o) => (o.altGroup || '').toLowerCase()));
      const hasEmpty = occurrences.some((o) => !o.altGroup);
      if (hasEmpty || groups.size > 1) {
        return {
          ok: false,
          status: 400,
          code: 'DUPLICATE_COMPONENT',
          messageKey: 'err.bom.duplicateComponent',
          error: `Komponen ganda ${formatBomProdLabel(compId, ctx.productsById)} hanya diperbolehkan bila seluruh barisnya berada di alternative group yang sama.`,
        };
      }
    }

    out.lines = parsedLines;
  }

  return { ok: true, data: out };
}

export function buildBomEditDiff(
  before: BomEditSnapshot,
  after: BomEditSnapshot,
  lookups: {
    productsById: Map<number, BomEditProductInfo>;
    partnersById: Map<number, BomEditPartnerInfo>;
  }
): { changes: BomEditChangeItem[]; summary: string; linesChanged: boolean; orderChanged: boolean } {
  const changes: BomEditChangeItem[] = [];
  const push = (fieldName: string, oldValue: string, newValue: string, summary?: string) => {
    changes.push({
      fieldName,
      oldValue,
      newValue,
      summary: summary || `${fieldName}: ${oldValue} -> ${newValue}`,
    });
  };

  if (Number(before.batchSize) !== Number(after.batchSize)) {
    push(
      'Quantity (Batch Basis)',
      formatBomQtyNum(Number(before.batchSize)),
      formatBomQtyNum(Number(after.batchSize))
    );
  }
  if (String(before.bomType || '') !== String(after.bomType || '')) {
    push('BoM Type', String(before.bomType || 'manufacture'), String(after.bomType || 'manufacture'));
  }
  if ((before.clientId ?? null) !== (after.clientId ?? null)) {
    const oldPartner = before.clientId
      ? lookups.partnersById.get(before.clientId)?.name || 'Mitra sebelumnya'
      : 'General Formula';
    const newPartner = after.clientId
      ? lookups.partnersById.get(after.clientId)?.name || 'Mitra baru'
      : 'General Formula';
    push('Client Owner', oldPartner, newPartner);
  }
  if (String(before.dosageForm || '') !== String(after.dosageForm || '')) {
    push('Dosage Form', String(before.dosageForm || '—'), String(after.dosageForm || '—'));
  }
  if (String(before.bpomStatus || '') !== String(after.bpomStatus || '')) {
    push('BPOM Status', String(before.bpomStatus || '—'), String(after.bpomStatus || '—'));
  }
  if (String(before.consumption || 'flexible') !== String(after.consumption || 'flexible')) {
    push(
      'Consumption Control',
      formatBomConsumptionLabel(before.consumption),
      formatBomConsumptionLabel(after.consumption)
    );
  }

  const formatLineDesc = (ln: BomEditSnapshot['lines'][number]) => {
    const prod = lookups.productsById.get(ln.componentId);
    const label = formatBomProdLabel(ln.componentId, lookups.productsById);
    const uom = prod?.uom ? ` ${prod.uom}` : '';
    const alt = ln.alternativeGroup ? `, alt: ${ln.alternativeGroup}` : '';
    return `${label}: ${formatBomQtyNum(Number(ln.qtyPerBatch))}${uom} (${formatBomSupplySourceLabel(ln.supplySource)}, allow ${Number(ln.allowancePct || 0).toFixed(2)}%${alt})`;
  };

  let linesChanged = false;
  let orderChanged = false;
  const beforeById = new Map<number, BomEditSnapshot['lines'][number]>();
  for (const b of before.lines) {
    if (typeof b.id === 'number' && b.id > 0) beforeById.set(b.id, b);
  }

  const matchedBeforeIds = new Set<number>();
  const matchedPairs: Array<{
    beforeLine: BomEditSnapshot['lines'][number];
    afterLine: BomEditSnapshot['lines'][number];
    beforeIdx: number;
    afterIdx: number;
  }> = [];
  const beforeIndexById = new Map<number, number>();
  before.lines.forEach((b, idx) => {
    if (typeof b.id === 'number' && b.id > 0) beforeIndexById.set(b.id, idx);
  });

  const unmatchedAfterIndices: number[] = [];
  after.lines.forEach((a, afterIdx) => {
    if (typeof a.id === 'number' && a.id > 0 && beforeById.has(a.id) && !matchedBeforeIds.has(a.id)) {
      const b = beforeById.get(a.id)!;
      matchedBeforeIds.add(a.id);
      matchedPairs.push({
        beforeLine: b,
        afterLine: a,
        beforeIdx: beforeIndexById.get(a.id) ?? 0,
        afterIdx,
      });
    } else {
      unmatchedAfterIndices.push(afterIdx);
    }
  });

  const unmatchedBeforeIndices: number[] = [];
  before.lines.forEach((b, idx) => {
    const bid = typeof b.id === 'number' && b.id > 0 ? b.id : -1;
    if (bid < 0 || !matchedBeforeIds.has(bid)) {
      unmatchedBeforeIndices.push(idx);
    }
  });

  // Fallback match by componentId for lines submitted without id
  const stillUnmatchedAfter: number[] = [];
  const usedBeforeUnmatched = new Set<number>();
  for (const aIdx of unmatchedAfterIndices) {
    const a = after.lines[aIdx];
    const matchBIdx = unmatchedBeforeIndices.find(
      (bIdx) => !usedBeforeUnmatched.has(bIdx) && before.lines[bIdx].componentId === a.componentId
    );
    if (matchBIdx !== undefined) {
      usedBeforeUnmatched.add(matchBIdx);
      matchedPairs.push({
        beforeLine: before.lines[matchBIdx],
        afterLine: a,
        beforeIdx: matchBIdx,
        afterIdx: aIdx,
      });
    } else {
      stillUnmatchedAfter.push(aIdx);
    }
  }
  const stillUnmatchedBefore = unmatchedBeforeIndices.filter((bIdx) => !usedBeforeUnmatched.has(bIdx));

  // Record removed lines
  for (const bIdx of stillUnmatchedBefore) {
    linesChanged = true;
    const b = before.lines[bIdx];
    const desc = formatLineDesc(b);
    push('Component -', desc, '—', `Hapus komponen ${desc}`);
  }

  // Record added lines
  for (const aIdx of stillUnmatchedAfter) {
    linesChanged = true;
    const a = after.lines[aIdx];
    const desc = formatLineDesc(a);
    push('Component +', '—', desc, `Tambah komponen ${desc}`);
  }

  // Record modified matched lines
  for (const pair of matchedPairs) {
    const b = pair.beforeLine;
    const a = pair.afterLine;
    const oldParts: string[] = [];
    const newParts: string[] = [];
    const prod = lookups.productsById.get(a.componentId);
    const compLabel = formatBomProdLabel(a.componentId, lookups.productsById);
    const uom = prod?.uom ? ` ${prod.uom}` : '';

    if (b.componentId !== a.componentId) {
      oldParts.push(formatBomProdLabel(b.componentId, lookups.productsById));
      newParts.push(compLabel);
    }
    if (Number(b.qtyPerBatch) !== Number(a.qtyPerBatch)) {
      oldParts.push(`qty ${formatBomQtyNum(Number(b.qtyPerBatch))}${uom}`);
      newParts.push(`qty ${formatBomQtyNum(Number(a.qtyPerBatch))}${uom}`);
    }
    if (Number(b.allowancePct || 0) !== Number(a.allowancePct || 0)) {
      oldParts.push(`allow ${Number(b.allowancePct || 0).toFixed(2)}%`);
      newParts.push(`allow ${Number(a.allowancePct || 0).toFixed(2)}%`);
    }
    if (String(b.supplySource || 'factory_stock') !== String(a.supplySource || 'factory_stock')) {
      oldParts.push(formatBomSupplySourceLabel(b.supplySource));
      newParts.push(formatBomSupplySourceLabel(a.supplySource));
    }
    if ((b.alternativeGroup || null) !== (a.alternativeGroup || null)) {
      oldParts.push(`alt ${b.alternativeGroup || '—'}`);
      newParts.push(`alt ${a.alternativeGroup || '—'}`);
    }
    if ((b.notes || null) !== (a.notes || null)) {
      oldParts.push(`catatan "${b.notes || '—'}"`);
      newParts.push(`catatan "${a.notes || '—'}"`);
    }
    if (oldParts.length > 0) {
      linesChanged = true;
      push(
        'Component ~',
        `${compLabel}: ${oldParts.join(', ')}`,
        `${compLabel}: ${newParts.join(', ')}`,
        `Ubah ${compLabel}: ${oldParts.join(', ')} -> ${newParts.join(', ')}`
      );
    }
  }

  // Detect relative order changes among surviving matched lines
  if (matchedPairs.length > 1) {
    const byBefore = [...matchedPairs].sort((x, y) => x.beforeIdx - y.beforeIdx);
    const byAfter = [...matchedPairs].sort((x, y) => x.afterIdx - y.afterIdx);
    const moved = byBefore.some((pair, i) => byAfter[i] !== pair);
    if (moved) {
      orderChanged = true;
      linesChanged = true;
      const oldOrder = byBefore
        .map((p, i) => `${i + 1}. ${formatBomProdLabel(p.beforeLine.componentId, lookups.productsById)}`)
        .join(' | ');
      const newOrder = byAfter
        .map((p, i) => `${i + 1}. ${formatBomProdLabel(p.afterLine.componentId, lookups.productsById)}`)
        .join(' | ');
      push('Component Order', oldOrder, newOrder, `Urutan komponen diubah`);
    }
  }

  const summary =
    changes.length === 0
      ? 'Tidak ada perubahan'
      : changes.map((c) => c.summary).join('; ').slice(0, 480);

  return { changes, summary, linesChanged, orderChanged };
}

export function formatBomExportCsv(rows: BomExportRecord[]): string {
  const linesOut: string[] = [BOM_TEMPLATE_HEADERS.map(csvEscapeCell).join(',')];
  for (const bom of rows) {
    const extId = (bom.externalId && bom.externalId.trim()) || bom.code;
    const productRef = `[${bom.productSku}] ${bom.productName}`;
    const qtyNum = Number(bom.batchSize);
    const qtyStr = Number.isFinite(qtyNum) ? String(qtyNum) : String(bom.batchSize || '');
    const typeLabel = formatBomTypeForOdooExport(bom.bomType);
    const comps = bom.lines || [];

    if (comps.length === 0) {
      linesOut.push(
        [
          extId,
          productRef,
          qtyStr,
          bom.uom,
          typeLabel,
          bom.dosageForm,
          bom.bpomStatus,
          '',
          '',
          '',
        ]
          .map(csvEscapeCell)
          .join(',')
      );
      continue;
    }

    for (let i = 0; i < comps.length; i++) {
      const comp = comps[i];
      const compRef = `[${comp.componentSku}] ${comp.componentName}`;
      const compQtyNum = Number(comp.qtyPerBatch);
      const compQtyStr = Number.isFinite(compQtyNum)
        ? String(compQtyNum)
        : String(comp.qtyPerBatch || '');
      if (i === 0) {
        linesOut.push(
          [
            extId,
            productRef,
            qtyStr,
            bom.uom,
            typeLabel,
            bom.dosageForm,
            bom.bpomStatus,
            compRef,
            compQtyStr,
            comp.componentUom,
          ]
            .map(csvEscapeCell)
            .join(',')
        );
      } else {
        linesOut.push(
          ['', '', '', '', '', '', '', compRef, compQtyStr, comp.componentUom]
            .map(csvEscapeCell)
            .join(',')
        );
      }
    }
  }
  return `\uFEFF${linesOut.join('\n')}\n`;
}

export function buildPaginatedResponse<
  T,
  E extends Record<string, unknown> = Record<string, never>,
>(
  rows: T[],
  total: number,
  limit: number,
  offset: number,
  extra?: E
): {
  items: T[];
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
  pageSizeOptions: number[];
} & Partial<E> {
  return {
    items: rows,
    total,
    limit,
    offset,
    hasMore: offset + rows.length < total,
    pageSizeOptions: [...WORKSPACE_PAGE_SIZE_OPTIONS],
    ...(extra ?? {}),
  } as {
    items: T[];
    total: number;
    limit: number;
    offset: number;
    hasMore: boolean;
    pageSizeOptions: number[];
  } & Partial<E>;
}

function getRequestScope(req: AuthRequest): LookupCompanyScope {
  const companyId = req.activeCompanyId!;
  const scopeCompanyIds =
    req.selectedCompanyIds && req.selectedCompanyIds.length > 0
      ? req.selectedCompanyIds
      : [companyId];
  return {
    workspaceUserId: req.workspaceUserId!,
    scopeCompanyIds,
  };
}

function requireStrictEntitySourcePermission(entity: LookupEntity, defaultSource: LookupSource) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    const rawSource =
      typeof req.query.source === 'string' && req.query.source.trim()
        ? req.query.source.trim()
        : defaultSource;
    const resolved = resolveLookupPermissionRequirement(entity, rawSource);
    if (!resolved.ok) {
      return res.status(resolved.status).json({ code: resolved.code, error: resolved.error });
    }
    if (!hasCompanyPermission(req, resolved.requirement)) {
      return res.status(403).json({
        code: 'PERMISSION_DENIED',
        error: `Anda tidak memiliki izin "${resolved.requirement.module}:${resolved.requirement.action || 'view'}" untuk mengakses daftar "${entity}".`,
      });
    }
    return next();
  };
}

// ============================================================================
// SHELL COUNTS (fast parameterized COUNT(*) queries inside RLS transaction)
// ============================================================================

export async function getWorkspaceShellCounts(
  workspaceUserId: number,
  scopeCompanyIds: number[]
): Promise<WorkspaceShellCounts> {
  const companyIds = scopeCompanyIds.filter((id) => Number.isInteger(id) && id > 0);
  if (companyIds.length === 0) {
    return {
      products: 0,
      partners: 0,
      boms: 0,
      stockLots: 0,
      stockLotsInStock: 0,
      salesOrdersOpen: 0,
      purchaseOrdersOpen: 0,
      manufacturingOrdersActive: 0,
      invoicesUnpaid: 0,
      qcPending: 0,
      repairOpen: 0,
    };
  }

  const results = await runDbTasks([
    () =>
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(products)
        .where(
          and(
            eq(products.userId, workspaceUserId),
            eq(products.isActive, true),
            or(inArray(products.companyId, companyIds), eq(products.isShared, true))
          )
        ),
    () =>
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(partners)
        .where(
          and(
            eq(partners.userId, workspaceUserId),
            or(inArray(partners.companyId, companyIds), eq(partners.isShared, true))
          )
        ),
    () =>
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(boms)
        .where(
          and(
            eq(boms.userId, workspaceUserId),
            or(inArray(boms.companyId, companyIds), eq(boms.isShared, true))
          )
        ),
    () =>
      db
        .select({
          total: sql<number>`count(*)::int`,
          inStock: sql<number>`count(*) filter (where ${stockLots.qtyOnHand}::numeric > 0)::int`,
        })
        .from(stockLots)
        .where(
          and(
            eq(stockLots.userId, workspaceUserId),
            or(
              inArray(stockLots.companyId, companyIds),
              inArray(stockLots.physicalCompanyId, companyIds),
              inArray(stockLots.ownerCompanyId, companyIds)
            )
          )
        ),
    () =>
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(salesOrders)
        .where(
          and(
            eq(salesOrders.userId, workspaceUserId),
            inArray(salesOrders.companyId, companyIds),
            notInArray(salesOrders.state, ['done', 'cancelled', 'cancel'])
          )
        ),
    () =>
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(purchaseOrders)
        .where(
          and(
            eq(purchaseOrders.userId, workspaceUserId),
            inArray(purchaseOrders.companyId, companyIds),
            notInArray(purchaseOrders.state, ['done', 'received', 'cancelled', 'cancel'])
          )
        ),
    () =>
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(manufacturingOrders)
        .where(
          and(
            eq(manufacturingOrders.userId, workspaceUserId),
            inArray(manufacturingOrders.companyId, companyIds),
            notInArray(manufacturingOrders.state, ['done', 'cancel'])
          )
        ),
    () =>
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(invoices)
        .where(
          and(
            eq(invoices.userId, workspaceUserId),
            inArray(invoices.companyId, companyIds),
            ne(invoices.state, 'cancelled'),
            sql`COALESCE(${invoices.residualAmount}, ${invoices.amount} + ${invoices.taxAmount} - ${invoices.amountPaid}) > 0`
          )
        ),
    () =>
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(qcInspections)
        .where(
          and(
            inArray(qcInspections.companyId, companyIds),
            eq(qcInspections.workflowStatus, 'pending')
          )
        ),
    () =>
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(repairOrders)
        .where(
          and(
            inArray(repairOrders.companyId, companyIds),
            notInArray(repairOrders.state, ['done', 'cancel'])
          )
        ),
  ]);

  return {
    products: Number(results[0][0]?.count ?? 0),
    partners: Number(results[1][0]?.count ?? 0),
    boms: Number(results[2][0]?.count ?? 0),
    stockLots: Number((results[3][0] as { total?: number })?.total ?? 0),
    stockLotsInStock: Number((results[3][0] as { inStock?: number })?.inStock ?? 0),
    salesOrdersOpen: Number(results[4][0]?.count ?? 0),
    purchaseOrdersOpen: Number(results[5][0]?.count ?? 0),
    manufacturingOrdersActive: Number(results[6][0]?.count ?? 0),
    invoicesUnpaid: Number(results[7][0]?.count ?? 0),
    qcPending: Number(results[8][0]?.count ?? 0),
    repairOpen: Number(results[9][0]?.count ?? 0),
  };
}

// ============================================================================
// PAGINATED MASTER LIST ROUTERS (/api/products, /api/partners, /api/boms, /api/inventory/lots)
// ============================================================================

function buildProductsFilterConditions(
  scope: LookupCompanyScope,
  params: ParsedPaginationParams
): SQL[] {
  const conditions: SQL[] = [
    eq(products.userId, scope.workspaceUserId),
    or(inArray(products.companyId, scope.scopeCompanyIds), eq(products.isShared, true))!,
  ];
  if (params.archivedMode === 'active') {
    conditions.push(eq(products.isActive, true));
  } else if (params.archivedMode === 'archived') {
    conditions.push(eq(products.isActive, false));
  }
  if (params.categories.length === 1) {
    conditions.push(eq(products.category, params.categories[0]));
  } else if (params.categories.length > 1) {
    conditions.push(inArray(products.category, params.categories));
  }
  if (params.ownerships.length === 1) {
    conditions.push(eq(products.ownership, params.ownerships[0]));
  } else if (params.ownerships.length > 1) {
    conditions.push(inArray(products.ownership, params.ownerships));
  }
  if (params.tracking === 'lot') {
    conditions.push(eq(products.requiresLot, true));
  } else if (params.tracking === 'none') {
    conditions.push(eq(products.requiresLot, false));
  }
  if (params.canSell !== null) {
    conditions.push(eq(products.canSell, params.canSell));
  }
  if (params.canPurchase !== null) {
    conditions.push(eq(products.canPurchase, params.canPurchase));
  }
  if (params.q.length >= 1) {
    const contains = `%${escapeLikePattern(params.q)}%`;
    conditions.push(
      or(
        ilike(products.name, contains),
        ilike(products.sku, contains),
        ilike(products.barcode, contains)
      )!
    );
  }
  return conditions;
}

async function resolveTargetProductsForBulkAction(
  scope: LookupCompanyScope,
  body: Record<string, unknown>
): Promise<Array<{ id: number; sku: string; name: string }>> {
  const selectAll = Boolean(body.selectAll);
  const scopeWhere = and(
    eq(products.userId, scope.workspaceUserId),
    or(inArray(products.companyId, scope.scopeCompanyIds), eq(products.isShared, true))!
  );

  if (selectAll) {
    const rawFilters =
      body.filters && typeof body.filters === 'object'
        ? (body.filters as Record<string, unknown>)
        : {};
    const params = parseListPaginationParams(rawFilters);
    const whereClause = and(...buildProductsFilterConditions(scope, params))!;
    return db
      .select({ id: products.id, sku: products.sku, name: products.name })
      .from(products)
      .where(whereClause)
      .limit(PRODUCT_BULK_MAX_IDS);
  }

  const rawIds = Array.isArray(body.productIds) ? body.productIds : [];
  const ids = Array.from(
    new Set(
      rawIds
        .map((v) => Number(v))
        .filter((n) => Number.isInteger(n) && n > 0)
        .slice(0, PRODUCT_BULK_MAX_IDS)
    )
  );
  if (ids.length === 0) return [];
  return db
    .select({ id: products.id, sku: products.sku, name: products.name })
    .from(products)
    .where(and(scopeWhere, inArray(products.id, ids)));
}

async function collectProductReferenceHits(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  productIds: number[]
): Promise<Array<{ productId: number; docLabel: string }>> {
  if (productIds.length === 0) return [];
  const hits: Array<{ productId: number; docLabel: string }> = [];

  const checkRefs: Array<{
    docLabel: string;
    query: () => Promise<Array<{ productId: number | null }>>;
  }> = [
    { docLabel: 'BoM', query: () => tx.select({ productId: boms.productId }).from(boms).where(inArray(boms.productId, productIds)).groupBy(boms.productId) },
    { docLabel: 'BoM', query: () => tx.select({ productId: bomLines.componentId }).from(bomLines).where(inArray(bomLines.componentId, productIds)).groupBy(bomLines.componentId) },
    { docLabel: 'BoM', query: () => tx.select({ productId: bomByproducts.productId }).from(bomByproducts).where(inArray(bomByproducts.productId, productIds)).groupBy(bomByproducts.productId) },
    { docLabel: 'Stok Lot', query: () => tx.select({ productId: stockLots.productId }).from(stockLots).where(inArray(stockLots.productId, productIds)).groupBy(stockLots.productId) },
    { docLabel: 'Pergerakan Stok', query: () => tx.select({ productId: stockMoves.productId }).from(stockMoves).where(inArray(stockMoves.productId, productIds)).groupBy(stockMoves.productId) },
    { docLabel: 'Scrap', query: () => tx.select({ productId: stockScraps.productId }).from(stockScraps).where(inArray(stockScraps.productId, productIds)).groupBy(stockScraps.productId) },
    { docLabel: 'Unbuild', query: () => tx.select({ productId: moUnbuilds.productId }).from(moUnbuilds).where(inArray(moUnbuilds.productId, productIds)).groupBy(moUnbuilds.productId) },
    { docLabel: 'Reorder Rule', query: () => tx.select({ productId: reorderRules.productId }).from(reorderRules).where(inArray(reorderRules.productId, productIds)).groupBy(reorderRules.productId) },
    { docLabel: 'Sales Order', query: () => tx.select({ productId: salesOrders.productId }).from(salesOrders).where(inArray(salesOrders.productId, productIds)).groupBy(salesOrders.productId) },
    { docLabel: 'Sales Order', query: () => tx.select({ productId: salesOrderLines.productId }).from(salesOrderLines).where(inArray(salesOrderLines.productId, productIds)).groupBy(salesOrderLines.productId) },
    { docLabel: 'Delivery Instruction', query: () => tx.select({ productId: deliveryInstructionLines.productId }).from(deliveryInstructionLines).where(inArray(deliveryInstructionLines.productId, productIds)).groupBy(deliveryInstructionLines.productId) },
    { docLabel: 'Internal DO', query: () => tx.select({ productId: internalWarehouseDoLines.productId }).from(internalWarehouseDoLines).where(inArray(internalWarehouseDoLines.productId, productIds)).groupBy(internalWarehouseDoLines.productId) },
    { docLabel: 'Delivery Order', query: () => tx.select({ productId: customerDeliveryOrderLines.productId }).from(customerDeliveryOrderLines).where(inArray(customerDeliveryOrderLines.productId, productIds)).groupBy(customerDeliveryOrderLines.productId) },
    { docLabel: 'Manufacturing Order', query: () => tx.select({ productId: manufacturingOrders.productId }).from(manufacturingOrders).where(inArray(manufacturingOrders.productId, productIds)).groupBy(manufacturingOrders.productId) },
    { docLabel: 'Manufacturing Order', query: () => tx.select({ productId: moMaterialMoves.componentId }).from(moMaterialMoves).where(inArray(moMaterialMoves.componentId, productIds)).groupBy(moMaterialMoves.componentId) },
    { docLabel: 'Component Picking', query: () => tx.select({ productId: componentPickingLines.componentId }).from(componentPickingLines).where(inArray(componentPickingLines.componentId, productIds)).groupBy(componentPickingLines.componentId) },
    { docLabel: 'FG Receipt', query: () => tx.select({ productId: fgReceiptTransfers.productId }).from(fgReceiptTransfers).where(inArray(fgReceiptTransfers.productId, productIds)).groupBy(fgReceiptTransfers.productId) },
    { docLabel: 'Material Return', query: () => tx.select({ productId: materialReturnLines.componentId }).from(materialReturnLines).where(inArray(materialReturnLines.componentId, productIds)).groupBy(materialReturnLines.componentId) },
    { docLabel: 'Purchase Request', query: () => tx.select({ productId: purchaseRequests.componentId }).from(purchaseRequests).where(inArray(purchaseRequests.componentId, productIds)).groupBy(purchaseRequests.componentId) },
    { docLabel: 'Purchase Order', query: () => tx.select({ productId: purchaseOrders.productId }).from(purchaseOrders).where(inArray(purchaseOrders.productId, productIds)).groupBy(purchaseOrders.productId) },
    { docLabel: 'Purchase Order', query: () => tx.select({ productId: purchaseOrderLines.productId }).from(purchaseOrderLines).where(inArray(purchaseOrderLines.productId, productIds)).groupBy(purchaseOrderLines.productId) },
    { docLabel: 'Client Material Receipt', query: () => tx.select({ productId: clientMaterialReceipts.productId }).from(clientMaterialReceipts).where(inArray(clientMaterialReceipts.productId, productIds)).groupBy(clientMaterialReceipts.productId) },
    { docLabel: 'Goods Receipt', query: () => tx.select({ productId: goodsReceiptLines.productId }).from(goodsReceiptLines).where(inArray(goodsReceiptLines.productId, productIds)).groupBy(goodsReceiptLines.productId) },
    { docLabel: 'QC Inspection', query: () => tx.select({ productId: qcInspections.productId }).from(qcInspections).where(inArray(qcInspections.productId, productIds)).groupBy(qcInspections.productId) },
    { docLabel: 'QC Sorting', query: () => tx.select({ productId: qcSortingRecords.productId }).from(qcSortingRecords).where(inArray(qcSortingRecords.productId, productIds)).groupBy(qcSortingRecords.productId) },
    { docLabel: 'Reject Record', query: () => tx.select({ productId: rejectRecords.productId }).from(rejectRecords).where(inArray(rejectRecords.productId, productIds)).groupBy(rejectRecords.productId) },
    { docLabel: 'Vendor Return', query: () => tx.select({ productId: vendorReturnLines.productId }).from(vendorReturnLines).where(inArray(vendorReturnLines.productId, productIds)).groupBy(vendorReturnLines.productId) },
    { docLabel: 'Invoice', query: () => tx.select({ productId: invoiceLines.productId }).from(invoiceLines).where(inArray(invoiceLines.productId, productIds)).groupBy(invoiceLines.productId) },
    { docLabel: 'Repair Order', query: () => tx.select({ productId: repairOrders.productId }).from(repairOrders).where(inArray(repairOrders.productId, productIds)).groupBy(repairOrders.productId) },
    { docLabel: 'Repair Order', query: () => tx.select({ productId: repairOrderLines.productId }).from(repairOrderLines).where(inArray(repairOrderLines.productId, productIds)).groupBy(repairOrderLines.productId) },
    { docLabel: 'Repair Order', query: () => tx.select({ productId: repairOrderOperations.productId }).from(repairOrderOperations).where(inArray(repairOrderOperations.productId, productIds)).groupBy(repairOrderOperations.productId) },
  ];

  for (const check of checkRefs) {
    const rows = await check.query();
    for (const r of rows) {
      if (typeof r.productId === 'number' && r.productId > 0) {
        hits.push({ productId: r.productId, docLabel: check.docLabel });
      }
    }
  }
  return hits;
}

// ============================================================================
// BoM CHATTER PURE HELPERS (SANITIZATION, DELETE AUTH, AUDIT FORMATTER)
// ============================================================================

export const BOM_CHATTER_NOTE_MAX_LEN = 2000;

export interface BomChatterChangeEntry {
  fieldName: string;
  oldValue: string;
  newValue: string;
  summary: string;
}

export interface BomChatterFeedItem {
  id: string;
  dbId: number;
  kind: 'note' | 'attachment' | 'audit';
  action: string;
  authorName: string;
  body: string;
  fileName?: string | null;
  mimeType?: string | null;
  sizeBytes?: number | null;
  signedUrl?: string | null;
  signedUrlExpiresIn?: number | null;
  createdAt: string;
  canDelete: boolean;
  changes: BomChatterChangeEntry[];
}

export function sanitizeChatterNoteBody(
  raw: unknown
):
  | { ok: true; text: string }
  | { ok: false; code: string; messageKey: string; error: string } {
  const input = typeof raw === 'string' ? raw : '';
  // Remove script/style blocks completely, strip all HTML tags, and strip control chars except \n and \t
  const withoutScripts = input
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, ' ');
  const withoutTags = withoutScripts.replace(/<[^>]*>/g, '');
  const withoutControls = withoutTags
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  const normalized = withoutControls
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .join('\n')
    .replace(/\n{4,}/g, '\n\n\n')
    .trim();

  if (!normalized) {
    return {
      ok: false,
      code: 'NOTE_EMPTY',
      messageKey: 'err.bomChatter.noteEmpty',
      error: 'Isi catatan tidak boleh kosong.',
    };
  }
  if (normalized.length > BOM_CHATTER_NOTE_MAX_LEN) {
    return {
      ok: false,
      code: 'NOTE_TOO_LONG',
      messageKey: 'err.bomChatter.noteTooLong',
      error: `Catatan maksimal ${BOM_CHATTER_NOTE_MAX_LEN} karakter.`,
    };
  }
  return { ok: true, text: normalized };
}

export function canActorManageBomChatter(req: AuthRequest): boolean {
  if (req.dbUser?.role === 'admin' || req.activeCompany?.role === 'admin') {
    return true;
  }
  return (
    hasCompanyPermission(req, { module: 'manufacturing', action: 'create_mo' }) ||
    hasCompanyPermission(req, { module: 'manufacturing', action: 'validate_mo' }) ||
    hasCompanyPermission(req, { module: 'manufacturing', action: 'cancel_mo' })
  );
}

export function canDeleteBomChatterItem(
  actor: { userId: number; canManageManufacturing: boolean },
  item: { createdBy: number | null }
): boolean {
  if (actor.canManageManufacturing) return true;
  if (item.createdBy !== null && item.createdBy === actor.userId) return true;
  return false;
}

function safeJsonParse(raw?: string | null): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export function formatBomAuditLogEntry(
  row: {
    id: number;
    action: string;
    entityId: number | null;
    summary: string;
    beforeJson: string | null;
    afterJson: string | null;
    createdAt: Date | string | null;
    authorName?: string | null;
    authorEmail?: string | null;
  },
  targetBomId: number
): BomChatterFeedItem | null {
  const afterObj = safeJsonParse(row.afterJson);
  const beforeObj = safeJsonParse(row.beforeJson);

  // Filter bulk/import entries so only logs affecting targetBomId are included
  if (row.action === 'bulk_archive_boms' || row.action === 'bulk_unarchive_boms') {
    const ids = Array.isArray(afterObj?.sampleIds)
      ? (afterObj!.sampleIds as unknown[]).map(Number)
      : [];
    if (row.entityId !== targetBomId && !ids.includes(targetBomId)) return null;
  } else if (row.action === 'import_data_commit') {
    const touched = Array.isArray(afterObj?.touchedIds)
      ? (afterObj!.touchedIds as unknown[]).map(Number)
      : [];
    if (!touched.includes(targetBomId)) return null;
  } else if (row.entityId !== targetBomId) {
    return null;
  }

  const changes: BomChatterChangeEntry[] = [];
  if (row.action === 'update_bom' && Array.isArray(afterObj?.changes)) {
    for (const c of afterObj!.changes) {
      if (!c || typeof c !== 'object') continue;
      const co = c as Record<string, unknown>;
      changes.push({
        fieldName: String(co.fieldName || 'Field'),
        oldValue: String(co.oldValue ?? '—'),
        newValue: String(co.newValue ?? '—'),
        summary: String(co.summary || ''),
      });
    }
  } else if (row.action === 'duplicate_bom' && afterObj) {
    changes.push({
      fieldName: 'Duplicate',
      oldValue: String(beforeObj?.sourceCode || '—'),
      newValue: String(afterObj.code || afterObj.newCode || 'Draft'),
      summary: `Salinan dari ${String(beforeObj?.sourceCode || 'BoM')} -> ${String(afterObj.code || afterObj.newCode || 'Draft')}`,
    });
  } else if (row.action === 'bulk_archive_boms') {
    changes.push({
      fieldName: 'Status',
      oldValue: 'Active',
      newValue: 'Archived',
      summary: 'Status BoM: Active -> Archived',
    });
  } else if (row.action === 'bulk_unarchive_boms') {
    changes.push({
      fieldName: 'Status',
      oldValue: 'Archived',
      newValue: 'Active',
      summary: 'Status BoM: Archived -> Active',
    });
  } else if (row.action === 'activate_bom_version') {
    changes.push({
      fieldName: 'Version Status',
      oldValue: 'Draft / Inactive',
      newValue: 'Active',
      summary: 'Versi BoM diaktifkan',
    });
  } else if (row.action === 'create_bom_version' && afterObj) {
    changes.push({
      fieldName: 'Version',
      oldValue: String(beforeObj?.version || '—'),
      newValue: String(afterObj.version || afterObj.code || 'New Version'),
      summary: row.summary,
    });
  } else if (row.action === 'import_data_commit' && afterObj) {
    const batchCode = String(afterObj.batchCode || '');
    const source = String(afterObj.externalSource || 'Odoo');
    changes.push({
      fieldName: 'Import',
      oldValue: source,
      newValue: batchCode || 'Imported',
      summary: batchCode ? `Diimpor dari ${source} (${batchCode})` : row.summary,
    });
  }

  return {
    id: `audit-${row.id}`,
    dbId: row.id,
    kind: 'audit',
    action: row.action,
    authorName: row.authorName || row.authorEmail || 'Sistem',
    body: row.summary,
    createdAt: row.createdAt ? new Date(row.createdAt).toISOString() : new Date().toISOString(),
    canDelete: false,
    changes,
  };
}

export function registerPaginatedListRoutes(app: express.Express) {
  // GET /api/products?q=&category=&ownership=&tracking=&canSell=&canPurchase=&archived=&limit=80&offset=0&source=inventory
  app.get(
    '/api/products',
    requireAuth,
    requireCompanyContext(),
    requireStrictEntitySourcePermission('products', 'inventory'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const scope = getRequestScope(req);
        const params = parseListPaginationParams(req.query as Record<string, unknown>);
        const whereClause = and(...buildProductsFilterConditions(scope, params))!;

        const [rows, totalRows] = await Promise.all([
          db
            .select({
              id: products.id,
              userId: products.userId,
              sku: products.sku,
              barcode: products.barcode,
              name: products.name,
              category: products.category,
              ownership: products.ownership,
              ownerPartnerId: products.ownerPartnerId,
              productType: products.productType,
              uom: products.uom,
              unitCost: products.unitCost,
              salePrice: products.salePrice,
              minStock: products.minStock,
              canSell: products.canSell,
              canPurchase: products.canPurchase,
              requiresLot: products.requiresLot,
              trackInventory: products.trackInventory,
              invoicePolicy: products.invoicePolicy,
              purchaseControlPolicy: products.purchaseControlPolicy,
              salesTaxRate: products.salesTaxRate,
              purchaseTaxRate: products.purchaseTaxRate,
              deliveryLeadDays: products.deliveryLeadDays,
              tags: products.tags,
              internalNotes: products.internalNotes,
              salesNotes: products.salesNotes,
              purchaseNotes: products.purchaseNotes,
              weight: products.weight,
              volume: products.volume,
              receiptDescription: products.receiptDescription,
              deliveryDescription: products.deliveryDescription,
              incomeAccount: products.incomeAccount,
              expenseAccount: products.expenseAccount,
              efakturCode: products.efakturCode,
              isFavorite: products.isFavorite,
              isActive: products.isActive,
              companyId: products.companyId,
              isShared: products.isShared,
            })
            .from(products)
            .where(whereClause)
            .orderBy(
              ...(params.sort === 'name'
                ? [asc(products.name), asc(products.id)]
                : [desc(products.isFavorite), desc(products.id)])
            )
            .limit(params.limit)
            .offset(params.offset),
          db
            .select({ count: sql<number>`count(*)::int` })
            .from(products)
            .where(whereClause),
        ]);

        const pageProductIds = rows.map((r) => r.id);
        const onHandMap = new Map<number, number>();
        const incomingMap = new Map<number, number>();
        const outgoingMap = new Map<number, number>();

        if (pageProductIds.length > 0) {
          const [lotAgg, poAgg, moAgg, cmrAgg, soAgg, mvAgg] = await Promise.all([
            db
              .select({
                productId: stockLots.productId,
                qty: sql<string>`COALESCE(SUM(${stockLots.qtyOnHand}::numeric), 0)::text`,
              })
              .from(stockLots)
              .where(
                and(
                  eq(stockLots.userId, scope.workspaceUserId),
                  inArray(stockLots.productId, pageProductIds),
                  or(
                    inArray(stockLots.companyId, scope.scopeCompanyIds),
                    inArray(stockLots.physicalCompanyId, scope.scopeCompanyIds),
                    inArray(stockLots.ownerCompanyId, scope.scopeCompanyIds)
                  )!
                )
              )
              .groupBy(stockLots.productId),
            db
              .select({
                productId: purchaseOrders.productId,
                qty: sql<string>`COALESCE(SUM(${purchaseOrders.qty}::numeric), 0)::text`,
              })
              .from(purchaseOrders)
              .where(
                and(
                  eq(purchaseOrders.userId, scope.workspaceUserId),
                  inArray(purchaseOrders.companyId, scope.scopeCompanyIds),
                  inArray(purchaseOrders.productId, pageProductIds),
                  inArray(purchaseOrders.state, ['rfq', 'sent', 'ordered'])
                )
              )
              .groupBy(purchaseOrders.productId),
            db
              .select({
                productId: manufacturingOrders.productId,
                qty: sql<string>`COALESCE(SUM(${manufacturingOrders.qtyToProduce}::numeric), 0)::text`,
              })
              .from(manufacturingOrders)
              .where(
                and(
                  eq(manufacturingOrders.userId, scope.workspaceUserId),
                  inArray(manufacturingOrders.companyId, scope.scopeCompanyIds),
                  inArray(manufacturingOrders.productId, pageProductIds),
                  notInArray(manufacturingOrders.stage, ['done', 'cancelled'])
                )
              )
              .groupBy(manufacturingOrders.productId),
            db
              .select({
                productId: clientMaterialReceipts.productId,
                qty: sql<string>`COALESCE(SUM(${clientMaterialReceipts.qtyExpected}::numeric), 0)::text`,
              })
              .from(clientMaterialReceipts)
              .where(
                and(
                  eq(clientMaterialReceipts.userId, scope.workspaceUserId),
                  inArray(clientMaterialReceipts.companyId, scope.scopeCompanyIds),
                  inArray(clientMaterialReceipts.productId, pageProductIds),
                  ne(clientMaterialReceipts.state, 'received')
                )
              )
              .groupBy(clientMaterialReceipts.productId),
            db
              .select({
                productId: salesOrders.productId,
                qty: sql<string>`COALESCE(SUM(${salesOrders.qtyOrdered}::numeric), 0)::text`,
              })
              .from(salesOrders)
              .where(
                and(
                  eq(salesOrders.userId, scope.workspaceUserId),
                  inArray(salesOrders.companyId, scope.scopeCompanyIds),
                  inArray(salesOrders.productId, pageProductIds),
                  inArray(salesOrders.state, ['draft', 'confirmed', 'locked', 'in_production', 'ready'])
                )
              )
              .groupBy(salesOrders.productId),
            db
              .select({
                productId: moMaterialMoves.componentId,
                qty: sql<string>`COALESCE(SUM(${moMaterialMoves.qtyRequired}::numeric), 0)::text`,
              })
              .from(moMaterialMoves)
              .where(
                and(
                  eq(moMaterialMoves.userId, scope.workspaceUserId),
                  inArray(moMaterialMoves.companyId, scope.scopeCompanyIds),
                  inArray(moMaterialMoves.componentId, pageProductIds),
                  ne(moMaterialMoves.status, 'consumed')
                )
              )
              .groupBy(moMaterialMoves.componentId),
          ]);

          for (const r of lotAgg) onHandMap.set(r.productId, Number(r.qty || 0));
          for (const r of poAgg) {
            if (r.productId !== null) incomingMap.set(r.productId, (incomingMap.get(r.productId) || 0) + Number(r.qty || 0));
          }
          for (const r of moAgg) incomingMap.set(r.productId, (incomingMap.get(r.productId) || 0) + Number(r.qty || 0));
          for (const r of cmrAgg) incomingMap.set(r.productId, (incomingMap.get(r.productId) || 0) + Number(r.qty || 0));
          for (const r of soAgg) {
            if (r.productId !== null) outgoingMap.set(r.productId, (outgoingMap.get(r.productId) || 0) + Number(r.qty || 0));
          }
          for (const r of mvAgg) outgoingMap.set(r.productId, (outgoingMap.get(r.productId) || 0) + Number(r.qty || 0));
        }

        const enrichedRows = rows.map((row) => {
          const qtyOnHand = onHandMap.get(row.id) ?? 0;
          const incomingQty = incomingMap.get(row.id) ?? 0;
          const outgoingQty = outgoingMap.get(row.id) ?? 0;
          return {
            ...row,
            qtyOnHand,
            incomingQty,
            outgoingQty,
            forecastedQty: qtyOnHand + incomingQty - outgoingQty,
          };
        });

        const total = Number(totalRows[0]?.count ?? 0);
        return res.json(buildPaginatedResponse(enrichedRows, total, params.limit, params.offset));
      } catch (error) {
        console.error('Paginated products error:', error);
        return res.status(500).json({ error: 'Gagal memuat daftar produk.' });
      }
    })
  );

  // POST /api/products/bulk-archive
  app.post(
    '/api/products/bulk-archive',
    requireAuth,
    requireCompanyContext(),
    requirePermission('inventory', 'adjust_stock', 1),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const scope = getRequestScope(req);
        const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
        const targets = await resolveTargetProductsForBulkAction(scope, body);
        if (targets.length === 0) {
          return res.status(400).json({ error: 'Tidak ada produk yang dipilih.' });
        }
        const ids = targets.map((t) => t.id);
        const updated = await db
          .update(products)
          .set({ isActive: false })
          .where(
            and(
              eq(products.userId, scope.workspaceUserId),
              or(inArray(products.companyId, scope.scopeCompanyIds), eq(products.isShared, true))!,
              inArray(products.id, ids)
            )
          )
          .returning({ id: products.id });

        await writeAuditLog(db, {
          companyId: req.activeCompanyId ?? null,
          userId: req.dbUser?.id ?? scope.workspaceUserId,
          action: 'bulk_archive_products',
          entityType: 'product',
          summary: `Mengarsipkan ${updated.length} produk`,
          afterJson: JSON.stringify({ count: updated.length, selectAll: Boolean(body.selectAll), sampleIds: updated.slice(0, 20).map((r) => r.id) }),
        });
        return res.json({ ok: true, count: updated.length });
      } catch (error) {
        console.error('Bulk archive products error:', error);
        return res.status(500).json({ error: 'Gagal mengarsipkan produk.' });
      }
    })
  );

  // POST /api/products/bulk-unarchive
  app.post(
    '/api/products/bulk-unarchive',
    requireAuth,
    requireCompanyContext(),
    requirePermission('inventory', 'adjust_stock', 1),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const scope = getRequestScope(req);
        const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
        const targets = await resolveTargetProductsForBulkAction(scope, body);
        if (targets.length === 0) {
          return res.status(400).json({ error: 'Tidak ada produk yang dipilih.' });
        }
        const ids = targets.map((t) => t.id);
        const updated = await db
          .update(products)
          .set({ isActive: true })
          .where(
            and(
              eq(products.userId, scope.workspaceUserId),
              or(inArray(products.companyId, scope.scopeCompanyIds), eq(products.isShared, true))!,
              inArray(products.id, ids)
            )
          )
          .returning({ id: products.id });

        await writeAuditLog(db, {
          companyId: req.activeCompanyId ?? null,
          userId: req.dbUser?.id ?? scope.workspaceUserId,
          action: 'bulk_unarchive_products',
          entityType: 'product',
          summary: `Mengaktifkan kembali ${updated.length} produk`,
          afterJson: JSON.stringify({ count: updated.length, selectAll: Boolean(body.selectAll), sampleIds: updated.slice(0, 20).map((r) => r.id) }),
        });
        return res.json({ ok: true, count: updated.length });
      } catch (error) {
        console.error('Bulk unarchive products error:', error);
        return res.status(500).json({ error: 'Gagal mengaktifkan kembali produk.' });
      }
    })
  );

  // POST /api/products/bulk-delete
  app.post(
    '/api/products/bulk-delete',
    requireAuth,
    requireCompanyContext(),
    requirePermission('inventory', 'adjust_stock', 1),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const scope = getRequestScope(req);
        const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
        const targets = await resolveTargetProductsForBulkAction(scope, body);
        if (targets.length === 0) {
          return res.status(400).json({ error: 'Tidak ada produk yang dipilih.' });
        }

        const result = await db.transaction(async (tx) => {
          const ids = targets.map((t) => t.id);
          const hits = await collectProductReferenceHits(tx, ids);
          const blocked = evaluateProductDeleteBlockedItems(targets, hits);
          if (blocked.length > 0) {
            return { ok: false as const, blocked };
          }
          const deleted = await tx
            .delete(products)
            .where(
              and(
                eq(products.userId, scope.workspaceUserId),
                or(inArray(products.companyId, scope.scopeCompanyIds), eq(products.isShared, true))!,
                inArray(products.id, ids)
              )
            )
            .returning({ id: products.id, sku: products.sku, name: products.name });
          return { ok: true as const, deleted };
        });

        if (!result.ok) {
          return res.status(409).json({
            code: 'PRODUCT_IN_USE',
            error: formatProductDeleteBlockedMessage(result.blocked),
            blockedProducts: result.blocked,
          });
        }

        await writeAuditLog(db, {
          companyId: req.activeCompanyId ?? null,
          userId: req.dbUser?.id ?? scope.workspaceUserId,
          action: 'bulk_delete_products',
          entityType: 'product',
          summary: `Menghapus permanen ${result.deleted.length} produk`,
          afterJson: JSON.stringify({
            count: result.deleted.length,
            selectAll: Boolean(body.selectAll),
            sampleSkus: result.deleted.slice(0, 20).map((r) => r.sku),
          }),
        });
        return res.json({ ok: true, count: result.deleted.length });
      } catch (error) {
        console.error('Bulk delete products error:', error);
        return res.status(500).json({ error: 'Gagal menghapus produk.' });
      }
    })
  );

  // GET /api/partners?q=&type=&limit=30&offset=0&source=contacts
  app.get(
    '/api/partners',
    requireAuth,
    requireCompanyContext(),
    requireStrictEntitySourcePermission('partners', 'contacts'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const scope = getRequestScope(req);
        const params = parseListPaginationParams(req.query as Record<string, unknown>);

        const conditions: SQL[] = [
          eq(partners.userId, scope.workspaceUserId),
          or(inArray(partners.companyId, scope.scopeCompanyIds), eq(partners.isShared, true))!,
        ];
        if (params.partnerType === 'customer' || params.partnerType === 'client') {
          conditions.push(inArray(partners.partnerType, ['client', 'customer', 'both']));
        } else if (params.partnerType === 'supplier') {
          conditions.push(inArray(partners.partnerType, ['supplier', 'both']));
        } else if (params.partnerType) {
          conditions.push(eq(partners.partnerType, params.partnerType));
        }

        if (params.q.length >= 1) {
          const contains = `%${escapeLikePattern(params.q)}%`;
          conditions.push(
            or(
              ilike(partners.name, contains),
              ilike(partners.email, contains),
              ilike(partners.phone, contains),
              ilike(partners.city, contains)
            )!
          );
        }

        const whereClause = and(...conditions)!;
        const [rows, totalRows] = await Promise.all([
          db
            .select({
              id: partners.id,
              name: partners.name,
              partnerType: partners.partnerType,
              phone: partners.phone,
              email: partners.email,
              city: partners.city,
              address: partners.address,
              npwp: partners.npwp,
              bpomRegPrefix: partners.bpomRegPrefix,
              companyId: partners.companyId,
              isShared: partners.isShared,
            })
            .from(partners)
            .where(whereClause)
            .orderBy(
              ...(params.sort === 'name'
                ? [asc(partners.name), asc(partners.id)]
                : [desc(partners.id)])
            )
            .limit(params.limit)
            .offset(params.offset),
          db
            .select({ count: sql<number>`count(*)::int` })
            .from(partners)
            .where(whereClause),
        ]);

        const total = Number(totalRows[0]?.count ?? 0);
        return res.json(buildPaginatedResponse(rows, total, params.limit, params.offset));
      } catch (error) {
        console.error('Paginated partners error:', error);
        return res.status(500).json({ error: 'Gagal memuat daftar mitra.' });
      }
    })
  );

  // Helper: SQL filter conditions for BoM list/export/bulk actions
  const buildBomsFilterConditions = (
    scope: LookupCompanyScope,
    params: ParsedBomListParams
  ): SQL[] => {
    const conditions: SQL[] = [
      eq(boms.userId, scope.workspaceUserId),
      or(inArray(boms.companyId, scope.scopeCompanyIds), eq(boms.isShared, true))!,
      eq(products.userId, scope.workspaceUserId),
      or(inArray(products.companyId, scope.scopeCompanyIds), eq(products.isShared, true))!,
    ];
    if (params.productId) {
      conditions.push(eq(boms.productId, params.productId));
    }
    if (params.activeOnly) {
      conditions.push(eq(boms.isActive, true));
    } else if (params.statuses.length === 0) {
      // Hide archived BoMs by default (matches Odoo 17/18 BoM list behavior)
      conditions.push(ne(boms.versionStatus, 'archived'));
    } else {
      const statusConds: SQL[] = [];
      for (const st of params.statuses) {
        if (st === 'active') {
          statusConds.push(and(eq(boms.isActive, true), ne(boms.versionStatus, 'archived'))!);
        } else if (st === 'draft') {
          statusConds.push(eq(boms.versionStatus, 'draft'));
        } else if (st === 'archived') {
          statusConds.push(eq(boms.versionStatus, 'archived'));
        }
      }
      if (statusConds.length === 1) conditions.push(statusConds[0]);
      else if (statusConds.length > 1) conditions.push(or(...statusConds)!);
    }
    if (params.bomTypes.length === 1) {
      conditions.push(eq(boms.bomType, params.bomTypes[0]));
    } else if (params.bomTypes.length > 1) {
      conditions.push(inArray(boms.bomType, params.bomTypes));
    }
    if (params.dosageForms.length === 1) {
      conditions.push(eq(boms.dosageForm, params.dosageForms[0]));
    } else if (params.dosageForms.length > 1) {
      conditions.push(inArray(boms.dosageForm, params.dosageForms));
    }
    if (params.bpomStatuses.length === 1) {
      conditions.push(eq(boms.bpomStatus, params.bpomStatuses[0]));
    } else if (params.bpomStatuses.length > 1) {
      conditions.push(inArray(boms.bpomStatus, params.bpomStatuses));
    }
    if (params.search.length >= 1) {
      const contains = `%${escapeLikePattern(params.search)}%`;
      conditions.push(
        or(
          ilike(boms.code, contains),
          ilike(products.name, contains),
          ilike(products.sku, contains)
        )!
      );
    }
    return conditions;
  };

  const resolveTargetBomsForBulkAction = async (
    scope: LookupCompanyScope,
    body: Record<string, unknown>
  ): Promise<Array<{ id: number; code: string; productName: string }>> => {
    const selectAll = Boolean(body.selectAll);
    if (selectAll) {
      const rawFilters =
        body.filters && typeof body.filters === 'object'
          ? (body.filters as Record<string, unknown>)
          : {};
      const params = parseBomListParams(rawFilters);
      const whereClause = and(...buildBomsFilterConditions(scope, params))!;
      return db
        .select({
          id: boms.id,
          code: boms.code,
          productName: products.name,
        })
        .from(boms)
        .innerJoin(products, eq(boms.productId, products.id))
        .where(whereClause)
        .limit(BOM_BULK_MAX_IDS);
    }

    const rawIds = Array.isArray(body.bomIds) ? body.bomIds : [];
    const ids = Array.from(
      new Set(
        rawIds
          .map((v) => Number(v))
          .filter((n) => Number.isInteger(n) && n > 0)
          .slice(0, BOM_BULK_MAX_IDS)
      )
    );
    if (ids.length === 0) return [];
    return db
      .select({
        id: boms.id,
        code: boms.code,
        productName: products.name,
      })
      .from(boms)
      .innerJoin(products, eq(boms.productId, products.id))
      .where(
        and(
          eq(boms.userId, scope.workspaceUserId),
          or(inArray(boms.companyId, scope.scopeCompanyIds), eq(boms.isShared, true))!,
          inArray(boms.id, ids)
        )
      );
  };

  const collectBomReferenceHits = async (
    tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
    bomIds: number[]
  ): Promise<Array<{ bomId: number; docLabel: string }>> => {
    if (bomIds.length === 0) return [];
    const hits: Array<{ bomId: number; docLabel: string }> = [];
    const checks: Array<{
      docLabel: string;
      query: () => Promise<Array<{ bomId: number | null }>>;
    }> = [
      {
        docLabel: 'Manufacturing Order',
        query: () =>
          tx
            .select({ bomId: manufacturingOrders.bomId })
            .from(manufacturingOrders)
            .where(inArray(manufacturingOrders.bomId, bomIds))
            .groupBy(manufacturingOrders.bomId),
      },
      {
        docLabel: 'Sales Order',
        query: () =>
          tx
            .select({ bomId: salesOrders.bomId })
            .from(salesOrders)
            .where(inArray(salesOrders.bomId, bomIds))
            .groupBy(salesOrders.bomId),
      },
      {
        docLabel: 'Sales Order',
        query: () =>
          tx
            .select({ bomId: salesOrderLines.bomId })
            .from(salesOrderLines)
            .where(inArray(salesOrderLines.bomId, bomIds))
            .groupBy(salesOrderLines.bomId),
      },
      {
        docLabel: 'Unbuild',
        query: () =>
          tx
            .select({ bomId: moUnbuilds.bomId })
            .from(moUnbuilds)
            .where(inArray(moUnbuilds.bomId, bomIds))
            .groupBy(moUnbuilds.bomId),
      },
    ];
    for (const check of checks) {
      const rows = await check.query();
      for (const r of rows) {
        if (typeof r.bomId === 'number' && r.bomId > 0) {
          hits.push({ bomId: r.bomId, docLabel: check.docLabel });
        }
      }
    }
    return hits;
  };

  // GET /api/boms?page=1&pageSize=80&search=&filter=&groupBy=&source=manufacturing
  app.get(
    '/api/boms',
    requireAuth,
    requireCompanyContext(),
    requireStrictEntitySourcePermission('boms', 'manufacturing'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const scope = getRequestScope(req);
        const params = parseBomListParams(req.query as Record<string, unknown>);
        const whereClause = and(...buildBomsFilterConditions(scope, params))!;

        const orderByCols: SQL[] = [];
        if (params.groupBy === 'product_category') {
          orderByCols.push(asc(products.category));
        } else if (params.groupBy === 'bom_type') {
          orderByCols.push(asc(boms.bomType));
        } else if (params.groupBy === 'dosage_form') {
          orderByCols.push(asc(boms.dosageForm));
        } else if (params.groupBy === 'bpom_status') {
          orderByCols.push(asc(boms.bpomStatus));
        }
        orderByCols.push(desc(boms.isActive), desc(boms.id));

        const [rows, totalRows] = await Promise.all([
          db
            .select({
              id: boms.id,
              code: boms.code,
              version: boms.version,
              versionStatus: boms.versionStatus,
              isActive: boms.isActive,
              productId: boms.productId,
              productName: products.name,
              productSku: products.sku,
              productCategory: products.category,
              uom: products.uom,
              clientId: boms.clientId,
              batchSize: boms.batchSize,
              dosageForm: boms.dosageForm,
              bpomStatus: boms.bpomStatus,
              bomType: boms.bomType,
              maklonFeePerUnit: boms.maklonFeePerUnit,
              companyId: boms.companyId,
              companyName: companies.shortName,
              companyCode: companies.code,
              isShared: boms.isShared,
              externalId: boms.externalId,
            })
            .from(boms)
            .innerJoin(products, eq(boms.productId, products.id))
            .leftJoin(companies, eq(boms.companyId, companies.id))
            .where(whereClause)
            .orderBy(...orderByCols)
            .limit(params.limit)
            .offset(params.offset),
          db
            .select({ count: sql<number>`count(*)::int` })
            .from(boms)
            .innerJoin(products, eq(boms.productId, products.id))
            .where(whereClause),
        ]);

        const total = Number(totalRows[0]?.count ?? 0);
        return res.json(
          buildPaginatedResponse(rows, total, params.limit, params.offset, {
            page: params.page,
            pageSize: params.pageSize,
            groupBy: params.groupBy,
          })
        );
      } catch (error) {
        console.error('Paginated boms error:', error);
        return res.status(500).json({ error: 'Gagal memuat daftar BoM.' });
      }
    })
  );

  // POST /api/boms/export — Round-trip CSV matching Import BoM format (incl. dosage_form & bpom_status)
  app.post(
    '/api/boms/export',
    requireAuth,
    requireCompanyContext(),
    requireStrictEntitySourcePermission('boms', 'manufacturing'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const scope = getRequestScope(req);
        const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
        const targets = await resolveTargetBomsForBulkAction(scope, body);
        if (targets.length === 0) {
          return res.status(400).json({ error: 'Tidak ada BoM yang dipilih untuk diekspor.' });
        }
        const ids = targets.map((t) => t.id);

        const [bomRows, lineRows] = await Promise.all([
          db
            .select({
              id: boms.id,
              externalId: boms.externalId,
              code: boms.code,
              productSku: products.sku,
              productName: products.name,
              batchSize: boms.batchSize,
              uom: products.uom,
              bomType: boms.bomType,
              dosageForm: boms.dosageForm,
              bpomStatus: boms.bpomStatus,
            })
            .from(boms)
            .innerJoin(products, eq(boms.productId, products.id))
            .where(
              and(
                eq(boms.userId, scope.workspaceUserId),
                or(inArray(boms.companyId, scope.scopeCompanyIds), eq(boms.isShared, true))!,
                inArray(boms.id, ids)
              )
            )
            .orderBy(asc(boms.code), asc(boms.id)),
          db
            .select({
              bomId: bomLines.bomId,
              componentSku: products.sku,
              componentName: products.name,
              qtyPerBatch: bomLines.qtyPerBatch,
              componentUom: products.uom,
            })
            .from(bomLines)
            .innerJoin(products, eq(bomLines.componentId, products.id))
            .where(inArray(bomLines.bomId, ids))
            .orderBy(asc(bomLines.id)),
        ]);

        const linesByBom = new Map<number, BomExportRecord['lines']>();
        for (const ln of lineRows) {
          let list = linesByBom.get(ln.bomId);
          if (!list) {
            list = [];
            linesByBom.set(ln.bomId, list);
          }
          list.push({
            componentSku: ln.componentSku,
            componentName: ln.componentName,
            qtyPerBatch: ln.qtyPerBatch,
            componentUom: ln.componentUom,
          });
        }

        const csvRecords: BomExportRecord[] = bomRows.map((b) => ({
          ...b,
          lines: linesByBom.get(b.id) || [],
        }));
        const csvContent = formatBomExportCsv(csvRecords);

        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="boms_export.csv"');
        return res.status(200).send(csvContent);
      } catch (error) {
        console.error('Export boms error:', error);
        return res.status(500).json({ error: 'Gagal mengekspor daftar BoM.' });
      }
    })
  );

  // POST /api/boms/bulk-archive
  app.post(
    '/api/boms/bulk-archive',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requirePermission('manufacturing', 'create_mo'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const scope = getRequestScope(req);
        const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
        const targets = await resolveTargetBomsForBulkAction(scope, body);
        if (targets.length === 0) {
          return res.status(400).json({ error: 'Tidak ada BoM yang dipilih.' });
        }
        const ids = targets.map((t) => t.id);
        const updated = await db
          .update(boms)
          .set({ isActive: false, versionStatus: 'archived' })
          .where(
            and(
              eq(boms.userId, scope.workspaceUserId),
              or(inArray(boms.companyId, scope.scopeCompanyIds), eq(boms.isShared, true))!,
              inArray(boms.id, ids)
            )
          )
          .returning({ id: boms.id });

        await writeAuditLog(db, {
          companyId: req.activeCompanyId ?? null,
          userId: req.dbUser?.id ?? scope.workspaceUserId,
          action: 'bulk_archive_boms',
          entityType: 'bom',
          summary: `Mengarsipkan ${updated.length} BoM`,
          afterJson: JSON.stringify({
            count: updated.length,
            selectAll: Boolean(body.selectAll),
            sampleIds: updated.slice(0, 20).map((r) => r.id),
          }),
        });
        return res.json({ ok: true, count: updated.length });
      } catch (error) {
        console.error('Bulk archive boms error:', error);
        return res.status(500).json({ error: 'Gagal mengarsipkan BoM.' });
      }
    })
  );

  // POST /api/boms/bulk-unarchive
  app.post(
    '/api/boms/bulk-unarchive',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requirePermission('manufacturing', 'create_mo'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const scope = getRequestScope(req);
        const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
        const targets = await resolveTargetBomsForBulkAction(scope, body);
        if (targets.length === 0) {
          return res.status(400).json({ error: 'Tidak ada BoM yang dipilih.' });
        }
        const ids = targets.map((t) => t.id);
        const updated = await db
          .update(boms)
          .set({ isActive: true, versionStatus: 'active' })
          .where(
            and(
              eq(boms.userId, scope.workspaceUserId),
              or(inArray(boms.companyId, scope.scopeCompanyIds), eq(boms.isShared, true))!,
              inArray(boms.id, ids)
            )
          )
          .returning({ id: boms.id });

        await writeAuditLog(db, {
          companyId: req.activeCompanyId ?? null,
          userId: req.dbUser?.id ?? scope.workspaceUserId,
          action: 'bulk_unarchive_boms',
          entityType: 'bom',
          summary: `Mengaktifkan kembali ${updated.length} BoM`,
          afterJson: JSON.stringify({
            count: updated.length,
            selectAll: Boolean(body.selectAll),
            sampleIds: updated.slice(0, 20).map((r) => r.id),
          }),
        });
        return res.json({ ok: true, count: updated.length });
      } catch (error) {
        console.error('Bulk unarchive boms error:', error);
        return res.status(500).json({ error: 'Gagal mengaktifkan kembali BoM.' });
      }
    })
  );

  // POST /api/boms/bulk-delete
  app.post(
    '/api/boms/bulk-delete',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requirePermission('manufacturing', 'create_mo'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const scope = getRequestScope(req);
        const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
        const targets = await resolveTargetBomsForBulkAction(scope, body);
        if (targets.length === 0) {
          return res.status(400).json({ error: 'Tidak ada BoM yang dipilih.' });
        }

        const result = await db.transaction(async (tx) => {
          const ids = targets.map((t) => t.id);
          const hits = await collectBomReferenceHits(tx, ids);
          const blocked = evaluateBomDeleteBlockedItems(targets, hits);
          if (blocked.length > 0) {
            return { ok: false as const, blocked };
          }
          // Collect chatter attachment Storage paths before cascade delete
          const attachmentFiles = await tx
            .select({
              storageBucket: bomChatterItems.storageBucket,
              filePath: bomChatterItems.filePath,
            })
            .from(bomChatterItems)
            .where(
              and(
                inArray(bomChatterItems.bomId, ids),
                eq(bomChatterItems.kind, 'attachment'),
                ...(req.activeCompanyId ? [eq(bomChatterItems.companyId, req.activeCompanyId)] : [])
              )
            );
          await tx.delete(bomLines).where(inArray(bomLines.bomId, ids));
          const deleted = await tx
            .delete(boms)
            .where(
              and(
                eq(boms.userId, scope.workspaceUserId),
                or(inArray(boms.companyId, scope.scopeCompanyIds), eq(boms.isShared, true))!,
                inArray(boms.id, ids)
              )
            )
            .returning({ id: boms.id, code: boms.code });
          return { ok: true as const, deleted, attachmentFiles };
        });

        if (!result.ok) {
          return res.status(409).json({
            code: 'BOM_IN_USE',
            error: formatBomDeleteBlockedMessage(result.blocked),
            blockedBoms: result.blocked,
          });
        }

        // Best-effort cleanup of deleted BoMs' private Storage attachments after commit
        if (result.attachmentFiles.length > 0) {
          await Promise.allSettled(
            result.attachmentFiles
              .filter((f) => Boolean(f.filePath))
              .map((f) =>
                deleteBomAttachmentFromSupabase(
                  f.storageBucket || 'bom-attachments',
                  String(f.filePath)
                )
              )
          );
        }

        await writeAuditLog(db, {
          companyId: req.activeCompanyId ?? null,
          userId: req.dbUser?.id ?? scope.workspaceUserId,
          action: 'bulk_delete_boms',
          entityType: 'bom',
          summary: `Menghapus permanen ${result.deleted.length} BoM`,
          afterJson: JSON.stringify({
            count: result.deleted.length,
            selectAll: Boolean(body.selectAll),
            sampleCodes: result.deleted.slice(0, 20).map((r) => r.code),
          }),
        });
        return res.json({ ok: true, count: result.deleted.length });
      } catch (error) {
        console.error('Bulk delete boms error:', error);
        return res.status(500).json({ error: 'Gagal menghapus BoM.' });
      }
    })
  );

  // POST /api/boms/:id/duplicate
  app.post(
    '/api/boms/:id/duplicate',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requirePermission('manufacturing', 'create_mo'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const sourceBomId = Number(req.params.id);
        if (!Number.isInteger(sourceBomId) || sourceBomId <= 0) {
          return res.status(400).json({ error: 'ID BoM tidak valid.' });
        }
        const scope = getRequestScope(req);

        const duplicated = await db.transaction(async (tx) => {
          const [source] = await tx
            .select()
            .from(boms)
            .where(
              and(
                eq(boms.id, sourceBomId),
                eq(boms.userId, scope.workspaceUserId),
                or(inArray(boms.companyId, scope.scopeCompanyIds), eq(boms.isShared, true))!
              )
            )
            .limit(1);

          if (!source) return null;

          const existingRows = await tx
            .select({ code: boms.code })
            .from(boms)
            .where(
              and(
                eq(boms.userId, scope.workspaceUserId),
                or(inArray(boms.companyId, scope.scopeCompanyIds), eq(boms.isShared, true))!
              )
            );
          const existingCodesLower = new Set(
            existingRows.map((r) => String(r.code || '').trim().toLowerCase()).filter(Boolean)
          );
          const newCode = allocateDuplicateBomCode(source.code, existingCodesLower);
          const targetCompanyId = source.companyId ?? req.activeCompanyId ?? null;

          const [created] = await tx
            .insert(boms)
            .values({
              userId: source.userId,
              companyId: targetCompanyId,
              isShared: targetCompanyId === null ? true : source.isShared,
              code: newCode,
              version: 'v1.0',
              versionStatus: 'draft',
              isActive: false,
              parentBomId: null,
              activatedAt: null,
              activatedByUserId: null,
              productId: source.productId,
              clientId: source.clientId,
              batchSize: source.batchSize,
              dosageForm: source.dosageForm,
              bpomStatus: source.bpomStatus,
              bomType: source.bomType,
              subcontractVendorId: source.subcontractVendorId,
              consumption: source.consumption,
              maklonFeePerUnit: source.maklonFeePerUnit,
              notes: source.notes,
              externalSource: null,
              externalId: null,
            })
            .returning({
              id: boms.id,
              code: boms.code,
              versionStatus: boms.versionStatus,
              isActive: boms.isActive,
            });

          const srcLines = await tx
            .select()
            .from(bomLines)
            .where(eq(bomLines.bomId, source.id));
          if (srcLines.length > 0) {
            await tx.insert(bomLines).values(
              srcLines.map((line) => ({
                userId: line.userId,
                companyId: targetCompanyId ?? line.companyId,
                bomId: created.id,
                componentId: line.componentId,
                qtyPerBatch: line.qtyPerBatch,
                allowancePct: line.allowancePct,
                supplySource: line.supplySource,
                alternativeGroup: line.alternativeGroup,
                notes: line.notes,
              }))
            );
          }

          const srcOps = await tx
            .select()
            .from(bomOperations)
            .where(eq(bomOperations.bomId, source.id));
          if (srcOps.length > 0) {
            await tx.insert(bomOperations).values(
              srcOps.map((op) => ({
                userId: op.userId,
                companyId: targetCompanyId ?? op.companyId,
                bomId: created.id,
                sequence: op.sequence,
                name: op.name,
                workcenterId: op.workcenterId,
                durationExpectedMin: op.durationExpectedMin,
                notes: op.notes,
              }))
            );
          }

          const srcByproducts = await tx
            .select()
            .from(bomByproducts)
            .where(eq(bomByproducts.bomId, source.id));
          if (srcByproducts.length > 0) {
            await tx.insert(bomByproducts).values(
              srcByproducts.map((bp) => ({
                userId: bp.userId,
                companyId: targetCompanyId ?? bp.companyId,
                bomId: created.id,
                productId: bp.productId,
                qtyPerBatch: bp.qtyPerBatch,
                costSharePct: bp.costSharePct,
                notes: bp.notes,
              }))
            );
          }

          return { created, sourceCode: source.code };
        });

        if (!duplicated) {
          return res.status(404).json({ error: 'BoM tidak ditemukan.' });
        }

        await writeAuditLog(db, {
          companyId: req.activeCompanyId ?? null,
          userId: req.dbUser?.id ?? scope.workspaceUserId,
          action: 'duplicate_bom',
          entityType: 'bom',
          entityId: duplicated.created.id,
          summary: `Menduplikasi BoM ${duplicated.sourceCode} menjadi draft ${duplicated.created.code}`,
          afterJson: JSON.stringify({
            sourceBomId,
            sourceCode: duplicated.sourceCode,
            newBomId: duplicated.created.id,
            newCode: duplicated.created.code,
          }),
        });

        return res.status(201).json(duplicated.created);
      } catch (error) {
        console.error('Duplicate bom error:', error);
        return res.status(500).json({ error: 'Gagal menduplikasi BoM.' });
      }
    })
  );

  // PATCH /api/boms/:id — Direct edit of Active/Draft BoM header + component lines in one transaction
  app.patch(
    '/api/boms/:id',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requirePermission('manufacturing', 'create_mo'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const bomId = Number(req.params.id);
        if (!Number.isInteger(bomId) || bomId <= 0) {
          return res.status(400).json({ code: 'INVALID_BOM_ID', error: 'ID BoM tidak valid.' });
        }
        const scope = getRequestScope(req);
        const body =
          req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
        const actorUserId = req.dbUser?.id ?? scope.workspaceUserId;
        const actorDisplayName =
          req.dbUser?.displayName || req.dbUser?.email || `User #${actorUserId}`;

        const txResult = await db.transaction(async (tx) => {
          const [source] = await tx
            .select()
            .from(boms)
            .where(
              and(
                eq(boms.id, bomId),
                eq(boms.userId, scope.workspaceUserId),
                or(inArray(boms.companyId, scope.scopeCompanyIds), eq(boms.isShared, true))!
              )
            )
            .limit(1);

          if (!source) {
            return { ok: false as const, status: 404, code: 'BOM_NOT_FOUND', error: 'BoM tidak ditemukan.' };
          }

          const existingLines = await tx
            .select()
            .from(bomLines)
            .where(eq(bomLines.bomId, source.id))
            .orderBy(asc(bomLines.id));

          // Collect all referenced product IDs (existing + incoming + finished product)
          const rawIncomingLines = Array.isArray(body.lines) ? body.lines : [];
          const neededProductIds = new Set<number>([source.productId]);
          for (const el of existingLines) neededProductIds.add(el.componentId);
          for (const item of rawIncomingLines) {
            const cid = Number((item as Record<string, unknown>)?.componentId);
            if (Number.isInteger(cid) && cid > 0) neededProductIds.add(cid);
          }

          const productRows = await tx
            .select({
              id: products.id,
              sku: products.sku,
              name: products.name,
              uom: products.uom,
            })
            .from(products)
            .where(
              and(
                eq(products.userId, scope.workspaceUserId),
                or(inArray(products.companyId, scope.scopeCompanyIds), eq(products.isShared, true))!,
                inArray(products.id, Array.from(neededProductIds))
              )
            );
          const productsById = new Map<number, BomEditProductInfo>(
            productRows.map((p) => [p.id, { id: p.id, sku: p.sku, name: p.name, uom: p.uom }])
          );

          const validation = validateBomEditPayload(
            {
              finishedProductId: source.productId,
              currentVersionStatus: source.versionStatus,
              currentBomType: source.bomType,
              currentDosageForm: source.dosageForm,
              currentBpomStatus: source.bpomStatus,
              productsById,
            },
            body
          );
          if (!validation.ok) {
            return {
              ok: false as const,
              status: validation.status,
              code: validation.code,
              messageKey: validation.messageKey,
              error: validation.error,
            };
          }

          const v = validation.data;
          const nextClientId =
            v.clientId !== undefined ? v.clientId : (source.clientId ?? null);

          // Validate client partner ownership if changed to a non-null partner
          const neededPartnerIds = new Set<number>();
          if (source.clientId) neededPartnerIds.add(source.clientId);
          if (nextClientId) neededPartnerIds.add(nextClientId);
          const partnersById = new Map<number, BomEditPartnerInfo>();
          if (neededPartnerIds.size > 0) {
            const partnerRows = await tx
              .select({ id: partners.id, name: partners.name })
              .from(partners)
              .where(
                and(
                  eq(partners.userId, scope.workspaceUserId),
                  or(inArray(partners.companyId, scope.scopeCompanyIds), eq(partners.isShared, true))!,
                  inArray(partners.id, Array.from(neededPartnerIds))
                )
              );
            for (const p of partnerRows) partnersById.set(p.id, { id: p.id, name: p.name });
            if (v.clientId !== undefined && v.clientId !== null && !partnersById.has(v.clientId)) {
              return {
                ok: false as const,
                status: 400,
                code: 'INVALID_CLIENT_ID',
                messageKey: 'err.bom.invalidClient',
                error: 'Client owner tidak ditemukan atau tidak dapat diakses perusahaan aktif.',
              };
            }
          }

          const beforeSnap: BomEditSnapshot = {
            batchSize: Number(source.batchSize),
            bomType: String(source.bomType || 'manufacture'),
            clientId: source.clientId ?? null,
            dosageForm: String(source.dosageForm || ''),
            bpomStatus: String(source.bpomStatus || ''),
            consumption: String(source.consumption || 'flexible'),
            lines: existingLines.map((l) => ({
              id: l.id,
              componentId: l.componentId,
              qtyPerBatch: Number(l.qtyPerBatch),
              allowancePct: Number(l.allowancePct || 0),
              supplySource: String(l.supplySource || 'factory_stock'),
              alternativeGroup: l.alternativeGroup ?? null,
              notes: l.notes ?? null,
            })),
          };

          const afterSnap: BomEditSnapshot = {
            batchSize: v.batchSize !== undefined ? v.batchSize : beforeSnap.batchSize,
            bomType: v.bomType !== undefined ? v.bomType : beforeSnap.bomType,
            clientId: nextClientId,
            dosageForm: v.dosageForm !== undefined ? v.dosageForm : beforeSnap.dosageForm,
            bpomStatus: v.bpomStatus !== undefined ? v.bpomStatus : beforeSnap.bpomStatus,
            consumption: v.consumption !== undefined ? v.consumption : beforeSnap.consumption,
            lines: v.lines !== undefined ? v.lines : beforeSnap.lines,
          };

          const diff = buildBomEditDiff(beforeSnap, afterSnap, { productsById, partnersById });

          // Count draft MOs referencing this BoM (returned to client for transparency)
          const draftMoRows = await tx
            .select({ count: sql<number>`count(*)::int` })
            .from(manufacturingOrders)
            .where(
              and(
                eq(manufacturingOrders.userId, scope.workspaceUserId),
                eq(manufacturingOrders.bomId, source.id),
                or(eq(manufacturingOrders.stage, 'draft'), eq(manufacturingOrders.state, 'draft'))!
              )
            );
          const draftMoCount = Number(draftMoRows[0]?.count ?? 0);

          if (diff.changes.length > 0) {
            // Update header ONLY allowed fields (NEVER touch code, version, versionStatus, isActive, productId)
            await tx
              .update(boms)
              .set({
                batchSize: afterSnap.batchSize.toFixed(2),
                bomType: afterSnap.bomType,
                clientId: afterSnap.clientId,
                dosageForm: afterSnap.dosageForm,
                bpomStatus: afterSnap.bpomStatus,
                consumption: afterSnap.consumption,
              })
              .where(eq(boms.id, source.id));

            // Replace lines in exact array order when lines changed (preserves ordering via id ASC without schema change)
            if (v.lines !== undefined && diff.linesChanged) {
              await tx.delete(bomLines).where(eq(bomLines.bomId, source.id));
              await tx.insert(bomLines).values(
                v.lines.map((ln) => ({
                  userId: source.userId,
                  companyId: source.companyId ?? req.activeCompanyId ?? null,
                  bomId: source.id,
                  componentId: ln.componentId,
                  qtyPerBatch: ln.qtyPerBatch.toFixed(3),
                  allowancePct: ln.allowancePct.toFixed(2),
                  supplySource: ln.supplySource,
                  alternativeGroup: ln.alternativeGroup,
                  notes: ln.notes,
                }))
              );
            }

            // Write readable per-field/per-line rows to bom_change_log (displayed in Miscellaneous tab)
            const logCompanyId = source.companyId ?? req.activeCompanyId ?? null;
            if (diff.changes.length > 0 && logCompanyId !== null) {
              await tx.insert(bomChangeLog).values(
                diff.changes.map((ch) => ({
                  userId: source.userId,
                  companyId: logCompanyId,
                  bomId: source.id,
                  changedByUserId: actorUserId,
                  changedByName: actorDisplayName,
                  fieldName: ch.fieldName,
                  oldValue: ch.oldValue,
                  newValue: ch.newValue,
                  summary: ch.summary,
                }))
              );
            }

            // Write audit_logs entry inside same transaction
            await writeAuditLog(tx, {
              companyId: req.activeCompanyId ?? source.companyId ?? null,
              userId: actorUserId,
              action: 'update_bom',
              entityType: 'bom',
              entityId: source.id,
              summary: `Edit BoM ${source.code} (${diff.changes.length} perubahan): ${diff.summary}`,
              beforeJson: JSON.stringify({
                batchSize: beforeSnap.batchSize,
                bomType: beforeSnap.bomType,
                clientName: beforeSnap.clientId
                  ? partnersById.get(beforeSnap.clientId)?.name || 'Mitra'
                  : 'General Formula',
                dosageForm: beforeSnap.dosageForm,
                bpomStatus: beforeSnap.bpomStatus,
                consumption: beforeSnap.consumption,
                lines: beforeSnap.lines.map((l) => ({
                  component: formatBomProdLabel(l.componentId, productsById),
                  qtyPerBatch: l.qtyPerBatch,
                  allowancePct: l.allowancePct,
                  supplySource: l.supplySource,
                  alternativeGroup: l.alternativeGroup,
                })),
              }),
              afterJson: JSON.stringify({
                changes: diff.changes,
                draftMoCount,
                batchSize: afterSnap.batchSize,
                bomType: afterSnap.bomType,
                clientName: afterSnap.clientId
                  ? partnersById.get(afterSnap.clientId)?.name || 'Mitra'
                  : 'General Formula',
                dosageForm: afterSnap.dosageForm,
                bpomStatus: afterSnap.bpomStatus,
                consumption: afterSnap.consumption,
                lines: afterSnap.lines.map((l) => ({
                  component: formatBomProdLabel(l.componentId, productsById),
                  qtyPerBatch: l.qtyPerBatch,
                  allowancePct: l.allowancePct,
                  supplySource: l.supplySource,
                  alternativeGroup: l.alternativeGroup,
                })),
              }),
            });
          }

          return {
            ok: true as const,
            id: source.id,
            code: source.code,
            changeCount: diff.changes.length,
            changes: diff.changes,
            draftMoCount,
          };
        });

        if (!txResult.ok) {
          return res.status(txResult.status).json({
            code: txResult.code,
            messageKey: 'messageKey' in txResult ? txResult.messageKey : undefined,
            error: txResult.error,
          });
        }

        return res.json(txResult);
      } catch (error) {
        console.error('Update bom error:', error);
        return res.status(500).json({ error: 'Gagal menyimpan perubahan BoM.' });
      }
    })
  );

  // ==========================================================================
  // BoM CHATTER (TIMELINE AUDIT LOGS + NOTES + PRIVATE ATTACHMENTS)
  // ==========================================================================

  // GET /api/boms/:id/chatter
  app.get(
    '/api/boms/:id/chatter',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requirePermission('manufacturing', 'view'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const bomId = Number(req.params.id);
        if (!Number.isInteger(bomId) || bomId <= 0) {
          return res.status(400).json({
            code: 'INVALID_BOM_ID',
            messageKey: 'err.bomChatter.invalidBomId',
            error: 'ID BoM tidak valid.',
          });
        }
        const activeCompanyId = req.activeCompanyId;
        if (!activeCompanyId) {
          return res.status(400).json({ error: 'Konteks perusahaan aktif tidak ditemukan.' });
        }
        const scope = getRequestScope(req);
        const actorUserId = req.dbUser?.id ?? scope.workspaceUserId;
        const canManage = canActorManageBomChatter(req);

        const [bomRow] = await db
          .select({ id: boms.id, code: boms.code, companyId: boms.companyId })
          .from(boms)
          .where(
            and(
              eq(boms.id, bomId),
              eq(boms.userId, scope.workspaceUserId),
              or(eq(boms.companyId, activeCompanyId), eq(boms.isShared, true))!
            )
          )
          .limit(1);

        if (!bomRow) {
          return res.status(404).json({
            code: 'BOM_NOT_FOUND',
            messageKey: 'err.bomChatter.bomNotFound',
            error: 'BoM tidak ditemukan.',
          });
        }

        const [chatterRows, auditRows] = await runDbTasks([
          () =>
            db
              .select({
                id: bomChatterItems.id,
                companyId: bomChatterItems.companyId,
                bomId: bomChatterItems.bomId,
                kind: bomChatterItems.kind,
                body: bomChatterItems.body,
                fileName: bomChatterItems.fileName,
                storageBucket: bomChatterItems.storageBucket,
                filePath: bomChatterItems.filePath,
                mimeType: bomChatterItems.mimeType,
                sizeBytes: bomChatterItems.sizeBytes,
                createdBy: bomChatterItems.createdBy,
                createdAt: bomChatterItems.createdAt,
                authorName: users.displayName,
                authorEmail: users.email,
              })
              .from(bomChatterItems)
              .leftJoin(users, eq(bomChatterItems.createdBy, users.id))
              .where(
                and(
                  eq(bomChatterItems.companyId, activeCompanyId),
                  eq(bomChatterItems.bomId, bomRow.id)
                )
              )
              .orderBy(desc(bomChatterItems.createdAt), desc(bomChatterItems.id)),
          () =>
            db
              .select({
                id: auditLogs.id,
                companyId: auditLogs.companyId,
                userId: auditLogs.userId,
                action: auditLogs.action,
                entityType: auditLogs.entityType,
                entityId: auditLogs.entityId,
                summary: auditLogs.summary,
                beforeJson: auditLogs.beforeJson,
                afterJson: auditLogs.afterJson,
                createdAt: auditLogs.createdAt,
                authorName: users.displayName,
                authorEmail: users.email,
              })
              .from(auditLogs)
              .leftJoin(users, eq(auditLogs.userId, users.id))
              .where(
                and(
                  eq(auditLogs.companyId, activeCompanyId),
                  eq(auditLogs.entityType, 'bom'),
                  or(
                    eq(auditLogs.entityId, bomRow.id),
                    inArray(auditLogs.action, [
                      'bulk_archive_boms',
                      'bulk_unarchive_boms',
                      'import_data_commit',
                    ])
                  )!
                )
              )
              .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
              .limit(120),
        ]);

        const noteItems: BomChatterFeedItem[] = [];
        const attachmentItems: BomChatterFeedItem[] = [];

        const signedUrlResults = await Promise.allSettled(
          chatterRows.map(async (row) => {
            if (row.kind !== 'attachment' || !row.filePath) return null;
            const resSigned = await createBomAttachmentSignedUrl(
              row.storageBucket || 'bom-attachments',
              row.filePath,
              300
            );
            return { id: row.id, ...resSigned };
          })
        );
        const signedMap = new Map<number, { signedUrl: string; expiresIn: number }>();
        for (const r of signedUrlResults) {
          if (r.status === 'fulfilled' && r.value) {
            signedMap.set(r.value.id, {
              signedUrl: r.value.signedUrl,
              expiresIn: r.value.expiresIn,
            });
          }
        }

        for (const row of chatterRows) {
          const authorName = row.authorName || row.authorEmail || 'Pengguna';
          const canDelete = canDeleteBomChatterItem(
            { userId: actorUserId, canManageManufacturing: canManage },
            { createdBy: row.createdBy }
          );
          if (row.kind === 'attachment') {
            const signed = signedMap.get(row.id) || null;
            const safeUrl =
              signed && /^https?:\/\//i.test(signed.signedUrl) ? signed.signedUrl : null;
            attachmentItems.push({
              id: `att-${row.id}`,
              dbId: row.id,
              kind: 'attachment',
              action: 'attachment',
              authorName,
              body: row.fileName || row.body || 'Lampiran',
              fileName: row.fileName,
              mimeType: row.mimeType,
              sizeBytes: row.sizeBytes,
              signedUrl: safeUrl,
              signedUrlExpiresIn: signed?.expiresIn ?? null,
              createdAt: row.createdAt ? new Date(row.createdAt).toISOString() : new Date().toISOString(),
              canDelete,
              changes: [],
            });
          } else {
            noteItems.push({
              id: `note-${row.id}`,
              dbId: row.id,
              kind: 'note',
              action: 'note',
              authorName,
              body: row.body,
              createdAt: row.createdAt ? new Date(row.createdAt).toISOString() : new Date().toISOString(),
              canDelete,
              changes: [],
            });
          }
        }

        const logItems: BomChatterFeedItem[] = [];
        for (const row of auditRows) {
          const formatted = formatBomAuditLogEntry(row, bomRow.id);
          if (!formatted) continue;
          logItems.push(formatted);
        }

        const items = [...noteItems, ...attachmentItems, ...logItems].sort((a, b) => {
          const ta = new Date(a.createdAt).getTime();
          const tb = new Date(b.createdAt).getTime();
          return tb - ta;
        });

        res.setHeader('Cache-Control', 'no-store');
        return res.json({
          items,
          counts: {
            notes: noteItems.length,
            attachments: attachmentItems.length,
            logs: logItems.length,
          },
          maxAttachmentBytes: MAX_BOM_ATTACHMENT_BYTES,
          canManageChatter: canManage,
        });
      } catch (error) {
        console.error('Get bom chatter error:', error);
        return res.status(500).json({
          code: 'CHATTER_FETCH_FAILED',
          messageKey: 'err.bomChatter.fetchFailed',
          error: 'Gagal memuat riwayat chatter BoM.',
        });
      }
    })
  );

  // POST /api/boms/:id/notes
  app.post(
    '/api/boms/:id/notes',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requirePermission('manufacturing', 'view'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const bomId = Number(req.params.id);
        if (!Number.isInteger(bomId) || bomId <= 0) {
          return res.status(400).json({
            code: 'INVALID_BOM_ID',
            messageKey: 'err.bomChatter.invalidBomId',
            error: 'ID BoM tidak valid.',
          });
        }
        const activeCompanyId = req.activeCompanyId;
        if (!activeCompanyId) {
          return res.status(400).json({ error: 'Konteks perusahaan aktif tidak ditemukan.' });
        }
        const scope = getRequestScope(req);
        const actorUserId = req.dbUser?.id ?? scope.workspaceUserId;
        const bodyObj = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
        const validated = sanitizeChatterNoteBody(bodyObj.body);
        if (!validated.ok) {
          return res.status(400).json({
            code: validated.code,
            messageKey: validated.messageKey,
            error: validated.error,
          });
        }

        const [bomRow] = await db
          .select({ id: boms.id, code: boms.code })
          .from(boms)
          .where(
            and(
              eq(boms.id, bomId),
              eq(boms.userId, scope.workspaceUserId),
              or(eq(boms.companyId, activeCompanyId), eq(boms.isShared, true))!
            )
          )
          .limit(1);

        if (!bomRow) {
          return res.status(404).json({
            code: 'BOM_NOT_FOUND',
            messageKey: 'err.bomChatter.bomNotFound',
            error: 'BoM tidak ditemukan.',
          });
        }

        const [inserted] = await db
          .insert(bomChatterItems)
          .values({
            companyId: activeCompanyId,
            bomId: bomRow.id,
            kind: 'note',
            body: validated.text,
            createdBy: actorUserId,
          })
          .returning();

        return res.status(201).json({
          item: {
            id: `note-${inserted.id}`,
            dbId: inserted.id,
            kind: 'note',
            action: 'note',
            authorName: req.dbUser?.displayName || req.dbUser?.email || 'Pengguna',
            body: inserted.body,
            createdAt: inserted.createdAt ? new Date(inserted.createdAt).toISOString() : new Date().toISOString(),
            canDelete: true,
            changes: [],
          },
        });
      } catch (error) {
        console.error('Create bom note error:', error);
        return res.status(500).json({
          code: 'NOTE_SAVE_FAILED',
          messageKey: 'err.bomChatter.noteSaveFailed',
          error: 'Gagal menyimpan catatan BoM.',
        });
      }
    })
  );

  // DELETE /api/boms/:id/notes/:noteId
  app.delete(
    '/api/boms/:id/notes/:noteId',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requirePermission('manufacturing', 'view'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const bomId = Number(req.params.id);
        const noteId = Number(req.params.noteId);
        if (!Number.isInteger(bomId) || bomId <= 0 || !Number.isInteger(noteId) || noteId <= 0) {
          return res.status(400).json({
            code: 'INVALID_BOM_ID',
            messageKey: 'err.bomChatter.invalidBomId',
            error: 'ID BoM atau catatan tidak valid.',
          });
        }
        const activeCompanyId = req.activeCompanyId;
        if (!activeCompanyId) {
          return res.status(400).json({ error: 'Konteks perusahaan aktif tidak ditemukan.' });
        }
        const scope = getRequestScope(req);
        const actorUserId = req.dbUser?.id ?? scope.workspaceUserId;
        const canManage = canActorManageBomChatter(req);

        const [existing] = await db
          .select()
          .from(bomChatterItems)
          .where(
            and(
              eq(bomChatterItems.id, noteId),
              eq(bomChatterItems.bomId, bomId),
              eq(bomChatterItems.companyId, activeCompanyId),
              eq(bomChatterItems.kind, 'note')
            )
          )
          .limit(1);

        if (!existing) {
          return res.status(404).json({
            code: 'NOTE_NOT_FOUND',
            messageKey: 'err.bomChatter.noteNotFound',
            error: 'Catatan BoM tidak ditemukan.',
          });
        }

        if (
          !canDeleteBomChatterItem(
            { userId: actorUserId, canManageManufacturing: canManage },
            { createdBy: existing.createdBy }
          )
        ) {
          return res.status(403).json({
            code: 'DELETE_FORBIDDEN',
            messageKey: 'err.bomChatter.deleteForbidden',
            error: 'Hanya pembuat catatan atau manajer manufaktur yang dapat menghapus catatan ini.',
          });
        }

        await db
          .delete(bomChatterItems)
          .where(
            and(
              eq(bomChatterItems.id, noteId),
              eq(bomChatterItems.bomId, bomId),
              eq(bomChatterItems.companyId, activeCompanyId),
              eq(bomChatterItems.kind, 'note')
            )
          );

        await writeAuditLog(db, {
          companyId: activeCompanyId,
          userId: actorUserId,
          action: 'delete_bom_note',
          entityType: 'bom',
          entityId: bomId,
          summary: `Menghapus catatan pada BoM`,
          beforeJson: JSON.stringify({
            preview: String(existing.body || '').slice(0, 140),
          }),
        });

        return res.json({ ok: true });
      } catch (error) {
        console.error('Delete bom note error:', error);
        return res.status(500).json({
          code: 'NOTE_DELETE_FAILED',
          messageKey: 'err.bomChatter.noteDeleteFailed',
          error: 'Gagal menghapus catatan BoM.',
        });
      }
    })
  );

  // POST /api/boms/:id/attachments
  app.post(
    '/api/boms/:id/attachments',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requirePermission('manufacturing', 'view'),
    express.raw({
      type: ['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'application/octet-stream'],
      limit: '4.2mb',
    }),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const bomId = Number(req.params.id);
        if (!Number.isInteger(bomId) || bomId <= 0) {
          return res.status(400).json({
            code: 'INVALID_BOM_ID',
            messageKey: 'err.bomChatter.invalidBomId',
            error: 'ID BoM tidak valid.',
          });
        }
        const activeCompanyId = req.activeCompanyId;
        if (!activeCompanyId) {
          return res.status(400).json({ error: 'Konteks perusahaan aktif tidak ditemukan.' });
        }
        const scope = getRequestScope(req);
        const actorUserId = req.dbUser?.id ?? scope.workspaceUserId;

        const [bomRow] = await db
          .select({ id: boms.id, code: boms.code })
          .from(boms)
          .where(
            and(
              eq(boms.id, bomId),
              eq(boms.userId, scope.workspaceUserId),
              or(eq(boms.companyId, activeCompanyId), eq(boms.isShared, true))!
            )
          )
          .limit(1);

        if (!bomRow) {
          return res.status(404).json({
            code: 'BOM_NOT_FOUND',
            messageKey: 'err.bomChatter.bomNotFound',
            error: 'BoM tidak ditemukan.',
          });
        }

        const fileBuffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
        const declaredMime = String(req.headers['content-type'] || '');
        const rawFileName = String(req.headers['x-file-name'] || req.query.fileName || 'lampiran');
        const safeName = sanitizeAttachmentFileName(rawFileName, 'bin');

        const uploaded = await uploadBomAttachmentToSupabase(
          activeCompanyId,
          bomRow.id,
          fileBuffer,
          safeName,
          declaredMime
        );

        const [inserted] = await db
          .insert(bomChatterItems)
          .values({
            companyId: activeCompanyId,
            bomId: bomRow.id,
            kind: 'attachment',
            body: uploaded.fileName,
            fileName: uploaded.fileName,
            storageBucket: uploaded.bucket,
            filePath: uploaded.objectPath,
            mimeType: uploaded.mimeType,
            sizeBytes: uploaded.fileSize,
            createdBy: actorUserId,
          })
          .returning();

        let signedUrl: string | null = null;
        let signedUrlExpiresIn: number | null = null;
        try {
          const signed = await createBomAttachmentSignedUrl(uploaded.bucket, uploaded.objectPath, 300);
          signedUrl = /^https?:\/\//i.test(signed.signedUrl) ? signed.signedUrl : null;
          signedUrlExpiresIn = signed.expiresIn;
        } catch {
          // Return metadata even if immediate signed URL fails
        }

        res.setHeader('Cache-Control', 'no-store');
        return res.status(201).json({
          item: {
            id: `att-${inserted.id}`,
            dbId: inserted.id,
            kind: 'attachment',
            action: 'attachment',
            authorName: req.dbUser?.displayName || req.dbUser?.email || 'Pengguna',
            body: inserted.fileName || 'Lampiran',
            fileName: inserted.fileName,
            mimeType: inserted.mimeType,
            sizeBytes: inserted.sizeBytes,
            signedUrl,
            signedUrlExpiresIn,
            createdAt: inserted.createdAt ? new Date(inserted.createdAt).toISOString() : new Date().toISOString(),
            canDelete: true,
            changes: [],
          },
        });
      } catch (error) {
        if (error instanceof StorageUploadError) {
          const messageKey =
            error.code === 'FILE_TOO_LARGE'
              ? 'err.bomChatter.fileTooLarge'
              : error.code === 'UNSUPPORTED_RECEIPT_TYPE'
                ? 'err.bomChatter.fileTypeInvalid'
                : error.code === 'EMPTY_FILE'
                  ? 'err.bomChatter.fileEmpty'
                  : 'err.bomChatter.uploadFailed';
          return res.status(error.status).json({
            code: error.code,
            messageKey,
            error: error.message,
          });
        }
        console.error('Upload bom attachment error:', error);
        return res.status(500).json({
          code: 'ATTACHMENT_UPLOAD_FAILED',
          messageKey: 'err.bomChatter.uploadFailed',
          error: 'Gagal mengunggah lampiran BoM.',
        });
      }
    })
  );

  // DELETE /api/boms/:id/attachments/:attId
  app.delete(
    '/api/boms/:id/attachments/:attId',
    requireAuth,
    requireCompanyContext({ allowedCompanyRoles: ['manufacturer_maklon'] }),
    requirePermission('manufacturing', 'view'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const bomId = Number(req.params.id);
        const attId = Number(req.params.attId);
        if (!Number.isInteger(bomId) || bomId <= 0 || !Number.isInteger(attId) || attId <= 0) {
          return res.status(400).json({
            code: 'INVALID_BOM_ID',
            messageKey: 'err.bomChatter.invalidBomId',
            error: 'ID BoM atau lampiran tidak valid.',
          });
        }
        const activeCompanyId = req.activeCompanyId;
        if (!activeCompanyId) {
          return res.status(400).json({ error: 'Konteks perusahaan aktif tidak ditemukan.' });
        }
        const scope = getRequestScope(req);
        const actorUserId = req.dbUser?.id ?? scope.workspaceUserId;
        const canManage = canActorManageBomChatter(req);

        const [existing] = await db
          .select()
          .from(bomChatterItems)
          .where(
            and(
              eq(bomChatterItems.id, attId),
              eq(bomChatterItems.bomId, bomId),
              eq(bomChatterItems.companyId, activeCompanyId),
              eq(bomChatterItems.kind, 'attachment')
            )
          )
          .limit(1);

        if (!existing) {
          return res.status(404).json({
            code: 'ATTACHMENT_NOT_FOUND',
            messageKey: 'err.bomChatter.attachmentNotFound',
            error: 'Lampiran BoM tidak ditemukan.',
          });
        }

        if (
          !canDeleteBomChatterItem(
            { userId: actorUserId, canManageManufacturing: canManage },
            { createdBy: existing.createdBy }
          )
        ) {
          return res.status(403).json({
            code: 'DELETE_FORBIDDEN',
            messageKey: 'err.bomChatter.deleteForbidden',
            error: 'Hanya pengunggah atau manajer manufaktur yang dapat menghapus lampiran ini.',
          });
        }

        await db
          .delete(bomChatterItems)
          .where(
            and(
              eq(bomChatterItems.id, attId),
              eq(bomChatterItems.bomId, bomId),
              eq(bomChatterItems.companyId, activeCompanyId),
              eq(bomChatterItems.kind, 'attachment')
            )
          );

        if (existing.filePath) {
          await deleteBomAttachmentFromSupabase(
            existing.storageBucket || 'bom-attachments',
            existing.filePath
          );
        }

        await writeAuditLog(db, {
          companyId: activeCompanyId,
          userId: actorUserId,
          action: 'delete_bom_attachment',
          entityType: 'bom',
          entityId: bomId,
          summary: `Menghapus lampiran ${existing.fileName || 'file'} dari BoM`,
          beforeJson: JSON.stringify({
            fileName: existing.fileName,
            mimeType: existing.mimeType,
            sizeBytes: existing.sizeBytes,
          }),
        });

        return res.json({ ok: true });
      } catch (error) {
        console.error('Delete bom attachment error:', error);
        return res.status(500).json({
          code: 'ATTACHMENT_DELETE_FAILED',
          messageKey: 'err.bomChatter.attachmentDeleteFailed',
          error: 'Gagal menghapus lampiran BoM.',
        });
      }
    })
  );

  // GET /api/inventory/lots?q=&productId=&location=&stockStatus=&qcStatus=&includeZero=0&limit=30&offset=0&source=inventory
  // Hides qty_on_hand = 0 by default (toggle via includeZero=1 / showZero=1).
  // Does NOT affect /api/lookup/lots.
  app.get(
    '/api/inventory/lots',
    requireAuth,
    requireCompanyContext(),
    requireStrictEntitySourcePermission('lots', 'inventory'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const scope = getRequestScope(req);
        const params = parseListPaginationParams(req.query as Record<string, unknown>);

        const conditions: SQL[] = [
          eq(stockLots.userId, scope.workspaceUserId),
          or(
            inArray(stockLots.companyId, scope.scopeCompanyIds),
            inArray(stockLots.physicalCompanyId, scope.scopeCompanyIds),
            inArray(stockLots.ownerCompanyId, scope.scopeCompanyIds)
          )!,
        ];
        if (!params.includeZero) {
          conditions.push(sql`${stockLots.qtyOnHand}::numeric > 0`);
        }
        if (params.productId) {
          conditions.push(eq(stockLots.productId, params.productId));
        }
        if (params.location) {
          conditions.push(eq(stockLots.warehouseLocation, params.location));
        }
        if (params.stockStatus) {
          conditions.push(eq(stockLots.stockStatus, params.stockStatus));
        }
        if (params.qcStatus) {
          conditions.push(eq(stockLots.qcStatus, params.qcStatus));
        }
        if (params.q.length >= 1) {
          const contains = `%${escapeLikePattern(params.q)}%`;
          conditions.push(
            or(
              ilike(stockLots.lotNumber, contains),
              ilike(products.name, contains),
              ilike(products.sku, contains)
            )!
          );
        }

        const whereClause = and(...conditions)!;
        const [rows, totalRows] = await Promise.all([
          db
            .select({
              id: stockLots.id,
              productId: stockLots.productId,
              productName: products.name,
              productSku: products.sku,
              uom: products.uom,
              lotNumber: stockLots.lotNumber,
              warehouseLocation: stockLots.warehouseLocation,
              ownershipType: stockLots.ownershipType,
              stockStatus: stockLots.stockStatus,
              qcStatus: stockLots.qcStatus,
              qtyOnHand: stockLots.qtyOnHand,
              qtyReserved: stockLots.qtyReserved,
              expiryDate: stockLots.expiryDate,
              companyId: stockLots.companyId,
            })
            .from(stockLots)
            .leftJoin(products, eq(stockLots.productId, products.id))
            .where(whereClause)
            .orderBy(
              ...(params.sort === 'fefo'
                ? [sql`${stockLots.expiryDate} ASC NULLS LAST`, asc(stockLots.id)]
                : [desc(stockLots.id)])
            )
            .limit(params.limit)
            .offset(params.offset),
          db
            .select({ count: sql<number>`count(*)::int` })
            .from(stockLots)
            .leftJoin(products, eq(stockLots.productId, products.id))
            .where(whereClause),
        ]);

        const total = Number(totalRows[0]?.count ?? 0);
        return res.json(
          buildPaginatedResponse(rows, total, params.limit, params.offset, {
            includeZero: params.includeZero,
          })
        );
      } catch (error) {
        console.error('Paginated inventory lots error:', error);
        return res.status(500).json({ error: 'Gagal memuat daftar lot stok.' });
      }
    })
  );
}
