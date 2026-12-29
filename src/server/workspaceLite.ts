import express, { Response, NextFunction } from 'express';
import { and, asc, desc, eq, ilike, inArray, ne, notInArray, or, sql, type SQL } from 'drizzle-orm';
import { db, runDbTasks } from '../db/index.ts';
import {
  boms,
  invoices,
  manufacturingOrders,
  partners,
  products,
  purchaseOrders,
  qcInspections,
  repairOrders,
  salesOrders,
  stockLots,
} from '../db/schema.ts';
import {
  AuthRequest,
  hasCompanyPermission,
  requireAuth,
  requireCompanyContext,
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
  partnerType: string;
  productId: number | null;
  location: string;
  stockStatus: string;
  qcStatus: string;
  sort: 'default' | 'fefo' | 'name';
}

const VALID_PRODUCT_CATEGORIES = new Set(['finished_good', 'raw_material', 'packaging']);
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
  if (typeof raw !== 'string') return false;
  const v = raw.trim().toLowerCase();
  return v === '1' || v === 'true';
}

export function normalizePageLimit(raw: unknown): number {
  if (raw === undefined || raw === null || raw === '') return WORKSPACE_PAGE_SIZE_DEFAULT;
  const num = Number(raw);
  if (!Number.isFinite(num)) return WORKSPACE_PAGE_SIZE_DEFAULT;
  const truncated = Math.trunc(num);
  if (truncated < 1) return WORKSPACE_PAGE_SIZE_DEFAULT;
  return Math.min(WORKSPACE_MAX_PAGE_SIZE, truncated);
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

  const rawCategory = typeof query.category === 'string' ? query.category.trim().toLowerCase() : '';
  const category = VALID_PRODUCT_CATEGORIES.has(rawCategory) ? rawCategory : '';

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
    partnerType,
    productId,
    location,
    stockStatus,
    qcStatus,
    sort,
  };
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

export function registerPaginatedListRoutes(app: express.Express) {
  // GET /api/products?q=&category=&limit=30&offset=0&source=inventory
  app.get(
    '/api/products',
    requireAuth,
    requireCompanyContext(),
    requireStrictEntitySourcePermission('products', 'inventory'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const scope = getRequestScope(req);
        const params = parseListPaginationParams(req.query as Record<string, unknown>);

        const conditions: SQL[] = [
          eq(products.userId, scope.workspaceUserId),
          or(inArray(products.companyId, scope.scopeCompanyIds), eq(products.isShared, true))!,
        ];
        if (params.category) {
          conditions.push(eq(products.category, params.category));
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

        const whereClause = and(...conditions)!;
        const [rows, totalRows] = await Promise.all([
          db
            .select({
              id: products.id,
              sku: products.sku,
              barcode: products.barcode,
              name: products.name,
              category: products.category,
              ownership: products.ownership,
              productType: products.productType,
              uom: products.uom,
              unitCost: products.unitCost,
              salePrice: products.salePrice,
              minStock: products.minStock,
              canSell: products.canSell,
              canPurchase: products.canPurchase,
              requiresLot: products.requiresLot,
              salesTaxRate: products.salesTaxRate,
              purchaseTaxRate: products.purchaseTaxRate,
              deliveryLeadDays: products.deliveryLeadDays,
              isFavorite: products.isFavorite,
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

        const total = Number(totalRows[0]?.count ?? 0);
        return res.json(buildPaginatedResponse(rows, total, params.limit, params.offset));
      } catch (error) {
        console.error('Paginated products error:', error);
        return res.status(500).json({ error: 'Gagal memuat daftar produk.' });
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
