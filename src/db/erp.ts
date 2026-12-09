import { and, asc, desc, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  ensureMultiCompanyBaselineData,
  getMultiCompanySchemaNotice,
  isMultiCompanySchemaReady,
} from './bootstrap.ts';
import {
  LEGACY_APP_SETTINGS_COLS,
  LEGACY_BOM_COLS,
  LEGACY_BOM_LINE_COLS,
  LEGACY_CMR_COLS,
  LEGACY_EXTERNAL_INTEGRATION_COLS,
  LEGACY_INVOICE_COLS,
  LEGACY_MO_COLS,
  LEGACY_MO_MOVE_COLS,
  LEGACY_PARTNER_COLS,
  LEGACY_PO_COLS,
  LEGACY_PRODUCT_COLS,
  LEGACY_SALES_ORDER_COLS,
  LEGACY_STOCK_LOT_COLS,
  LEGACY_WORKSPACE_MEMBER_COLS,
  normalizeLegacyAppSettings,
  normalizeLegacyBom,
  normalizeLegacyBomLine,
  normalizeLegacyCmr,
  normalizeLegacyExternalIntegration,
  normalizeLegacyInvoice,
  normalizeLegacyMo,
  normalizeLegacyMoMove,
  normalizeLegacyPartner,
  normalizeLegacyPo,
  normalizeLegacyProduct,
  normalizeLegacySalesOrder,
  normalizeLegacyStockLot,
  normalizeLegacyWorkspaceMember,
} from './legacyColumns.ts';
import {
  CompanyAccessInfo,
  getNextCompanySequence,
  listUserCompanyMatrix,
  listWorkspaceCompanies,
  writeAuditLog,
} from './companies.ts';
import {
  appSettings,
  auditLogs,
  bomLines,
  boms,
  clientMaterialReceipts,
  companies,
  customerDeliveryOrders,
  deliveryInstructions,
  externalIntegrations,
  fgReceiptTransfers,
  intercompanyTransactions,
  internalWarehouseDos,
  invoices,
  manufacturingOrders,
  moMaterialMoves,
  partners,
  products,
  purchaseOrderLines,
  purchaseOrders,
  purchaseRequests,
  salesOrderLines,
  salesOrders,
  stockLots,
  stockMoves,
  warehouseLocations,
  warehouses,
  workspaceMembers,
} from './schema.ts';
import { ensureStarterData } from './seed.ts';
import { getSettingsBundle } from './settings.ts';
import { listChartOfAccounts } from './coa.ts';
import { listCompanyUsers } from './users.ts';
import { getQualityBundle } from './quality.ts';

export interface ErpMutationContext {
  companyId?: number | null;
  companyCode?: string | null;
  companyRole?: string | null;
  actorUserId?: number | null;
  canCrossCompanyFinance?: boolean;
  isCrossCompanyFinanceSession?: boolean;
}

function addYearsDate(years: number): string {
  const d = new Date();
  d.setFullYear(d.getFullYear() + years);
  return d.toISOString().slice(0, 10);
}

function todayDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function addDaysDate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

const DO_TAG_REGEX = /\n?\[DO_QTY:([0-9.]+)\]\s*$/;
const DELIVERED_SO_STATES = new Set([
  'delivered',
  'delivered_unlocked',
  'invoiced',
  'invoiced_unlocked',
]);
const LOCKED_SO_STATES = new Set(['locked', 'delivered', 'invoiced']);

function stripDoQtyTag(notes: string | null | undefined): string | null {
  if (!notes) return null;
  const cleaned = notes.replace(DO_TAG_REGEX, '').trim();
  return cleaned || null;
}

function attachDoQtyNote(notes: string | null | undefined, qty: number): string {
  const cleaned = stripDoQtyTag(notes);
  const tag = `[DO_QTY:${qty.toFixed(2)}]`;
  return cleaned ? `${cleaned}\n${tag}` : tag;
}

function enrichSalesOrder<T extends typeof salesOrders.$inferSelect>(row: T) {
  const m = row.notes?.match(DO_TAG_REGEX);
  const parsedQty = m ? Number(m[1]) : 0;
  const isDeliveredState = DELIVERED_SO_STATES.has(row.state);
  const qtyDeliveredNum =
    Number.isFinite(parsedQty) && parsedQty > 0
      ? parsedQty
      : isDeliveredState
        ? Number(row.qtyOrdered || 0)
        : 0;
  return {
    ...row,
    notes: stripDoQtyTag(row.notes),
    qtyDelivered: qtyDeliveredNum.toFixed(2),
    isLocked: LOCKED_SO_STATES.has(row.state),
  };
}

const PRODUCT_META_CATEGORY = '__internal_product_meta__';
const PRODUCT_META_NAME = '__shi_product_meta_store__';

export interface ProductExtendedMeta {
  canExpense?: boolean;
  purchaseUom?: string;
  allowNegativeStock?: boolean;
  routes?: string[];
  manufLeadDays?: number;
  prepareMoDays?: number;
  trackingMode?: 'serial' | 'lot' | 'none' | string;
  useExpirationDate?: boolean;
  expirationDays?: number;
  bestBeforeDays?: number;
  removalDays?: number;
  alertDays?: number;
  internalTransferDescription?: string | null;
}

function defaultRoutesForProduct(row: typeof products.$inferSelect): string[] {
  if (row.category === 'finished_good') return ['mto', 'manufacture'];
  if (row.ownership === 'client_consigned') return ['terima_cv_shi'];
  return ['buy'];
}

function attachProductMeta<T extends typeof products.$inferSelect>(
  row: T,
  metaMap: Record<string, ProductExtendedMeta>
) {
  const m = metaMap[String(row.id)] || {};
  return {
    ...row,
    canExpense: m.canExpense ?? false,
    purchaseUom: m.purchaseUom || row.uom,
    allowNegativeStock: m.allowNegativeStock ?? false,
    routes: Array.isArray(m.routes) ? m.routes : defaultRoutesForProduct(row),
    manufLeadDays: m.manufLeadDays ?? (row.category === 'finished_good' ? 14 : 0),
    prepareMoDays: m.prepareMoDays ?? (row.category === 'finished_good' ? 1 : 0),
    trackingMode:
      m.trackingMode || (row.trackInventory || row.requiresLot ? 'lot' : 'none'),
    useExpirationDate: m.useExpirationDate ?? (row.category !== 'packaging'),
    expirationDays: m.expirationDays ?? 0,
    bestBeforeDays: m.bestBeforeDays ?? 0,
    removalDays: m.removalDays ?? 0,
    alertDays: m.alertDays ?? 0,
    internalTransferDescription: m.internalTransferDescription ?? null,
  };
}

async function readProductMetaMap(
  userId: number,
  preloadedIntegrations?: Array<typeof externalIntegrations.$inferSelect>
): Promise<{ rowId: number | null; map: Record<string, ProductExtendedMeta> }> {
  const mcReady = isMultiCompanySchemaReady();
  const rows = preloadedIntegrations
    ? preloadedIntegrations.filter((r) => r.category === PRODUCT_META_CATEGORY)
    : mcReady
      ? await db
          .select()
          .from(externalIntegrations)
          .where(
            and(
              eq(externalIntegrations.userId, userId),
              eq(externalIntegrations.category, PRODUCT_META_CATEGORY)
            )
          )
          .limit(1)
      : (
          await db
            .select(LEGACY_EXTERNAL_INTEGRATION_COLS)
            .from(externalIntegrations)
            .where(
              and(
                eq(externalIntegrations.userId, userId),
                eq(externalIntegrations.category, PRODUCT_META_CATEGORY)
              )
            )
            .limit(1)
        ).map(normalizeLegacyExternalIntegration);

  if (!rows[0]) return { rowId: null, map: {} };
  try {
    const parsed = JSON.parse(rows[0].customHeaderValue || '{}');
    return {
      rowId: rows[0].id,
      map: parsed && typeof parsed === 'object' ? (parsed as Record<string, ProductExtendedMeta>) : {},
    };
  } catch {
    return { rowId: rows[0].id, map: {} };
  }
}

async function saveProductMetaEntry(
  userId: number,
  productId: number,
  patch: ProductExtendedMeta
): Promise<Record<string, ProductExtendedMeta>> {
  const { rowId, map } = await readProductMetaMap(userId);
  const key = String(productId);
  const nextEntry: ProductExtendedMeta = {
    ...(map[key] || {}),
    ...patch,
  };
  const nextMap = { ...map, [key]: nextEntry };
  const serialized = JSON.stringify(nextMap);

  if (rowId) {
    await db
      .update(externalIntegrations)
      .set({ customHeaderValue: serialized, lastTestedAt: new Date() })
      .where(eq(externalIntegrations.id, rowId));
  } else {
    await db.insert(externalIntegrations).values({
      userId,
      name: PRODUCT_META_NAME,
      category: PRODUCT_META_CATEGORY,
      baseUrl: 'internal://product-meta',
      httpMethod: 'POST',
      authType: 'none',
      envVarName: null,
      customHeaderName: 'X-Internal-Store',
      customHeaderValue: serialized,
      triggerEvent: 'manual',
      isActive: true,
      lastTestStatus: 'Active',
    });
  }
  return nextMap;
}

export async function getErpWorkspace(
  userId: number,
  includeRegisteredUsers = false,
  activeCompany?: CompanyAccessInfo | null,
  selectedCompanyIds?: number[] | null
) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady && activeCompany ? activeCompany.id : null;
    const targetCompanyIds = mcReady
      ? Array.from(
          new Set(
            (selectedCompanyIds && selectedCompanyIds.length > 0
              ? selectedCompanyIds
              : companyId
                ? [companyId]
                : []
            ).filter((id) => Number.isInteger(id) && id > 0)
          )
        )
      : [];
    const hasScope = targetCompanyIds.length > 0;
    const inScope = (col: any) =>
      targetCompanyIds.length === 1 ? eq(col, targetCompanyIds[0]) : inArray(col, targetCompanyIds);

    const fetchAll = () =>
      mcReady
        ? Promise.all([
            db
              .select()
              .from(partners)
              .where(
                hasScope
                  ? and(
                      eq(partners.userId, userId),
                      or(
                        inScope(partners.companyId),
                        eq(partners.isShared, true),
                        isNull(partners.companyId)
                      )
                    )
                  : eq(partners.userId, userId)
              )
              .orderBy(desc(partners.id)),
            db
              .select()
              .from(products)
              .where(
                hasScope
                  ? and(
                      eq(products.userId, userId),
                      or(
                        inScope(products.companyId),
                        eq(products.isShared, true),
                        isNull(products.companyId)
                      )
                    )
                  : eq(products.userId, userId)
              )
              .orderBy(desc(products.id)),
            db
              .select()
              .from(stockLots)
              .where(
                hasScope
                  ? and(
                      eq(stockLots.userId, userId),
                      or(
                        inScope(stockLots.companyId),
                        inScope(stockLots.physicalCompanyId),
                        inScope(stockLots.ownerCompanyId)
                      )
                    )
                  : eq(stockLots.userId, userId)
              )
              .orderBy(desc(stockLots.id)),
            db
              .select()
              .from(boms)
              .where(
                hasScope
                  ? and(
                      eq(boms.userId, userId),
                      or(
                        inScope(boms.companyId),
                        eq(boms.isShared, true),
                        isNull(boms.companyId)
                      )
                    )
                  : eq(boms.userId, userId)
              )
              .orderBy(desc(boms.id)),
            db.select().from(bomLines).where(eq(bomLines.userId, userId)),
            db
              .select()
              .from(salesOrders)
              .where(
                hasScope
                  ? and(eq(salesOrders.userId, userId), inScope(salesOrders.companyId))
                  : eq(salesOrders.userId, userId)
              )
              .orderBy(desc(salesOrders.id)),
            db
              .select()
              .from(manufacturingOrders)
              .where(
                hasScope
                  ? and(
                      eq(manufacturingOrders.userId, userId),
                      or(
                        inScope(manufacturingOrders.companyId),
                        inScope(manufacturingOrders.ownerCompanyId)
                      )
                    )
                  : eq(manufacturingOrders.userId, userId)
              )
              .orderBy(desc(manufacturingOrders.id)),
            db
              .select()
              .from(moMaterialMoves)
              .where(
                hasScope
                  ? and(
                      eq(moMaterialMoves.userId, userId),
                      inScope(moMaterialMoves.companyId)
                    )
                  : eq(moMaterialMoves.userId, userId)
              ),
            db
              .select()
              .from(purchaseOrders)
              .where(
                hasScope
                  ? and(
                      eq(purchaseOrders.userId, userId),
                      or(
                        inScope(purchaseOrders.companyId),
                        inScope(purchaseOrders.buyerCompanyId),
                        inScope(purchaseOrders.physicalCompanyId),
                        inScope(purchaseOrders.createdByCompanyId),
                        inScope(purchaseOrders.intercompanyTargetCompanyId)
                      )
                    )
                  : eq(purchaseOrders.userId, userId)
              )
              .orderBy(desc(purchaseOrders.id)),
            db
              .select()
              .from(clientMaterialReceipts)
              .where(
                hasScope
                  ? and(
                      eq(clientMaterialReceipts.userId, userId),
                      or(
                        inScope(clientMaterialReceipts.companyId),
                        inScope(clientMaterialReceipts.ownerCompanyId)
                      )
                    )
                  : eq(clientMaterialReceipts.userId, userId)
              )
              .orderBy(desc(clientMaterialReceipts.id)),
            db
              .select()
              .from(invoices)
              .where(
                hasScope
                  ? and(eq(invoices.userId, userId), inScope(invoices.companyId))
                  : eq(invoices.userId, userId)
              )
              .orderBy(desc(invoices.id)),
            db.select().from(appSettings).where(eq(appSettings.userId, userId)).limit(1),
            db
              .select()
              .from(workspaceMembers)
              .where(
                hasScope
                  ? and(
                      eq(workspaceMembers.userId, userId),
                      inScope(workspaceMembers.companyId)
                    )
                  : eq(workspaceMembers.userId, userId)
              )
              .orderBy(desc(workspaceMembers.id)),
            db
              .select()
              .from(externalIntegrations)
              .where(eq(externalIntegrations.userId, userId))
              .orderBy(desc(externalIntegrations.id)),
            listChartOfAccounts(userId, hasScope ? targetCompanyIds : null),
            includeRegisteredUsers ? listCompanyUsers(userId) : Promise.resolve([]),
          ])
        : Promise.all([
            db
              .select(LEGACY_PARTNER_COLS)
              .from(partners)
              .where(eq(partners.userId, userId))
              .orderBy(desc(partners.id))
              .then((rows) => rows.map(normalizeLegacyPartner)),
            db
              .select(LEGACY_PRODUCT_COLS)
              .from(products)
              .where(eq(products.userId, userId))
              .orderBy(desc(products.id))
              .then((rows) => rows.map(normalizeLegacyProduct)),
            db
              .select(LEGACY_STOCK_LOT_COLS)
              .from(stockLots)
              .where(eq(stockLots.userId, userId))
              .orderBy(desc(stockLots.id))
              .then((rows) => rows.map(normalizeLegacyStockLot)),
            db
              .select(LEGACY_BOM_COLS)
              .from(boms)
              .where(eq(boms.userId, userId))
              .orderBy(desc(boms.id))
              .then((rows) => rows.map(normalizeLegacyBom)),
            db
              .select(LEGACY_BOM_LINE_COLS)
              .from(bomLines)
              .where(eq(bomLines.userId, userId))
              .then((rows) => rows.map(normalizeLegacyBomLine)),
            db
              .select(LEGACY_SALES_ORDER_COLS)
              .from(salesOrders)
              .where(eq(salesOrders.userId, userId))
              .orderBy(desc(salesOrders.id))
              .then((rows) => rows.map(normalizeLegacySalesOrder)),
            db
              .select(LEGACY_MO_COLS)
              .from(manufacturingOrders)
              .where(eq(manufacturingOrders.userId, userId))
              .orderBy(desc(manufacturingOrders.id))
              .then((rows) => rows.map(normalizeLegacyMo)),
            db
              .select(LEGACY_MO_MOVE_COLS)
              .from(moMaterialMoves)
              .where(eq(moMaterialMoves.userId, userId))
              .then((rows) => rows.map(normalizeLegacyMoMove)),
            db
              .select(LEGACY_PO_COLS)
              .from(purchaseOrders)
              .where(eq(purchaseOrders.userId, userId))
              .orderBy(desc(purchaseOrders.id))
              .then((rows) => rows.map(normalizeLegacyPo)),
            db
              .select(LEGACY_CMR_COLS)
              .from(clientMaterialReceipts)
              .where(eq(clientMaterialReceipts.userId, userId))
              .orderBy(desc(clientMaterialReceipts.id))
              .then((rows) => rows.map(normalizeLegacyCmr)),
            db
              .select(LEGACY_INVOICE_COLS)
              .from(invoices)
              .where(eq(invoices.userId, userId))
              .orderBy(desc(invoices.id))
              .then((rows) => rows.map(normalizeLegacyInvoice)),
            db
              .select(LEGACY_APP_SETTINGS_COLS)
              .from(appSettings)
              .where(eq(appSettings.userId, userId))
              .limit(1)
              .then((rows) => rows.map(normalizeLegacyAppSettings)),
            db
              .select(LEGACY_WORKSPACE_MEMBER_COLS)
              .from(workspaceMembers)
              .where(eq(workspaceMembers.userId, userId))
              .orderBy(desc(workspaceMembers.id))
              .then((rows) => rows.map(normalizeLegacyWorkspaceMember)),
            db
              .select(LEGACY_EXTERNAL_INTEGRATION_COLS)
              .from(externalIntegrations)
              .where(eq(externalIntegrations.userId, userId))
              .orderBy(desc(externalIntegrations.id))
              .then((rows) => rows.map(normalizeLegacyExternalIntegration)),
            listChartOfAccounts(userId, companyId),
            includeRegisteredUsers ? listCompanyUsers(userId) : Promise.resolve([]),
          ]);

    let results = await fetchAll();
    if (results[0].length === 0) {
      const totalPartners = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(partners)
        .where(eq(partners.userId, userId));
      if ((totalPartners[0]?.count || 0) === 0) {
        await ensureStarterData(userId);
        if (mcReady) {
          await ensureMultiCompanyBaselineData(userId);
        }
        results = await fetchAll();
      }
    }

    const [
      partnerRows,
      productRows,
      lotRows,
      bomRows,
      bomLineRows,
      soRows,
      moRows,
      moMoveRows,
      poRows,
      cmrRows,
      invoiceRows,
      settingsRows,
      memberRows,
      integrationRows,
      accountRows,
      registeredUsers,
    ] = results;

    const visibleBomIds = new Set(bomRows.map((b) => b.id));
    const filteredBomLines = bomLineRows.filter((bl) => visibleBomIds.has(bl.bomId));

    const enrichedSos = soRows.map(enrichSalesOrder);
    const companyScopedIntegrations = companyId
      ? integrationRows.filter((r) => r.companyId === companyId)
      : integrationRows;

    const visiblePoIds = poRows.map((p) => p.id);

    const [
      settingsBundle,
      productMetaStore,
      qualityBundle,
      allCompanies,
      userCompanyMatrix,
      soLineRows,
      poLineRows,
      prRows,
      diRows,
      intDoRows,
      custDoRows,
      stockMoveRows,
      fgTransferRows,
      icTxRows,
      auditLogRows,
    ] = await Promise.all([
      getSettingsBundle(
        userId,
        {
          settingsRow: settingsRows[0] ?? null,
          members: memberRows,
          integrations: companyScopedIntegrations,
        },
        companyId
      ),
      readProductMetaMap(userId, integrationRows),
      getQualityBundle(
        userId,
        {
          products: productRows,
          stockLots: lotRows,
          manufacturingOrders: moRows,
          purchaseOrders: poRows,
          salesOrders: enrichedSos,
          clientMaterialReceipts: cmrRows,
        },
        integrationRows,
        companyId
      ),
      mcReady ? listWorkspaceCompanies(userId) : Promise.resolve([]),
      mcReady && includeRegisteredUsers ? listUserCompanyMatrix(userId) : Promise.resolve([]),
      mcReady && hasScope
        ? db
            .select()
            .from(salesOrderLines)
            .where(and(eq(salesOrderLines.userId, userId), inScope(salesOrderLines.companyId)))
            .orderBy(asc(salesOrderLines.lineOrder), asc(salesOrderLines.id))
        : Promise.resolve([]),
      mcReady && visiblePoIds.length > 0
        ? db
            .select()
            .from(purchaseOrderLines)
            .where(inArray(purchaseOrderLines.purchaseOrderId, visiblePoIds))
            .orderBy(asc(purchaseOrderLines.lineOrder), asc(purchaseOrderLines.id))
        : Promise.resolve([]),
      mcReady && hasScope
        ? db
            .select()
            .from(purchaseRequests)
            .where(
              and(
                eq(purchaseRequests.userId, userId),
                or(
                  inScope(purchaseRequests.companyId),
                  inScope(purchaseRequests.tradingOwnerId)
                )
              )
            )
            .orderBy(desc(purchaseRequests.id))
        : Promise.resolve([]),
      mcReady && hasScope
        ? db
            .select()
            .from(deliveryInstructions)
            .where(
              or(
                inScope(deliveryInstructions.companyId),
                inScope(deliveryInstructions.tradingCompanyId)
              )
            )
            .orderBy(desc(deliveryInstructions.id))
        : Promise.resolve([]),
      mcReady && hasScope
        ? db
            .select()
            .from(internalWarehouseDos)
            .where(
              or(
                inScope(internalWarehouseDos.companyId),
                inScope(internalWarehouseDos.ownerCompanyId)
              )
            )
            .orderBy(desc(internalWarehouseDos.id))
        : Promise.resolve([]),
      mcReady && hasScope
        ? db
            .select()
            .from(customerDeliveryOrders)
            .where(inScope(customerDeliveryOrders.companyId))
            .orderBy(desc(customerDeliveryOrders.id))
        : Promise.resolve([]),
      mcReady && hasScope
        ? db
            .select()
            .from(stockMoves)
            .where(
              or(
                inScope(stockMoves.companyId),
                inScope(stockMoves.physicalCompanyId),
                inScope(stockMoves.ownerCompanyId)
              )
            )
            .orderBy(desc(stockMoves.id))
            .limit(200)
        : Promise.resolve([]),
      mcReady && hasScope
        ? db
            .select()
            .from(fgReceiptTransfers)
            .where(
              or(
                inScope(fgReceiptTransfers.companyId),
                inScope(fgReceiptTransfers.ownerCompanyId)
              )
            )
            .orderBy(desc(fgReceiptTransfers.id))
        : Promise.resolve([]),
      mcReady && hasScope
        ? db
            .select()
            .from(intercompanyTransactions)
            .where(
              or(
                inScope(intercompanyTransactions.sourceCompanyId),
                inScope(intercompanyTransactions.targetCompanyId)
              )
            )
            .orderBy(desc(intercompanyTransactions.id))
        : Promise.resolve([]),
      mcReady && hasScope
        ? db
            .select()
            .from(auditLogs)
            .where(inScope(auditLogs.companyId))
            .orderBy(desc(auditLogs.id))
            .limit(100)
        : Promise.resolve([]),
    ]);

    const companyIds = allCompanies.map((c) => c.id);
    const [warehouseRows, locationRows] =
      mcReady && companyIds.length > 0
        ? await Promise.all([
            db.select().from(warehouses).where(inArray(warehouses.companyId, companyIds)),
            db
              .select()
              .from(warehouseLocations)
              .where(inArray(warehouseLocations.companyId, companyIds)),
          ])
        : [[], []];

    const enrichedProducts = productRows.map((p) => attachProductMeta(p, productMetaStore.map));

    return {
      partners: partnerRows,
      products: enrichedProducts,
      stockLots: lotRows,
      boms: bomRows,
      bomLines: filteredBomLines,
      salesOrders: enrichedSos,
      manufacturingOrders: moRows,
      moMaterialMoves: moMoveRows,
      purchaseOrders: poRows,
      clientMaterialReceipts: cmrRows,
      invoices: invoiceRows,
      accounts: accountRows,
      registeredUsers,
      quality: qualityBundle,
      allCompanies,
      userCompanyMatrix,
      warehouses: warehouseRows,
      warehouseLocations: locationRows,
      salesOrderLines: soLineRows,
      purchaseOrderLines: poLineRows,
      purchaseRequests: prRows,
      deliveryInstructions: diRows,
      internalWarehouseDos: intDoRows,
      customerDeliveryOrders: custDoRows,
      stockMoves: stockMoveRows,
      fgReceiptTransfers: fgTransferRows,
      intercompanyTransactions: icTxRows,
      auditLogs: auditLogRows,
      multiCompanySchemaReady: mcReady,
      multiCompanyNotice: getMultiCompanySchemaNotice(),
      ...settingsBundle,
    };
  } catch (error) {
    console.error('Database query failed in getErpWorkspace:', error);
    const errObj = error as {
      code?: string;
      message?: string;
      cause?: { code?: string; message?: string };
    };
    const code = errObj?.code || errObj?.cause?.code;
    const causeMsg = errObj?.cause?.message || errObj?.message || '';
    if (code === '42P01') {
      throw new Error(
        `Tabel database belum lengkap (${causeMsg}). Jalankan npx drizzle-kit push --config=src/db/drizzle.config.ts.`,
        { cause: error }
      );
    }
    if (code === '42703') {
      throw new Error(
        `Skema kolom database belum diperbarui (${causeMsg}). Jalankan npx drizzle-kit push --config=src/db/drizzle.config.ts.`,
        { cause: error }
      );
    }
    throw new Error(
      causeMsg
        ? `Gagal memuat data workspace ERP: ${causeMsg}`
        : 'Gagal memuat data workspace ERP.',
      { cause: error }
    );
  }
}

