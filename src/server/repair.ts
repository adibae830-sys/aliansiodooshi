import { type NextFunction, type Response, Router } from 'express';
import { and, asc, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  companySettings,
  customerDeliveryOrders,
  partners,
  products,
  qcInspections,
  rejectRecords,
  repairMessages,
  repairOrderLines,
  repairOrders,
  salesOrderLines,
  salesOrders,
  stockLots,
  stockMoves,
  users,
  warehouseLocations,
  warehouses,
} from '../db/schema.ts';
import { getNextCompanySequence, writeAuditLog } from '../db/companies.ts';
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

export const REPAIR_STATES = ['draft', 'confirmed', 'under_repair', 'done', 'cancel'] as const;
export type RepairState = (typeof REPAIR_STATES)[number];

export const REPAIR_LINE_TYPES = ['add', 'remove', 'recycle'] as const;
export type RepairLineType = (typeof REPAIR_LINE_TYPES)[number];

export type RepairAction = 'confirm' | 'start' | 'end' | 'cancel' | 'set_to_draft';

export const REPAIR_STATE_TRANSITIONS: Record<RepairAction, { from: RepairState[]; to: RepairState }> = {
  confirm: { from: ['draft'], to: 'confirmed' },
  start: { from: ['confirmed'], to: 'under_repair' },
  end: { from: ['under_repair'], to: 'done' },
  cancel: { from: ['draft', 'confirmed', 'under_repair'], to: 'cancel' },
  set_to_draft: { from: ['cancel'], to: 'draft' },
};

export function canTransitionRepairState(
  from: string,
  action: RepairAction
): { ok: boolean; nextState?: RepairState } {
  const rule = REPAIR_STATE_TRANSITIONS[action];
  if (!rule) return { ok: false };
  if (rule.from.includes(from as RepairState)) {
    return { ok: true, nextState: rule.to };
  }
  return { ok: false };
}

export function computeRepairLinePrice(unitPrice: number | string | null | undefined, underWarranty: boolean): number {
  if (underWarranty) return 0;
  const num = Number(unitPrice ?? 0);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.round(num);
}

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
  return headerLocations.productDestLocation;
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

function todayDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return todayDate();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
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

function handleRepairError(res: Response, error: unknown, fallbackMessage: string, fallbackCode: 'err.repair.fetchFailed' | 'err.repair.saveFailed' | 'err.repair.quotationCreateFailed' | 'err.repair.settingsSaveFailed' = 'err.repair.saveFailed') {
  if (error instanceof AppError) {
    return sendErrorResponse(res, error, error.status ?? 400, error.message);
  }
  return sendErrorResponse(res, error, 500, fallbackMessage, fallbackCode);
}

interface NormalizedLineInput {
  lineType: RepairLineType;
  productId: number;
  lotId: number | null;
  lotNumber: string | null;
  expiryDate: string | null;
  qtyDemand: number;
  uom: string;
  srcLocation: string | null;
  destLocation: string | null;
  unitCost: number;
  unitPrice: number;
  notes: string | null;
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

async function validateAndNormalizeLines(
  tx: DbTx,
  companyId: number,
  rawLines: unknown,
  underWarranty: boolean,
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
      uom: products.uom,
      unitCost: products.unitCost,
      salePrice: products.salePrice,
    })
    .from(products)
    .where(inArray(products.id, productIds));
  const prodMap = new Map(prodRows.map((p) => [p.id, p]));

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

    const srcLocation =
      typeof obj.srcLocation === 'string' && obj.srcLocation.trim()
        ? obj.srcLocation.trim()
        : headerLocations.partsSrcLocation;
    const destLocation =
      typeof obj.destLocation === 'string' && obj.destLocation.trim()
        ? obj.destLocation.trim()
        : resolveRepairLineDestination(lineType, headerLocations);

    const rawLotNo = typeof obj.lotNumber === 'string' ? obj.lotNumber.trim() : '';
    const lotNumber = rawLotNo ? validateBatchLotFormat(rawLotNo, { required: false, label: 'Nomor Lot' }) : null;
    const rawExpiry = typeof obj.expiryDate === 'string' ? obj.expiryDate.trim() : '';

    normalized.push({
      lineType,
      productId,
      lotId,
      lotNumber,
      expiryDate: rawExpiry || null,
      qtyDemand,
      uom: typeof obj.uom === 'string' && obj.uom.trim() ? obj.uom.trim() : prod.uom || 'Unit',
      srcLocation,
      destLocation,
      unitCost: Math.max(0, Math.round(Number(obj.unitCost ?? prod.unitCost ?? 0))),
      unitPrice: computeRepairLinePrice(Number(obj.unitPrice ?? prod.salePrice ?? 0), underWarranty),
      notes: typeof obj.notes === 'string' && obj.notes.trim() ? obj.notes.trim() : null,
    });
  }
  return normalized;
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

