import express, { Response, NextFunction } from 'express';
import { and, asc, desc, eq, ilike, inArray, ne, notInArray, or, sql, type SQL } from 'drizzle-orm';
import { db, runDbTasks } from '../db/index.ts';
import { writeAuditLog } from '../db/companies.ts';
import {
  bomByproducts,
  bomLines,
  boms,
  clientMaterialReceipts,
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

// ============================================================================
// CONSTANTS & FEATURE FLAG (Default: OFF until staging verified)
// ============================================================================

export const WORKSPACE_PAGE_SIZE_DEFAULT = 30;
export const WORKSPACE_PAGE_SIZE_OPTIONS = [30, 50, 100] as const;
export const WORKSPACE_MAX_PAGE_SIZE = 100;
export const PRODUCT_LIST_PAGE_SIZE = 80;
export const PRODUCT_BULK_MAX_IDS = 5_000;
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

  // GET /api/boms?q=&activeOnly=&productId=&limit=30&offset=0&source=manufacturing
  app.get(
    '/api/boms',
    requireAuth,
    requireCompanyContext(),
    requireStrictEntitySourcePermission('boms', 'manufacturing'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const scope = getRequestScope(req);
        const params = parseListPaginationParams(req.query as Record<string, unknown>);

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
        }
        if (params.q.length >= 1) {
          const contains = `%${escapeLikePattern(params.q)}%`;
          conditions.push(
            or(
              ilike(boms.code, contains),
              ilike(products.name, contains),
              ilike(products.sku, contains)
            )!
          );
        }

        const whereClause = and(...conditions)!;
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
              uom: products.uom,
              clientId: boms.clientId,
              batchSize: boms.batchSize,
              dosageForm: boms.dosageForm,
              bpomStatus: boms.bpomStatus,
              bomType: boms.bomType,
              maklonFeePerUnit: boms.maklonFeePerUnit,
              companyId: boms.companyId,
              isShared: boms.isShared,
            })
            .from(boms)
            .innerJoin(products, eq(boms.productId, products.id))
            .where(whereClause)
            .orderBy(desc(boms.isActive), desc(boms.id))
            .limit(params.limit)
            .offset(params.offset),
          db
            .select({ count: sql<number>`count(*)::int` })
            .from(boms)
            .innerJoin(products, eq(boms.productId, products.id))
            .where(whereClause),
        ]);

        const total = Number(totalRows[0]?.count ?? 0);
        return res.json(buildPaginatedResponse(rows, total, params.limit, params.offset));
      } catch (error) {
        console.error('Paginated boms error:', error);
        return res.status(500).json({ error: 'Gagal memuat daftar BoM.' });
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