export async function createPartner(
  userId: number,
  input: {
    name: string;
    partnerType: string;
    phone?: string;
    email?: string;
    city?: string;
    bpomRegPrefix?: string;
    notes?: string;
    isShared?: boolean;
  },
  ctx?: ErpMutationContext
) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;
    const partnerValues = {
      userId,
      ...(companyId ? { companyId, isShared: input.isShared ?? true } : {}),
      name: input.name.trim(),
      partnerType: input.partnerType,
      phone: input.phone?.trim() || null,
      email: input.email?.trim() || null,
      city: input.city?.trim() || null,
      bpomRegPrefix: input.bpomRegPrefix?.trim() || null,
      notes: input.notes?.trim() || null,
    };
    const [row] = mcReady
      ? await db.insert(partners).values(partnerValues).returning()
      : (await db.insert(partners).values(partnerValues).returning(LEGACY_PARTNER_COLS)).map(
          normalizeLegacyPartner
        );

    await writeAuditLog(db, {
      companyId,
      userId: ctx?.actorUserId ?? userId,
      action: 'create_partner',
      entityType: 'partner',
      entityId: row.id,
      summary: `Menambah mitra/kontak ${row.name} (${row.partnerType})`,
    });
    return row;
  } catch (error) {
    console.error('Database query failed in createPartner:', error);
    throw new Error('Gagal menyimpan data mitra/klien.', { cause: error });
  }
}

export interface ProductInput {
  sku?: string;
  name: string;
  category?: string;
  ownership?: string;
  ownerPartnerId?: number | null;
  uom?: string;
  unitCost?: number;
  salePrice?: number;
  minStock?: number;
  initialQty?: number;
  initialLotNumber?: string;
  initialExpiryDate?: string;
  productType?: string;
  canSell?: boolean;
  canPurchase?: boolean;
  invoicePolicy?: string;
  trackInventory?: boolean;
  salesTaxRate?: number;
  purchaseTaxRate?: number;
  barcode?: string | null;
  tags?: string | null;
  internalNotes?: string | null;
  salesNotes?: string | null;
  purchaseNotes?: string | null;
  purchaseControlPolicy?: string;
  weight?: number | string;
  volume?: number | string;
  deliveryLeadDays?: number;
  receiptDescription?: string | null;
  deliveryDescription?: string | null;
  incomeAccount?: string | null;
  expenseAccount?: string | null;
  efakturCode?: string;
  isFavorite?: boolean;
  canExpense?: boolean;
  purchaseUom?: string;
  allowNegativeStock?: boolean;
  routes?: string[];
  manufLeadDays?: number;
  prepareMoDays?: number;
  trackingMode?: string;
  useExpirationDate?: boolean;
  expirationDays?: number;
  bestBeforeDays?: number;
  removalDays?: number;
  alertDays?: number;
  internalTransferDescription?: string | null;
}

export async function createProduct(
  userId: number,
  input: ProductInput,
  ctx?: ErpMutationContext
) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;
    const cleanSku =
      input.sku && input.sku.trim()
        ? input.sku.trim().toUpperCase()
        : `PRD-${Date.now().toString().slice(-6)}`;
    const ownership = input.ownership || 'factory';
    const category = input.category || 'finished_good';
    const trackInventory = input.trackInventory !== undefined ? Boolean(input.trackInventory) : true;

    return await db.transaction(async (tx) => {
      const productValues = {
        userId,
        ...(companyId ? { companyId, isShared: true, ownerCompanyId: companyId } : {}),
        sku: cleanSku,
        name: input.name.trim(),
        category,
        ownership,
        ownerPartnerId: ownership === 'client_consigned' ? input.ownerPartnerId || null : null,
        uom: input.uom || 'Unit',
        unitCost:
          ownership === 'client_consigned'
            ? 0
            : Math.max(0, Math.round(Number(input.unitCost || 0))),
        salePrice: Math.max(0, Math.round(Number(input.salePrice || 0))),
        minStock: String(Math.max(0, Number(input.minStock || 0))),
        requiresLot: trackInventory,
        productType: input.productType || 'goods',
        canSell: input.canSell !== undefined ? Boolean(input.canSell) : true,
        canPurchase: input.canPurchase !== undefined ? Boolean(input.canPurchase) : true,
        invoicePolicy: input.invoicePolicy || 'ordered',
        trackInventory,
        salesTaxRate:
          input.salesTaxRate !== undefined ? Math.max(0, Math.round(Number(input.salesTaxRate))) : 12,
        purchaseTaxRate:
          input.purchaseTaxRate !== undefined
            ? Math.max(0, Math.round(Number(input.purchaseTaxRate)))
            : 12,
        barcode: input.barcode?.trim() || null,
        tags: input.tags?.trim() || null,
        internalNotes: input.internalNotes?.trim() || null,
        salesNotes: input.salesNotes?.trim() || null,
        purchaseNotes: input.purchaseNotes?.trim() || null,
        purchaseControlPolicy: input.purchaseControlPolicy || 'received',
        weight: String(Math.max(0, Number(input.weight || 0)).toFixed(2)),
        volume: String(Math.max(0, Number(input.volume || 0)).toFixed(2)),
        deliveryLeadDays: Math.max(0, Math.round(Number(input.deliveryLeadDays || 0))),
        receiptDescription: input.receiptDescription?.trim() || null,
        deliveryDescription: input.deliveryDescription?.trim() || null,
        incomeAccount: input.incomeAccount?.trim() || null,
        expenseAccount: input.expenseAccount?.trim() || null,
        efakturCode: input.efakturCode?.trim() || '000000 - Barang',
        isFavorite: Boolean(input.isFavorite),
      };
      const [product] = mcReady
        ? await tx.insert(products).values(productValues).returning()
        : (await tx.insert(products).values(productValues).returning(LEGACY_PRODUCT_COLS)).map(
            normalizeLegacyProduct
          );

      if (input.initialQty && Number(input.initialQty) > 0) {
        const location =
          category === 'finished_good'
            ? 'WH/Finished-Goods'
            : ownership === 'client_consigned'
              ? 'WH/Stock/Client-Consigned'
              : 'WH/Stock/Factory';

        await tx.insert(stockLots).values({
          userId,
          ...(companyId
            ? {
                companyId,
                physicalCompanyId: companyId,
                ownerCompanyId: companyId,
                ownershipType: ctx?.companyRole === 'trading' ? 'trading_owned' : 'shi_owned',
              }
            : {}),
          productId: product.id,
          lotNumber:
            input.initialLotNumber?.trim() ||
            `LOT-${product.sku.slice(0, 4)}-${Date.now().toString().slice(-4)}`,
          warehouseLocation: location,
          ownerPartnerId: ownership === 'client_consigned' ? input.ownerPartnerId || null : null,
          qtyOnHand: String(Number(input.initialQty)),
          qtyReserved: '0.00',
          expiryDate: input.initialExpiryDate || addYearsDate(2),
          qcStatus: 'passed',
        });
      }

      return product;
    }).then(async (product) => {
      const metaMap = await saveProductMetaEntry(userId, product.id, {
        canExpense: Boolean(input.canExpense),
        purchaseUom: input.purchaseUom || product.uom,
        allowNegativeStock: Boolean(input.allowNegativeStock),
        routes: Array.isArray(input.routes) ? input.routes : defaultRoutesForProduct(product),
        manufLeadDays:
          input.manufLeadDays !== undefined ? Math.max(0, Number(input.manufLeadDays)) : 0,
        prepareMoDays:
          input.prepareMoDays !== undefined ? Math.max(0, Number(input.prepareMoDays)) : 0,
        trackingMode: input.trackingMode || (product.trackInventory ? 'lot' : 'none'),
        useExpirationDate:
          input.useExpirationDate !== undefined
            ? Boolean(input.useExpirationDate)
            : product.category !== 'packaging',
        expirationDays:
          input.expirationDays !== undefined ? Math.max(0, Number(input.expirationDays)) : 0,
        bestBeforeDays:
          input.bestBeforeDays !== undefined ? Math.max(0, Number(input.bestBeforeDays)) : 0,
        removalDays:
          input.removalDays !== undefined ? Math.max(0, Number(input.removalDays)) : 0,
        alertDays: input.alertDays !== undefined ? Math.max(0, Number(input.alertDays)) : 0,
        internalTransferDescription: input.internalTransferDescription?.trim() || null,
      });
      await writeAuditLog(db, {
        companyId,
        userId: ctx?.actorUserId ?? userId,
        action: 'create_product',
        entityType: 'product',
        entityId: product.id,
        summary: `Menambah produk [${product.sku}] ${product.name}`,
      });
      return attachProductMeta(product, metaMap);
    });
  } catch (error) {
    console.error('Database query failed in createProduct:', error);
    throw new Error('Gagal menambahkan produk/bahan baru.', { cause: error });
  }
}

export async function updateProduct(userId: number, productId: number, input: Partial<ProductInput>) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const [existing] = mcReady
      ? await db
          .select()
          .from(products)
          .where(and(eq(products.id, productId), eq(products.userId, userId)))
      : (
          await db
            .select(LEGACY_PRODUCT_COLS)
            .from(products)
            .where(and(eq(products.id, productId), eq(products.userId, userId)))
        ).map(normalizeLegacyProduct);

    if (!existing) {
      throw new Error('Produk tidak ditemukan.');
    }

    const nextOwnership = input.ownership ?? existing.ownership;
    const nextTrack =
      input.trackInventory !== undefined ? Boolean(input.trackInventory) : existing.trackInventory;

    const productPatch = {
      sku: input.sku !== undefined && input.sku.trim() ? input.sku.trim().toUpperCase() : existing.sku,
      name: input.name !== undefined && input.name.trim() ? input.name.trim() : existing.name,
      category: input.category ?? existing.category,
      ownership: nextOwnership,
      ownerPartnerId:
        nextOwnership === 'client_consigned'
          ? input.ownerPartnerId !== undefined
            ? input.ownerPartnerId
            : existing.ownerPartnerId
          : null,
      uom: input.uom ?? existing.uom,
      unitCost:
        nextOwnership === 'client_consigned'
          ? 0
          : input.unitCost !== undefined
            ? Math.max(0, Math.round(Number(input.unitCost)))
            : existing.unitCost,
      salePrice:
        input.salePrice !== undefined
          ? Math.max(0, Math.round(Number(input.salePrice)))
          : existing.salePrice,
      minStock:
        input.minStock !== undefined
          ? String(Math.max(0, Number(input.minStock)))
          : existing.minStock,
      requiresLot: nextTrack,
      productType: input.productType ?? existing.productType,
      canSell: input.canSell !== undefined ? Boolean(input.canSell) : existing.canSell,
      canPurchase:
        input.canPurchase !== undefined ? Boolean(input.canPurchase) : existing.canPurchase,
      invoicePolicy: input.invoicePolicy ?? existing.invoicePolicy,
      trackInventory: nextTrack,
      salesTaxRate:
        input.salesTaxRate !== undefined
          ? Math.max(0, Math.round(Number(input.salesTaxRate)))
          : existing.salesTaxRate,
      purchaseTaxRate:
        input.purchaseTaxRate !== undefined
          ? Math.max(0, Math.round(Number(input.purchaseTaxRate)))
          : existing.purchaseTaxRate,
      barcode: input.barcode !== undefined ? input.barcode?.trim() || null : existing.barcode,
      tags: input.tags !== undefined ? input.tags?.trim() || null : existing.tags,
      internalNotes:
        input.internalNotes !== undefined
          ? input.internalNotes?.trim() || null
          : existing.internalNotes,
      salesNotes:
        input.salesNotes !== undefined ? input.salesNotes?.trim() || null : existing.salesNotes,
      purchaseNotes:
        input.purchaseNotes !== undefined
          ? input.purchaseNotes?.trim() || null
          : existing.purchaseNotes,
      purchaseControlPolicy: input.purchaseControlPolicy ?? existing.purchaseControlPolicy,
      weight:
        input.weight !== undefined
          ? String(Math.max(0, Number(input.weight)).toFixed(2))
          : existing.weight,
      volume:
        input.volume !== undefined
          ? String(Math.max(0, Number(input.volume)).toFixed(2))
          : existing.volume,
      deliveryLeadDays:
        input.deliveryLeadDays !== undefined
          ? Math.max(0, Math.round(Number(input.deliveryLeadDays)))
          : existing.deliveryLeadDays,
      receiptDescription:
        input.receiptDescription !== undefined
          ? input.receiptDescription?.trim() || null
          : existing.receiptDescription,
      deliveryDescription:
        input.deliveryDescription !== undefined
          ? input.deliveryDescription?.trim() || null
          : existing.deliveryDescription,
      incomeAccount:
        input.incomeAccount !== undefined
          ? input.incomeAccount?.trim() || null
          : existing.incomeAccount,
      expenseAccount:
        input.expenseAccount !== undefined
          ? input.expenseAccount?.trim() || null
          : existing.expenseAccount,
      efakturCode:
        input.efakturCode !== undefined
          ? input.efakturCode?.trim() || '000000 - Barang'
          : existing.efakturCode,
      isFavorite: input.isFavorite !== undefined ? Boolean(input.isFavorite) : existing.isFavorite,
    };

    const [updated] = mcReady
      ? await db
          .update(products)
          .set(productPatch)
          .where(and(eq(products.id, productId), eq(products.userId, userId)))
          .returning()
      : (
          await db
            .update(products)
            .set(productPatch)
            .where(and(eq(products.id, productId), eq(products.userId, userId)))
            .returning(LEGACY_PRODUCT_COLS)
        ).map(normalizeLegacyProduct);

    const metaPatch: ProductExtendedMeta = {
      ...(input.canExpense !== undefined ? { canExpense: Boolean(input.canExpense) } : {}),
      ...(input.purchaseUom !== undefined ? { purchaseUom: String(input.purchaseUom) } : {}),
      ...(input.allowNegativeStock !== undefined
        ? { allowNegativeStock: Boolean(input.allowNegativeStock) }
        : {}),
      ...(Array.isArray(input.routes) ? { routes: input.routes } : {}),
      ...(input.manufLeadDays !== undefined
        ? { manufLeadDays: Math.max(0, Number(input.manufLeadDays)) }
        : {}),
      ...(input.prepareMoDays !== undefined
        ? { prepareMoDays: Math.max(0, Number(input.prepareMoDays)) }
        : {}),
      ...(input.trackingMode !== undefined ? { trackingMode: String(input.trackingMode) } : {}),
      ...(input.useExpirationDate !== undefined
        ? { useExpirationDate: Boolean(input.useExpirationDate) }
        : {}),
      ...(input.expirationDays !== undefined
        ? { expirationDays: Math.max(0, Number(input.expirationDays)) }
        : {}),
      ...(input.bestBeforeDays !== undefined
        ? { bestBeforeDays: Math.max(0, Number(input.bestBeforeDays)) }
        : {}),
      ...(input.removalDays !== undefined
        ? { removalDays: Math.max(0, Number(input.removalDays)) }
        : {}),
      ...(input.alertDays !== undefined ? { alertDays: Math.max(0, Number(input.alertDays)) } : {}),
      ...(input.internalTransferDescription !== undefined
        ? { internalTransferDescription: input.internalTransferDescription?.trim() || null }
        : {}),
    };

    const metaMap =
      Object.keys(metaPatch).length > 0
        ? await saveProductMetaEntry(userId, productId, metaPatch)
        : (await readProductMetaMap(userId)).map;

    return attachProductMeta(updated, metaMap);
  } catch (error) {
    console.error('Database query failed in updateProduct:', error);
    throw new Error(error instanceof Error ? error.message : 'Gagal memperbarui produk.', {
      cause: error,
    });
  }
}