export function createRepairRouter(): Router {
  const router = Router();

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
        const stateFilter = typeof req.query.state === 'string' ? req.query.state.trim() : '';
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
            state: repairOrders.state,
            priority: repairOrders.priority,
            underWarranty: repairOrders.underWarranty,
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
          if (r.state === 'done') {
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
          const totalPartsAmount = rLines.reduce((sum, l) => {
            const price = r.underWarranty ? 0 : Math.round(Number(l.unitPrice || 0));
            return sum + Math.round(Number(l.qtyDemand || 0) * price);
          }, 0);
          return {
            ...r,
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

  router.get(
    '/lookups',
    requireAuth,
    requireCompanyContext(),
    requirePermission('repair', 'view'),
    withCompanyContext(async (req: AuthRequest, res: Response) => {
      try {
        const companyId = req.activeCompanyId!;
        const scopeIds =
          req.selectedCompanyIds && req.selectedCompanyIds.length > 0
            ? req.selectedCompanyIds
            : [companyId];

        const [productRows, partnerRows, lotRows, rejectRows, doRows, userRows] = await Promise.all([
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
            })
            .from(products)
            .where(or(inArray(products.companyId, scopeIds), eq(products.isShared, true)))
            .orderBy(asc(products.name)),
          db
            .select({
              id: partners.id,
              name: partners.name,
              partnerType: partners.partnerType,
            })
            .from(partners)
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
            .where(eq(stockLots.companyId, companyId))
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
        ]);

        return res.json({
          products: productRows,
          partners: partnerRows,
          lots: lotRows,
          rejects: rejectRows,
          customerDos: doRows,
          users: userRows,
        });
      } catch (error) {
        return handleRepairError(res, error, 'Gagal memuat referensi Repair.', 'err.repair.fetchFailed');
      }
    })
  );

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
              .select({ id: partners.id, name: partners.name })
              .from(partners)
              .where(eq(partners.id, header.partnerId))
              .limit(1)
          : [null];

        const lines = await db
          .select({
            id: repairOrderLines.id,
            lineType: repairOrderLines.lineType,
            productId: repairOrderLines.productId,
            productName: products.name,
            productSku: products.sku,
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
            stockMoveId: repairOrderLines.stockMoveId,
            notes: repairOrderLines.notes,
          })
          .from(repairOrderLines)
          .leftJoin(products, eq(repairOrderLines.productId, products.id))
          .where(eq(repairOrderLines.repairOrderId, header.id))
          .orderBy(asc(repairOrderLines.id));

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

        return res.json({
          ...header,
          product,
          partner,
          lines: enrichedLines,
          shortages,
          messages,
          stockMoves: moves,
          sourceSo,
          quotationSo,
          sourceCustomerDo,
          sourceReject,
          qcInspection,
        });
      } catch (error) {
        return handleRepairError(res, error, 'Gagal memuat detail Repair Order.', 'err.repair.fetchFailed');
      }
    })
  );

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
        const underWarranty = Boolean(body.underWarranty);
        const priority = body.priority === 'urgent' ? 'urgent' : 'normal';
        const scheduledDate =
          typeof body.scheduledDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.scheduledDate.trim())
            ? body.scheduledDate.trim()
            : todayDate();

        const created = await db.transaction(async (tx) => {
          const [prod] = await tx
            .select({ id: products.id, uom: products.uom })
            .from(products)
            .where(eq(products.id, productId))
            .limit(1);
          if (!prod) {
            throw appError('err.repair.productNotFound', undefined, 'Produk yang diperbaiki tidak ditemukan.', { status: 400 });
          }

          if (partnerId) {
            const [partner] = await tx
              .select({ id: partners.id })
              .from(partners)
              .where(eq(partners.id, partnerId))
              .limit(1);
            if (!partner) {
              throw appError('err.repair.partnerNotFound', undefined, 'Pelanggan tidak ditemukan.', { status: 400 });
            }
          }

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

          const lines = await validateAndNormalizeLines(tx, companyId, body.lines, underWarranty, headerLocations);

          const fiscalYear = Number(scheduledDate.slice(0, 4)) || new Date().getFullYear();
          const repairNumber = await getNextCompanySequence(tx, companyId, 'REP', fiscalYear);

          const [ro] = await tx
            .insert(repairOrders)
            .values({
              companyId,
              ownerCompanyId: companyId,
              repairNumber,
              state: 'draft',
              priority,
              underWarranty,
              partnerId,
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
              diagnosis: typeof body.diagnosis === 'string' ? body.diagnosis.trim() || null : null,
              internalNotes: typeof body.internalNotes === 'string' ? body.internalNotes.trim() || null : null,
              tags: typeof body.tags === 'string' ? body.tags.trim() || null : null,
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
                notes: l.notes,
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
            summary: `Repair Order ${repairNumber} dibuat (draft).`,
          });

          return ro;
        });

        return res.status(201).json(created);
      } catch (error) {
        return handleRepairError(res, error, 'Gagal membuat Repair Order.');
      }
    })
  );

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
          const repairNumber = await getNextCompanySequence(tx, companyId, 'REP', fiscalYear);
          const qtyVal = Math.max(0.001, Number(rej.qtyRemaining || rej.qtyRejected || 1));

          const [ro] = await tx
            .insert(repairOrders)
            .values({
              companyId,
              ownerCompanyId: rej.ownerCompanyId ?? companyId,
              repairNumber,
              state: 'draft',
              priority: 'normal',
              underWarranty: false,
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
          if (existing.state !== 'draft') {
            throw appError('err.repair.onlyDraftEditable', undefined, 'Hanya Repair Order berstatus draft yang dapat diubah.', { status: 400 });
          }

          const underWarranty =
            body.underWarranty !== undefined ? Boolean(body.underWarranty) : existing.underWarranty;
          const productId = body.productId !== undefined ? parsePositiveInt(body.productId) : existing.productId;
          if (!productId) {
            throw appError('err.repair.productNotFound', undefined, 'Produk yang diperbaiki wajib dipilih.', { status: 400 });
          }
          const qty = body.qty !== undefined ? parsePositiveDecimal(body.qty) : Number(existing.qty);
          if (qty === null || qty <= 0) {
            throw appError('err.repair.invalidQty', undefined, 'Jumlah harus lebih besar dari 0.', { status: 400 });
          }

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

          const [saved] = await tx
            .update(repairOrders)
            .set({
              priority: body.priority === 'urgent' ? 'urgent' : body.priority === 'normal' ? 'normal' : existing.priority,
              underWarranty,
              partnerId: body.partnerId === null ? null : body.partnerId !== undefined ? parsePositiveInt(body.partnerId) : existing.partnerId,
              productId,
              qty: qty.toFixed(3),
              lotId: body.lotId === null ? null : body.lotId !== undefined ? parsePositiveInt(body.lotId) : existing.lotId,
              lotNumber: body.lotNumber !== undefined ? (typeof body.lotNumber === 'string' && body.lotNumber.trim() ? validateBatchLotFormat(body.lotNumber, { required: false, label: 'Nomor Lot' }) : null) : existing.lotNumber,
              expiryDate: body.expiryDate !== undefined ? (typeof body.expiryDate === 'string' && body.expiryDate.trim() ? body.expiryDate.trim() : null) : existing.expiryDate,
              ...headerLocations,
              scheduledDate: typeof body.scheduledDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.scheduledDate.trim()) ? body.scheduledDate.trim() : existing.scheduledDate,
              diagnosis: body.diagnosis !== undefined ? (typeof body.diagnosis === 'string' ? body.diagnosis.trim() || null : null) : existing.diagnosis,
              internalNotes: body.internalNotes !== undefined ? (typeof body.internalNotes === 'string' ? body.internalNotes.trim() || null : null) : existing.internalNotes,
              tags: body.tags !== undefined ? (typeof body.tags === 'string' ? body.tags.trim() || null : null) : existing.tags,
              responsibleUserId: body.responsibleUserId !== undefined ? parsePositiveInt(body.responsibleUserId) : existing.responsibleUserId,
              sourceCustomerDoId: body.sourceCustomerDoId !== undefined ? parsePositiveInt(body.sourceCustomerDoId) : existing.sourceCustomerDoId,
              updatedAt: new Date(),
            })
            .where(eq(repairOrders.id, existing.id))
            .returning();

          if (Array.isArray(body.lines)) {
            const lines = await validateAndNormalizeLines(tx, companyId, body.lines, underWarranty, headerLocations);
            await tx.delete(repairOrderLines).where(eq(repairOrderLines.repairOrderId, existing.id));
            if (lines.length > 0) {
              await tx.insert(repairOrderLines).values(
                lines.map((l) => ({
                  companyId,
                  repairOrderId: existing.id,
                  lineType: l.lineType,
                  productId: l.productId,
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
                  notes: l.notes,
                }))
              );
            }
          } else if (underWarranty !== existing.underWarranty && underWarranty) {
            await tx
              .update(repairOrderLines)
              .set({ unitPrice: 0 })
              .where(eq(repairOrderLines.repairOrderId, existing.id));
          }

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
          if (!['draft', 'cancel'].includes(existing.state)) {
            throw appError('err.repair.onlyDraftOrCancelDeletable', undefined, 'Hanya Repair Order berstatus draft atau dibatalkan yang dapat dihapus.', { status: 400 });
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

  // Confirm: draft -> confirmed (ZERO stock mutation!)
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
              from: ro.state,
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

  // Start: confirmed -> under_repair (ZERO stock mutation!)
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

  // End: under_repair -> done (SINGLE atomic stock transaction; NO journal entries!)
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

          // Pre-load existing lots for manual lot/expiry consistency checks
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

          for (const line of lines) {
            const qty = Number(line.qtyDemand || 0);
            if (qty <= 0) continue;

            const lineType = line.lineType as RepairLineType;
            if (lineType === 'add') {
              // Deduct part from stock_lots ONE TIME
              if (!line.lotId) {
                throw appError('err.repair.lotRequired', undefined, 'Lot stok komponen wajib dipilih sebelum menyelesaikan perbaikan.', { status: 400 });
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
                  toLocation: ro.productDestLocation,
                  qty: qty.toFixed(3),
                  stockStatus: 'available',
                  sourceDocType: 'repair_order',
                  sourceDocId: ro.id,
                  sourceDocNumber: ro.repairNumber,
                  actorUserId,
                  notes: `Repair Add (${ro.repairNumber})`,
                })
                .returning({ id: stockMoves.id });

              await tx
                .update(repairOrderLines)
                .set({
                  qtyDone: qty.toFixed(3),
                  lotNumber: srcLot.lotNumber,
                  expiryDate: srcLot.expiryDate,
                  stockMoveId: move.id,
                })
                .where(eq(repairOrderLines.id, line.id));
            } else {
              // remove or recycle -> ALWAYS non-sellable 'quarantine' stock status!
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

          // Move main repaired product lot (if linked) and optionally create QC inspection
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

          // Update linked SO Repair service line qty_delivered & sync SO statuses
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

          const [saved] = await tx
            .update(repairOrders)
            .set({
              state: 'done',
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
              to: 'done',
              ref: ro.repairNumber,
            }),
          });

          await writeAuditLog(tx, {
            companyId,
            userId: actorUserId,
            action: 'repair_completed',
            entityType: 'repair_order',
            entityId: ro.id,
            summary: `Repair Order ${ro.repairNumber} selesai (requireQC=${requireQc}).`,
          });

          return saved;
        });

        return res.json(result);
      } catch (error) {
        return handleRepairError(res, error, 'Gagal menyelesaikan Repair Order.');
      }
    })
  );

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
              from: ro.state,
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

  // Set to Draft: cancel -> draft
  router.post(
    '/:id/set-to-draft',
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
          const transition = canTransitionRepairState(ro.state, 'set_to_draft');
          if (!transition.ok) {
            throw appError('err.repair.invalidState', { state: ro.state }, `Repair Order pada status ${ro.state} tidak dapat dikembalikan ke draft.`, { status: 400 });
          }

          const [saved] = await tx
            .update(repairOrders)
            .set({ state: 'draft', cancelledAt: null, updatedAt: new Date() })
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
              to: 'draft',
              ref: ro.repairNumber,
            }),
          });

          return saved;
        });

        return res.json(updated);
      } catch (error) {
        return handleRepairError(res, error, 'Gagal mengembalikan Repair Order ke draft.');
      }
    })
  );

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
          if (ro.quotationSoId) {
            throw appError('err.repair.quotationAlreadyExists', undefined, 'Quotation untuk Repair Order ini sudah pernah dibuat.', { status: 409 });
          }
          if (!ro.partnerId) {
            throw appError('err.repair.partnerNotFound', undefined, 'Pelanggan wajib diisi sebelum membuat Quotation.', { status: 400 });
          }

          const addLines = await tx
            .select({
              id: repairOrderLines.id,
              productId: repairOrderLines.productId,
              qtyDemand: repairOrderLines.qtyDemand,
              uom: repairOrderLines.uom,
              unitPrice: repairOrderLines.unitPrice,
              notes: repairOrderLines.notes,
              productName: products.name,
            })
            .from(repairOrderLines)
            .leftJoin(products, eq(repairOrderLines.productId, products.id))
            .where(and(eq(repairOrderLines.repairOrderId, ro.id), eq(repairOrderLines.lineType, 'add')))
            .orderBy(asc(repairOrderLines.id));

          const [mainProd] = await tx
            .select({ id: products.id, name: products.name, uom: products.uom, salePrice: products.salePrice })
            .from(products)
            .where(eq(products.id, ro.productId))
            .limit(1);

          const orderDate = todayDate();
          const fiscalYear = Number(orderDate.slice(0, 4)) || new Date().getFullYear();
          const orderNumber = await getNextCompanySequence(tx, companyId, 'SO', fiscalYear);
          const soScope = req.activeCompany?.companyRole === 'trading' ? 'trading_customer_so' : 'shi_maklon_service';

          const mainQty = Number(ro.qty || 1);
          const lineDrafts: Array<{
            productId: number;
            description: string;
            uom: string;
            qty: number;
            unitPrice: number;
          }> = addLines.map((l) => ({
            productId: l.productId,
            description: l.notes || l.productName || 'Repair Part',
            uom: l.uom || 'Unit',
            qty: Number(l.qtyDemand || 1),
            unitPrice: computeRepairLinePrice(l.unitPrice, ro.underWarranty),
          }));

          if (lineDrafts.length === 0 && mainProd) {
            lineDrafts.push({
              productId: mainProd.id,
              description: `Repair: ${mainProd.name} (${ro.repairNumber})`,
              uom: mainProd.uom || ro.uom || 'Unit',
              qty: mainQty,
              unitPrice: computeRepairLinePrice(mainProd.salePrice ?? 0, ro.underWarranty),
            });
          }

          const totalAmount = lineDrafts.reduce((sum, l) => sum + Math.round(l.qty * l.unitPrice), 0);
          const firstLine = lineDrafts[0];

          const [so] = await tx
            .insert(salesOrders)
            .values({
              userId: actorUserId,
              companyId,
              orderNumber,
              clientId: ro.partnerId,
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
              invoiceStatus: 'no',
              orderDate,
              commitmentDate: addDays(orderDate, 7),
              customerOrderRef: ro.repairNumber,
              salespersonUserId: actorUserId,
            })
            .returning();

          if (lineDrafts.length > 0) {
            await tx.insert(salesOrderLines).values(
              lineDrafts.map((l, idx) => ({
                userId: actorUserId,
                companyId,
                salesOrderId: so.id,
                lineOrder: idx + 1,
                lineType: 'product',
                productId: l.productId,
                requiresManufacturing: false,
                description: l.description,
                uom: l.uom,
                qtyOrdered: l.qty.toFixed(2),
                qtyInstructed: '0.00',
                qtyDelivered: '0.00',
                qtyInvoiced: '0.00',
                unitPrice: l.unitPrice,
                taxRate: 0,
                subtotal: Math.round(l.qty * l.unitPrice),
              }))
            );
          }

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

          return { repairOrder: updatedRo, quotation: so };
        });

        return res.status(201).json(result);
      } catch (error) {
        return handleRepairError(res, error, 'Gagal membuat Quotation dari Repair Order.', 'err.repair.quotationCreateFailed');
      }
    })
  );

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
