import express, { Response, NextFunction } from 'express';
import { and, asc, desc, eq, ilike, inArray, ne, or, sql, type SQL } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { boms, partners, products, stockLots } from '../db/schema.ts';
import {
  AuthRequest,
  hasCompanyPermission,
  requireAuth,
  requireCompanyContext,
  withCompanyContext,
  type PermissionRequirement,
} from '../middleware/auth.ts';

// ============================================================================
// TYPES & CONSTANTS
// ============================================================================

export type LookupEntity = 'products' | 'partners' | 'boms' | 'lots';

export type LookupSource =
  | 'sales'
  | 'purchase'
  | 'repair'
  | 'manufacturing'
  | 'inventory'
  | 'quality'
  | 'invoicing'
  | 'accounting'
  | 'expenses'
  | 'contacts'
  | 'settings';

export const LOOKUP_DEFAULT_LIMIT = 8;
export const LOOKUP_MAX_LIMIT = 50;
export const LOOKUP_MAX_OFFSET = 100_000;
export const LOOKUP_MAX_QUERY_LEN = 100;
export const LOOKUP_MAX_IDS = 50;

/**
 * Strict permission matrix keyed by (entity, source module).
 * Never falls back to "any permission": callers MUST supply a valid `source`
 * allowed for the target entity and hold the exact module permission.
 */
export const LOOKUP_PERMISSION_MAP: Record<
  LookupEntity,
  Partial<Record<LookupSource, PermissionRequirement>>
> = {
  products: {
    sales: { module: 'sales', action: 'view' },
    purchase: { module: 'purchase', action: 'view' },
    repair: { module: 'repair', action: 'view' },
    manufacturing: { module: 'manufacturing', action: 'view' },
    inventory: { module: 'inventory', action: 'view' },
    quality: { module: 'quality', action: 'view' },
    invoicing: { module: 'invoicing', action: 'view' },
    accounting: { module: 'invoicing', action: 'view' },
    settings: { module: 'settings', action: 'view' },
  },
  partners: {
    sales: { module: 'sales', action: 'view' },
    purchase: { module: 'purchase', action: 'view' },
    repair: { module: 'repair', action: 'view' },
    manufacturing: { module: 'manufacturing', action: 'view' },
    inventory: { module: 'inventory', action: 'view' },
    invoicing: { module: 'invoicing', action: 'view' },
    accounting: { module: 'invoicing', action: 'view' },
    expenses: { module: 'expenses', action: 'view_own' },
    contacts: { module: 'contacts', action: 'view' },
    settings: { module: 'settings', action: 'view' },
  },
  boms: {
    sales: { module: 'sales', action: 'view' },
    manufacturing: { module: 'manufacturing', action: 'view' },
    inventory: { module: 'inventory', action: 'view' },
    quality: { module: 'quality', action: 'view' },
  },
  lots: {
    sales: { module: 'sales', action: 'view' },
    repair: { module: 'repair', action: 'view' },
    manufacturing: { module: 'manufacturing', action: 'view' },
    inventory: { module: 'inventory', action: 'view' },
    quality: { module: 'quality', action: 'view' },
  },
};

const VALID_PRODUCT_TYPES = new Set([
  'all',
  'sellable',
  'purchasable',
  'goods',
  'service',
  'finished_good',
  'raw_material',
  'packaging',
  'repair_service',
]);

const VALID_PARTNER_TYPES = new Set(['all', 'customer', 'supplier', 'both']);

// ============================================================================
// PURE HELPERS (exported for unit testing without live DB)
// ============================================================================

export type LookupPermissionResolution =
  | { ok: true; source: LookupSource; requirement: PermissionRequirement }
  | { ok: false; status: 400 | 403; code: string; error: string };