export async function addStockLot(
  userId: number,
  input: {
    productId: number;
    lotNumber: string;
    qtyOnHand: number;
    expiryDate?: string;
    ownerPartnerId?: number | null;
    qcStatus?: string;
  },
  ctx?: ErpMutationContext
) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;

    const [product] = mcReady
      ? await db
          .select()
          .from(products)
          .where(and(eq(products.id, input.productId), eq(products.userId, userId)))
      : (
          await db
            .select(LEGACY_PRODUCT_COLS)
            .from(products)
            .where(and(eq(products.id, input.productId), eq(products.userId, userId)))
        ).map(normalizeLegacyProduct);

    if (!product) {
      throw new Error('Produk tidak ditemukan.');
    }

    const warehouseLocation =
      product.category === 'finished_good'
        ? 'WH/Finished-Goods'
        : product.ownership === 'client_consigned'
          ? 'WH/Stock/Client-Consigned'
          : 'WH/Stock/Factory';

    const lotValues = {
      userId,
      ...(companyId
        ? {
            companyId,
            physicalCompanyId: companyId,
            ownerCompanyId: companyId,
            ownershipType: ctx?.companyRole === 'trading' ? 'trading_owned' : 'shi_owned',
          }
        : {}),
      productId: product.id,
      lotNumber: input.lotNumber.trim(),
      warehouseLocation,
      ownerPartnerId:
        product.ownership === 'client_consigned'
          ? input.ownerPartnerId || product.ownerPartnerId || null
          : null,
      qtyOnHand: String(Math.max(0, input.qtyOnHand)),
      qtyReserved: '0.00',
      expiryDate: input.expiryDate || addYearsDate(2),
      qcStatus: input.qcStatus || 'passed',
    };
    const [lot] = mcReady
      ? await db.insert(stockLots).values(lotValues).returning()
      : (await db.insert(stockLots).values(lotValues).returning(LEGACY_STOCK_LOT_COLS)).map(
          normalizeLegacyStockLot
        );

    await writeAuditLog(db, {
      companyId,
      userId: ctx?.actorUserId ?? userId,
      action: 'create_stock_lot',
      entityType: 'stock_lot',
      entityId: lot.id,
      summary: `Mencatat lot stok ${lot.lotNumber} (${lot.qtyOnHand} ${product.uom})`,
    });

    return lot;
  } catch (error) {
    console.error('Database query failed in addStockLot:', error);
    throw new Error('Gagal mencatat lot stok gudang.', { cause: error });
  }
}

export async function createBom(
  userId: number,
  input: {
    code: string;
    productId: number;
    clientId?: number | null;
    batchSize: number;
    dosageForm: string;
    bpomStatus: string;
    maklonFeePerUnit: number;
    notes?: string;
    lines: Array<{
      componentId: number;
      qtyPerBatch: number;
      supplySource: 'factory_stock' | 'client_provided';
    }>;
  },
  ctx?: ErpMutationContext
) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;

    return await db.transaction(async (tx) => {
      const bomValues = {
        userId,
        ...(companyId ? { companyId, isShared: true } : {}),
        code: input.code.trim().toUpperCase(),
        productId: input.productId,
        clientId: input.clientId || null,
        batchSize: String(Math.max(1, input.batchSize)),
        dosageForm: input.dosageForm,
        bpomStatus: input.bpomStatus,
        maklonFeePerUnit: Math.max(0, Math.round(input.maklonFeePerUnit || 0)),
        notes: input.notes?.trim() || null,
      };
      const [bom] = mcReady
        ? await tx.insert(boms).values(bomValues).returning()
        : (await tx.insert(boms).values(bomValues).returning(LEGACY_BOM_COLS)).map(
            normalizeLegacyBom
          );

      if (input.lines.length > 0) {
        await tx.insert(bomLines).values(
          input.lines.map((line) => ({
            userId,
            ...(companyId ? { companyId } : {}),
            bomId: bom.id,
            componentId: line.componentId,
            qtyPerBatch: String(Math.max(0.001, line.qtyPerBatch)),
            supplySource: line.supplySource,
          }))
        );
      }

      await writeAuditLog(tx, {
        companyId,
        userId: ctx?.actorUserId ?? userId,
        action: 'create_bom',
        entityType: 'bom',
        entityId: bom.id,
        summary: `Membuat Formula BoM ${bom.code}`,
      });

      return bom;
    });
  } catch (error) {
    console.error('Database query failed in createBom:', error);
    throw new Error('Gagal menyimpan Bill of Materials (Formula).', { cause: error });
  }
}

export interface SalesOrderLineInput {
  lineType?: 'product' | 'section' | 'note' | string;
  productId?: number | null;
  bomId?: number | null;
  sourcePoLineId?: number | null;
  requiresManufacturing?: boolean;
  description?: string;
  uom?: string;
  qtyOrdered?: number;
  maklonFeePerUnit?: number;
  unitPrice?: number;
  taxRate?: number;
  scheduleTargetDate?: string | null;
}

type DbExecutor = Parameters<Parameters<typeof db.transaction>[0]>[0] | typeof db;

async function ensureIntercompanyPartnerPair(
  tx: DbExecutor,
  userId: number,
  company: {
    id: number;
    code: string;
    legalName: string;
    companyRole: string;
    phone?: string | null;
    email?: string | null;
    address?: string | null;
    npwp?: string | null;
  }
) {
  const existingRows = await tx
    .select()
    .from(partners)
    .where(
      and(
        eq(partners.userId, userId),
        or(eq(partners.linkedCompanyId, company.id), eq(partners.name, company.legalName))
      )
    )
    .limit(1);

  if (existingRows[0]) {
    if (existingRows[0].linkedCompanyId !== company.id || !existingRows[0].isShared) {
      const [updated] = await tx
        .update(partners)
        .set({
          linkedCompanyId: company.id,
          isShared: true,
          isTradingEntity: company.companyRole === 'trading',
        })
        .where(eq(partners.id, existingRows[0].id))
        .returning();
      return updated;
    }
    return existingRows[0];
  }

  const [created] = await tx
    .insert(partners)
    .values({
      userId,
      companyId: company.id,
      isShared: true,
      isTradingEntity: company.companyRole === 'trading',
      linkedCompanyId: company.id,
      name: company.legalName,
      partnerType: 'both',
      phone: company.phone || null,
      email: company.email || null,
      address: company.address || null,
      npwp: company.npwp || null,
      notes: `Mitra Intercompany otomatis (${company.code})`,
    })
    .returning();
  return created;
}

async function resolveNormalizedSalesOrderLines(
  tx: DbExecutor,
  userId: number,
  input: {
    bomId?: number | null;
    productId?: number | null;
    qtyOrdered?: number;
    unitPrice?: number;
    lines?: SalesOrderLineInput[];
  },
  isTrading: boolean
) {
  const rawLines: SalesOrderLineInput[] =
    Array.isArray(input.lines) && input.lines.length > 0
      ? input.lines
      : [
          {
            lineType: 'product',
            bomId: input.bomId ?? null,
            productId: input.productId ?? null,
            qtyOrdered: input.qtyOrdered ?? 1,
            unitPrice: input.unitPrice ?? 0,
            taxRate: 0,
          },
        ];

  const bomIds = Array.from(
    new Set(
      rawLines
        .map((l) => Number(l.bomId || 0))
        .filter((id) => Number.isInteger(id) && id > 0)
    )
  );
  const bomList =
    bomIds.length > 0
      ? await tx
          .select()
          .from(boms)
          .where(and(eq(boms.userId, userId), inArray(boms.id, bomIds)))
      : [];
  const bomById = new Map(bomList.map((b) => [b.id, b]));

  const requestedProductIds = Array.from(
    new Set(
      [
        ...rawLines.map((l) => Number(l.productId || 0)),
        ...bomList.map((b) => b.productId),
      ].filter((id) => Number.isInteger(id) && id > 0)
    )
  );
  const prodList =
    requestedProductIds.length > 0
      ? await tx
          .select()
          .from(products)
          .where(and(eq(products.userId, userId), inArray(products.id, requestedProductIds)))
      : [];
  const prodById = new Map(prodList.map((p) => [p.id, p]));

  const normalizedLines: Array<{
    lineOrder: number;
    lineType: string;
    productId: number | null;
    bomId: number | null;
    sourcePoLineId: number | null;
    requiresManufacturing: boolean;
    description: string;
    uom: string;
    qtyOrdered: string;
    maklonFeePerUnit: number;
    unitPrice: number;
    taxRate: number;
    subtotal: number;
    scheduleTargetDate: string | null;
  }> = [];

  for (let idx = 0; idx < rawLines.length; idx++) {
    const raw = rawLines[idx];
    const lineType = raw.lineType || 'product';
    if (lineType !== 'product') {
      const descText = String(raw.description || '').trim();
      if (!descText) continue;
      normalizedLines.push({
        lineOrder: idx + 1,
        lineType,
        productId: null,
        bomId: null,
        sourcePoLineId: null,
        requiresManufacturing: false,
        description: descText,
        uom: 'Unit',
        qtyOrdered: '0.00',
        maklonFeePerUnit: 0,
        unitPrice: 0,
        taxRate: 0,
        subtotal: 0,
        scheduleTargetDate: null,
      });
      continue;
    }

    const bom = raw.bomId ? bomById.get(Number(raw.bomId)) : undefined;
    if (raw.bomId && !bom) {
      throw new Error('Formula BoM pada baris order tidak ditemukan.');
    }
    const resolvedProductId = Number(raw.productId || bom?.productId || 0) || null;
    const prod = resolvedProductId ? prodById.get(resolvedProductId) : undefined;
    if (resolvedProductId && !prod) {
      throw new Error('Produk pada baris order tidak ditemukan.');
    }
    if (!resolvedProductId && !bom) {
      throw new Error('Setiap baris produk harus memilih Produk atau Formula BoM.');
    }

    const qty = Math.max(0.01, Number(raw.qtyOrdered || 1));
    const unitPrice = Math.max(
      0,
      Math.round(
        raw.unitPrice !== undefined ? Number(raw.unitPrice) : prod?.salePrice ?? 0
      )
    );
    const taxRate = Math.max(0, Math.round(Number(raw.taxRate || 0)));
    const baseSubtotal = Math.round(qty * unitPrice);
    const taxAmount = Math.round((baseSubtotal * taxRate) / 100);
    const subtotal = baseSubtotal + taxAmount;

    normalizedLines.push({
      lineOrder: idx + 1,
      lineType: 'product',
      productId: resolvedProductId,
      bomId: bom ? bom.id : null,
      sourcePoLineId: raw.sourcePoLineId ?? null,
      requiresManufacturing: raw.requiresManufacturing ?? !isTrading,
      description: String(raw.description || prod?.name || `Formula ${bom?.code || ''}`).trim(),
      uom: String(raw.uom || prod?.uom || 'Unit').trim() || 'Unit',
      qtyOrdered: qty.toFixed(2),
      maklonFeePerUnit: raw.maklonFeePerUnit ?? bom?.maklonFeePerUnit ?? 0,
      unitPrice,
      taxRate,
      subtotal,
      scheduleTargetDate: raw.scheduleTargetDate ?? null,
    });
  }

  const productLines = normalizedLines.filter((l) => l.lineType === 'product');
  if (productLines.length === 0) {
    throw new Error('Sales Order wajib memiliki minimal 1 baris produk.');
  }

  const totalQty = productLines.reduce((sum, l) => sum + Number(l.qtyOrdered), 0);
  const totalAmount = productLines.reduce((sum, l) => sum + l.subtotal, 0);
  const primaryLine = productLines.find((l) => l.bomId) || productLines[0];

  return {
    normalizedLines,
    productLines,
    totalQty,
    totalAmount,
    primaryProductId: primaryLine.productId,
    primaryBomId: primaryLine.bomId,
    primaryUnitPrice: primaryLine.unitPrice,
  };
}

export async function createSalesOrder(
  userId: number,
  input: {
    clientId: number;
    bomId?: number | null;
    productId?: number | null;
    qtyOrdered?: number;
    unitPrice?: number;
    dpPercent?: number;
    orderDate?: string;
    commitmentDate?: string;
    expiryDate?: string | null;
    paymentTerm?: string | null;
    shippingPolicy?: string | null;
    notes?: string;
    tradingPoRef?: string;
    customerOrderRef?: string;
    lines?: SalesOrderLineInput[];
  },
  ctx?: ErpMutationContext
) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;
    const isTrading = ctx?.companyRole === 'trading';

    return await db.transaction(async (tx) => {
      const [clientRow] = await tx
        .select({ id: partners.id })
        .from(partners)
        .where(and(eq(partners.id, input.clientId), eq(partners.userId, userId)))
        .limit(1);
      if (!clientRow) {
        throw new Error('Customer / Klien tidak ditemukan.');
      }

      const resolved = await resolveNormalizedSalesOrderLines(tx, userId, input, isTrading);

      let orderNumber: string;
      if (mcReady && companyId) {
        orderNumber = await getNextCompanySequence(tx, companyId, 'SO');
      } else {
        const existingCount = await tx
          .select({ count: sql<number>`count(*)::int` })
          .from(salesOrders)
          .where(eq(salesOrders.userId, userId));
        const nextNum = (existingCount[0]?.count || 0) + 1;
        orderNumber = `SO-2026-${String(nextNum).padStart(3, '0')}`;
      }

      const soScopeVal = isTrading ? 'trading_customer_so' : 'shi_maklon_service';
      const planningStatusVal = isTrading ? 'not_applicable' : 'not_started';

      const soValues = {
        userId,
        ...(companyId ? { companyId } : {}),
        orderNumber,
        clientId: input.clientId,
        ...(mcReady && input.tradingPoRef ? { tradingPoRef: input.tradingPoRef.trim() } : {}),
        ...(mcReady && input.customerOrderRef
          ? { customerOrderRef: input.customerOrderRef.trim() }
          : {}),
        ...(mcReady
          ? {
              soScope: soScopeVal,
              planningStatus: planningStatusVal,
              expiryDate: input.expiryDate ?? null,
              paymentTerm: input.paymentTerm ?? null,
              shippingPolicy: input.shippingPolicy ?? 'asap',
            }
          : {}),
        productId: resolved.primaryProductId,
        bomId: resolved.primaryBomId,
        qtyOrdered: resolved.totalQty.toFixed(2),
        unitPrice: resolved.primaryUnitPrice,
        dpPercent: Math.min(100, Math.max(0, Math.round(input.dpPercent ?? 0))),
        dpPaid: false,
        totalAmount: resolved.totalAmount,
        state: 'draft',
        orderDate: input.orderDate || todayDate(),
        commitmentDate: input.commitmentDate || addDaysDate(14),
        notes: stripDoQtyTag(input.notes?.trim()),
      };

      const [so] = mcReady
        ? await tx.insert(salesOrders).values(soValues).returning()
        : (await tx.insert(salesOrders).values(soValues).returning(LEGACY_SALES_ORDER_COLS)).map(
            normalizeLegacySalesOrder
          );

      if (mcReady && companyId) {
        await tx.insert(salesOrderLines).values(
          resolved.normalizedLines.map((line) => ({
            userId,
            companyId,
            salesOrderId: so.id,
            lineOrder: line.lineOrder,
            lineType: line.lineType,
            productId: line.productId,
            bomId: line.bomId,
            sourcePoLineId: line.sourcePoLineId,
            requiresManufacturing: line.requiresManufacturing,
            description: line.description,
            uom: line.uom,
            qtyOrdered: line.qtyOrdered,
            maklonFeePerUnit: line.maklonFeePerUnit,
            unitPrice: line.unitPrice,
            taxRate: line.taxRate,
            subtotal: line.subtotal,
            scheduleTargetDate: line.scheduleTargetDate,
          }))
        );
      }

      await writeAuditLog(tx, {
        companyId,
        userId: ctx?.actorUserId ?? userId,
        action: 'create_sales_order',
        entityType: 'sales_order',
        entityId: so.id,
        summary: `Membuat Sales Order ${so.orderNumber} (${soScopeVal}) senilai Rp ${resolved.totalAmount.toLocaleString('id-ID')}`,
      });

      return enrichSalesOrder(so);
    });
  } catch (error) {
    console.error('Database query failed in createSalesOrder:', error);
    throw new Error(
      error instanceof Error ? error.message : 'Gagal membuat Sales Order.',
      { cause: error }
    );
  }
}

export async function updateDraftSalesOrder(
  userId: number,
  soId: number,
  input: {
    clientId?: number;
    bomId?: number | null;
    productId?: number | null;
    qtyOrdered?: number;
    unitPrice?: number;
    dpPercent?: number;
    orderDate?: string;
    commitmentDate?: string;
    expiryDate?: string | null;
    paymentTerm?: string | null;
    shippingPolicy?: string | null;
    tradingPoRef?: string | null;
    customerOrderRef?: string | null;
    notes?: string;
    lines?: SalesOrderLineInput[];
  },
  ctx?: ErpMutationContext
) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;
    const isTrading = ctx?.companyRole === 'trading';

    return await db.transaction(async (tx) => {
      const soScopeWhere = companyId
        ? and(
            eq(salesOrders.id, soId),
            eq(salesOrders.userId, userId),
            eq(salesOrders.companyId, companyId)
          )
        : and(eq(salesOrders.id, soId), eq(salesOrders.userId, userId));

      const [existing] = mcReady
        ? await tx.select().from(salesOrders).where(soScopeWhere)
        : (await tx.select(LEGACY_SALES_ORDER_COLS).from(salesOrders).where(soScopeWhere)).map(
            normalizeLegacySalesOrder
          );

      if (!existing) throw new Error('Sales Order tidak ditemukan.');
      if (existing.state !== 'draft') {
        throw new Error('Hanya penawaran berstatus Draft yang dapat diubah.');
      }

      const hasLinesPayload = Array.isArray(input.lines) && input.lines.length > 0;
      let nextProductId = existing.productId;
      let nextBomId = existing.bomId;
      let nextQty = Number(existing.qtyOrdered);
      let nextUnitPrice = existing.unitPrice;
      let nextTotalAmount = existing.totalAmount;
      let resolvedLinesToReplace:
        | Awaited<ReturnType<typeof resolveNormalizedSalesOrderLines>>['normalizedLines']
        | null = null;

      if (hasLinesPayload) {
        const resolved = await resolveNormalizedSalesOrderLines(
          tx,
          userId,
          { lines: input.lines },
          isTrading || existing.soScope === 'trading_customer_so'
        );
        nextProductId = resolved.primaryProductId;
        nextBomId = resolved.primaryBomId;
        nextQty = resolved.totalQty;
        nextUnitPrice = resolved.primaryUnitPrice;
        nextTotalAmount = resolved.totalAmount;
        resolvedLinesToReplace = resolved.normalizedLines;
      } else {
        if (input.bomId && input.bomId !== existing.bomId) {
          const [bom] = mcReady
            ? await tx
                .select()
                .from(boms)
                .where(and(eq(boms.id, input.bomId), eq(boms.userId, userId)))
            : (
                await tx
                  .select(LEGACY_BOM_COLS)
                  .from(boms)
                  .where(and(eq(boms.id, input.bomId), eq(boms.userId, userId)))
              ).map(normalizeLegacyBom);
          if (!bom) throw new Error('Formula BoM tidak ditemukan.');
          nextBomId = bom.id;
          nextProductId = bom.productId;
        } else if (input.productId !== undefined && input.productId !== existing.productId) {
          nextProductId = input.productId;
        }

        nextQty =
          input.qtyOrdered !== undefined
            ? Math.max(0.01, Number(input.qtyOrdered))
            : Number(existing.qtyOrdered);
        nextUnitPrice =
          input.unitPrice !== undefined
            ? Math.max(0, Math.round(input.unitPrice))
            : existing.unitPrice;
        nextTotalAmount = Math.round(nextQty * nextUnitPrice);
      }

      const soUpdateSet = {
        clientId: input.clientId ?? existing.clientId,
        bomId: nextBomId,
        productId: nextProductId,
        qtyOrdered: nextQty.toFixed(2),
        unitPrice: nextUnitPrice,
        dpPercent:
          input.dpPercent !== undefined
            ? Math.min(100, Math.max(0, Math.round(input.dpPercent)))
            : existing.dpPercent,
        totalAmount: nextTotalAmount,
        orderDate: input.orderDate ?? existing.orderDate,
        commitmentDate: input.commitmentDate ?? existing.commitmentDate,
        ...(mcReady
          ? {
              ...(input.expiryDate !== undefined ? { expiryDate: input.expiryDate } : {}),
              ...(input.paymentTerm !== undefined ? { paymentTerm: input.paymentTerm } : {}),
              ...(input.shippingPolicy !== undefined
                ? { shippingPolicy: input.shippingPolicy }
                : {}),
              ...(input.tradingPoRef !== undefined
                ? { tradingPoRef: input.tradingPoRef?.trim() || null }
                : {}),
              ...(input.customerOrderRef !== undefined
                ? { customerOrderRef: input.customerOrderRef?.trim() || null }
                : {}),
            }
          : {}),
        notes:
          input.notes !== undefined ? stripDoQtyTag(input.notes.trim()) : existing.notes,
      };

      const [updated] = mcReady
        ? await tx.update(salesOrders).set(soUpdateSet).where(soScopeWhere).returning()
        : (
            await tx
              .update(salesOrders)
              .set(soUpdateSet)
              .where(soScopeWhere)
              .returning(LEGACY_SALES_ORDER_COLS)
          ).map(normalizeLegacySalesOrder);

      if (mcReady && companyId && resolvedLinesToReplace) {
        await tx
          .delete(salesOrderLines)
          .where(eq(salesOrderLines.salesOrderId, existing.id));
        await tx.insert(salesOrderLines).values(
          resolvedLinesToReplace.map((line) => ({
            userId,
            companyId,
            salesOrderId: existing.id,
            lineOrder: line.lineOrder,
            lineType: line.lineType,
            productId: line.productId,
            bomId: line.bomId,
            sourcePoLineId: line.sourcePoLineId,
            requiresManufacturing: line.requiresManufacturing,
            description: line.description,
            uom: line.uom,
            qtyOrdered: line.qtyOrdered,
            maklonFeePerUnit: line.maklonFeePerUnit,
            unitPrice: line.unitPrice,
            taxRate: line.taxRate,
            subtotal: line.subtotal,
            scheduleTargetDate: line.scheduleTargetDate,
          }))
        );
      }

      return enrichSalesOrder(updated);
    });
  } catch (error) {
    console.error('Database query failed in updateDraftSalesOrder:', error);
    throw new Error(
      error instanceof Error ? error.message : 'Gagal memperbarui penawaran.',
      { cause: error }
    );
  }
}

