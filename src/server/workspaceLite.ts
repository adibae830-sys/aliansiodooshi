import express, { Response, NextFunction } from 'express';
import { and, asc, desc, eq, ilike, inArray, ne, notInArray, or, sql, type SQL } from 'drizzle-orm';
import { db, runDbTasks } from '../db/index.ts';
import { writeAuditLog } from '../db/companies.ts';
import {
  bomByproducts,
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
          return { ok: true as const, deleted };
        });

        if (!result.ok) {
          return res.status(409).json({
            code: 'BOM_IN_USE',
            error: formatBomDeleteBlockedMessage(result.blocked),
            blockedBoms: result.blocked,
          });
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