export function resolveLookupPermissionRequirement(
  entity: LookupEntity,
  rawSource: unknown
): LookupPermissionResolution {
  const source = typeof rawSource === 'string' ? rawSource.trim().toLowerCase() : '';
  if (!source) {
    return {
      ok: false,
      status: 400,
      code: 'LOOKUP_SOURCE_REQUIRED',
      error: 'Parameter query "source" wajib diisi.',
    };
  }
  const requirement = LOOKUP_PERMISSION_MAP[entity][source as LookupSource];
  if (!requirement) {
    return {
      ok: false,
      status: 403,
      code: 'LOOKUP_SOURCE_NOT_ALLOWED',
      error: `Sumber modul "${source}" tidak diizinkan untuk lookup "${entity}".`,
    };
  }
  return {
    ok: true,
    source: source as LookupSource,
    requirement,
  };
}

export function canAccessLookup(
  entity: LookupEntity,
  rawSource: unknown,
  checker: (req: PermissionRequirement) => boolean
): LookupPermissionResolution {
  const resolved = resolveLookupPermissionRequirement(entity, rawSource);
  if (!resolved.ok) return resolved;
  if (!checker(resolved.requirement)) {
    return {
      ok: false,
      status: 403,
      code: 'PERMISSION_DENIED',
      error: `Anda tidak memiliki izin "${resolved.requirement.module}:${resolved.requirement.action || 'view'}" untuk lookup "${entity}".`,
    };
  }
  return resolved;
}

export function escapeLikePattern(raw: string): string {
  return raw.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

export interface ParsedLookupParams {
  q: string;
  limit: number;
  offset: number;
  ids: number[];
  includeTotal: boolean;
  type: string;
  productId: number | null;
  activeOnly: boolean;
  inStockOnly: boolean;
  location: string;
}

function clampInt(raw: unknown, fallback: number, min: number, max: number): number {
  if (raw === undefined || raw === null || raw === '') return fallback;
  const num = Number(raw);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(num)));
}

function parseIdsParam(raw: unknown): number[] {
  if (typeof raw !== 'string' || !raw.trim()) return [];
  const seen = new Set<number>();
  for (const part of raw.split(',')) {
    const id = Number(part.trim());
    if (Number.isInteger(id) && id > 0) {
      seen.add(id);
      if (seen.size >= LOOKUP_MAX_IDS) break;
    }
  }
  return Array.from(seen);
}

function parseBoolParam(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const v = raw.trim().toLowerCase();
  return v === '1' || v === 'true';
}

export function parseLookupParams(
  query: Record<string, unknown>,
  entity: LookupEntity
): ParsedLookupParams {
  const q =
    typeof query.q === 'string'
      ? query.q.trim().slice(0, LOOKUP_MAX_QUERY_LEN)
      : '';
  const limit = clampInt(query.limit, LOOKUP_DEFAULT_LIMIT, 1, LOOKUP_MAX_LIMIT);
  const offset = clampInt(query.offset, 0, 0, LOOKUP_MAX_OFFSET);
  const ids = parseIdsParam(query.ids);
  const includeTotal = parseBoolParam(query.includeTotal);

  const rawType = typeof query.type === 'string' ? query.type.trim().toLowerCase() : '';
  let type = 'all';
  if (entity === 'products' && VALID_PRODUCT_TYPES.has(rawType)) {
    type = rawType;
  } else if (entity === 'partners' && VALID_PARTNER_TYPES.has(rawType)) {
    type = rawType;
  }

  const rawProdId = Number(query.productId);
  const productId =
    Number.isInteger(rawProdId) && rawProdId > 0 ? rawProdId : null;
  const activeOnly = parseBoolParam(query.activeOnly);
  const inStockOnly = parseBoolParam(query.inStockOnly);
  const location =
    typeof query.location === 'string'
      ? query.location.trim().slice(0, 100)
      : '';

  return {
    q,
    limit,
    offset,
    ids,
    includeTotal,
    type,
    productId,
    activeOnly,
    inStockOnly,
    location,
  };
}

export interface LookupCompanyScope {
  workspaceUserId: number;
  scopeCompanyIds: number[];
}

export function matchesScopedEntityRow(
  row: { userId: number; companyId: number | null; isShared: boolean },
  scope: LookupCompanyScope
): boolean {
  if (row.userId !== scope.workspaceUserId) return false;
  if (row.isShared === true) return true;
  if (row.companyId === null) return false;
  return scope.scopeCompanyIds.includes(row.companyId);
}