export async function cancelSalesOrder(
  userId: number,
  soId: number,
  ctx?: ErpMutationContext
) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;
    const soScope = companyId
      ? and(eq(salesOrders.id, soId), eq(salesOrders.userId, userId), eq(salesOrders.companyId, companyId))
      : and(eq(salesOrders.id, soId), eq(salesOrders.userId, userId));

    const [existing] = mcReady
      ? await db.select().from(salesOrders).where(soScope)
      : (await db.select(LEGACY_SALES_ORDER_COLS).from(salesOrders).where(soScope)).map(
          normalizeLegacySalesOrder
        );

    if (!existing) throw new Error('Sales Order tidak ditemukan.');
    if (DELIVERED_SO_STATES.has(existing.state)) {
      throw new Error('Order yang sudah dikirim atau difakturkan tidak dapat dibatalkan.');
    }
    if (LOCKED_SO_STATES.has(existing.state)) {
      throw new Error('Order berstatus Locked. Klik Buka Kunci (Unlock) terlebih dahulu sebelum membatalkan.');
    }

    const [updated] = mcReady
      ? await db
          .update(salesOrders)
          .set({ state: 'cancelled' })
          .where(soScope)
          .returning()
      : (
          await db
            .update(salesOrders)
            .set({ state: 'cancelled' })
            .where(soScope)
            .returning(LEGACY_SALES_ORDER_COLS)
        ).map(normalizeLegacySalesOrder);

    await writeAuditLog(db, {
      companyId,
      userId: ctx?.actorUserId ?? userId,
      action: 'cancel_sales_order',
      entityType: 'sales_order',
      entityId: updated.id,
      summary: `Membatalkan Sales Order ${updated.orderNumber}`,
    });

    return enrichSalesOrder(updated);
  } catch (error) {
    console.error('Database query failed in cancelSalesOrder:', error);
    throw new Error(
      error instanceof Error ? error.message : 'Gagal membatalkan penawaran.',
      { cause: error }
    );
  }
}

async function getAvailableLotsForComponent(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  userId: number,
  componentId: number,
  supplySource: string,
  clientId: number
) {
  const mcReady = isMultiCompanySchemaReady();
  const lots = mcReady
    ? await tx
        .select()
        .from(stockLots)
        .where(
          and(
            eq(stockLots.userId, userId),
            eq(stockLots.productId, componentId),
            eq(stockLots.qcStatus, 'passed')
          )
        )
    : (
        await tx
          .select(LEGACY_STOCK_LOT_COLS)
          .from(stockLots)
          .where(
            and(
              eq(stockLots.userId, userId),
              eq(stockLots.productId, componentId),
              eq(stockLots.qcStatus, 'passed')
            )
          )
      ).map(normalizeLegacyStockLot);

  return lots.filter((lot) => {
    const avail = Number(lot.qtyOnHand) - Number(lot.qtyReserved);
    if (avail <= 0) return false;
    if (supplySource === 'client_provided') {
      return (
        lot.warehouseLocation === 'WH/Stock/Client-Consigned' &&
        (lot.ownerPartnerId === clientId || lot.ownerPartnerId === null)
      );
    }
    return lot.warehouseLocation === 'WH/Stock/Factory';
  });
}

async function reserveFromLots(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  lots: Array<typeof stockLots.$inferSelect>,
  qtyToReserve: number
): Promise<{ reserved: number; primaryLotId: number | null }> {
  let remaining = qtyToReserve;
  let primaryLotId: number | null = null;
  let totalReserved = 0;

  for (const lot of lots) {
    if (remaining <= 0) break;
    const avail = Math.max(0, Number(lot.qtyOnHand) - Number(lot.qtyReserved));
    if (avail <= 0) continue;

    const take = Math.min(avail, remaining);
    const newReserved = Number(lot.qtyReserved) + take;
    await tx
      .update(stockLots)
      .set({ qtyReserved: newReserved.toFixed(2) })
      .where(eq(stockLots.id, lot.id));

    if (primaryLotId === null) primaryLotId = lot.id;
    totalReserved += take;
    remaining -= take;
  }

  return { reserved: totalReserved, primaryLotId };
}

async function recalculateWaitingMosForProduct(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  userId: number,
  componentId: number
) {
  const mcReady = isMultiCompanySchemaReady();
  const shortageMoves = mcReady
    ? await tx
        .select()
        .from(moMaterialMoves)
        .where(and(eq(moMaterialMoves.userId, userId), eq(moMaterialMoves.componentId, componentId)))
    : (
        await tx
          .select(LEGACY_MO_MOVE_COLS)
          .from(moMaterialMoves)
          .where(and(eq(moMaterialMoves.userId, userId), eq(moMaterialMoves.componentId, componentId)))
      ).map(normalizeLegacyMoMove);

  const affectedMoIds = new Set<number>();

  for (const move of shortageMoves) {
    if (move.status !== 'shortage_po' && move.status !== 'shortage_client') continue;

    const [mo] = mcReady
      ? await tx
          .select()
          .from(manufacturingOrders)
          .where(and(eq(manufacturingOrders.id, move.moId), eq(manufacturingOrders.userId, userId)))
      : (
          await tx
            .select(LEGACY_MO_COLS)
            .from(manufacturingOrders)
            .where(and(eq(manufacturingOrders.id, move.moId), eq(manufacturingOrders.userId, userId)))
        ).map(normalizeLegacyMo);

    if (!mo || mo.stage !== 'material_check') continue;

    const lots = await getAvailableLotsForComponent(
      tx,
      userId,
      componentId,
      move.supplySource,
      mo.clientId
    );
    const totalAvail = lots.reduce(
      (sum, l) => sum + Math.max(0, Number(l.qtyOnHand) - Number(l.qtyReserved)),
      0
    );

    const alreadyAvail = Number(move.qtyAvailable);
    const required = Number(move.qtyRequired);
    const neededNow = Math.max(0, required - alreadyAvail);

    if (totalAvail >= neededNow && neededNow > 0) {
      const { primaryLotId } = await reserveFromLots(tx, lots, neededNow);
      await tx
        .update(moMaterialMoves)
        .set({
          qtyAvailable: String(alreadyAvail + totalAvail),
          lotId: move.lotId || primaryLotId,
          status: 'ready',
        })
        .where(eq(moMaterialMoves.id, move.id));
      affectedMoIds.add(mo.id);
    } else if (neededNow === 0) {
      await tx
        .update(moMaterialMoves)
        .set({ status: 'ready' })
        .where(eq(moMaterialMoves.id, move.id));
      affectedMoIds.add(mo.id);
    }
  }

  for (const moId of affectedMoIds) {
    const moves = mcReady
      ? await tx
          .select()
          .from(moMaterialMoves)
          .where(eq(moMaterialMoves.moId, moId))
      : (
          await tx
            .select(LEGACY_MO_MOVE_COLS)
            .from(moMaterialMoves)
            .where(eq(moMaterialMoves.moId, moId))
        ).map(normalizeLegacyMoMove);

    const hasPoShortage = moves.some((m) => m.status === 'shortage_po');
    const hasClientShortage = moves.some((m) => m.status === 'shortage_client');

    let materialStatus = 'ready';
    if (hasPoShortage && hasClientShortage) materialStatus = 'waiting_both';
    else if (hasPoShortage) materialStatus = 'waiting_po';
    else if (hasClientShortage) materialStatus = 'waiting_client_material';

    await tx
      .update(manufacturingOrders)
      .set({ materialStatus })
      .where(eq(manufacturingOrders.id, moId));
  }
}

export async function confirmSalesOrder(
  userId: number,
  soId: number,
  ctx?: ErpMutationContext
) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;

    return await db.transaction(async (tx) => {
      const soScopeWhere = companyId
        ? and(
            eq(salesOrders.id, soId),
            eq(salesOrders.userId, userId),
            eq(salesOrders.companyId, companyId)
          )
        : and(eq(salesOrders.id, soId), eq(salesOrders.userId, userId));

      const [so] = mcReady
        ? await tx.select().from(salesOrders).where(soScopeWhere)
        : (await tx.select(LEGACY_SALES_ORDER_COLS).from(salesOrders).where(soScopeWhere)).map(
            normalizeLegacySalesOrder
          );

      if (!so) throw new Error('Sales Order tidak ditemukan.');
      if (so.state !== 'draft') {
        throw new Error('Sales Order sudah dikonfirmasi sebelumnya.');
      }

      const nextPlanningStatus =
        so.soScope === 'trading_customer_so' || ctx?.companyRole === 'trading'
          ? 'not_applicable'
          : 'ready_for_mo';

      const [updatedSo] = mcReady
        ? await tx
            .update(salesOrders)
            .set({
              state: 'confirmed',
              planningStatus: nextPlanningStatus,
              notes: stripDoQtyTag(so.notes),
            })
            .where(eq(salesOrders.id, so.id))
            .returning()
        : (
            await tx
              .update(salesOrders)
              .set({
                state: 'confirmed',
                notes: stripDoQtyTag(so.notes),
              })
              .where(eq(salesOrders.id, so.id))
              .returning(LEGACY_SALES_ORDER_COLS)
          ).map(normalizeLegacySalesOrder);

      if (mcReady && so.sourceIntercompanyPoId) {
        await tx
          .update(intercompanyTransactions)
          .set({
            targetDocType: 'sales_order',
            targetDocId: updatedSo.id,
            targetDocNumber: updatedSo.orderNumber,
            status: 'so_confirmed',
          })
          .where(
            and(
              eq(intercompanyTransactions.sourceDocType, 'purchase_order'),
              eq(intercompanyTransactions.sourceDocId, so.sourceIntercompanyPoId)
            )
          );
      }

      await writeAuditLog(tx, {
        companyId: companyId ?? so.companyId ?? null,
        userId: ctx?.actorUserId ?? userId,
        action: 'confirm_sales_order',
        entityType: 'sales_order',
        entityId: so.id,
        summary: `Konfirmasi Sales Order ${so.orderNumber} (status=confirmed, tanpa auto-MO)`,
        beforeJson: JSON.stringify({ state: so.state, planningStatus: so.planningStatus }),
        afterJson: JSON.stringify({
          state: 'confirmed',
          planningStatus: nextPlanningStatus,
          soScope: so.soScope,
        }),
      });

      return { salesOrder: enrichSalesOrder(updatedSo), manufacturingOrder: null };
    });
  } catch (error) {
    console.error('Database query failed in confirmSalesOrder:', error);
    throw new Error(
      error instanceof Error ? error.message : 'Gagal mengonfirmasi Sales Order.',
      { cause: error }
    );
  }
}

export async function confirmSalesOrderAndTriggerMto(
  userId: number,
  soId: number,
  ctx?: ErpMutationContext
) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;

    return await db.transaction(async (tx) => {
      const soScope = companyId
        ? and(eq(salesOrders.id, soId), eq(salesOrders.userId, userId), eq(salesOrders.companyId, companyId))
        : and(eq(salesOrders.id, soId), eq(salesOrders.userId, userId));

      const [so] = mcReady
        ? await tx.select().from(salesOrders).where(soScope)
        : (await tx.select(LEGACY_SALES_ORDER_COLS).from(salesOrders).where(soScope)).map(
            normalizeLegacySalesOrder
          );

      if (!so) throw new Error('Sales Order tidak ditemukan.');
      if (so.state !== 'draft' && so.state !== 'confirmed') {
        throw new Error('Sales Order tidak dalam status siap untuk pembuatan Manufacturing Order.');
      }
      const [existingMo] = await tx
        .select({ id: manufacturingOrders.id, moNumber: manufacturingOrders.moNumber })
        .from(manufacturingOrders)
        .where(eq(manufacturingOrders.salesOrderId, so.id))
        .limit(1);
      if (existingMo) {
        throw new Error(`Manufacturing Order ${existingMo.moNumber} sudah dibuat untuk Sales Order ini.`);
      }
      if (!so.bomId || !so.productId) {
        throw new Error('Formula BoM dan Produk Jadi wajib dipilih sebelum membuat Manufacturing Order.');
      }
      const soBomId = so.bomId;
      const soProductId = so.productId;

      const [bom] = mcReady
        ? await tx
            .select()
            .from(boms)
            .where(and(eq(boms.id, soBomId), eq(boms.userId, userId)))
        : (
            await tx
              .select(LEGACY_BOM_COLS)
              .from(boms)
              .where(and(eq(boms.id, soBomId), eq(boms.userId, userId)))
          ).map(normalizeLegacyBom);
      if (!bom) throw new Error('Formula BoM tidak ditemukan.');

      const [fgProduct] = mcReady
        ? await tx
            .select()
            .from(products)
            .where(and(eq(products.id, soProductId), eq(products.userId, userId)))
        : (
            await tx
              .select(LEGACY_PRODUCT_COLS)
              .from(products)
              .where(and(eq(products.id, soProductId), eq(products.userId, userId)))
          ).map(normalizeLegacyProduct);

      const lines = mcReady
        ? await tx
            .select()
            .from(bomLines)
            .where(and(eq(bomLines.bomId, bom.id), eq(bomLines.userId, userId)))
        : (
            await tx
              .select(LEGACY_BOM_LINE_COLS)
              .from(bomLines)
              .where(and(eq(bomLines.bomId, bom.id), eq(bomLines.userId, userId)))
          ).map(normalizeLegacyBomLine);

      // 1. Update SO state directly to Locked
      const [updatedSo] = mcReady
        ? await tx
            .update(salesOrders)
            .set({ state: 'locked', planningStatus: 'mo_created', notes: stripDoQtyTag(so.notes) })
            .where(eq(salesOrders.id, so.id))
            .returning()
        : (
            await tx
              .update(salesOrders)
              .set({ state: 'locked', notes: stripDoQtyTag(so.notes) })
              .where(eq(salesOrders.id, so.id))
              .returning(LEGACY_SALES_ORDER_COLS)
          ).map(normalizeLegacySalesOrder);

      // Lookup Trading owner company if multi-company ready (prefer so.tradingCompanyId)
      let trdCompanyId: number | null = so.tradingCompanyId ?? null;
      if (!trdCompanyId && mcReady && companyId) {
        const [trdCo] = await tx
          .select({ id: companies.id })
          .from(companies)
          .where(and(eq(companies.workspaceOwnerId, userId), eq(companies.companyRole, 'trading')))
          .limit(1);
        trdCompanyId = trdCo?.id ?? null;
      }

      // 3. Auto-create Manufacturing Order (MTO)
      let moNumber: string;
      const moCountRow = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(manufacturingOrders)
        .where(eq(manufacturingOrders.userId, userId));
      const moSeq = (moCountRow[0]?.count || 0) + 1;
      if (mcReady && companyId) {
        moNumber = await getNextCompanySequence(tx, companyId, 'MO');
      } else {
        moNumber = `MO-2026-${String(moSeq).padStart(3, '0')}`;
      }
      const skuSlug = (fgProduct?.sku || 'HRB').split('-')[1] || 'HRB';
      const batchLotNumber = `BATCH-${skuSlug}-2612-${String(moSeq).padStart(2, '0')}`;

      const moValues = {
        userId,
        ...(companyId
          ? { companyId, ownerCompanyId: trdCompanyId ?? companyId }
          : {}),
        moNumber,
        salesOrderId: so.id,
        productId: soProductId,
        bomId: soBomId,
        clientId: so.clientId,
        qtyToProduce: so.qtyOrdered,
        qtyProduced: '0.00',
        batchLotNumber,
        stage: 'material_check',
        materialStatus: 'checking',
        qcNotes: 'Pemeriksaan otomatis ketersediaan bahan baku pabrik & titipan klien.',
        scheduledDate: addDaysDate(2),
      };
      const [mo] = mcReady
        ? await tx.insert(manufacturingOrders).values(moValues).returning()
        : (
            await tx
              .insert(manufacturingOrders)
              .values(moValues)
              .returning(LEGACY_MO_COLS)
          ).map(normalizeLegacyMo);

      // 4. Explode BoM lines & check factory vs client-consigned stock
      const scale = Number(so.qtyOrdered) / Math.max(1, Number(bom.batchSize));
      const supplierRows = mcReady
        ? await tx
            .select()
            .from(partners)
            .where(eq(partners.userId, userId))
        : (
            await tx
              .select(LEGACY_PARTNER_COLS)
              .from(partners)
              .where(eq(partners.userId, userId))
          ).map(normalizeLegacyPartner);
      const defaultSupplier =
        supplierRows.find((p) => p.partnerType === 'supplier' || p.partnerType === 'both') ||
        supplierRows[0];

      const poCountRow = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(purchaseOrders)
        .where(eq(purchaseOrders.userId, userId));
      let poSeq = (poCountRow[0]?.count || 0) + 1;

      const cmrCountRow = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(clientMaterialReceipts)
        .where(eq(clientMaterialReceipts.userId, userId));
      let cmrSeq = (cmrCountRow[0]?.count || 0) + 1;

      let hasPoShortage = false;
      let hasClientShortage = false;

      for (const line of lines) {
        const qtyRequired = Number((Number(line.qtyPerBatch) * scale).toFixed(3));
        const [comp] = mcReady
          ? await tx
              .select()
              .from(products)
              .where(eq(products.id, line.componentId))
          : (
              await tx
                .select(LEGACY_PRODUCT_COLS)
                .from(products)
                .where(eq(products.id, line.componentId))
            ).map(normalizeLegacyProduct);

        const matchingLots = await getAvailableLotsForComponent(
          tx,
          userId,
          line.componentId,
          line.supplySource,
          so.clientId
        );

        const totalAvailable = matchingLots.reduce(
          (sum, lot) => sum + Math.max(0, Number(lot.qtyOnHand) - Number(lot.qtyReserved)),
          0
        );

        const toReserve = Math.min(totalAvailable, qtyRequired);
        const { primaryLotId } =
          toReserve > 0
            ? await reserveFromLots(tx, matchingLots, toReserve)
            : { primaryLotId: null };

        const shortage = Number(Math.max(0, qtyRequired - totalAvailable).toFixed(3));

        if (shortage <= 0.001) {
          await tx.insert(moMaterialMoves).values({
            userId,
            ...(companyId ? { companyId } : {}),
            moId: mo.id,
            componentId: line.componentId,
            supplySource: line.supplySource,
            qtyRequired: qtyRequired.toFixed(3),
            qtyAvailable: totalAvailable.toFixed(3),
            qtyConsumed: '0.000',
            lotId: primaryLotId,
            status: 'ready',
          });
        } else if (line.supplySource === 'factory_stock') {
          hasPoShortage = true;
          await tx.insert(moMaterialMoves).values({
            userId,
            ...(companyId ? { companyId } : {}),
            moId: mo.id,
            componentId: line.componentId,
            supplySource: line.supplySource,
            qtyRequired: qtyRequired.toFixed(3),
            qtyAvailable: totalAvailable.toFixed(3),
            qtyConsumed: '0.000',
            lotId: primaryLotId,
            status: 'shortage_po',
          });

          if (defaultSupplier) {
            const orderQty = Math.ceil(shortage * 100) / 100;
            const unitCost = comp?.unitCost || 0;
            const buyerId = trdCompanyId ?? companyId;
            const poNumber =
              mcReady && buyerId
                ? await getNextCompanySequence(tx, buyerId, 'PO')
                : `PO-2026-${String(poSeq++).padStart(3, '0')}`;
            await tx.insert(purchaseOrders).values({
              userId,
              ...(companyId
                ? {
                    companyId: buyerId,
                    createdByUserId: ctx?.actorUserId ?? userId,
                    createdByCompanyId: companyId,
                    buyerCompanyId: buyerId,
                    ownerCompanyId: buyerId,
                    physicalCompanyId: companyId,
                    poScope: trdCompanyId ? 'trading_procurement' : 'shi_operational',
                  }
                : {}),
              poNumber,
              supplierId: defaultSupplier.id,
              sourceMoId: mo.id,
              productId: line.componentId,
              qty: orderQty.toFixed(2),
              unitCost,
              totalCost: Math.round(orderQty * unitCost),
              state: 'rfq',
              expectedDate: addDaysDate(4),
            });
          }
        } else {
          hasClientShortage = true;
          await tx.insert(moMaterialMoves).values({
            userId,
            ...(companyId ? { companyId } : {}),
            moId: mo.id,
            componentId: line.componentId,
            supplySource: line.supplySource,
            qtyRequired: qtyRequired.toFixed(3),
            qtyAvailable: totalAvailable.toFixed(3),
            qtyConsumed: '0.000',
            lotId: primaryLotId,
            status: 'shortage_client',
          });

          await tx.insert(clientMaterialReceipts).values({
            userId,
            ...(companyId
              ? { companyId, ownerCompanyId: trdCompanyId ?? companyId }
              : {}),
            receiptNumber: `CMR-2026-${String(cmrSeq++).padStart(3, '0')}`,
            clientId: so.clientId,
            sourceMoId: mo.id,
            productId: line.componentId,
            qtyExpected: shortage.toFixed(2),
            qtyReceived: '0.00',
            lotNumber: null,
            expiryDate: null,
            state: 'waiting_client',
          });
        }
      }

      let materialStatus = 'ready';
      if (hasPoShortage && hasClientShortage) materialStatus = 'waiting_both';
      else if (hasPoShortage) materialStatus = 'waiting_po';
      else if (hasClientShortage) materialStatus = 'waiting_client_material';

      const [finalMo] = mcReady
        ? await tx
            .update(manufacturingOrders)
            .set({ materialStatus })
            .where(eq(manufacturingOrders.id, mo.id))
            .returning()
        : (
            await tx
              .update(manufacturingOrders)
              .set({ materialStatus })
              .where(eq(manufacturingOrders.id, mo.id))
              .returning(LEGACY_MO_COLS)
          ).map(normalizeLegacyMo);

      await writeAuditLog(tx, {
        companyId,
        userId: ctx?.actorUserId ?? userId,
        action: so.state === 'confirmed' ? 'create_mo_from_sales_order' : 'confirm_sales_order',
        entityType: 'sales_order',
        entityId: so.id,
        summary: `Membuat MO ${finalMo.moNumber} dari Sales Order ${so.orderNumber}`,
      });

      return { salesOrder: enrichSalesOrder(updatedSo), manufacturingOrder: finalMo };
    });
  } catch (error) {
    console.error('Database query failed in confirmSalesOrderAndTriggerMto:', error);
    throw new Error(
      error instanceof Error
        ? error.message
        : 'Gagal mengonfirmasi Sales Order & membuat Manufacturing Order.',
      {
        cause: error,
      }
    );
  }
}

export async function unlockSalesOrder(
  userId: number,
  soId: number,
  ctx?: ErpMutationContext
) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;
    const soScope = companyId
      ? and(eq(salesOrders.id, soId), eq(salesOrders.userId, userId), eq(salesOrders.companyId, companyId))
      : and(eq(salesOrders.id, soId), eq(salesOrders.userId, userId));

    const [existing] = mcReady
      ? await db.select().from(salesOrders).where(soScope)
      : (await db.select(LEGACY_SALES_ORDER_COLS).from(salesOrders).where(soScope)).map(
          normalizeLegacySalesOrder
        );

    if (!existing) throw new Error('Sales Order tidak ditemukan.');
    if (existing.state === 'draft' || existing.state === 'cancelled') {
      throw new Error('Hanya Sales Order yang sudah dikonfirmasi yang dapat dibuka kuncinya.');
    }

    const nextState =
      existing.state === 'locked'
        ? 'confirmed'
        : existing.state === 'delivered'
          ? 'delivered_unlocked'
          : existing.state === 'invoiced'
            ? 'invoiced_unlocked'
            : existing.state;
    const [updated] = mcReady
      ? await db
          .update(salesOrders)
          .set({ state: nextState })
          .where(soScope)
          .returning()
      : (
          await db
            .update(salesOrders)
            .set({ state: nextState })
            .where(soScope)
            .returning(LEGACY_SALES_ORDER_COLS)
        ).map(normalizeLegacySalesOrder);

    await writeAuditLog(db, {
      companyId,
      userId: ctx?.actorUserId ?? userId,
      action: 'unlock_sales_order',
      entityType: 'sales_order',
      entityId: updated.id,
      summary: `Membuka kunci Sales Order ${updated.orderNumber} (${existing.state} -> ${updated.state})`,
      beforeJson: JSON.stringify({ state: existing.state }),
      afterJson: JSON.stringify({ state: updated.state }),
    });

    return enrichSalesOrder(updated);
  } catch (error) {
    console.error('Database query failed in unlockSalesOrder:', error);
    throw new Error(
      error instanceof Error ? error.message : 'Gagal membuka kunci Sales Order.',
      { cause: error }
    );
  }
}

export async function lockSalesOrder(
  userId: number,
  soId: number,
  ctx?: ErpMutationContext
) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;
    const soScope = companyId
      ? and(eq(salesOrders.id, soId), eq(salesOrders.userId, userId), eq(salesOrders.companyId, companyId))
      : and(eq(salesOrders.id, soId), eq(salesOrders.userId, userId));

    const [existing] = mcReady
      ? await db.select().from(salesOrders).where(soScope)
      : (await db.select(LEGACY_SALES_ORDER_COLS).from(salesOrders).where(soScope)).map(
          normalizeLegacySalesOrder
        );

    if (!existing) throw new Error('Sales Order tidak ditemukan.');
    if (existing.state === 'draft' || existing.state === 'cancelled') {
      throw new Error('Konfirmasi Penawaran terlebih dahulu sebelum mengunci order.');
    }

    const nextState =
      existing.state === 'confirmed' ||
      existing.state === 'in_production' ||
      existing.state === 'ready'
        ? 'locked'
        : existing.state === 'delivered_unlocked'
          ? 'delivered'
          : existing.state === 'invoiced_unlocked'
            ? 'invoiced'
            : existing.state;
    const [updated] = mcReady
      ? await db
          .update(salesOrders)
          .set({ state: nextState })
          .where(soScope)
          .returning()
      : (
          await db
            .update(salesOrders)
            .set({ state: nextState })
            .where(soScope)
            .returning(LEGACY_SALES_ORDER_COLS)
        ).map(normalizeLegacySalesOrder);

    await writeAuditLog(db, {
      companyId,
      userId: ctx?.actorUserId ?? userId,
      action: 'lock_sales_order',
      entityType: 'sales_order',
      entityId: updated.id,
      summary: `Mengunci Sales Order ${updated.orderNumber} (${existing.state} -> ${updated.state})`,
      beforeJson: JSON.stringify({ state: existing.state }),
      afterJson: JSON.stringify({ state: updated.state }),
    });

    return enrichSalesOrder(updated);
  } catch (error) {
    console.error('Database query failed in lockSalesOrder:', error);
    throw new Error(
      error instanceof Error ? error.message : 'Gagal mengunci Sales Order.',
      { cause: error }
    );
  }
}

async function syncIntercompanyTxForMaklonPo(
  tx: DbExecutor,
  po: typeof purchaseOrders.$inferSelect,
  actorUserId: number
) {
  if (
    po.poScope !== 'intercompany_maklon' ||
    !po.intercompanyTargetCompanyId ||
    !(po.buyerCompanyId ?? po.companyId)
  ) {
    return null;
  }
  const sourceCompanyId = po.buyerCompanyId ?? po.companyId!;
  const targetCompanyId = po.intercompanyTargetCompanyId;
  const nextStatus = po.state === 'ordered' ? 'po_ordered' : 'po_sent';

  const [existingTx] = await tx
    .select()
    .from(intercompanyTransactions)
    .where(
      and(
        eq(intercompanyTransactions.sourceDocType, 'purchase_order'),
        eq(intercompanyTransactions.sourceDocId, po.id)
      )
    )
    .limit(1);

  if (existingTx) {
    const [updatedTx] = await tx
      .update(intercompanyTransactions)
      .set({
        amount: po.totalCost,
        status: existingTx.targetDocId ? existingTx.status : nextStatus,
      })
      .where(eq(intercompanyTransactions.id, existingTx.id))
      .returning();
    return updatedTx;
  }

  const icNumber = `IC-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`;
  const [createdTx] = await tx
    .insert(intercompanyTransactions)
    .values({
      icNumber,
      sourceCompanyId,
      targetCompanyId,
      sourceDocType: 'purchase_order',
      sourceDocId: po.id,
      sourceDocNumber: po.poNumber,
      targetDocType: 'sales_order',
      amount: po.totalCost,
      status: nextStatus,
    })
    .returning();
  return createdTx;
}

export async function updatePurchaseOrderState(
  userId: number,
  poId: number,
  nextState: string,
  ctx?: ErpMutationContext
) {
  try {
    const validStates = ['rfq', 'sent', 'ordered', 'received', 'cancelled'];
    if (!validStates.includes(nextState)) {
      throw new Error('Status Purchase Order tidak valid.');
    }
    if (nextState === 'received') {
      return await receivePurchaseOrder(userId, poId, ctx);
    }
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;

    return await db.transaction(async (tx) => {
      const poScopeWhere = companyId
        ? and(
            eq(purchaseOrders.id, poId),
            eq(purchaseOrders.userId, userId),
            or(
              eq(purchaseOrders.companyId, companyId),
              eq(purchaseOrders.buyerCompanyId, companyId),
              eq(purchaseOrders.physicalCompanyId, companyId),
              eq(purchaseOrders.createdByCompanyId, companyId),
              eq(purchaseOrders.intercompanyTargetCompanyId, companyId)
            )
          )
        : and(eq(purchaseOrders.id, poId), eq(purchaseOrders.userId, userId));

      const [existing] = mcReady
        ? await tx.select().from(purchaseOrders).where(poScopeWhere)
        : (await tx.select(LEGACY_PO_COLS).from(purchaseOrders).where(poScopeWhere)).map(
            normalizeLegacyPo
          );
      if (!existing) throw new Error('Purchase Order tidak ditemukan.');

      if (
        existing.poScope === 'intercompany_maklon' &&
        ctx?.companyRole === 'manufacturer_maklon'
      ) {
        throw new Error(
          'PO Jasa Maklon dari Trading hanya dapat dibaca oleh PT SHI; ubah status di company Trading.'
        );
      }

      const [po] = mcReady
        ? await tx
            .update(purchaseOrders)
            .set({ state: nextState })
            .where(eq(purchaseOrders.id, existing.id))
            .returning()
        : (
            await tx
              .update(purchaseOrders)
              .set({ state: nextState })
              .where(eq(purchaseOrders.id, existing.id))
              .returning(LEGACY_PO_COLS)
          ).map(normalizeLegacyPo);

      if (
        mcReady &&
        po.poScope === 'intercompany_maklon' &&
        (nextState === 'sent' || nextState === 'ordered')
      ) {
        await syncIntercompanyTxForMaklonPo(tx, po, ctx?.actorUserId ?? userId);
      }

      await writeAuditLog(tx, {
        companyId: companyId ?? po.companyId ?? null,
        userId: ctx?.actorUserId ?? userId,
        action:
          nextState === 'ordered'
            ? 'confirm_po'
            : nextState === 'sent'
              ? 'send_po'
              : nextState === 'cancelled'
                ? 'cancel_po'
                : 'update_po_state',
        entityType: 'purchase_order',
        entityId: po.id,
        summary: `Mengubah status PO ${po.poNumber} menjadi ${nextState}`,
        afterJson: JSON.stringify({
          poNumber: po.poNumber,
          state: nextState,
          poScope: po.poScope,
          buyerCompanyId: po.buyerCompanyId ?? null,
        }),
      });

      return po;
    });
  } catch (error) {
    console.error('Database query failed in updatePurchaseOrderState:', error);
    throw new Error(
      error instanceof Error ? error.message : 'Gagal memperbarui status Purchase Order.',
      { cause: error }
    );
  }
}

export async function receivePurchaseOrder(
  userId: number,
  poId: number,
  ctx?: ErpMutationContext
) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;

    return await db.transaction(async (tx) => {
      const poScope = companyId
        ? and(
            eq(purchaseOrders.id, poId),
            eq(purchaseOrders.userId, userId),
            or(
              eq(purchaseOrders.companyId, companyId),
              eq(purchaseOrders.buyerCompanyId, companyId),
              eq(purchaseOrders.physicalCompanyId, companyId),
              eq(purchaseOrders.createdByCompanyId, companyId)
            )
          )
        : and(eq(purchaseOrders.id, poId), eq(purchaseOrders.userId, userId));

      const [po] = mcReady
        ? await tx.select().from(purchaseOrders).where(poScope)
        : (await tx.select(LEGACY_PO_COLS).from(purchaseOrders).where(poScope)).map(normalizeLegacyPo);

      if (!po) throw new Error('Purchase Order tidak ditemukan.');
      if (po.poScope === 'intercompany_maklon') {
        throw new Error(
          'PO Jasa Maklon antar perusahaan tidak diterima sebagai stok bahan baku. Buat SO Jasa Maklon SHI sebagai gantinya.'
        );
      }
      if (po.state === 'received') return po;

      const [updatedPo] = mcReady
        ? await tx
            .update(purchaseOrders)
            .set({ state: 'received' })
            .where(eq(purchaseOrders.id, po.id))
            .returning()
        : (
            await tx
              .update(purchaseOrders)
              .set({ state: 'received' })
              .where(eq(purchaseOrders.id, po.id))
              .returning(LEGACY_PO_COLS)
          ).map(normalizeLegacyPo);

      const poLines = mcReady
        ? await tx
            .select()
            .from(purchaseOrderLines)
            .where(eq(purchaseOrderLines.purchaseOrderId, po.id))
        : [];
      const physicalCoId = po.physicalCompanyId ?? companyId;
      const ownerCoId = po.ownerCompanyId ?? po.buyerCompanyId ?? companyId;

      const itemsToReceive: Array<{ productId: number; qty: string; name?: string }> =
        poLines.filter((l) => l.productId).length > 0
          ? poLines
              .filter((l) => l.productId && Number(l.qtyOrdered) > 0)
              .map((l) => ({ productId: l.productId!, qty: l.qtyOrdered, name: l.description }))
          : po.productId
            ? [{ productId: po.productId, qty: po.qty }]
            : [];

      const receivedProdIds = new Set<number>();
      let firstProdName = '';
      for (const item of itemsToReceive) {
        const [prod] = mcReady
          ? await tx.select().from(products).where(eq(products.id, item.productId))
          : (
              await tx.select(LEGACY_PRODUCT_COLS).from(products).where(eq(products.id, item.productId))
            ).map(normalizeLegacyProduct);
        if (!firstProdName && prod?.name) firstProdName = prod.name;
        const lotCode = `LOT-${(prod?.sku || 'RM').slice(-3)}-${Date.now().toString().slice(-5)}`;
        await tx.insert(stockLots).values({
          userId,
          ...(physicalCoId
            ? {
                companyId: physicalCoId,
                physicalCompanyId: physicalCoId,
                ownerCompanyId: ownerCoId,
                ownershipType:
                  ownerCoId && physicalCoId && ownerCoId !== physicalCoId
                    ? 'trading_owned'
                    : 'shi_owned',
              }
            : {}),
          productId: item.productId,
          lotNumber: lotCode,
          warehouseLocation: 'WH/Stock/Factory',
          ownerPartnerId: null,
          qtyOnHand: item.qty,
          qtyReserved: '0.00',
          expiryDate: addYearsDate(2),
          qcStatus: 'passed',
        });
        receivedProdIds.add(item.productId);
      }

      // Create Vendor Bill in Buyer Company Accounting (Decision 2A: Trading Company)
      if (po.totalCost > 0) {
        const billCompanyId = po.buyerCompanyId ?? po.companyId ?? companyId;
        let invoiceNumber: string;
        if (mcReady && billCompanyId) {
          invoiceNumber = await getNextCompanySequence(tx, billCompanyId, 'BILL');
        } else {
          const invCountRow = await tx
            .select({ count: sql<number>`count(*)::int` })
            .from(invoices)
            .where(eq(invoices.userId, userId));
          const invSeq = (invCountRow[0]?.count || 0) + 1;
          invoiceNumber = `BILL-2026-${String(invSeq).padStart(3, '0')}`;
        }

        await tx.insert(invoices).values({
          userId,
          ...(billCompanyId
            ? {
                companyId: billCompanyId,
                invoiceScope: 'trading_vendor_bill',
                createdByUserId: ctx?.actorUserId ?? userId,
              }
            : {}),
          invoiceNumber,
          moveType: 'in_bill',
          partnerId: po.supplierId,
          salesOrderId: null,
          purchaseOrderId: po.id,
          description: `Tagihan Pembelian ${firstProdName || ''} (${po.poNumber})`,
          amount: po.totalCost,
          state: 'posted',
          dueDate: addDaysDate(14),
        });
      }

      for (const prodId of receivedProdIds) {
        await recalculateWaitingMosForProduct(tx, userId, prodId);
      }
      await writeAuditLog(tx, {
        companyId: physicalCoId ?? companyId,
        userId: ctx?.actorUserId ?? userId,
        action: 'receive_po',
        entityType: 'purchase_order',
        entityId: po.id,
        summary: `Penerimaan PO ${po.poNumber} (${po.qty} unit ${firstProdName || ''})`,
      });
      return updatedPo;
    });
  } catch (error) {
    console.error('Database query failed in receivePurchaseOrder:', error);
    throw new Error(
      error instanceof Error ? error.message : 'Gagal menerima barang Purchase Order ke gudang.',
      { cause: error }
    );
  }
}

export async function receiveClientMaterial(
  userId: number,
  receiptId: number,
  input?: { lotNumber?: string; expiryDate?: string },
  ctx?: ErpMutationContext
) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;

    return await db.transaction(async (tx) => {
      const cmrScope = companyId
        ? and(
            eq(clientMaterialReceipts.id, receiptId),
            eq(clientMaterialReceipts.userId, userId),
            or(
              eq(clientMaterialReceipts.companyId, companyId),
              eq(clientMaterialReceipts.ownerCompanyId, companyId)
            )
          )
        : and(eq(clientMaterialReceipts.id, receiptId), eq(clientMaterialReceipts.userId, userId));

      const [cmr] = mcReady
        ? await tx.select().from(clientMaterialReceipts).where(cmrScope)
        : (await tx.select(LEGACY_CMR_COLS).from(clientMaterialReceipts).where(cmrScope)).map(
            normalizeLegacyCmr
          );

      if (!cmr) throw new Error('Penerimaan bahan titipan klien tidak ditemukan.');
      if (cmr.state === 'received') return cmr;

      const lotNumber =
        input?.lotNumber?.trim() || `CLI-${Date.now().toString().slice(-6)}`;
      const expiryDate = input?.expiryDate || addYearsDate(2);

      const [updatedCmr] = mcReady
        ? await tx
            .update(clientMaterialReceipts)
            .set({
              state: 'received',
              qtyReceived: cmr.qtyExpected,
              lotNumber,
              expiryDate,
            })
            .where(eq(clientMaterialReceipts.id, cmr.id))
            .returning()
        : (
            await tx
              .update(clientMaterialReceipts)
              .set({
                state: 'received',
                qtyReceived: cmr.qtyExpected,
                lotNumber,
                expiryDate,
              })
              .where(eq(clientMaterialReceipts.id, cmr.id))
              .returning(LEGACY_CMR_COLS)
          ).map(normalizeLegacyCmr);

      await tx.insert(stockLots).values({
        userId,
        ...(companyId
          ? {
              companyId: cmr.companyId ?? companyId,
              physicalCompanyId: cmr.companyId ?? companyId,
              ownerCompanyId: cmr.ownerCompanyId ?? companyId,
              ownershipType: 'customer_owned',
            }
          : {}),
        productId: cmr.productId,
        lotNumber,
        warehouseLocation: 'WH/Stock/Client-Consigned',
        ownerPartnerId: cmr.clientId,
        qtyOnHand: cmr.qtyExpected,
        qtyReserved: '0.00',
        expiryDate,
        qcStatus: 'passed',
      });

      await recalculateWaitingMosForProduct(tx, userId, cmr.productId);

      await writeAuditLog(tx, {
        companyId: cmr.companyId ?? companyId,
        userId: ctx?.actorUserId ?? userId,
        action: 'receive_client_material',
        entityType: 'client_material_receipt',
        entityId: cmr.id,
        summary: `Menerima bahan titipan klien ${cmr.receiptNumber} (${cmr.qtyExpected} unit, lot ${lotNumber})`,
        afterJson: JSON.stringify({
          receiptNumber: cmr.receiptNumber,
          lotNumber,
          qtyReceived: cmr.qtyExpected,
        }),
      });

      return updatedCmr;
    });
  } catch (error) {
    console.error('Database query failed in receiveClientMaterial:', error);
    throw new Error('Gagal memproses penerimaan bahan titipan klien.', { cause: error });
  }
}