export function matchesScopedLotRow(
  row: {
    userId: number;
    companyId: number | null;
    physicalCompanyId: number | null;
    ownerCompanyId: number | null;
  },
  scope: LookupCompanyScope
): boolean {
  if (row.userId !== scope.workspaceUserId) return false;
  return [row.companyId, row.physicalCompanyId, row.ownerCompanyId].some(
    (id) => id !== null && scope.scopeCompanyIds.includes(id)
  );
}

export interface RankableProduct {
  id: number;
  sku: string;
  barcode?: string | null;
  name: string;
  isFavorite?: boolean;
}

export function scoreProductMatch(item: RankableProduct, rawQuery: string): number {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return 0;
  const sku = (item.sku || '').toLowerCase();
  const barcode = (item.barcode || '').toLowerCase();
  const name = (item.name || '').toLowerCase();

  if (sku === q || (barcode !== '' && barcode === q)) return 0;
  if (sku.startsWith(q)) return 1;
  if (barcode !== '' && barcode.startsWith(q)) return 2;
  if (name.startsWith(q)) return 3;
  return 4;
}

export function rankProductItems<T extends RankableProduct>(
  items: T[],
  rawQuery: string
): T[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) {
    return [...items].sort((a, b) => {
      const favDiff = Number(Boolean(b.isFavorite)) - Number(Boolean(a.isFavorite));
      if (favDiff !== 0) return favDiff;
      if (b.id !== a.id) return b.id - a.id;
      return a.name.localeCompare(b.name);
    });
  }
  return [...items].sort((a, b) => {
    const scoreDiff = scoreProductMatch(a, q) - scoreProductMatch(b, q);
    if (scoreDiff !== 0) return scoreDiff;
    const nameDiff = a.name.localeCompare(b.name);
    if (nameDiff !== 0) return nameDiff;
    return a.id - b.id;
  });
}

// ============================================================================
// INTERNAL HELPERS
// ============================================================================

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

function requireLookupPermission(entity: LookupEntity) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    const result = canAccessLookup(entity, req.query.source, (perm) =>
      hasCompanyPermission(req, perm)
    );
    if (!result.ok) {
      return res.status(result.status).json({
        code: result.code,
        error: result.error,
      });
    }
    return next();
  };
}

function buildProductTypeCondition(type: string): SQL | null {
  switch (type) {
    case 'sellable':
      return eq(products.canSell, true);
    case 'purchasable':
      return eq(products.canPurchase, true);
    case 'goods':
    case 'service':
      return eq(products.productType, type);
    case 'finished_good':
    case 'raw_material':
    case 'packaging':
      return eq(products.category, type);
    case 'repair_service':
      return and(
        eq(products.productType, 'service'),
        eq(products.createsRepairOrder, true)
      )!;
    default:
      return null;
  }
}

function buildPartnerTypeCondition(type: string): SQL | null {
  switch (type) {
    case 'customer':
      return inArray(partners.partnerType, ['client', 'customer', 'both']);
    case 'supplier':
      return inArray(partners.partnerType, ['supplier', 'both']);
    case 'both':
      return eq(partners.partnerType, 'both');
    default:
      return null;
  }
}

// ============================================================================
// ROUTER: GET /api/lookup/{products,partners,boms,lots}
// ============================================================================