export async function advanceManufacturingStage(
  userId: number,
  moId: number,
  nextStage: string,
  qcNotes?: string,
  ctx?: ErpMutationContext
) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;

    return await db.transaction(async (tx) => {
      const moScope = companyId
        ? and(
            eq(manufacturingOrders.id, moId),
            eq(manufacturingOrders.userId, userId),
            eq(manufacturingOrders.companyId, companyId)
          )
        : and(eq(manufacturingOrders.id, moId), eq(manufacturingOrders.userId, userId));

      const [mo] = mcReady
        ? await tx.select().from(manufacturingOrders).where(moScope)
        : (await tx.select(LEGACY_MO_COLS).from(manufacturingOrders).where(moScope)).map(
            normalizeLegacyMo
          );

      if (!mo) throw new Error('Manufacturing Order tidak ditemukan.');

      const moves = mcReady
        ? await tx
            .select()
            .from(moMaterialMoves)
            .where(eq(moMaterialMoves.moId, mo.id))
        : (
            await tx
              .select(LEGACY_MO_MOVE_COLS)
              .from(moMaterialMoves)
              .where(eq(moMaterialMoves.moId, mo.id))
          ).map(normalizeLegacyMoMove);

      if (mo.stage === 'material_check' && nextStage !== 'material_check') {
        const hasShortage = moves.some(
          (m) => m.status === 'shortage_po' || m.status === 'shortage_client'
        );
        if (hasShortage) {
          throw new Error(
            'Bahan baku pabrik atau titipan klien masih kurang. Selesaikan PO / penerimaan bahan klien terlebih dahulu.'
          );
        }

        for (const move of moves) {
          if (move.status === 'consumed') continue;
          const reqQty = Number(move.qtyRequired);

          const candidateLots = mcReady
            ? await tx
                .select()
                .from(stockLots)
                .where(
                  and(eq(stockLots.userId, userId), eq(stockLots.productId, move.componentId))
                )
            : (
                await tx
                  .select(LEGACY_STOCK_LOT_COLS)
                  .from(stockLots)
                  .where(
                    and(eq(stockLots.userId, userId), eq(stockLots.productId, move.componentId))
                  )
              ).map(normalizeLegacyStockLot);

          let toDeduct = reqQty;
          for (const lot of candidateLots) {
            if (toDeduct <= 0) break;
            if (
              move.supplySource === 'client_provided' &&
              lot.warehouseLocation !== 'WH/Stock/Client-Consigned'
            ) {
              continue;
            }
            if (
              move.supplySource === 'factory_stock' &&
              lot.warehouseLocation !== 'WH/Stock/Factory'
            ) {
              continue;
            }

            const onHand = Number(lot.qtyOnHand);
            if (onHand <= 0) continue;
            const take = Math.min(onHand, toDeduct);
            const newOnHand = Math.max(0, onHand - take);
            const newReserved = Math.max(0, Number(lot.qtyReserved) - take);

            await tx
              .update(stockLots)
              .set({
                qtyOnHand: newOnHand.toFixed(2),
                qtyReserved: newReserved.toFixed(2),
              })
              .where(eq(stockLots.id, lot.id));

            toDeduct -= take;
          }

          await tx
            .update(moMaterialMoves)
            .set({
              qtyConsumed: move.qtyRequired,
              status: 'consumed',
            })
            .where(eq(moMaterialMoves.id, move.id));
        }
      }

      const updateValues: Partial<typeof manufacturingOrders.$inferInsert> = {
        stage: nextStage,
        ...(qcNotes !== undefined ? { qcNotes } : {}),
      };

      if (nextStage === 'done') {
        updateValues.qtyProduced = mo.qtyToProduce;
        updateValues.completedAt = new Date();

        await tx.insert(stockLots).values({
          userId,
          ...(companyId
            ? {
                companyId: mo.companyId ?? companyId,
                physicalCompanyId: mo.companyId ?? companyId,
                ownerCompanyId: mo.ownerCompanyId ?? companyId,
                ownershipType: 'trading_owned',
              }
            : {}),
          productId: mo.productId,
          lotNumber: mo.batchLotNumber,
          warehouseLocation: 'WH/Finished-Goods',
          ownerPartnerId: mo.clientId,
          qtyOnHand: mo.qtyToProduce,
          qtyReserved: '0.00',
          expiryDate: addYearsDate(2),
          qcStatus: 'passed',
        });

        if (mo.salesOrderId) {
          const [linkedSo] = mcReady
            ? await tx
                .select()
                .from(salesOrders)
                .where(eq(salesOrders.id, mo.salesOrderId))
            : (
                await tx
                  .select(LEGACY_SALES_ORDER_COLS)
                  .from(salesOrders)
                  .where(eq(salesOrders.id, mo.salesOrderId))
              ).map(normalizeLegacySalesOrder);
          if (linkedSo && linkedSo.state === 'in_production') {
            await tx
              .update(salesOrders)
              .set({ state: 'ready' })
              .where(eq(salesOrders.id, mo.salesOrderId));
          }
        }
      }

      const [updatedMo] = mcReady
        ? await tx
            .update(manufacturingOrders)
            .set(updateValues)
            .where(eq(manufacturingOrders.id, mo.id))
            .returning()
        : (
            await tx
              .update(manufacturingOrders)
              .set(updateValues)
              .where(eq(manufacturingOrders.id, mo.id))
              .returning(LEGACY_MO_COLS)
          ).map(normalizeLegacyMo);

      await writeAuditLog(tx, {
        companyId,
        userId: ctx?.actorUserId ?? userId,
        action: 'advance_mo_stage',
        entityType: 'manufacturing_order',
        entityId: mo.id,
        summary: `Memajukan tahap MO ${mo.moNumber} ke ${nextStage}`,
      });

      return updatedMo;
    });
  } catch (error) {
    console.error('Database query failed in advanceManufacturingStage:', error);
    const msg =
      error instanceof Error && error.message.includes('Bahan baku')
        ? error.message
        : 'Gagal memperbarui tahap produksi.';
    throw new Error(msg, { cause: error });
  }
}

export async function deliverSalesOrder(
  userId: number,
  soId: number,
  qtyDeliveredInput?: number,
  ctx?: ErpMutationContext
) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;

    return await db.transaction(async (tx) => {
      const soScope = companyId
        ? and(eq(salesOrders.id, soId), eq(salesOrders.userId, userId), eq(salesOrders.companyId, companyId))
        : and(eq(salesOrders.id, soId), eq(salesOrders.userId, userId));

      const [so] = mcReady
        ? await tx.select().from(salesOrders).where(soScope)
        : (await tx.select(LEGACY_SALES_ORDER_COLS).from(salesOrders).where(soScope)).map(
            normalizeLegacySalesOrder
          );

      if (!so) throw new Error('Sales Order tidak ditemukan.');
      if (so.state === 'draft' || so.state === 'cancelled') {
        throw new Error('Penawaran belum dikonfirmasi atau sudah dibatalkan.');
      }

      const enriched = enrichSalesOrder(so);
      const orderedQty = Number(so.qtyOrdered);
      const prevDelivered = Number(enriched.qtyDelivered || 0);
      const targetDelivered =
        qtyDeliveredInput !== undefined &&
        Number.isFinite(qtyDeliveredInput) &&
        qtyDeliveredInput > 0
          ? Math.min(orderedQty, Number(qtyDeliveredInput))
          : orderedQty;

      const shipDelta = Math.max(0, targetDelivered - prevDelivered);

      const isTradingCustomerDo = ctx?.companyRole === 'trading';
      if (shipDelta > 0 && !isTradingCustomerDo && so.productId) {
        const fgWhere = and(
          eq(stockLots.userId, userId),
          eq(stockLots.productId, so.productId),
          eq(stockLots.warehouseLocation, 'WH/Finished-Goods')
        );
        const fgLots = mcReady
          ? await tx.select().from(stockLots).where(fgWhere)
          : (await tx.select(LEGACY_STOCK_LOT_COLS).from(stockLots).where(fgWhere)).map(
              normalizeLegacyStockLot
            );

        let remainingToShip = shipDelta;
        for (const lot of fgLots) {
          if (remainingToShip <= 0) break;
          const onHand = Number(lot.qtyOnHand);
          if (onHand <= 0) continue;
          const take = Math.min(onHand, remainingToShip);
          await tx
            .update(stockLots)
            .set({ qtyOnHand: (onHand - take).toFixed(2) })
            .where(eq(stockLots.id, lot.id));
          remainingToShip -= take;
        }
      }

      const nextState =
        so.state === 'invoiced' || so.state === 'invoiced_unlocked'
          ? so.state
          : LOCKED_SO_STATES.has(so.state)
            ? 'delivered'
            : 'delivered_unlocked';
      const [updatedSo] = mcReady
        ? await tx
            .update(salesOrders)
            .set({
              state: nextState,
              notes: attachDoQtyNote(so.notes, targetDelivered),
            })
            .where(eq(salesOrders.id, so.id))
            .returning()
        : (
            await tx
              .update(salesOrders)
              .set({
                state: nextState,
                notes: attachDoQtyNote(so.notes, targetDelivered),
              })
              .where(eq(salesOrders.id, so.id))
              .returning(LEGACY_SALES_ORDER_COLS)
          ).map(normalizeLegacySalesOrder);

      await writeAuditLog(tx, {
        companyId,
        userId: ctx?.actorUserId ?? userId,
        action: isTradingCustomerDo ? 'validate_customer_do_trading' : 'deliver_sales_order',
        entityType: 'sales_order',
        entityId: so.id,
        summary: isTradingCustomerDo
          ? `Validasi Surat Jalan Customer Trading untuk ${so.orderNumber} (${targetDelivered} unit, stock_impact=none)`
          : `Validasi pengiriman DO Internal Gudang SHI untuk ${so.orderNumber} (${targetDelivered} unit)`,
        afterJson: JSON.stringify({
          orderNumber: so.orderNumber,
          qtyDelivered: targetDelivered,
          stockImpact: isTradingCustomerDo ? 'none' : 'physical_deduct',
        }),
      });

      return enrichSalesOrder(updatedSo);
    });
  } catch (error) {
    console.error('Database query failed in deliverSalesOrder:', error);
    throw new Error(
      error instanceof Error ? error.message : 'Gagal memvalidasi pengiriman barang jadi.',
      { cause: error }
    );
  }
}

export async function updateInvoiceState(
  userId: number,
  invoiceId: number,
  state: string,
  ctx?: ErpMutationContext
) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;
    const invScope = companyId
      ? and(eq(invoices.id, invoiceId), eq(invoices.userId, userId), eq(invoices.companyId, companyId))
      : and(eq(invoices.id, invoiceId), eq(invoices.userId, userId));

    return await db.transaction(async (tx) => {
      const [inv] = mcReady
        ? await tx
            .update(invoices)
            .set({ state })
            .where(invScope)
            .returning()
        : (
            await tx
              .update(invoices)
              .set({ state })
              .where(invScope)
              .returning(LEGACY_INVOICE_COLS)
          ).map(normalizeLegacyInvoice);

      if (!inv) throw new Error('Invoice tidak ditemukan.');

      if (state === 'paid' && inv.salesOrderId && inv.moveType === 'out_invoice') {
        await tx
          .update(salesOrders)
          .set({ dpPaid: true })
          .where(eq(salesOrders.id, inv.salesOrderId));
      }

      const isCrossCo = Boolean(ctx?.isCrossCompanyFinanceSession);
      const auditAction =
        isCrossCo
          ? 'cross_company_finance_invoice'
          : state === 'posted'
            ? 'post_invoice'
            : state === 'paid'
              ? 'register_payment'
              : 'update_invoice_state';

      await writeAuditLog(tx, {
        companyId,
        userId: ctx?.actorUserId ?? userId,
        action: auditAction,
        entityType: 'invoice',
        entityId: inv.id,
        summary: isCrossCo
          ? `[Cross-Company Finance] Mengubah status ${inv.invoiceNumber} menjadi ${state}`
          : `Mengubah status ${inv.invoiceNumber} menjadi ${state}`,
        afterJson: JSON.stringify({
          invoiceNumber: inv.invoiceNumber,
          state,
          moveType: inv.moveType,
          crossCompanyFinance: isCrossCo,
        }),
      });

      return inv;
    });
  } catch (error) {
    console.error('Database query failed in updateInvoiceState:', error);
    throw new Error('Gagal memperbarui status pembayaran invoice.', { cause: error });
  }
}

export async function createManualInvoice(
  userId: number,
  input: {
    moveType: 'out_invoice' | 'out_refund' | 'in_bill' | 'in_refund' | 'entry';
    partnerId: number;
    description: string;
    amount: number;
    dueDate?: string;
    state?: 'draft' | 'posted';
  },
  ctx?: ErpMutationContext
) {
  try {
    const validTypes = ['out_invoice', 'out_refund', 'in_bill', 'in_refund', 'entry'];
    if (!validTypes.includes(input.moveType)) {
      throw new Error('Tipe dokumen akuntansi tidak valid.');
    }

    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;

    const seqDocTypeMap: Record<string, string> = {
      out_invoice: 'INV',
      out_refund: 'INV',
      in_bill: 'BILL',
      in_refund: 'BILL',
      entry: 'JRN',
    };
    const prefixMap: Record<string, string> = {
      out_invoice: 'INV-2026',
      out_refund: 'RINV-2026',
      in_bill: 'BILL-2026',
      in_refund: 'RBILL-2026',
      entry: 'MISC-2026',
    };

    let invoiceNumber: string;
    if (mcReady && companyId) {
      invoiceNumber = await getNextCompanySequence(db, companyId, seqDocTypeMap[input.moveType]);
    } else {
      const countRow = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(invoices)
        .where(eq(invoices.userId, userId));
      const seq = (countRow[0]?.count || 0) + 1;
      invoiceNumber = `${prefixMap[input.moveType]}-${String(seq).padStart(3, '0')}`;
    }

    const manualInvValues = {
      userId,
      ...(companyId
        ? {
            companyId,
            createdByUserId: ctx?.actorUserId ?? userId,
            invoiceScope:
              input.moveType === 'in_bill' || input.moveType === 'in_refund'
                ? ctx?.companyRole === 'trading'
                  ? 'trading_vendor_bill'
                  : 'shi_vendor_bill'
                : ctx?.companyRole === 'trading'
                  ? 'trading_customer_sales'
                  : 'shi_maklon_service',
          }
        : {}),
      invoiceNumber,
      moveType: input.moveType,
      partnerId: input.partnerId,
      salesOrderId: null,
      purchaseOrderId: null,
      description: input.description.trim(),
      amount: Math.max(0, Math.round(input.amount)),
      state: input.state === 'posted' ? 'posted' : 'draft',
      dueDate: input.dueDate || addDaysDate(14),
    };
    const [created] = mcReady
      ? await db.insert(invoices).values(manualInvValues).returning()
      : (
          await db
            .insert(invoices)
            .values(manualInvValues)
            .returning(LEGACY_INVOICE_COLS)
        ).map(normalizeLegacyInvoice);

    const isCrossCo = Boolean(ctx?.isCrossCompanyFinanceSession);
    await writeAuditLog(db, {
      companyId,
      userId: ctx?.actorUserId ?? userId,
      action: isCrossCo ? 'cross_company_finance_create_bill' : 'create_invoice',
      entityType: 'invoice',
      entityId: created.id,
      summary: isCrossCo
        ? `[Cross-Company Finance] Membuat dokumen akuntansi ${created.invoiceNumber} senilai Rp ${created.amount.toLocaleString('id-ID')}`
        : `Membuat dokumen akuntansi ${created.invoiceNumber} senilai Rp ${created.amount.toLocaleString('id-ID')}`,
      afterJson: JSON.stringify({
        invoiceNumber: created.invoiceNumber,
        moveType: created.moveType,
        amount: created.amount,
        state: created.state,
        crossCompanyFinance: isCrossCo,
      }),
    });

    return created;
  } catch (error) {
    console.error('Database query failed in createManualInvoice:', error);
    throw new Error(
      error instanceof Error ? error.message : 'Gagal membuat dokumen akuntansi.',
      { cause: error }
    );
  }
}

export interface PurchaseOrderLineInput {
  productId?: number | null;
  sourceSoLineId?: number | null;
  description?: string;
  uom?: string;
  qtyOrdered?: number;
  unitCost?: number;
  taxRate?: number;
  notes?: string | null;
}

async function resolveNormalizedPoLines(
  tx: DbExecutor,
  userId: number,
  input: {
    productId?: number | null;
    qty?: number;
    unitCost?: number;
    lines?: PurchaseOrderLineInput[];
  }
) {
  const rawLines: PurchaseOrderLineInput[] =
    Array.isArray(input.lines) && input.lines.length > 0
      ? input.lines
      : [
          {
            productId: input.productId ?? null,
            qtyOrdered: input.qty ?? 1,
            unitCost: input.unitCost,
          },
        ];

  const prodIds = Array.from(
    new Set(
      rawLines
        .map((l) => Number(l.productId || 0))
        .filter((id) => Number.isInteger(id) && id > 0)
    )
  );
  const prodList =
    prodIds.length > 0
      ? await tx
          .select()
          .from(products)
          .where(and(eq(products.userId, userId), inArray(products.id, prodIds)))
      : [];
  const prodById = new Map(prodList.map((p) => [p.id, p]));

  const normalizedLines: Array<{
    lineOrder: number;
    productId: number | null;
    sourceSoLineId: number | null;
    description: string;
    uom: string;
    qtyOrdered: string;
    unitCost: number;
    taxRate: number;
    subtotal: number;
    notes: string | null;
  }> = [];

  for (let idx = 0; idx < rawLines.length; idx++) {
    const raw = rawLines[idx];
    const prodId = Number(raw.productId || 0) || null;
    const prod = prodId ? prodById.get(prodId) : undefined;
    if (prodId && !prod) {
      throw new Error('Produk / bahan baku pada baris PO tidak ditemukan.');
    }
    if (!prod && !String(raw.description || '').trim()) {
      throw new Error('Setiap baris PO wajib memilih Produk atau mengisi deskripsi item.');
    }
    const qtyNum = Math.max(0.01, Number(raw.qtyOrdered || 1));
    const unitCost =
      raw.unitCost !== undefined
        ? Math.max(0, Math.round(Number(raw.unitCost) || 0))
        : prod?.unitCost || 0;
    const taxRate = Math.max(0, Math.round(Number(raw.taxRate || 0)));
    const baseSub = Math.round(qtyNum * unitCost);
    const subtotal = baseSub + Math.round((baseSub * taxRate) / 100);

    normalizedLines.push({
      lineOrder: idx + 1,
      productId: prod?.id ?? null,
      sourceSoLineId: raw.sourceSoLineId ?? null,
      description: String(raw.description || prod?.name || 'Item PO').trim(),
      uom: String(raw.uom || prod?.uom || 'Unit').trim() || 'Unit',
      qtyOrdered: qtyNum.toFixed(2),
      unitCost,
      taxRate,
      subtotal,
      notes: raw.notes?.trim() || null,
    });
  }

  if (normalizedLines.length === 0) {
    throw new Error('Purchase Order wajib memiliki minimal 1 baris item.');
  }

  const totalQty = normalizedLines.reduce((sum, l) => sum + Number(l.qtyOrdered), 0);
  const totalCost = normalizedLines.reduce((sum, l) => sum + l.subtotal, 0);
  const firstLine = normalizedLines[0];

  return {
    normalizedLines,
    totalQty,
    totalCost,
    primaryProductId: firstLine.productId,
    primaryUnitCost: firstLine.unitCost,
    primaryDesc: firstLine.description,
    primaryUom: firstLine.uom,
  };
}