export function createLookupRouter() {
  const router = express.Router();

  // ---- PRODUCTS ----
  router.get(
    '/products',
    requireAuth,
    requireCompanyContext(),
    requireLookupPermission('products'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const scope = getRequestScope(req);
        const params = parseLookupParams(req.query as Record<string, unknown>, 'products');

        const conditions: SQL[] = [
          eq(products.userId, scope.workspaceUserId),
          or(
            inArray(products.companyId, scope.scopeCompanyIds),
            eq(products.isShared, true)
          )!,
        ];

        const typeCond = buildProductTypeCondition(params.type);
        if (typeCond) conditions.push(typeCond);

        const rawExcludeCategory =
          typeof req.query.excludeCategory === 'string'
            ? req.query.excludeCategory.trim().toLowerCase()
            : '';
        if (
          rawExcludeCategory &&
          ['finished_good', 'raw_material', 'packaging'].includes(rawExcludeCategory)
        ) {
          conditions.push(ne(products.category, rawExcludeCategory));
        }

        if (params.ids.length > 0) {
          conditions.push(inArray(products.id, params.ids));
        } else {
          // Archived products must not appear in product selection dropdowns.
          conditions.push(eq(products.isActive, true));
          if (params.q.length >= 1) {
            const escaped = escapeLikePattern(params.q);
            const contains = `%${escaped}%`;
            conditions.push(
              or(
                ilike(products.name, contains),
                ilike(products.sku, contains),
                ilike(products.barcode, contains)
              )!
            );
          }
        }

        const whereClause = and(...conditions)!;
        const selectFields = {
          id: products.id,
          sku: products.sku,
          barcode: products.barcode,
          name: products.name,
          uom: products.uom,
          productType: products.productType,
          category: products.category,
          unitCost: products.unitCost,
          salePrice: products.salePrice,
          salesTaxRate: products.salesTaxRate,
          purchaseTaxRate: products.purchaseTaxRate,
          deliveryLeadDays: products.deliveryLeadDays,
          requiresLot: products.requiresLot,
          canSell: products.canSell,
          canPurchase: products.canPurchase,
          defaultSalesTaxId: products.defaultSalesTaxId,
          createsRepairOrder: products.createsRepairOrder,
          ownership: products.ownership,
          expenseAccount: products.expenseAccount,
          isFavorite: products.isFavorite,
        };

        let orderByExprs: SQL[];
        if (params.ids.length === 0 && params.q.length >= 1) {
          const qLower = params.q.toLowerCase();
          const prefixLower = `${escapeLikePattern(qLower)}%`;
          orderByExprs = [
            sql`CASE
              WHEN lower(${products.sku}) = ${qLower}
                OR lower(COALESCE(${products.barcode}, '')) = ${qLower} THEN 0
              WHEN lower(${products.sku}) LIKE ${prefixLower} ESCAPE '\\' THEN 1
              WHEN lower(COALESCE(${products.barcode}, '')) LIKE ${prefixLower} ESCAPE '\\' THEN 2
              WHEN lower(${products.name}) LIKE ${prefixLower} ESCAPE '\\' THEN 3
              ELSE 4
            END ASC`,
            asc(products.name),
            asc(products.id),
          ];
        } else {
          orderByExprs = [
            desc(products.isFavorite),
            desc(products.id),
            asc(products.name),
          ];
        }

        const fetchLimit = params.ids.length > 0 ? params.ids.length : params.limit + 1;
        const fetchOffset = params.ids.length > 0 ? 0 : params.offset;

        const [rows, totalRows] = await Promise.all([
          db
            .select(selectFields)
            .from(products)
            .where(whereClause)
            .orderBy(...orderByExprs)
            .limit(fetchLimit)
            .offset(fetchOffset),
          params.includeTotal && params.ids.length === 0
            ? db
                .select({ count: sql<number>`count(*)::int` })
                .from(products)
                .where(whereClause)
            : Promise.resolve(null),
        ]);

        const hasMore = params.ids.length === 0 && rows.length > params.limit;
        const items = hasMore ? rows.slice(0, params.limit) : rows;

        return res.json({
          items,
          hasMore,
          ...(totalRows ? { total: Number(totalRows[0]?.count ?? 0) } : {}),
          limit: params.limit,
          offset: fetchOffset,
        });
      } catch (error) {
        console.error('Lookup products error:', error);
        return res.status(500).json({ error: 'Gagal mencari produk.' });
      }
    })
  );

  // ---- PARTNERS ----
  router.get(
    '/partners',
    requireAuth,
    requireCompanyContext(),
    requireLookupPermission('partners'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const scope = getRequestScope(req);
        const params = parseLookupParams(req.query as Record<string, unknown>, 'partners');

        const conditions: SQL[] = [
          eq(partners.userId, scope.workspaceUserId),
          or(
            inArray(partners.companyId, scope.scopeCompanyIds),
            eq(partners.isShared, true)
          )!,
        ];

        const typeCond = buildPartnerTypeCondition(params.type);
        if (typeCond) conditions.push(typeCond);

        if (params.ids.length > 0) {
          conditions.push(inArray(partners.id, params.ids));
        } else if (params.q.length >= 1) {
          const escaped = escapeLikePattern(params.q);
          const contains = `%${escaped}%`;
          conditions.push(
            or(
              ilike(partners.name, contains),
              ilike(partners.city, contains),
              ilike(partners.email, contains),
              ilike(partners.phone, contains)
            )!
          );
        }

        const whereClause = and(...conditions)!;
        const selectFields = {
          id: partners.id,
          name: partners.name,
          partnerType: partners.partnerType,
          city: partners.city,
          phone: partners.phone,
          email: partners.email,
          address: partners.address,
        };

        let orderByExprs: SQL[];
        if (params.ids.length === 0 && params.q.length >= 1) {
          const qLower = params.q.toLowerCase();
          const prefixLower = `${escapeLikePattern(qLower)}%`;
          orderByExprs = [
            sql`CASE
              WHEN lower(${partners.name}) = ${qLower} THEN 0
              WHEN lower(${partners.name}) LIKE ${prefixLower} ESCAPE '\\' THEN 1
              ELSE 2
            END ASC`,
            asc(partners.name),
            asc(partners.id),
          ];
        } else {
          orderByExprs = [desc(partners.id), asc(partners.name)];
        }

        const fetchLimit = params.ids.length > 0 ? params.ids.length : params.limit + 1;
        const fetchOffset = params.ids.length > 0 ? 0 : params.offset;

        const [rows, totalRows] = await Promise.all([
          db
            .select(selectFields)
            .from(partners)
            .where(whereClause)
            .orderBy(...orderByExprs)
            .limit(fetchLimit)
            .offset(fetchOffset),
          params.includeTotal && params.ids.length === 0
            ? db
                .select({ count: sql<number>`count(*)::int` })
                .from(partners)
                .where(whereClause)
            : Promise.resolve(null),
        ]);

        const hasMore = params.ids.length === 0 && rows.length > params.limit;
        const items = hasMore ? rows.slice(0, params.limit) : rows;

        return res.json({
          items,
          hasMore,
          ...(totalRows ? { total: Number(totalRows[0]?.count ?? 0) } : {}),
          limit: params.limit,
          offset: fetchOffset,
        });
      } catch (error) {
        console.error('Lookup partners error:', error);
        return res.status(500).json({ error: 'Gagal mencari mitra.' });
      }
    })
  );

  // ---- BOMS ----
  router.get(
    '/boms',
    requireAuth,
    requireCompanyContext(),
    requireLookupPermission('boms'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const scope = getRequestScope(req);
        const params = parseLookupParams(req.query as Record<string, unknown>, 'boms');
        const sellableOnly =
          req.query.sellableOnly === '1' || req.query.sellableOnly === 'true';

        const conditions: SQL[] = [
          eq(boms.userId, scope.workspaceUserId),
          or(
            inArray(boms.companyId, scope.scopeCompanyIds),
            eq(boms.isShared, true)
          )!,
          // Scope the joined product identically so no cross-company product name can leak
          eq(products.userId, scope.workspaceUserId),
          or(
            inArray(products.companyId, scope.scopeCompanyIds),
            eq(products.isShared, true)
          )!,
        ];

        if (params.productId) {
          conditions.push(eq(boms.productId, params.productId));
        }
        if (params.activeOnly) {
          conditions.push(eq(boms.isActive, true));
        }
        if (sellableOnly && params.ids.length === 0) {
          conditions.push(eq(products.canSell, true));
        }

        if (params.ids.length > 0) {
          conditions.push(inArray(boms.id, params.ids));
        } else if (params.q.length >= 1) {
          const escaped = escapeLikePattern(params.q);
          const contains = `%${escaped}%`;
          conditions.push(
            or(
              ilike(boms.code, contains),
              ilike(products.name, contains),
              ilike(products.sku, contains),
              ilike(products.barcode, contains)
            )!
          );
        }

        const whereClause = and(...conditions)!;
        const selectFields = {
          id: boms.id,
          code: boms.code,
          version: boms.version,
          versionStatus: boms.versionStatus,
          isActive: boms.isActive,
          batchSize: boms.batchSize,
          productId: boms.productId,
          productName: products.name,
          productSku: products.sku,
          dosageForm: boms.dosageForm,
          uom: products.uom,
          salePrice: products.salePrice,
          salesTaxRate: products.salesTaxRate,
          maklonFeePerUnit: boms.maklonFeePerUnit,
          defaultSalesTaxId: products.defaultSalesTaxId,
        };

        let orderByExprs: SQL[];
        if (params.ids.length === 0 && params.q.length >= 1) {
          const qLower = params.q.toLowerCase();
          const prefixLower = `${escapeLikePattern(qLower)}%`;
          orderByExprs = [
            sql`CASE
              WHEN lower(${boms.code}) = ${qLower}
                OR lower(${products.sku}) = ${qLower} THEN 0
              WHEN lower(${boms.code}) LIKE ${prefixLower} ESCAPE '\\' THEN 1
              WHEN lower(${products.sku}) LIKE ${prefixLower} ESCAPE '\\' THEN 2
              WHEN lower(${products.name}) LIKE ${prefixLower} ESCAPE '\\' THEN 3
              ELSE 4
            END ASC`,
            desc(boms.isActive),
            asc(products.name),
            asc(boms.id),
          ];
        } else {
          orderByExprs = [desc(boms.isActive), desc(boms.id), asc(boms.code)];
        }

        const fetchLimit = params.ids.length > 0 ? params.ids.length : params.limit + 1;
        const fetchOffset = params.ids.length > 0 ? 0 : params.offset;

        const [rows, totalRows] = await Promise.all([
          db
            .select(selectFields)
            .from(boms)
            .innerJoin(products, eq(boms.productId, products.id))
            .where(whereClause)
            .orderBy(...orderByExprs)
            .limit(fetchLimit)
            .offset(fetchOffset),
          params.includeTotal && params.ids.length === 0
            ? db
                .select({ count: sql<number>`count(*)::int` })
                .from(boms)
                .innerJoin(products, eq(boms.productId, products.id))
                .where(whereClause)
            : Promise.resolve(null),
        ]);

        const hasMore = params.ids.length === 0 && rows.length > params.limit;
        const items = hasMore ? rows.slice(0, params.limit) : rows;

        return res.json({
          items,
          hasMore,
          ...(totalRows ? { total: Number(totalRows[0]?.count ?? 0) } : {}),
          limit: params.limit,
          offset: fetchOffset,
        });
      } catch (error) {
        console.error('Lookup boms error:', error);
        return res.status(500).json({ error: 'Gagal mencari BoM.' });
      }
    })
  );

  // ---- LOTS ----
  router.get(
    '/lots',
    requireAuth,
    requireCompanyContext(),
    requireLookupPermission('lots'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const scope = getRequestScope(req);
        const params = parseLookupParams(req.query as Record<string, unknown>, 'lots');

        const conditions: SQL[] = [
          eq(stockLots.userId, scope.workspaceUserId),
          or(
            inArray(stockLots.companyId, scope.scopeCompanyIds),
            inArray(stockLots.physicalCompanyId, scope.scopeCompanyIds),
            inArray(stockLots.ownerCompanyId, scope.scopeCompanyIds)
          )!,
        ];

        if (params.productId) {
          conditions.push(eq(stockLots.productId, params.productId));
        }
        if (params.location) {
          conditions.push(eq(stockLots.warehouseLocation, params.location));
        }
        const rawLocations =
          typeof req.query.locations === 'string' ? req.query.locations.trim() : '';
        if (rawLocations) {
          const locList = rawLocations
            .split(',')
            .map((s) => s.trim().slice(0, 100))
            .filter(Boolean)
            .slice(0, 10);
          if (locList.length > 0) {
            conditions.push(inArray(stockLots.warehouseLocation, locList));
          }
        }
        const rawExcludeLocation =
          typeof req.query.excludeLocation === 'string'
            ? req.query.excludeLocation.trim().slice(0, 100)
            : '';
        if (rawExcludeLocation) {
          conditions.push(ne(stockLots.warehouseLocation, rawExcludeLocation));
        }
        if (params.inStockOnly) {
          conditions.push(sql`${stockLots.qtyOnHand}::numeric > 0`);
        }
        const rawStockStatus =
          typeof req.query.stockStatus === 'string'
            ? req.query.stockStatus.trim().toLowerCase()
            : '';
        if (
          rawStockStatus &&
          ['quarantine', 'available', 'reserved', 'conditional_sort', 'rejected'].includes(
            rawStockStatus
          )
        ) {
          conditions.push(eq(stockLots.stockStatus, rawStockStatus));
        }
        const rawQcStatus =
          typeof req.query.qcStatus === 'string'
            ? req.query.qcStatus.trim().toLowerCase()
            : '';
        if (
          rawQcStatus &&
          ['pending', 'passed', 'failed', 'conditional', 'quarantine'].includes(rawQcStatus)
        ) {
          conditions.push(eq(stockLots.qcStatus, rawQcStatus));
        }

        if (params.ids.length > 0) {
          conditions.push(inArray(stockLots.id, params.ids));
        } else if (params.q.length >= 1) {
          const escaped = escapeLikePattern(params.q);
          conditions.push(ilike(stockLots.lotNumber, `%${escaped}%`));
        }

        const whereClause = and(...conditions)!;
        const selectFields = {
          id: stockLots.id,
          productId: stockLots.productId,
          lotNumber: stockLots.lotNumber,
          expiryDate: stockLots.expiryDate,
          warehouseLocation: stockLots.warehouseLocation,
          stockStatus: stockLots.stockStatus,
          qtyOnHand: stockLots.qtyOnHand,
          qtyReserved: stockLots.qtyReserved,
        };

        const rawSort =
          typeof req.query.sort === 'string' ? req.query.sort.trim().toLowerCase() : '';
        let orderByExprs: SQL[];
        if (params.ids.length === 0 && params.q.length >= 1) {
          const qLower = params.q.toLowerCase();
          const prefixLower = `${escapeLikePattern(qLower)}%`;
          orderByExprs = [
            sql`CASE
              WHEN lower(${stockLots.lotNumber}) = ${qLower} THEN 0
              WHEN lower(${stockLots.lotNumber}) LIKE ${prefixLower} ESCAPE '\\' THEN 1
              ELSE 2
            END ASC`,
            ...(rawSort === 'fefo'
              ? [sql`${stockLots.expiryDate} ASC NULLS LAST`, asc(stockLots.id)]
              : [asc(stockLots.lotNumber), asc(stockLots.id)]),
          ];
        } else if (rawSort === 'fefo') {
          orderByExprs = [sql`${stockLots.expiryDate} ASC NULLS LAST`, asc(stockLots.id)];
        } else {
          orderByExprs = [desc(stockLots.id), asc(stockLots.lotNumber)];
        }

        const fetchLimit = params.ids.length > 0 ? params.ids.length : params.limit + 1;
        const fetchOffset = params.ids.length > 0 ? 0 : params.offset;

        const [rows, totalRows] = await Promise.all([
          db
            .select(selectFields)
            .from(stockLots)
            .where(whereClause)
            .orderBy(...orderByExprs)
            .limit(fetchLimit)
            .offset(fetchOffset),
          params.includeTotal && params.ids.length === 0
            ? db
                .select({ count: sql<number>`count(*)::int` })
                .from(stockLots)
                .where(whereClause)
            : Promise.resolve(null),
        ]);

        const hasMore = params.ids.length === 0 && rows.length > params.limit;
        const items = hasMore ? rows.slice(0, params.limit) : rows;

        return res.json({
          items,
          hasMore,
          ...(totalRows ? { total: Number(totalRows[0]?.count ?? 0) } : {}),
          limit: params.limit,
          offset: fetchOffset,
        });
      } catch (error) {
        console.error('Lookup lots error:', error);
        return res.status(500).json({ error: 'Gagal mencari lot.' });
      }
    })
  );

  return router;
}