export async function createPurchaseOrder(
  userId: number,
  input: {
    supplierId?: number | null;
    productId?: number | null;
    qty?: number;
    unitCost?: number;
    expectedDate?: string;
    sourceMoId?: number | null;
    sourceSalesOrderId?: number | null;
    poScope?: 'trading_procurement' | 'intercompany_maklon' | 'shi_operational' | string;
    intercompanyTargetCompanyId?: number | null;
    buyerCompanyId?: number | null;
    vendorRef?: string | null;
    notes?: string | null;
    state?: 'rfq' | 'sent' | 'ordered';
    lines?: PurchaseOrderLineInput[];
  },
  ctx?: ErpMutationContext
) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;

    return await db.transaction(async (tx) => {
      const workspaceCos = mcReady
        ? await tx
            .select()
            .from(companies)
            .where(and(eq(companies.workspaceOwnerId, userId), eq(companies.isActive, true)))
        : [];
      const shiCompany = workspaceCos.find((c) => c.companyRole === 'manufacturer_maklon');
      const firstTradingCo = workspaceCos.find((c) => c.companyRole === 'trading');

      const requestedScope =
        input.poScope ||
        (ctx?.companyRole === 'trading' ? 'trading_procurement' : 'shi_operational');

      if (requestedScope === 'intercompany_maklon' && ctx?.companyRole === 'manufacturer_maklon') {
        throw new Error('PO Jasa Maklon antar perusahaan hanya dapat dibuat oleh Trading Company.');
      }

      const buyerCompanyId =
        ctx?.companyRole === 'trading'
          ? companyId
          : requestedScope === 'shi_operational'
            ? companyId
            : input.buyerCompanyId ?? firstTradingCo?.id ?? companyId;

      const intercompanyTargetCompanyId =
        requestedScope === 'intercompany_maklon'
          ? input.intercompanyTargetCompanyId ?? shiCompany?.id ?? null
          : null;

      if (requestedScope === 'intercompany_maklon' && !intercompanyTargetCompanyId) {
        throw new Error('Perusahaan manufaktur (PT SHI) tujuan maklon tidak ditemukan.');
      }

      const physicalCompanyId =
        requestedScope === 'intercompany_maklon' ? null : shiCompany?.id ?? companyId;

      let supplierId = input.supplierId ? Number(input.supplierId) : null;
      if (requestedScope === 'intercompany_maklon' && !supplierId && shiCompany) {
        const shiPartner = await ensureIntercompanyPartnerPair(tx, userId, shiCompany);
        supplierId = shiPartner.id;
      }
      if (!supplierId) {
        throw new Error('Vendor / Supplier wajib dipilih.');
      }

      const [supplier] = mcReady
        ? await tx
            .select()
            .from(partners)
            .where(and(eq(partners.id, supplierId), eq(partners.userId, userId)))
        : (
            await tx
              .select(LEGACY_PARTNER_COLS)
              .from(partners)
              .where(and(eq(partners.id, supplierId), eq(partners.userId, userId)))
          ).map(normalizeLegacyPartner);
      if (!supplier) throw new Error('Vendor tidak ditemukan.');

      let validMoId: number | null = null;
      if (input.sourceMoId) {
        const [mo] = await tx
          .select({ id: manufacturingOrders.id })
          .from(manufacturingOrders)
          .where(
            and(
              eq(manufacturingOrders.id, input.sourceMoId),
              eq(manufacturingOrders.userId, userId)
            )
          );
        if (mo) validMoId = mo.id;
      }

      let validSourceSoId: number | null = null;
      if (input.sourceSalesOrderId) {
        const [soRef] = await tx
          .select({ id: salesOrders.id })
          .from(salesOrders)
          .where(
            and(
              eq(salesOrders.id, input.sourceSalesOrderId),
              eq(salesOrders.userId, userId)
            )
          );
        if (soRef) validSourceSoId = soRef.id;
      }

      const resolved = await resolveNormalizedPoLines(tx, userId, input);

      let poNumber: string;
      if (mcReady && buyerCompanyId) {
        poNumber = await getNextCompanySequence(tx, buyerCompanyId, 'PO');
      } else {
        const countRow = await tx
          .select({ count: sql<number>`count(*)::int` })
          .from(purchaseOrders)
          .where(eq(purchaseOrders.userId, userId));
        const seq = (countRow[0]?.count || 0) + 1;
        poNumber = `PO-2026-${String(seq).padStart(3, '0')}`;
      }

      const validInitialStates = ['rfq', 'sent', 'ordered'];
      const initialState =
        input.state && validInitialStates.includes(input.state) ? input.state : 'rfq';

      const poValues = {
        userId,
        ...(companyId
          ? {
              companyId: buyerCompanyId,
              createdByUserId: ctx?.actorUserId ?? userId,
              createdByCompanyId: companyId,
              buyerCompanyId,
              ownerCompanyId: buyerCompanyId,
              physicalCompanyId,
              poScope: requestedScope,
              intercompanyTargetCompanyId,
              sourceSalesOrderId: validSourceSoId,
              vendorRef: input.vendorRef?.trim() || null,
              notes: input.notes?.trim() || null,
            }
          : {}),
        poNumber,
        supplierId: supplier.id,
        sourceMoId: validMoId,
        productId: resolved.primaryProductId,
        qty: resolved.totalQty.toFixed(2),
        unitCost: resolved.primaryUnitCost,
        totalCost: resolved.totalCost,
        state: initialState,
        expectedDate: input.expectedDate || addDaysDate(5),
      };
      const [created] = mcReady
        ? await tx.insert(purchaseOrders).values(poValues).returning()
        : (
            await tx
              .insert(purchaseOrders)
              .values(poValues)
              .returning(LEGACY_PO_COLS)
          ).map(normalizeLegacyPo);

      if (mcReady && buyerCompanyId) {
        await tx.insert(purchaseOrderLines).values(
          resolved.normalizedLines.map((l) => ({
            userId,
            companyId: buyerCompanyId,
            purchaseOrderId: created.id,
            lineOrder: l.lineOrder,
            productId: l.productId,
            sourceSoLineId: l.sourceSoLineId,
            description: l.description,
            uom: l.uom,
            qtyOrdered: l.qtyOrdered,
            unitCost: l.unitCost,
            taxRate: l.taxRate,
            subtotal: l.subtotal,
            notes: l.notes,
          }))
        );
      }

      if (
        mcReady &&
        requestedScope === 'intercompany_maklon' &&
        (initialState === 'sent' || initialState === 'ordered')
      ) {
        await syncIntercompanyTxForMaklonPo(tx, created, ctx?.actorUserId ?? userId);
      }

      await writeAuditLog(tx, {
        companyId: companyId ?? buyerCompanyId,
        userId: ctx?.actorUserId ?? userId,
        action: requestedScope === 'intercompany_maklon' ? 'create_maklon_po' : 'create_po',
        entityType: 'purchase_order',
        entityId: created.id,
        summary: `Membuat PO ${created.poNumber} (${requestedScope}, ${resolved.totalQty} unit)`,
      });

      return created;
    });
  } catch (error) {
    console.error('Database query failed in createPurchaseOrder:', error);
    throw new Error(
      error instanceof Error ? error.message : 'Gagal membuat Permintaan Penawaran / PO.',
      { cause: error }
    );
  }
}

export async function updatePurchaseOrder(
  userId: number,
  poId: number,
  input: {
    supplierId?: number;
    productId?: number | null;
    qty?: number;
    unitCost?: number;
    expectedDate?: string;
    sourceMoId?: number | null;
    sourceSalesOrderId?: number | null;
    vendorRef?: string | null;
    notes?: string | null;
    lines?: PurchaseOrderLineInput[];
  },
  ctx?: ErpMutationContext
) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;

    return await db.transaction(async (tx) => {
      const poScopeWhere = companyId
        ? and(
            eq(purchaseOrders.id, poId),
            eq(purchaseOrders.userId, userId),
            or(
              eq(purchaseOrders.companyId, companyId),
              eq(purchaseOrders.buyerCompanyId, companyId),
              eq(purchaseOrders.physicalCompanyId, companyId),
              eq(purchaseOrders.createdByCompanyId, companyId),
              eq(purchaseOrders.intercompanyTargetCompanyId, companyId)
            )
          )
        : and(eq(purchaseOrders.id, poId), eq(purchaseOrders.userId, userId));

      const [existing] = mcReady
        ? await tx.select().from(purchaseOrders).where(poScopeWhere)
        : (await tx.select(LEGACY_PO_COLS).from(purchaseOrders).where(poScopeWhere)).map(
            normalizeLegacyPo
          );
      if (!existing) throw new Error('Purchase Order tidak ditemukan.');

      if (
        existing.poScope === 'intercompany_maklon' &&
        ctx?.companyRole === 'manufacturer_maklon'
      ) {
        throw new Error(
          'PO Jasa Maklon dari Trading hanya dapat dibaca oleh PT SHI; perubahan PO dilakukan di company Trading.'
        );
      }

      const nextSupplierId = input.supplierId ?? existing.supplierId;
      if (input.supplierId !== undefined) {
        const [sup] = await tx
          .select({ id: partners.id })
          .from(partners)
          .where(and(eq(partners.id, nextSupplierId), eq(partners.userId, userId)));
        if (!sup) throw new Error('Vendor tidak ditemukan.');
      }

      const hasLinesPayload = Array.isArray(input.lines) && input.lines.length > 0;
      let nextProductId = existing.productId;
      let nextQty = Number(existing.qty);
      let nextUnitCost = existing.unitCost;
      let nextTotalCost = existing.totalCost;
      let linesToSave:
        | Awaited<ReturnType<typeof resolveNormalizedPoLines>>['normalizedLines']
        | null = null;

      if (hasLinesPayload) {
        const resolved = await resolveNormalizedPoLines(tx, userId, { lines: input.lines });
        nextProductId = resolved.primaryProductId;
        nextQty = resolved.totalQty;
        nextUnitCost = resolved.primaryUnitCost;
        nextTotalCost = resolved.totalCost;
        linesToSave = resolved.normalizedLines;
      } else {
        nextProductId = input.productId !== undefined ? input.productId : existing.productId;
        if (input.productId !== undefined && input.productId !== null) {
          const [prod] = await tx
            .select({ id: products.id })
            .from(products)
            .where(and(eq(products.id, input.productId), eq(products.userId, userId)));
          if (!prod) throw new Error('Produk tidak ditemukan.');
        }
        nextQty =
          input.qty !== undefined ? Math.max(0.01, Number(input.qty) || 1) : Number(existing.qty);
        nextUnitCost =
          input.unitCost !== undefined
            ? Math.max(0, Math.round(Number(input.unitCost) || 0))
            : existing.unitCost;
        nextTotalCost = Math.round(nextQty * nextUnitCost);
      }

      const poUpdateSet = {
        supplierId: nextSupplierId,
        productId: nextProductId,
        qty: nextQty.toFixed(2),
        unitCost: nextUnitCost,
        totalCost: nextTotalCost,
        expectedDate: input.expectedDate ?? existing.expectedDate,
        sourceMoId: input.sourceMoId !== undefined ? input.sourceMoId : existing.sourceMoId,
        ...(mcReady
          ? {
              ...(input.sourceSalesOrderId !== undefined
                ? { sourceSalesOrderId: input.sourceSalesOrderId }
                : {}),
              ...(input.vendorRef !== undefined
                ? { vendorRef: input.vendorRef?.trim() || null }
                : {}),
              ...(input.notes !== undefined ? { notes: input.notes?.trim() || null } : {}),
            }
          : {}),
      };
      const [updated] = mcReady
        ? await tx
            .update(purchaseOrders)
            .set(poUpdateSet)
            .where(eq(purchaseOrders.id, existing.id))
            .returning()
        : (
            await tx
              .update(purchaseOrders)
              .set(poUpdateSet)
              .where(eq(purchaseOrders.id, existing.id))
              .returning(LEGACY_PO_COLS)
          ).map(normalizeLegacyPo);

      if (mcReady && linesToSave) {
        const lineCompanyId = updated.buyerCompanyId ?? updated.companyId ?? companyId;
        if (lineCompanyId) {
          await tx
            .delete(purchaseOrderLines)
            .where(eq(purchaseOrderLines.purchaseOrderId, updated.id));
          await tx.insert(purchaseOrderLines).values(
            linesToSave.map((l) => ({
              userId,
              companyId: lineCompanyId,
              purchaseOrderId: updated.id,
              lineOrder: l.lineOrder,
              productId: l.productId,
              sourceSoLineId: l.sourceSoLineId,
              description: l.description,
              uom: l.uom,
              qtyOrdered: l.qtyOrdered,
              unitCost: l.unitCost,
              taxRate: l.taxRate,
              subtotal: l.subtotal,
              notes: l.notes,
            }))
          );
        }
      }

      return updated;
    });
  } catch (error) {
    console.error('Database query failed in updatePurchaseOrder:', error);
    throw new Error(
      error instanceof Error ? error.message : 'Gagal memperbarui Purchase Order.',
      { cause: error }
    );
  }
}

export async function createMaklonPoFromTradingSo(
  userId: number,
  soId: number,
  input?: {
    expectedDate?: string;
    autoSend?: boolean;
    notes?: string;
    lines?: Array<{
      sourceSoLineId?: number | null;
      productId: number;
      description?: string;
      uom?: string;
      qtyOrdered: number;
      unitCost: number;
    }>;
  },
  ctx?: ErpMutationContext
) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    if (!mcReady || !ctx?.companyId) {
      throw new Error('Skema Multi-Company & konteks perusahaan aktif diperlukan.');
    }
    if (ctx.companyRole !== 'trading') {
      throw new Error('Hanya Trading Company yang dapat menerbitkan PO Jasa Maklon ke PT SHI.');
    }
    const tradingCompanyId = ctx.companyId;

    return await db.transaction(async (tx) => {
      const [so] = await tx
        .select()
        .from(salesOrders)
        .where(
          and(
            eq(salesOrders.id, soId),
            eq(salesOrders.userId, userId),
            eq(salesOrders.companyId, tradingCompanyId)
          )
        );
      if (!so) {
        throw new Error('Sales Order Trading tidak ditemukan pada entitas aktif.');
      }
      if (so.state === 'draft' || so.state === 'cancelled') {
        throw new Error('Sales Order Trading harus dikonfirmasi terlebih dahulu sebelum membuat PO Maklon.');
      }

      const [shiCompany] = await tx
        .select()
        .from(companies)
        .where(
          and(
            eq(companies.workspaceOwnerId, userId),
            eq(companies.companyRole, 'manufacturer_maklon'),
            eq(companies.isActive, true)
          )
        )
        .limit(1);
      if (!shiCompany) {
        throw new Error('Perusahaan manufaktur tujuan (PT SHI) tidak ditemukan.');
      }

      const shiPartner = await ensureIntercompanyPartnerPair(tx, userId, shiCompany);

      const soLines = await tx
        .select()
        .from(salesOrderLines)
        .where(eq(salesOrderLines.salesOrderId, so.id))
        .orderBy(asc(salesOrderLines.lineOrder), asc(salesOrderLines.id));

      const sourceProductLines = soLines.filter((l) => l.lineType === 'product' && l.productId);
      let poLinesInput: PurchaseOrderLineInput[] = [];
      if (Array.isArray(input?.lines) && input.lines.length > 0) {
        poLinesInput = input.lines.map((l) => ({
          productId: l.productId,
          sourceSoLineId: l.sourceSoLineId ?? null,
          description: l.description,
          uom: l.uom,
          qtyOrdered: l.qtyOrdered,
          unitCost: l.unitCost,
          taxRate: 0,
        }));
      } else if (sourceProductLines.length > 0) {
        const prodIds = sourceProductLines.map((l) => l.productId!).filter(Boolean);
        const prodList =
          prodIds.length > 0
            ? await tx.select().from(products).where(inArray(products.id, prodIds))
            : [];
        const prodMap = new Map(prodList.map((p) => [p.id, p]));
        poLinesInput = sourceProductLines.map((l) => {
          const p = prodMap.get(l.productId!);
          const defaultMaklonCost = l.maklonFeePerUnit > 0 ? l.maklonFeePerUnit : p?.unitCost || l.unitPrice;
          return {
            productId: l.productId,
            sourceSoLineId: l.id,
            description: l.description,
            uom: l.uom,
            qtyOrdered: Number(l.qtyOrdered),
            unitCost: Math.max(0, defaultMaklonCost),
            taxRate: 0,
          };
        });
      } else if (so.productId) {
        const [p] = await tx.select().from(products).where(eq(products.id, so.productId)).limit(1);
        poLinesInput = [
          {
            productId: so.productId,
            description: p?.name || 'Jasa Maklon Produk Jadi',
            uom: p?.uom || 'Unit',
            qtyOrdered: Number(so.qtyOrdered),
            unitCost: p?.unitCost || so.unitPrice,
            taxRate: 0,
          },
        ];
      }

      const resolved = await resolveNormalizedPoLines(tx, userId, { lines: poLinesInput });
      const poNumber = await getNextCompanySequence(tx, tradingCompanyId, 'PO');
      const poState = input?.autoSend ? 'sent' : 'rfq';

      const [createdPo] = await tx
        .insert(purchaseOrders)
        .values({
          userId,
          companyId: tradingCompanyId,
          createdByUserId: ctx.actorUserId ?? userId,
          createdByCompanyId: tradingCompanyId,
          buyerCompanyId: tradingCompanyId,
          ownerCompanyId: tradingCompanyId,
          physicalCompanyId: null,
          poScope: 'intercompany_maklon',
          intercompanyTargetCompanyId: shiCompany.id,
          sourceSalesOrderId: so.id,
          vendorRef: so.orderNumber,
          notes:
            input?.notes?.trim() ||
            `PO Jasa Maklon dari Customer SO ${so.orderNumber}`,
          poNumber,
          supplierId: shiPartner.id,
          sourceMoId: null,
          productId: resolved.primaryProductId,
          qty: resolved.totalQty.toFixed(2),
          unitCost: resolved.primaryUnitCost,
          totalCost: resolved.totalCost,
          state: poState,
          expectedDate: input?.expectedDate || so.commitmentDate || addDaysDate(14),
        })
        .returning();

      await tx.insert(purchaseOrderLines).values(
        resolved.normalizedLines.map((l) => ({
          userId,
          companyId: tradingCompanyId,
          purchaseOrderId: createdPo.id,
          lineOrder: l.lineOrder,
          productId: l.productId,
          sourceSoLineId: l.sourceSoLineId,
          description: l.description,
          uom: l.uom,
          qtyOrdered: l.qtyOrdered,
          unitCost: l.unitCost,
          taxRate: l.taxRate,
          subtotal: l.subtotal,
          notes: l.notes,
        }))
      );

      if (poState === 'sent') {
        await syncIntercompanyTxForMaklonPo(tx, createdPo, ctx.actorUserId ?? userId);
      }

      await writeAuditLog(tx, {
        companyId: tradingCompanyId,
        userId: ctx.actorUserId ?? userId,
        action: 'create_maklon_po_from_so',
        entityType: 'purchase_order',
        entityId: createdPo.id,
        summary: `Menerbitkan PO Jasa Maklon ${createdPo.poNumber} ke ${shiCompany.shortName} dari ${so.orderNumber}`,
        afterJson: JSON.stringify({
          poNumber: createdPo.poNumber,
          sourceSalesOrderId: so.id,
          sourceOrderNumber: so.orderNumber,
          targetShiCompanyId: shiCompany.id,
          state: createdPo.state,
          lineCount: resolved.normalizedLines.length,
        }),
      });

      return createdPo;
    });
  } catch (error) {
    console.error('Database query failed in createMaklonPoFromTradingSo:', error);
    throw new Error(
      error instanceof Error ? error.message : 'Gagal membuat PO Jasa Maklon dari SO Trading.',
      { cause: error }
    );
  }
}

export async function createShiSalesOrderFromIntercompanyPo(
  userId: number,
  poId: number,
  ctx?: ErpMutationContext
) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    if (!mcReady || !ctx?.companyId) {
      throw new Error('Skema Multi-Company & konteks perusahaan aktif diperlukan.');
    }
    if (ctx.companyRole !== 'manufacturer_maklon') {
      throw new Error('Hanya PT SHI (manufacturer_maklon) yang dapat membuat SO Jasa Maklon dari PO Trading.');
    }
    const shiCompanyId = ctx.companyId;

    return await db.transaction(async (tx) => {
      const [po] = await tx
        .select()
        .from(purchaseOrders)
        .where(
          and(
            eq(purchaseOrders.id, poId),
            eq(purchaseOrders.userId, userId),
            eq(purchaseOrders.poScope, 'intercompany_maklon'),
            eq(purchaseOrders.intercompanyTargetCompanyId, shiCompanyId)
          )
        );
      if (!po) {
        throw new Error('PO Jasa Maklon antar perusahaan untuk PT SHI tidak ditemukan.');
      }
      if (po.state !== 'sent' && po.state !== 'ordered') {
        throw new Error(
          `PO ${po.poNumber} berstatus "${po.state}". Trading harus mengirim/mengonfirmasi PO (sent/ordered) terlebih dahulu.`
        );
      }

      const [existingShiSo] = await tx
        .select({ id: salesOrders.id, orderNumber: salesOrders.orderNumber })
        .from(salesOrders)
        .where(
          and(
            eq(salesOrders.companyId, shiCompanyId),
            eq(salesOrders.sourceIntercompanyPoId, po.id),
            sql`${salesOrders.state} <> 'cancelled'`
          )
        )
        .limit(1);
      if (existingShiSo) {
        throw new Error(
          `PO ${po.poNumber} sudah dikonversi menjadi Sales Order SHI ${existingShiSo.orderNumber}.`
        );
      }

      const buyerCoId = po.buyerCompanyId ?? po.companyId;
      if (!buyerCoId) {
        throw new Error('Entitas Trading pembuat PO tidak ditemukan.');
      }
      const [buyerCompany] = await tx
        .select()
        .from(companies)
        .where(eq(companies.id, buyerCoId))
        .limit(1);
      if (!buyerCompany) {
        throw new Error('Data perusahaan Trading pembuat PO tidak ditemukan.');
      }

      const tradingPartner = await ensureIntercompanyPartnerPair(tx, userId, buyerCompany);

      const [sourceTradingSo] = po.sourceSalesOrderId
        ? await tx
            .select()
            .from(salesOrders)
            .where(eq(salesOrders.id, po.sourceSalesOrderId))
            .limit(1)
        : [undefined];

      const poLines = await tx
        .select()
        .from(purchaseOrderLines)
        .where(eq(purchaseOrderLines.purchaseOrderId, po.id))
        .orderBy(asc(purchaseOrderLines.lineOrder), asc(purchaseOrderLines.id));

      const lineSource =
        poLines.length > 0
          ? poLines
          : [
              {
                id: 0,
                productId: po.productId,
                description: 'Jasa Maklon Produk Herbal',
                uom: 'Unit',
                qtyOrdered: po.qty,
                unitCost: po.unitCost,
                taxRate: 0,
                subtotal: po.totalCost,
              },
            ];

      const prodIds = Array.from(
        new Set(lineSource.map((l) => l.productId).filter((id): id is number => Boolean(id)))
      );
      const existingBoms =
        prodIds.length > 0
          ? await tx
              .select()
              .from(boms)
              .where(and(eq(boms.userId, userId), inArray(boms.productId, prodIds)))
              .orderBy(desc(boms.id))
          : [];
      const latestBomByProduct = new Map<number, typeof boms.$inferSelect>();
      for (const b of existingBoms) {
        if (!latestBomByProduct.has(b.productId)) {
          latestBomByProduct.set(b.productId, b);
        }
      }

      const soNumber = await getNextCompanySequence(tx, shiCompanyId, 'SO');
      const totalQty = lineSource.reduce((sum, l) => sum + Number(l.qtyOrdered || 0), 0);
      const totalAmount = lineSource.reduce((sum, l) => sum + Number(l.subtotal || 0), 0);
      const firstLine = lineSource[0];
      const firstMatchedBom = firstLine?.productId
        ? latestBomByProduct.get(firstLine.productId)
        : undefined;

      const [createdSo] = await tx
        .insert(salesOrders)
        .values({
          userId,
          companyId: shiCompanyId,
          orderNumber: soNumber,
          clientId: tradingPartner.id,
          tradingCompanyId: buyerCompany.id,
          finalCustomerId: sourceTradingSo?.clientId ?? null,
          tradingPoRef: po.poNumber,
          customerOrderRef:
            sourceTradingSo?.customerOrderRef || sourceTradingSo?.orderNumber || po.vendorRef || null,
          sourceIntercompanyPoId: po.id,
          soScope: 'shi_maklon_service',
          planningStatus: 'not_started',
          productId: firstLine?.productId ?? null,
          bomId: firstMatchedBom?.id ?? null,
          qtyOrdered: totalQty.toFixed(2),
          unitPrice: firstLine?.unitCost ?? po.unitCost,
          dpPercent: 50,
          dpPaid: false,
          totalAmount,
          state: 'draft',
          orderDate: todayDate(),
          commitmentDate: po.expectedDate || addDaysDate(14),
          notes: `SO Jasa Maklon dari PO ${buyerCompany.shortName} (${po.poNumber})${
            sourceTradingSo ? ` | SO Customer: ${sourceTradingSo.orderNumber}` : ''
          }`,
        })
        .returning();

      await tx.insert(salesOrderLines).values(
        lineSource.map((l, idx) => {
          const matchedBom = l.productId ? latestBomByProduct.get(l.productId) : undefined;
          return {
            userId,
            companyId: shiCompanyId,
            salesOrderId: createdSo.id,
            lineOrder: idx + 1,
            lineType: 'product',
            productId: l.productId ?? null,
            bomId: matchedBom?.id ?? null,
            sourcePoLineId: l.id > 0 ? l.id : null,
            requiresManufacturing: true,
            description: l.description,
            uom: l.uom || 'Unit',
            qtyOrdered: String(l.qtyOrdered),
            maklonFeePerUnit: matchedBom?.maklonFeePerUnit ?? l.unitCost ?? 0,
            unitPrice: l.unitCost ?? 0,
            taxRate: l.taxRate ?? 0,
            subtotal: l.subtotal ?? 0,
          };
        })
      );

      const [existingIcTx] = await tx
        .select()
        .from(intercompanyTransactions)
        .where(
          and(
            eq(intercompanyTransactions.sourceDocType, 'purchase_order'),
            eq(intercompanyTransactions.sourceDocId, po.id)
          )
        )
        .limit(1);

      if (existingIcTx) {
        await tx
          .update(intercompanyTransactions)
          .set({
            targetDocType: 'sales_order',
            targetDocId: createdSo.id,
            targetDocNumber: createdSo.orderNumber,
            status: 'so_draft',
          })
          .where(eq(intercompanyTransactions.id, existingIcTx.id));
      } else {
        await tx.insert(intercompanyTransactions).values({
          icNumber: `IC-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`,
          sourceCompanyId: buyerCompany.id,
          targetCompanyId: shiCompanyId,
          sourceDocType: 'purchase_order',
          sourceDocId: po.id,
          sourceDocNumber: po.poNumber,
          targetDocType: 'sales_order',
          targetDocId: createdSo.id,
          targetDocNumber: createdSo.orderNumber,
          amount: totalAmount,
          status: 'so_draft',
        });
      }

      await writeAuditLog(tx, {
        companyId: shiCompanyId,
        userId: ctx.actorUserId ?? userId,
        action: 'create_shi_so_from_maklon_po',
        entityType: 'sales_order',
        entityId: createdSo.id,
        summary: `Membuat SO Jasa Maklon SHI ${createdSo.orderNumber} dari PO ${po.poNumber} (${buyerCompany.shortName})`,
        afterJson: JSON.stringify({
          orderNumber: createdSo.orderNumber,
          sourceIntercompanyPoId: po.id,
          tradingPoRef: po.poNumber,
          tradingCompanyId: buyerCompany.id,
          finalCustomerId: sourceTradingSo?.clientId ?? null,
        }),
      });

      return enrichSalesOrder(createdSo);
    });
  } catch (error) {
    console.error('Database query failed in createShiSalesOrderFromIntercompanyPo:', error);
    const pgCode = (error as { code?: string; cause?: { code?: string } })?.code ||
      (error as { cause?: { code?: string } })?.cause?.code;
    if (pgCode === '23505') {
      throw new Error('PO Jasa Maklon ini sudah dikonversi menjadi Sales Order SHI.');
    }
    throw new Error(
      error instanceof Error ? error.message : 'Gagal membuat SO Jasa Maklon dari PO Trading.',
      { cause: error }
    );
  }
}

export async function updateStockLotAdjustment(
  userId: number,
  lotId: number,
  input: {
    qtyOnHand?: number;
    qcStatus?: string;
  },
  ctx?: ErpMutationContext
) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;
    const lotScope = companyId
      ? and(
          eq(stockLots.id, lotId),
          eq(stockLots.userId, userId),
          or(
            eq(stockLots.companyId, companyId),
            eq(stockLots.physicalCompanyId, companyId),
            eq(stockLots.ownerCompanyId, companyId)
          )
        )
      : and(eq(stockLots.id, lotId), eq(stockLots.userId, userId));

    const [existing] = mcReady
      ? await db.select().from(stockLots).where(lotScope)
      : (await db.select(LEGACY_STOCK_LOT_COLS).from(stockLots).where(lotScope)).map(
          normalizeLegacyStockLot
        );
    if (!existing) throw new Error('Lot stok tidak ditemukan.');

    const patch: Partial<typeof stockLots.$inferInsert> = {};
    if (input.qtyOnHand !== undefined) {
      const nextQty = Math.max(0, Number(input.qtyOnHand) || 0);
      patch.qtyOnHand = nextQty.toFixed(2);
    }
    if (input.qcStatus !== undefined) {
      const validQc = ['pending', 'passed', 'rejected'];
      if (!validQc.includes(input.qcStatus)) {
        throw new Error('Status QC lot tidak valid.');
      }
      patch.qcStatus = input.qcStatus;
    }

    const [updated] = mcReady
      ? await db
          .update(stockLots)
          .set(patch)
          .where(eq(stockLots.id, existing.id))
          .returning()
      : (
          await db
            .update(stockLots)
            .set(patch)
            .where(eq(stockLots.id, existing.id))
            .returning(LEGACY_STOCK_LOT_COLS)
        ).map(normalizeLegacyStockLot);

    await writeAuditLog(db, {
      companyId,
      userId: ctx?.actorUserId ?? userId,
      action: 'adjust_stock_lot',
      entityType: 'stock_lot',
      entityId: existing.id,
      summary: `Penyesuaian lot ${existing.lotNumber} (qty=${updated.qtyOnHand}, qc=${updated.qcStatus})`,
    });

    return updated;
  } catch (error) {
    console.error('Database query failed in updateStockLotAdjustment:', error);
    throw new Error(
      error instanceof Error ? error.message : 'Gagal menyesuaikan stok lot.',
      { cause: error }
    );
  }
}

export async function duplicateSalesOrder(
  userId: number,
  soId: number,
  ctx?: ErpMutationContext
) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;
    const soScope = companyId
      ? and(eq(salesOrders.id, soId), eq(salesOrders.userId, userId), eq(salesOrders.companyId, companyId))
      : and(eq(salesOrders.id, soId), eq(salesOrders.userId, userId));

    const [existing] = mcReady
      ? await db.select().from(salesOrders).where(soScope)
      : (await db.select(LEGACY_SALES_ORDER_COLS).from(salesOrders).where(soScope)).map(
          normalizeLegacySalesOrder
        );

    if (!existing) {
      throw new Error('Penawaran / Sales Order tidak ditemukan.');
    }

    let orderNumber: string;
    if (mcReady && companyId) {
      orderNumber = await getNextCompanySequence(db, companyId, 'SO');
    } else {
      const allOrders = await db
        .select({ orderNumber: salesOrders.orderNumber })
        .from(salesOrders)
        .where(eq(salesOrders.userId, userId));

      let maxSeq = allOrders.length;
      for (const row of allOrders) {
        const m = row.orderNumber.match(/(\d+)$/);
        if (m) {
          const n = Number(m[1]);
          if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
        }
      }
      orderNumber = `SO-2026-${String(maxSeq + 1).padStart(3, '0')}`;
    }

    const dupValues = {
      userId,
      ...(companyId ? { companyId } : {}),
      orderNumber,
      clientId: existing.clientId,
      ...(mcReady
        ? {
            tradingCompanyId: existing.tradingCompanyId,
            finalCustomerId: existing.finalCustomerId,
            customerOrderRef: existing.customerOrderRef,
            soScope: existing.soScope,
            planningStatus:
              existing.soScope === 'trading_customer_so' ? 'not_applicable' : 'not_started',
            paymentTerm: existing.paymentTerm,
            shippingPolicy: existing.shippingPolicy,
          }
        : {}),
      productId: existing.productId,
      bomId: existing.bomId,
      qtyOrdered: existing.qtyOrdered,
      unitPrice: existing.unitPrice,
      dpPercent: existing.dpPercent,
      dpPaid: false,
      totalAmount: existing.totalAmount,
      state: 'draft',
      orderDate: todayDate(),
      commitmentDate: existing.commitmentDate || addDaysDate(14),
      notes: stripDoQtyTag(existing.notes),
    };
    const [created] = mcReady
      ? await db.insert(salesOrders).values(dupValues).returning()
      : (
          await db
            .insert(salesOrders)
            .values(dupValues)
            .returning(LEGACY_SALES_ORDER_COLS)
        ).map(normalizeLegacySalesOrder);

    if (mcReady && companyId) {
      const origLines = await db
        .select()
        .from(salesOrderLines)
        .where(eq(salesOrderLines.salesOrderId, existing.id))
        .orderBy(asc(salesOrderLines.lineOrder), asc(salesOrderLines.id));
      if (origLines.length > 0) {
        await db.insert(salesOrderLines).values(
          origLines.map((l) => ({
            userId,
            companyId,
            salesOrderId: created.id,
            lineOrder: l.lineOrder,
            lineType: l.lineType,
            productId: l.productId,
            bomId: l.bomId,
            requiresManufacturing: l.requiresManufacturing,
            description: l.description,
            uom: l.uom,
            qtyOrdered: l.qtyOrdered,
            maklonFeePerUnit: l.maklonFeePerUnit,
            unitPrice: l.unitPrice,
            taxRate: l.taxRate,
            subtotal: l.subtotal,
            scheduleTargetDate: l.scheduleTargetDate,
          }))
        );
      }
    }

    return enrichSalesOrder(created);
  } catch (error) {
    console.error('Database query failed in duplicateSalesOrder:', error);
    throw new Error(
      error instanceof Error ? error.message : 'Gagal menggandakan penawaran.',
      { cause: error }
    );
  }
}

export async function deleteSalesOrder(
  userId: number,
  soId: number,
  ctx?: ErpMutationContext
) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;
    const soScope = companyId
      ? and(eq(salesOrders.id, soId), eq(salesOrders.userId, userId), eq(salesOrders.companyId, companyId))
      : and(eq(salesOrders.id, soId), eq(salesOrders.userId, userId));

    const [existing] = mcReady
      ? await db.select().from(salesOrders).where(soScope)
      : (await db.select(LEGACY_SALES_ORDER_COLS).from(salesOrders).where(soScope)).map(
          normalizeLegacySalesOrder
        );

    if (!existing) {
      throw new Error('Penawaran / Sales Order tidak ditemukan.');
    }
    if (existing.state !== 'draft' && existing.state !== 'cancelled') {
      throw new Error(
        `Order ${existing.orderNumber} sudah dikonfirmasi/berjalan. Batalkan terlebih dahulu sebelum menghapus.`
      );
    }

    const [deleted] = mcReady
      ? await db.delete(salesOrders).where(soScope).returning()
      : (
          await db
            .delete(salesOrders)
            .where(soScope)
            .returning(LEGACY_SALES_ORDER_COLS)
        ).map(normalizeLegacySalesOrder);

    return deleted;
  } catch (error) {
    console.error('Database query failed in deleteSalesOrder:', error);
    throw new Error(
      error instanceof Error ? error.message : 'Gagal menghapus penawaran.',
      { cause: error }
    );
  }
}

export async function createInvoiceForSalesOrder(
  userId: number,
  soId: number,
  ctx?: ErpMutationContext
) {
  try {
    const mcReady = isMultiCompanySchemaReady();
    const companyId = mcReady ? ctx?.companyId ?? null : null;

    return await db.transaction(async (tx) => {
      const soScope = companyId
        ? and(eq(salesOrders.id, soId), eq(salesOrders.userId, userId), eq(salesOrders.companyId, companyId))
        : and(eq(salesOrders.id, soId), eq(salesOrders.userId, userId));

      const [so] = mcReady
        ? await tx.select().from(salesOrders).where(soScope)
        : (await tx.select(LEGACY_SALES_ORDER_COLS).from(salesOrders).where(soScope)).map(
            normalizeLegacySalesOrder
          );

      if (!so) throw new Error('Sales Order tidak ditemukan.');
      if (so.state === 'cancelled') {
        throw new Error(`Order ${so.orderNumber} berstatus Dibatalkan dan tidak dapat difakturkan.`);
      }

      const enriched = enrichSalesOrder(so);
      const deliveredQty = Number(enriched.qtyDelivered || 0);

      if (deliveredQty <= 0) {
        throw new Error(
          `Delivery Order (DO) untuk ${so.orderNumber} belum divalidasi oleh Gudang. Validasi DO di modul Inventaris terlebih dahulu agar faktur sesuai barang terkirim.`
        );
      }

      const invWhere = and(
        eq(invoices.userId, userId),
        eq(invoices.salesOrderId, so.id),
        eq(invoices.moveType, 'out_invoice')
      );
      const existingInvoices = mcReady
        ? await tx.select().from(invoices).where(invWhere)
        : (await tx.select(LEGACY_INVOICE_COLS).from(invoices).where(invWhere)).map(
            normalizeLegacyInvoice
          );

      const billableTotal = Math.min(
        so.totalAmount,
        Math.round(deliveredQty * so.unitPrice)
      );
      const alreadyBilled = existingInvoices.reduce((sum, inv) => sum + inv.amount, 0);
      const remainingBill = Math.max(0, billableTotal - alreadyBilled);

      if (remainingBill <= 0) {
        return {
          invoice: existingInvoices[0] || null,
          alreadyBilled: true,
        };
      }

      let invoiceNumber: string;
      if (mcReady && companyId) {
        invoiceNumber = await getNextCompanySequence(tx, companyId, 'INV');
      } else {
        const invCountRow = await tx
          .select({ count: sql<number>`count(*)::int` })
          .from(invoices)
          .where(eq(invoices.userId, userId));
        const invSeq = (invCountRow[0]?.count || 0) + 1;
        invoiceNumber = `INV-2026-${String(invSeq).padStart(3, '0')}`;
      }
      const [prod] = so.productId
        ? mcReady
          ? await tx.select().from(products).where(eq(products.id, so.productId))
          : (
              await tx.select(LEGACY_PRODUCT_COLS).from(products).where(eq(products.id, so.productId))
            ).map(normalizeLegacyProduct)
        : [undefined];

      const qtyText = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(
        deliveredQty
      );

      const soInvValues = {
        userId,
        ...(companyId
          ? {
              companyId,
              createdByUserId: ctx?.actorUserId ?? userId,
              invoiceScope:
                ctx?.companyRole === 'trading'
                  ? 'trading_customer_sales'
                  : 'shi_maklon_service',
            }
          : {}),
        invoiceNumber,
        moveType: 'out_invoice',
        partnerId: so.clientId,
        salesOrderId: so.id,
        purchaseOrderId: null,
        description: `Faktur Penjualan ${prod?.name || ''} (${qtyText} ${prod?.uom || 'Unit'} Terkirim - ${so.orderNumber})`,
        amount: remainingBill,
        state: 'posted',
        dueDate: addDaysDate(7),
      };
      const [created] = mcReady
        ? await tx.insert(invoices).values(soInvValues).returning()
        : (
            await tx
              .insert(invoices)
              .values(soInvValues)
              .returning(LEGACY_INVOICE_COLS)
          ).map(normalizeLegacyInvoice);

      const nextState = LOCKED_SO_STATES.has(so.state) ? 'invoiced' : 'invoiced_unlocked';
      await tx
        .update(salesOrders)
        .set({ state: nextState })
        .where(eq(salesOrders.id, so.id));

      const isCrossCo = Boolean(ctx?.isCrossCompanyFinanceSession);
      await writeAuditLog(tx, {
        companyId,
        userId: ctx?.actorUserId ?? userId,
        action: isCrossCo ? 'cross_company_finance_invoice' : 'post_invoice',
        entityType: 'invoice',
        entityId: created.id,
        summary: isCrossCo
          ? `[Cross-Company Finance] Menerbitkan & memposting faktur ${created.invoiceNumber} dari ${so.orderNumber}`
          : `Menerbitkan & memposting faktur ${created.invoiceNumber} dari ${so.orderNumber}`,
        afterJson: JSON.stringify({
          invoiceNumber: created.invoiceNumber,
          salesOrderId: so.id,
          orderNumber: so.orderNumber,
          amount: created.amount,
          state: created.state,
          sourceAction: 'create_so_invoice',
          crossCompanyFinance: isCrossCo,
        }),
      });

      return { invoice: created, alreadyBilled: false };
    });
  } catch (error) {
    console.error('Database query failed in createInvoiceForSalesOrder:', error);
    throw new Error(
      error instanceof Error ? error.message : 'Gagal membuat faktur untuk Sales Order.',
      { cause: error }
    );
  }
}
